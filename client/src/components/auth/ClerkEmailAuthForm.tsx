import { useAuth as useClerkAuth, useClerk } from '@clerk/react';
import type { SignInFutureResource, SignUpFutureResource } from '@clerk/shared/types';
import { ArrowLeft, Check, KeyRound, Lock, Mail, RotateCw, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../ui/button';
import { Input, Label } from '../ui/input';
import {
  extractClerkErrorMessage,
  getClerkErrorCode,
  getFreshClerkSignIn,
  getFreshClerkSignUp,
  isValidEmailAddress,
  isValidRoadcodeUsername,
  readClerkPasswordMinLength,
  readLiveSignIn,
  readLiveSignUp,
} from './clerkAuthHelpers';
import type { PandaState } from './PandaMascot';
import { PasswordInput } from './PasswordInput';

export type ClerkEmailAuthMode = 'signin' | 'signup';

type AuthStep =
  | 'signup_email'
  | 'signup_otp'
  | 'signup_credentials'
  | 'signin_password'
  | 'signin_otp_email'
  | 'signin_otp_verify'
  | 'signin_mfa_otp'
  | 'reset_email'
  | 'reset_otp'
  | 'reset_password';

export interface ClerkEmailAuthFormProps {
  mode: ClerkEmailAuthMode;
  onModeChange?: (mode: ClerkEmailAuthMode, email?: string) => void;
  onPandaStateChange?: (state: PandaState) => void;
  onLookChange?: (progress: number, lookY: number) => void;
  onError?: (message: string | null) => void;
}

const RESEND_COOLDOWN_SECONDS = 30;

function hasEmailCodeSecondFactor(signIn: SignInFutureResource): boolean {
  return signIn.supportedSecondFactors.some((factor) => factor.strategy === 'email_code');
}

export function ClerkEmailAuthForm({
  mode,
  onModeChange,
  onPandaStateChange,
  onLookChange,
  onError,
}: ClerkEmailAuthFormProps) {
  const clerk = useClerk();
  const { isLoaded, isSignedIn } = useClerkAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const prefilledEmail = (() => {
    const state = location.state as { email?: unknown } | null;
    return typeof state?.email === 'string' ? state.email : '';
  })();

  const [step, setStep] = useState<AuthStep>(mode === 'signup' ? 'signup_email' : 'signin_password');
  const [identifier, setIdentifier] = useState(prefilledEmail);
  const [email, setEmail] = useState(prefilledEmail);
  const [username, setUsername] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [offerSwitchToSignIn, setOfferSwitchToSignIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [activeField, setActiveField] = useState<'text' | 'password' | 'confirm' | null>(null);
  const [statusOverride, setStatusOverride] = useState<'error' | 'success' | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const passwordMinLength = useMemo(
    () => (isLoaded ? readClerkPasswordMinLength(clerk) : 8),
    [clerk, isLoaded],
  );

  useEffect(() => {
    setStep((prev) => {
      if (mode === 'signup') {
        return prev.startsWith('signup_') ? prev : 'signup_email';
      }
      return prev.startsWith('signup_') ? 'signin_password' : prev;
    });
    setError(null);
    setNotice(null);
    setOfferSwitchToSignIn(false);
    setOtpCode('');
    setPassword('');
    setConfirmPassword('');
  }, [mode]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, []);

  useEffect(() => {
    onError?.(error);
  }, [error, onError]);

  useEffect(() => {
    if (!onPandaStateChange) return;
    if (statusOverride === 'success') {
      onPandaStateChange('success');
    } else if (statusOverride === 'error') {
      onPandaStateChange('error');
    } else if (activeField === 'password') {
      onPandaStateChange(showPassword ? 'password-visible' : 'password');
    } else if (activeField === 'confirm') {
      onPandaStateChange(showConfirmPassword ? 'password-visible' : 'password');
    } else if (activeField === 'text') {
      onPandaStateChange('typing');
    } else {
      onPandaStateChange('idle');
    }
  }, [activeField, onPandaStateChange, showConfirmPassword, showPassword, statusOverride]);

  const showError = (message: string) => {
    setNotice(null);
    setError(message);
    setStatusOverride('error');
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => {
      setStatusOverride((current) => (current === 'error' ? null : current));
    }, 2400);
  };

  const clearFeedback = () => {
    setError(null);
    setOfferSwitchToSignIn(false);
    if (statusOverride === 'error') setStatusOverride(null);
  };

  const updateLook = (value: string, maxLen = 28, lookY = -0.15) => {
    onLookChange?.(Math.min(1, value.length / maxLen), lookY);
  };

  const finalizeAttempt = async (attempt: SignInFutureResource | SignUpFutureResource) => {
    setFinalizing(true);
    let navigated = false;
    const { error: finalizeError } = await attempt.finalize({
      navigate: ({ session, decorateUrl }) => {
        navigated = true;
        if (session?.currentTask) {
          navigate('/onboarding', { replace: true });
          return;
        }
        const url = decorateUrl('/onboarding');
        if (url.startsWith('http')) {
          window.location.href = url;
        } else {
          navigate(url, { replace: true });
        }
      },
    });
    if (finalizeError) {
      setFinalizing(false);
      throw finalizeError;
    }
    setStatusOverride('success');
    if (!navigated) {
      navigate('/onboarding', { replace: true });
    }
  };

  const switchToStep = (next: AuthStep, nextNotice: string | null = null) => {
    clearFeedback();
    setNotice(nextNotice);
    setOtpCode('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setStep(next);
  };

  const resetSignInAndGo = async (next: AuthStep) => {
    const current = readLiveSignIn(clerk);
    if (current?.id) await current.reset().catch(() => undefined);
    switchToStep(next);
  };

  const resetSignUpAndGo = async (next: AuthStep) => {
    const current = readLiveSignUp(clerk);
    if (current?.id) await current.reset().catch(() => undefined);
    switchToStep(next);
  };

  const handleAlreadySignedInSignOut = async () => {
    setSubmitting(true);
    clearFeedback();
    try {
      await clerk.signOut();
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Could not sign out. Please reload and try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignInPostFactor = async (attempt: SignInFutureResource) => {
    if (attempt.status === 'complete') {
      await finalizeAttempt(attempt);
      return;
    }
    if (attempt.status === 'needs_client_trust' || attempt.status === 'needs_second_factor') {
      if (hasEmailCodeSecondFactor(attempt)) {
        const { error: sendError } = await attempt.mfa.sendEmailCode();
        if (sendError) throw sendError;
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        switchToStep(
          'signin_mfa_otp',
          'We sent a verification code to your email to confirm this sign-in.',
        );
        return;
      }
      showError('Additional verification is required on this account, but email code is unavailable.');
      return;
    }
    if (attempt.status === 'needs_first_factor') {
      const supportsEmailCode = attempt.supportedFirstFactors.some((f) => f.strategy === 'email_code');
      if (supportsEmailCode) {
        if (isValidEmailAddress(identifier)) setEmail(identifier.trim());
        switchToStep('signin_otp_email', 'This account uses email verification code or Google/GitHub.');
        return;
      }
      showError('Please continue with Google or GitHub to sign in to this account.');
      return;
    }
    showError('Could not complete sign-in. Please try again.');
  };

  const handleSignUpStart = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const trimmedEmail = email.trim();
    if (!isValidEmailAddress(trimmedEmail)) {
      showError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const freshSignUp = await getFreshClerkSignUp(clerk);
      const { error: createError } = await freshSignUp.create({ emailAddress: trimmedEmail });
      if (createError) {
        const code = getClerkErrorCode(createError);
        if (code === 'session_exists') {
          navigate('/onboarding', { replace: true });
          return;
        }
        if (code === 'form_identifier_exists') {
          setIdentifier(trimmedEmail);
          setOfferSwitchToSignIn(true);
          showError('An account with this email already exists. Sign in instead.');
          return;
        }
        throw createError;
      }

      const live = readLiveSignUp(clerk);
      if (!live) throw new Error('Could not initialize verification. Please try again.');
      if (live.status === 'complete') {
        await finalizeAttempt(live);
        return;
      }
      const { error: sendError } = await live.verifications.sendEmailCode();
      if (sendError) throw sendError;

      setEmail(trimmedEmail);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      switchToStep('signup_otp', `We sent a 6-digit verification code to ${trimmedEmail}.`);
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Could not send verification code. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const cleanCode = otpCode.replace(/\s+/g, '');
    if (cleanCode.length < 4) {
      showError('Enter the verification code from your email.');
      return;
    }
    const live = readLiveSignUp(clerk);
    if (!live?.id) {
      switchToStep('signup_email');
      showError('Your verification session expired. Please enter your email again.');
      return;
    }
    setSubmitting(true);
    try {
      const { error: verifyError } = await live.verifications.verifyEmailCode({ code: cleanCode });
      if (verifyError) throw verifyError;

      const after = readLiveSignUp(clerk);
      if (!after) throw new Error('Could not read verification status. Please try again.');
      if (after.status === 'complete') {
        await finalizeAttempt(after);
        return;
      }
      if (after.unverifiedFields.includes('email_address')) {
        showError('Your email is still unverified. Please enter the latest code.');
        return;
      }
      const remaining = after.missingFields ?? [];
      if (remaining.length === 0) {
        showError(`Additional verification is still required (${after.status}).`);
        return;
      }
      setMissingFields(remaining);
      const needsUsername = remaining.includes('username');
      const needsPassword = remaining.includes('password');
      switchToStep(
        'signup_credentials',
        needsUsername && needsPassword
          ? 'Email verified! Now choose your username and password.'
          : needsPassword
            ? 'Email verified! Now set your password.'
            : 'Email verified! Complete the remaining details below.',
      );
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Invalid or expired verification code.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const live = readLiveSignUp(clerk);
    if (!live?.id) {
      switchToStep('signup_email');
      showError('Your verification session expired. Please start again.');
      return;
    }

    const params: { username?: string; password?: string } = {};
    if (missingFields.includes('username')) {
      const trimmedUser = username.trim();
      if (!isValidRoadcodeUsername(trimmedUser)) {
        showError('Username must be 3–20 characters (letters, numbers, and underscores only).');
        return;
      }
      params.username = trimmedUser;
    }
    if (missingFields.includes('password')) {
      if (password.length < passwordMinLength) {
        showError(`Password must be at least ${passwordMinLength} characters.`);
        return;
      }
      if (password !== confirmPassword) {
        showError('Passwords do not match.');
        return;
      }
      params.password = password;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await live.update(params);
      if (updateError) throw updateError;

      const after = readLiveSignUp(clerk);
      if (!after) throw new Error('Could not complete sign-up. Please try again.');
      if (after.status === 'complete') {
        await finalizeAttempt(after);
        return;
      }
      const remaining = after.missingFields ?? [];
      setMissingFields(remaining);
      showError(
        remaining.length > 0
          ? `Additional details required: ${remaining.join(', ')}.`
          : `Verification still pending (${after.status}).`,
      );
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Could not save your account details. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignInPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier) {
      showError('Enter your email address or username.');
      return;
    }
    if (!password) {
      showError('Enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      const freshSignIn = await getFreshClerkSignIn(clerk);
      const { error: signInError } = await freshSignIn.password({
        identifier: trimmedIdentifier,
        password,
      });
      if (signInError) {
        if (getClerkErrorCode(signInError) === 'session_exists') {
          navigate('/onboarding', { replace: true });
          return;
        }
        throw signInError;
      }
      const after = readLiveSignIn(clerk);
      if (!after) throw new Error('Could not complete sign-in. Please try again.');
      await handleSignInPostFactor(after);
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Invalid email/username or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignInOtpSend = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const trimmedEmail = email.trim();
    if (!isValidEmailAddress(trimmedEmail)) {
      showError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const freshSignIn = await getFreshClerkSignIn(clerk);
      const { error: sendError } = await freshSignIn.emailCode.sendCode({ emailAddress: trimmedEmail });
      if (sendError) {
        if (getClerkErrorCode(sendError) === 'session_exists') {
          navigate('/onboarding', { replace: true });
          return;
        }
        throw sendError;
      }
      setEmail(trimmedEmail);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      switchToStep('signin_otp_verify', `We sent a 6-digit sign-in code to ${trimmedEmail}.`);
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Could not send sign-in code. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignInOtpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const cleanCode = otpCode.replace(/\s+/g, '');
    if (cleanCode.length < 4) {
      showError('Enter the verification code from your email.');
      return;
    }
    const live = readLiveSignIn(clerk);
    if (!live?.id) {
      switchToStep('signin_otp_email');
      showError('Your sign-in code expired. Please request a new one.');
      return;
    }
    setSubmitting(true);
    try {
      const { error: verifyError } = await live.emailCode.verifyCode({ code: cleanCode });
      if (verifyError) throw verifyError;
      const after = readLiveSignIn(clerk);
      if (!after) throw new Error('Could not complete verification. Please try again.');
      await handleSignInPostFactor(after);
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Invalid or expired verification code.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignInMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const cleanCode = otpCode.replace(/\s+/g, '');
    if (cleanCode.length < 4) {
      showError('Enter the verification code from your email.');
      return;
    }
    const live = readLiveSignIn(clerk);
    if (!live?.id) {
      switchToStep('signin_password');
      showError('Your sign-in session expired. Please sign in again.');
      return;
    }
    setSubmitting(true);
    try {
      const { error: verifyError } = await live.mfa.verifyEmailCode({ code: cleanCode });
      if (verifyError) throw verifyError;
      const after = readLiveSignIn(clerk);
      if (!after) throw new Error('Could not complete verification. Please try again.');
      if (after.status === 'complete') {
        await finalizeAttempt(after);
        return;
      }
      showError(`Additional verification is still required (${after.status}).`);
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Invalid or expired verification code.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSend = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const trimmedEmail = email.trim();
    if (!isValidEmailAddress(trimmedEmail)) {
      showError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const freshSignIn = await getFreshClerkSignIn(clerk);
      const { error: createError } = await freshSignIn.create({ identifier: trimmedEmail });
      if (createError) throw createError;

      const live = readLiveSignIn(clerk);
      if (!live) throw new Error('Could not start password reset. Please try again.');
      const supportsReset = live.supportedFirstFactors.some(
        (f) => f.strategy === 'reset_password_email_code',
      );
      if (!supportsReset) {
        showError('Password reset by email code is not available for this account. Try Google or GitHub.');
        return;
      }
      const { error: sendError } = await live.resetPasswordEmailCode.sendCode();
      if (sendError) throw sendError;

      setEmail(trimmedEmail);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      switchToStep('reset_otp', `We sent a password reset code to ${trimmedEmail}.`);
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Could not send password reset code.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const cleanCode = otpCode.replace(/\s+/g, '');
    if (cleanCode.length < 4) {
      showError('Enter the verification code from your email.');
      return;
    }
    const live = readLiveSignIn(clerk);
    if (!live?.id) {
      switchToStep('reset_email');
      showError('Your reset code expired. Please request a new one.');
      return;
    }
    setSubmitting(true);
    try {
      const { error: verifyError } = await live.resetPasswordEmailCode.verifyCode({ code: cleanCode });
      if (verifyError) throw verifyError;
      const after = readLiveSignIn(clerk);
      if (!after || after.status !== 'needs_new_password') {
        showError('Code could not be verified. Please try again.');
        return;
      }
      switchToStep('reset_password', 'Code verified! Choose your new password.');
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Invalid or expired reset code.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (password.length < passwordMinLength) {
      showError(`Password must be at least ${passwordMinLength} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      showError('Passwords do not match.');
      return;
    }
    const live = readLiveSignIn(clerk);
    if (!live?.id) {
      switchToStep('reset_email');
      showError('Your reset session expired. Please request a new code.');
      return;
    }
    setSubmitting(true);
    try {
      const { error: submitError } = await live.resetPasswordEmailCode.submitPassword({
        password,
        signOutOfOtherSessions: true,
      });
      if (submitError) throw submitError;
      const after = readLiveSignIn(clerk);
      if (!after) throw new Error('Could not complete password reset. Please sign in again.');
      await handleSignInPostFactor(after);
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Could not update your password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || submitting) return;
    clearFeedback();
    setSubmitting(true);
    try {
      if (step === 'signup_otp') {
        const live = readLiveSignUp(clerk);
        if (!live?.id) throw new Error('Verification session expired. Please enter your email again.');
        const { error: sendError } = await live.verifications.sendEmailCode();
        if (sendError) throw sendError;
      } else if (step === 'signin_otp_verify') {
        const live = readLiveSignIn(clerk);
        if (!live?.id) throw new Error('Sign-in session expired. Please request a new code.');
        const { error: sendError } = await live.emailCode.sendCode();
        if (sendError) throw sendError;
      } else if (step === 'signin_mfa_otp') {
        const live = readLiveSignIn(clerk);
        if (!live?.id) throw new Error('Sign-in session expired. Please sign in again.');
        const { error: sendError } = await live.mfa.sendEmailCode();
        if (sendError) throw sendError;
      } else if (step === 'reset_otp') {
        const live = readLiveSignIn(clerk);
        if (!live?.id) throw new Error('Reset session expired. Please request a new code.');
        const { error: sendError } = await live.resetPasswordEmailCode.sendCode();
        if (sendError) throw sendError;
      }
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setNotice('A new verification code has been sent to your email.');
    } catch (err) {
      showError(extractClerkErrorMessage(err, 'Could not resend verification code.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoaded && isSignedIn && !finalizing) {
    return (
      <div className="space-y-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-success-text)]" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-semibold text-[var(--rc-text)]">Already verified</p>
            <p className="mt-0.5 text-xs text-[var(--rc-text-secondary)]">
              Finish setting up your RoadCode profile, or sign out to use a different account.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" className="flex-1" onClick={() => navigate('/onboarding', { replace: true })}>
            Continue setup
          </Button>
          <Button
            type="button"
            variant="outline"
            loading={submitting}
            onClick={() => void handleAlreadySignedInSignOut()}
          >
            Switch account
          </Button>
        </div>
      </div>
    );
  }

  const isSignInTab = step === 'signin_password' || step === 'signin_otp_email';
  const showPasswordRequirementHint = passwordMinLength > 8
    ? `At least ${passwordMinLength} characters.`
    : 'At least 8 characters.';
  const passwordStrongEnough = password.length >= passwordMinLength;

  return (
    <div className="space-y-4">
      {mode === 'signin' && isSignInTab && (
        <div
          role="tablist"
          aria-label="Sign-in method"
          className="grid grid-cols-2 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={step === 'signin_password'}
            onClick={() => switchToStep('signin_password')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] ${
              step === 'signin_password'
                ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]'
            }`}
          >
            Password
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={step === 'signin_otp_email'}
            onClick={() => {
              if (!email && isValidEmailAddress(identifier)) setEmail(identifier.trim());
              switchToStep('signin_otp_email');
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] ${
              step === 'signin_otp_email'
                ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]'
            }`}
          >
            Email code (OTP)
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-3.5 py-2.5 text-xs text-[var(--rc-success-text)]"
        >
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--rc-danger-text)]"
        >
          <p>{error}</p>
          {offerSwitchToSignIn && onModeChange && (
            <button
              type="button"
              onClick={() => onModeChange('signin', email.trim())}
              className="text-xs font-semibold underline hover:opacity-80"
            >
              Switch to sign in
            </button>
          )}
        </div>
      )}

      {step === 'signup_email' && (
        <form onSubmit={handleSignUpStart} className="space-y-3.5" noValidate>
          <p className="text-xs text-[var(--rc-text-secondary)]">
            Step 1 of 3: Verify your email with a one-time code, then choose your username and password.
          </p>
          <div>
            <Label htmlFor="clerk-signup-email">Email address</Label>
            <Input
              id="clerk-signup-email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              placeholder="you@example.com"
              className="h-11"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                updateLook(e.target.value, 28, -0.2);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
          </div>
          <div id="clerk-captcha" />
          <Button
            type="submit"
            loading={submitting}
            disabled={!isLoaded || finalizing}
            className="h-11 w-full font-semibold"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            Send verification code
          </Button>
        </form>
      )}

      {step === 'signup_otp' && (
        <form onSubmit={handleSignUpVerifyOtp} className="space-y-3.5" noValidate>
          <p className="text-xs text-[var(--rc-text-secondary)]">
            Step 2 of 3: Enter the code sent to <strong className="text-[var(--rc-text)]">{email}</strong>.
          </p>
          <div>
            <Label htmlFor="clerk-signup-otp">Verification code</Label>
            <Input
              id="clerk-signup-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Enter 6-digit code"
              maxLength={8}
              className="h-11 text-center font-mono text-base tracking-[0.25em]"
              value={otpCode}
              onChange={(e) => {
                setOtpCode(e.target.value.replace(/[^\d\s]/g, ''));
                updateLook(e.target.value, 6, 0);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
          </div>
          <Button type="submit" loading={submitting} disabled={!isLoaded || finalizing} className="h-11 w-full font-semibold">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Verify email
          </Button>
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => void resetSignUpAndGo('signup_email')}
              className="inline-flex items-center gap-1 text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Change email
            </button>
            <button
              type="button"
              disabled={resendCooldown > 0 || submitting}
              onClick={() => void handleResend()}
              className="inline-flex items-center gap-1 font-medium text-[var(--rc-primary)] hover:underline disabled:opacity-50 disabled:no-underline"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      )}

      {step === 'signup_credentials' && (
        <form onSubmit={handleSignUpCredentials} className="space-y-3.5" noValidate>
          <p className="text-xs text-[var(--rc-text-secondary)]">
            Step 3 of 3: Create your credentials to finish setting up your login.
          </p>
          {missingFields.includes('username') && (
            <div>
              <Label htmlFor="clerk-signup-username">Username</Label>
              <Input
                id="clerk-signup-username"
                autoComplete="username"
                spellCheck={false}
                placeholder="e.g. alex_builds"
                className="h-11"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  updateLook(e.target.value, 20, -0.1);
                }}
                onFocus={() => setActiveField('text')}
                onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
                required
              />
              <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
                3–20 characters: letters, numbers, and underscores only.
              </p>
            </div>
          )}
          {missingFields.includes('password') && (
            <>
              <div>
                <Label htmlFor="clerk-signup-password">Password</Label>
                <PasswordInput
                  id="clerk-signup-password"
                  autoComplete="new-password"
                  placeholder="Create a strong password"
                  visible={showPassword}
                  onVisibilityChange={setShowPassword}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onFocus={() => setActiveField('password')}
                  onBlur={() => setActiveField((c) => (c === 'password' ? null : c))}
                  required
                />
                <p
                  className={`mt-1 flex items-center gap-1 text-xs ${
                    passwordStrongEnough ? 'text-[var(--rc-success-text)]' : 'text-[var(--rc-text-secondary)]'
                  }`}
                >
                  <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{showPasswordRequirementHint}</span>
                </p>
              </div>
              <div>
                <Label htmlFor="clerk-signup-confirm">Confirm password</Label>
                <PasswordInput
                  id="clerk-signup-confirm"
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  visible={showConfirmPassword}
                  onVisibilityChange={setShowConfirmPassword}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  onFocus={() => setActiveField('confirm')}
                  onBlur={() => setActiveField((c) => (c === 'confirm' ? null : c))}
                  required
                />
              </div>
            </>
          )}
          <Button type="submit" loading={submitting} disabled={!isLoaded || finalizing} className="h-11 w-full font-semibold">
            <Lock className="h-4 w-4" aria-hidden="true" />
            Complete sign-up
          </Button>
          <button
            type="button"
            onClick={() => void resetSignUpAndGo('signup_email')}
            className="w-full text-center text-xs text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)] hover:underline"
          >
            Start over with a different email
          </button>
        </form>
      )}

      {step === 'signin_password' && (
        <form onSubmit={handleSignInPassword} className="space-y-3.5" noValidate>
          <div>
            <Label htmlFor="clerk-signin-identifier">Email or username</Label>
            <Input
              id="clerk-signin-identifier"
              autoComplete="username"
              spellCheck={false}
              placeholder="you@example.com or username"
              className="h-11"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                updateLook(e.target.value, 28, -0.15);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="clerk-signin-password">Password</Label>
              <button
                type="button"
                onClick={() => {
                  if (!email && isValidEmailAddress(identifier)) setEmail(identifier.trim());
                  switchToStep('reset_email');
                }}
                className="mb-1.5 rounded text-xs font-medium text-[var(--rc-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
              >
                Forgot password?
              </button>
            </div>
            <PasswordInput
              id="clerk-signin-password"
              autoComplete="current-password"
              placeholder="Your password"
              visible={showPassword}
              onVisibilityChange={setShowPassword}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onFocus={() => setActiveField('password')}
              onBlur={() => setActiveField((c) => (c === 'password' ? null : c))}
              required
            />
          </div>
          <Button type="submit" loading={submitting} disabled={!isLoaded || finalizing} className="h-11 w-full font-semibold">
            <Lock className="h-4 w-4" aria-hidden="true" />
            Sign in
          </Button>
        </form>
      )}

      {step === 'signin_otp_email' && (
        <form onSubmit={handleSignInOtpSend} className="space-y-3.5" noValidate>
          <div>
            <Label htmlFor="clerk-otp-email">Email address</Label>
            <Input
              id="clerk-otp-email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              placeholder="you@example.com"
              className="h-11"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                updateLook(e.target.value, 28, -0.15);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
          </div>
          <Button type="submit" loading={submitting} disabled={!isLoaded || finalizing} className="h-11 w-full font-semibold">
            <Mail className="h-4 w-4" aria-hidden="true" />
            Send sign-in code
          </Button>
        </form>
      )}

      {(step === 'signin_otp_verify' || step === 'signin_mfa_otp') && (
        <form
          onSubmit={step === 'signin_mfa_otp' ? handleSignInMfaVerify : handleSignInOtpVerify}
          className="space-y-3.5"
          noValidate
        >
          <p className="text-xs text-[var(--rc-text-secondary)]">
            {step === 'signin_mfa_otp'
              ? 'Enter the email verification code to confirm this device.'
              : `Enter the 6-digit code sent to ${email}.`}
          </p>
          <div>
            <Label htmlFor="clerk-signin-otp">Verification code</Label>
            <Input
              id="clerk-signin-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Enter 6-digit code"
              maxLength={8}
              className="h-11 text-center font-mono text-base tracking-[0.25em]"
              value={otpCode}
              onChange={(e) => {
                setOtpCode(e.target.value.replace(/[^\d\s]/g, ''));
                updateLook(e.target.value, 6, 0);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
          </div>
          <Button type="submit" loading={submitting} disabled={!isLoaded || finalizing} className="h-11 w-full font-semibold">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Verify &amp; sign in
          </Button>
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => void resetSignInAndGo(step === 'signin_mfa_otp' ? 'signin_password' : 'signin_otp_email')}
              className="inline-flex items-center gap-1 text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              disabled={resendCooldown > 0 || submitting}
              onClick={() => void handleResend()}
              className="inline-flex items-center gap-1 font-medium text-[var(--rc-primary)] hover:underline disabled:opacity-50 disabled:no-underline"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      )}

      {step === 'reset_email' && (
        <form onSubmit={handleResetSend} className="space-y-3.5" noValidate>
          <p className="text-xs text-[var(--rc-text-secondary)]">
            Enter your email address to receive a one-time password reset code.
          </p>
          <div>
            <Label htmlFor="clerk-reset-email">Email address</Label>
            <Input
              id="clerk-reset-email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              placeholder="you@example.com"
              className="h-11"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                updateLook(e.target.value, 28, -0.15);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
          </div>
          <Button type="submit" loading={submitting} disabled={!isLoaded || finalizing} className="h-11 w-full font-semibold">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Send reset code
          </Button>
          <button
            type="button"
            onClick={() => void resetSignInAndGo('signin_password')}
            className="inline-flex w-full items-center justify-center gap-1 text-xs text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to password sign-in
          </button>
        </form>
      )}

      {step === 'reset_otp' && (
        <form onSubmit={handleResetVerifyOtp} className="space-y-3.5" noValidate>
          <p className="text-xs text-[var(--rc-text-secondary)]">
            Enter the password reset code sent to <strong className="text-[var(--rc-text)]">{email}</strong>.
          </p>
          <div>
            <Label htmlFor="clerk-reset-otp">Reset code</Label>
            <Input
              id="clerk-reset-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Enter 6-digit code"
              maxLength={8}
              className="h-11 text-center font-mono text-base tracking-[0.25em]"
              value={otpCode}
              onChange={(e) => {
                setOtpCode(e.target.value.replace(/[^\d\s]/g, ''));
                updateLook(e.target.value, 6, 0);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
          </div>
          <Button type="submit" loading={submitting} disabled={!isLoaded || finalizing} className="h-11 w-full font-semibold">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Verify reset code
          </Button>
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => void resetSignInAndGo('reset_email')}
              className="inline-flex items-center gap-1 text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              disabled={resendCooldown > 0 || submitting}
              onClick={() => void handleResend()}
              className="inline-flex items-center gap-1 font-medium text-[var(--rc-primary)] hover:underline disabled:opacity-50 disabled:no-underline"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      )}

      {step === 'reset_password' && (
        <form onSubmit={handleResetSubmitPassword} className="space-y-3.5" noValidate>
          <div>
            <Label htmlFor="clerk-reset-new-password">New password</Label>
            <PasswordInput
              id="clerk-reset-new-password"
              autoComplete="new-password"
              placeholder="Choose a new password"
              visible={showPassword}
              onVisibilityChange={setShowPassword}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onFocus={() => setActiveField('password')}
              onBlur={() => setActiveField((c) => (c === 'password' ? null : c))}
              required
            />
            <p
              className={`mt-1 flex items-center gap-1 text-xs ${
                passwordStrongEnough ? 'text-[var(--rc-success-text)]' : 'text-[var(--rc-text-secondary)]'
              }`}
            >
              <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{showPasswordRequirementHint}</span>
            </p>
          </div>
          <div>
            <Label htmlFor="clerk-reset-confirm-password">Confirm new password</Label>
            <PasswordInput
              id="clerk-reset-confirm-password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              visible={showConfirmPassword}
              onVisibilityChange={setShowConfirmPassword}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              onFocus={() => setActiveField('confirm')}
              onBlur={() => setActiveField((c) => (c === 'confirm' ? null : c))}
              required
            />
          </div>
          <Button type="submit" loading={submitting} disabled={!isLoaded || finalizing} className="h-11 w-full font-semibold">
            <Lock className="h-4 w-4" aria-hidden="true" />
            Save new password &amp; sign in
          </Button>
          <button
            type="button"
            onClick={() => void resetSignInAndGo('signin_password')}
            className="w-full text-center text-xs text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)] hover:underline"
          >
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}
