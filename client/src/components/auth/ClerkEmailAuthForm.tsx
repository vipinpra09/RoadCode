import { useAuth as useClerkAuth, useClerk } from '@clerk/react';
import type { SignInFutureResource, SignUpFutureResource } from '@clerk/shared/types';
import { ArrowLeft, Check, KeyRound, Lock, Mail, RotateCw, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../ui/button';
import { Input, Label } from '../ui/input';
import {
  extractClerkErrorMessage,
  formatClerkFieldLabel,
  getClerkErrorCode,
  getExistingClerkAccountLabel,
  getExistingClerkSession,
  getFreshClerkSignIn,
  getFreshClerkSignUp,
  getPasswordChecks,
  isAlreadySignedInError,
  isValidEmailAddress,
  isValidRoadcodeUsername,
  readClerkPasswordPolicy,
  readLiveSignIn,
  readLiveSignUp,
} from './clerkAuthHelpers';
import { useClerkAuthReady } from './useClerkAuthReady';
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
  onSessionBlockedChange?: (blocked: boolean) => void;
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
  onSessionBlockedChange,
}: ClerkEmailAuthFormProps) {
  const clerk = useClerk();
  const { isLoaded, isSignedIn } = useClerkAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const prefilledState = location.state as { email?: unknown; openReset?: unknown } | null;
  const prefilledEmail = typeof prefilledState?.email === 'string' ? prefilledState.email : '';
  const openResetOnMount = Boolean(prefilledState?.openReset) && mode === 'signin';

  const [step, setStep] = useState<AuthStep>(
    mode === 'signup' ? 'signup_email' : openResetOnMount ? 'reset_email' : 'signin_password',
  );
  const [identifier, setIdentifier] = useState(prefilledEmail);
  const [email, setEmail] = useState(prefilledEmail);
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [offerSwitchToSignIn, setOfferSwitchToSignIn] = useState(false);
  const [offerPasswordAlternatives, setOfferPasswordAlternatives] = useState(false);
  const [sessionBlocked, setSessionBlocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [activeField, setActiveField] = useState<'text' | 'password' | 'confirm' | null>(null);
  const [statusOverride, setStatusOverride] = useState<'error' | 'success' | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { clerkReady, clerkStatus } = useClerkAuthReady(clerk, isLoaded);

  const passwordPolicy = useMemo(
    () => readClerkPasswordPolicy(clerkReady ? clerk : null),
    [clerk, clerkReady],
  );
  const passwordChecks = useMemo(
    () => getPasswordChecks(password, passwordPolicy),
    [password, passwordPolicy],
  );
  const firstUnmetPasswordCheck = passwordChecks.find((check) => !check.ok) ?? null;

  const existingClerkSession = clerkReady ? getExistingClerkSession(clerk) : null;
  const activeAccountLabel = clerkReady ? getExistingClerkAccountLabel(clerk) : null;
  const isSessionBlocked =
    clerkReady && !finalizing && (isSignedIn || Boolean(existingClerkSession) || sessionBlocked);

  useEffect(() => {
    onSessionBlockedChange?.(isSessionBlocked);
    if (isSessionBlocked) {
      setError(null);
      setNotice(null);
      setOfferSwitchToSignIn(false);
      setOfferPasswordAlternatives(false);
      setStatusOverride((current) => (current === 'error' ? null : current));
    } else {
      setSessionError(null);
    }
  }, [isSessionBlocked, onSessionBlockedChange]);

  useEffect(() => {
    setStep((prev) => {
      if (mode === 'signup') {
        return prev.startsWith('signup_') ? prev : 'signup_email';
      }
      return prev.startsWith('signup_') ? 'signin_password' : prev;
    });
    setError(null);
    setSessionError(null);
    setNotice(null);
    setOfferSwitchToSignIn(false);
    setOfferPasswordAlternatives(false);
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
    onError?.(isSessionBlocked ? sessionError : error);
  }, [error, isSessionBlocked, onError, sessionError]);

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

  const showSessionError = (message: string) => {
    setSessionError(message);
    setStatusOverride('error');
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => {
      setStatusOverride((current) => (current === 'error' ? null : current));
    }, 2400);
  };

  const clearFeedback = () => {
    setError(null);
    setSessionError(null);
    setOfferSwitchToSignIn(false);
    setOfferPasswordAlternatives(false);
    if (statusOverride === 'error') setStatusOverride(null);
  };

  const enterSessionBlocked = () => {
    setError(null);
    setNotice(null);
    setSessionError(null);
    setOfferSwitchToSignIn(false);
    setOfferPasswordAlternatives(false);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    setStatusOverride((current) => (current === 'error' ? null : current));
    setSessionBlocked(true);
  };

  const updateLook = (value: string, maxLen = 28, lookY = -0.15) => {
    onLookChange?.(Math.min(1, value.length / maxLen), lookY);
  };

  const finalizeAttempt = async (attempt: SignInFutureResource | SignUpFutureResource) => {
    setFinalizing(true);
    let navigated = false;
    try {
      const result = await attempt.finalize({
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
      if (result?.error) {
        throw result.error;
      }
      setStatusOverride('success');
      if (!navigated) {
        navigate('/onboarding', { replace: true });
      }
    } catch (err) {
      setFinalizing(false);
      throw err;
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
    setResendCooldown(0);
    switchToStep(next);
  };

  const resetSignUpAndGo = async (next: AuthStep) => {
    const current = readLiveSignUp(clerk);
    if (current?.id) await current.reset().catch(() => undefined);
    setResendCooldown(0);
    switchToStep(next);
  };

  const handleAlreadySignedInContinue = async () => {
    setSubmitting(true);
    clearFeedback();
    try {
      if (!isSignedIn && existingClerkSession?.id && typeof clerk.setActive === 'function') {
        await clerk.setActive({ session: existingClerkSession.id });
      }
      navigate('/onboarding', { replace: true });
    } catch (err) {
      showSessionError(extractClerkErrorMessage(err, 'Could not continue your session. Please switch accounts and sign in again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAlreadySignedInSignOut = async () => {
    setSubmitting(true);
    clearFeedback();
    try {
      // Pass a no-op callback so Clerk v6 clears the session in-place without
      // triggering a competing navigation or skipping resource re-emission.
      await clerk.signOut(() => undefined);
      const signIn = readLiveSignIn(clerk);
      if (signIn?.id) await signIn.reset().catch(() => undefined);
      const signUp = readLiveSignUp(clerk);
      if (signUp?.id) await signUp.reset().catch(() => undefined);
      setSessionBlocked(false);
      setMissingFields([]);
      setFirstName('');
      setLastName('');
      setLegalAccepted(false);
      setOtpCode('');
      setPassword('');
      setConfirmPassword('');
      setResendCooldown(0);
    } catch (err) {
      showSessionError(extractClerkErrorMessage(err, 'Could not sign out. Please reload and try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignInPostFactor = async (attempt: SignInFutureResource) => {
    if (attempt.existingSession?.sessionId) {
      enterSessionBlocked();
      return;
    }
    if (attempt.status === 'complete') {
      await finalizeAttempt(attempt);
      return;
    }
    if (attempt.status === 'needs_new_password') {
      switchToStep('reset_password', 'Choose a new password to finish signing in.');
      return;
    }
    if (attempt.status === 'needs_protect_check') {
      showError('Please complete the security verification or reload the page and try again.');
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
    if (attempt.status === 'needs_identifier') {
      showError('Please enter your email address or username to continue.');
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
        if (isAlreadySignedInError(createError) || getExistingClerkSession(clerk)) {
          enterSessionBlocked();
          return;
        }
        if (getClerkErrorCode(createError) === 'form_identifier_exists') {
          setIdentifier(trimmedEmail);
          setOfferSwitchToSignIn(true);
          showError('An account with this email already exists. Sign in instead.');
          return;
        }
        throw createError;
      }

      const live = readLiveSignUp(clerk);
      if (!live) {
        if (getExistingClerkSession(clerk)) {
          enterSessionBlocked();
          return;
        }
        throw new Error('Could not initialize verification. Please try again.');
      }
      if (live.existingSession?.sessionId) {
        enterSessionBlocked();
        return;
      }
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
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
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
        showError(`Additional verification is still required (${formatClerkFieldLabel(after.status)}).`);
        return;
      }
      setMissingFields(remaining);
      const needsLegal = remaining.includes('legal_accepted');
      const needsUsername = remaining.includes('username');
      const needsPassword = remaining.includes('password');
      switchToStep(
        'signup_credentials',
        needsUsername && needsPassword
          ? `Email verified! Now choose your username, password${needsLegal ? ', and confirm privacy terms' : ''}.`
          : needsPassword
            ? 'Email verified! Now set your password.'
            : 'Email verified! Complete the remaining details below.',
      );
    } catch (err) {
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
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

    const requiredNow = Array.from(new Set([...missingFields, ...(live.missingFields ?? [])]));
    if (requiredNow.some((field) => !missingFields.includes(field))) {
      setMissingFields(requiredNow);
    }
    const params: {
      username?: string;
      password?: string;
      firstName?: string;
      lastName?: string;
      legalAccepted?: boolean;
    } = {};
    if (requiredNow.includes('first_name')) {
      const trimmedFirst = firstName.trim();
      if (!trimmedFirst) {
        showError('Please enter your first name.');
        return;
      }
      params.firstName = trimmedFirst;
    }
    if (requiredNow.includes('last_name')) {
      const trimmedLast = lastName.trim();
      if (!trimmedLast) {
        showError('Please enter your last name.');
        return;
      }
      params.lastName = trimmedLast;
    }
    if (requiredNow.includes('username')) {
      const trimmedUser = username.trim();
      if (!isValidRoadcodeUsername(trimmedUser)) {
        showError('Username must be 3–20 characters (letters, numbers, and underscores only).');
        return;
      }
      params.username = trimmedUser;
    }
    if (requiredNow.includes('password')) {
      if (firstUnmetPasswordCheck) {
        showError(`Password requirement not met: ${firstUnmetPasswordCheck.label}.`);
        return;
      }
      if (password !== confirmPassword) {
        showError('Passwords do not match.');
        return;
      }
      params.password = password;
    }
    if (requiredNow.includes('legal_accepted')) {
      if (!legalAccepted) {
        showError('Please accept the Privacy Notice to finish creating your account.');
        return;
      }
      params.legalAccepted = true;
    }
    if (requiredNow.includes('protect_check') && Object.keys(params).length === 0) {
      showError('Please complete the security verification or reload the page and try again.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await live.update(params);
      if (updateError) {
        if (isAlreadySignedInError(updateError)) {
          enterSessionBlocked();
          return;
        }
        throw updateError;
      }

      const after = readLiveSignUp(clerk);
      if (!after) {
        if (getExistingClerkSession(clerk)) {
          enterSessionBlocked();
          return;
        }
        throw new Error('Could not complete sign-up. Please try again.');
      }
      if (after.existingSession?.sessionId) {
        enterSessionBlocked();
        return;
      }
      if (after.status === 'complete') {
        await finalizeAttempt(after);
        return;
      }
      if (after.unverifiedFields.includes('email_address')) {
        switchToStep('signup_otp', 'Please verify your email address with the OTP code first.');
        return;
      }
      const remaining = after.missingFields ?? [];
      setMissingFields(remaining);
      showError(
        remaining.length > 0
          ? `Please complete these required fields: ${remaining.map(formatClerkFieldLabel).join(', ')}.`
          : `Verification is still pending (${formatClerkFieldLabel(after.status)}).`,
      );
    } catch (err) {
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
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
        if (isAlreadySignedInError(signInError) || getExistingClerkSession(clerk)) {
          enterSessionBlocked();
          return;
        }
        throw signInError;
      }
      const after = readLiveSignIn(clerk);
      if (!after) {
        if (getExistingClerkSession(clerk)) {
          enterSessionBlocked();
          return;
        }
        throw new Error('Could not complete sign-in. Please try again.');
      }
      await handleSignInPostFactor(after);
    } catch (err) {
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
      if (getClerkErrorCode(err) === 'strategy_for_user_invalid') {
        setOfferPasswordAlternatives(true);
        showError(
          'Password sign-in is not set up for this account yet. Sign in with Google, GitHub, or Email code (OTP), then add a password in Settings (or use Forgot password?).',
        );
        return;
      }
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
        if (isAlreadySignedInError(sendError) || getExistingClerkSession(clerk)) {
          enterSessionBlocked();
          return;
        }
        throw sendError;
      }
      setEmail(trimmedEmail);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      switchToStep('signin_otp_verify', `We sent a 6-digit sign-in code to ${trimmedEmail}.`);
    } catch (err) {
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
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
      if (!after) {
        if (getExistingClerkSession(clerk)) {
          enterSessionBlocked();
          return;
        }
        throw new Error('Could not complete verification. Please try again.');
      }
      await handleSignInPostFactor(after);
    } catch (err) {
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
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
      if (!after) {
        if (getExistingClerkSession(clerk)) {
          enterSessionBlocked();
          return;
        }
        throw new Error('Could not complete verification. Please try again.');
      }
      if (after.existingSession?.sessionId) {
        enterSessionBlocked();
        return;
      }
      if (after.status === 'complete') {
        await finalizeAttempt(after);
        return;
      }
      showError(`Additional verification is still required (${formatClerkFieldLabel(after.status)}).`);
    } catch (err) {
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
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
      if (createError) {
        if (isAlreadySignedInError(createError) || getExistingClerkSession(clerk)) {
          enterSessionBlocked();
          return;
        }
        throw createError;
      }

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
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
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
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
      showError(extractClerkErrorMessage(err, 'Invalid or expired reset code.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (firstUnmetPasswordCheck) {
      showError(`Password requirement not met: ${firstUnmetPasswordCheck.label}.`);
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
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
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
      if (isAlreadySignedInError(err)) {
        enterSessionBlocked();
        return;
      }
      showError(extractClerkErrorMessage(err, 'Could not resend verification code.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (isSessionBlocked) {
    return (
      <div className="space-y-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-success-text)]" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-semibold text-[var(--rc-text)]">You&apos;re already signed in</p>
            <p className="mt-0.5 text-xs text-[var(--rc-text-secondary)]">
              {activeAccountLabel ? (
                <>
                  Active verification session for{' '}
                  <strong className="text-[var(--rc-text)]">{activeAccountLabel}</strong>. Continue
                  to RoadCode or sign out to use a different account.
                </>
              ) : (
                'Continue setting up your RoadCode account, or sign out to use a different account.'
              )}
            </p>
          </div>
        </div>
        {sessionError && (
          <p role="alert" className="text-xs font-medium text-[var(--rc-danger-text)]">
            {sessionError}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            className="flex-1"
            loading={submitting}
            onClick={() => void handleAlreadySignedInContinue()}
          >
            Continue to RoadCode
          </Button>
          <Button
            type="button"
            variant="outline"
            loading={submitting}
            onClick={() => void handleAlreadySignedInSignOut()}
          >
            Sign out &amp; switch
          </Button>
        </div>
      </div>
    );
  }

  const isSignInTab = step === 'signin_password' || step === 'signin_otp_email';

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
          {offerSwitchToSignIn && (
            <div className="flex flex-wrap items-center gap-3">
              {onModeChange && (
                <button
                  type="button"
                  onClick={() => onModeChange('signin', email.trim())}
                  className="text-xs font-semibold underline hover:opacity-80"
                >
                  Switch to sign in
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/login', { state: { email: email.trim(), openReset: true } })}
                className="text-xs font-medium underline opacity-90 hover:opacity-100"
              >
                Forgot password?
              </button>
            </div>
          )}
          {offerPasswordAlternatives && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (!email && isValidEmailAddress(identifier)) setEmail(identifier.trim());
                  switchToStep('signin_otp_email');
                }}
                className="text-xs font-semibold underline hover:opacity-80"
              >
                Use email code (OTP)
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!email && isValidEmailAddress(identifier)) setEmail(identifier.trim());
                  switchToStep('reset_email');
                }}
                className="text-xs font-medium underline opacity-90 hover:opacity-100"
              >
                Forgot password?
              </button>
            </div>
          )}
        </div>
      )}

      {!clerkReady && clerkStatus === 'error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--rc-danger-text)]"
        >
          <span>Sign-in couldn&apos;t load. Please reload the page and try again.</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md border border-[var(--rc-danger-border)] bg-[var(--rc-surface)] px-2.5 py-1 font-semibold text-[var(--rc-text)] hover:bg-[var(--rc-wash)]"
          >
            Reload page
          </button>
        </div>
      )}

      {!clerkReady && clerkStatus !== 'error' && (
        <p role="status" className="text-xs text-[var(--rc-text-secondary)]">
          Connecting to sign-in…
        </p>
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
                if (error) clearFeedback();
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
            disabled={!clerkReady || finalizing}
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
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Enter 6-digit code"
              maxLength={8}
              className="h-11 text-center font-mono text-base tracking-[0.25em]"
              value={otpCode}
              onChange={(e) => {
                if (error) clearFeedback();
                setOtpCode(e.target.value.replace(/[^\d\s]/g, ''));
                updateLook(e.target.value, 6, 0);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
          </div>
          <Button type="submit" loading={submitting} disabled={!clerkReady || finalizing} className="h-11 w-full font-semibold">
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
          {missingFields.includes('first_name') && (
            <div>
              <Label htmlFor="clerk-signup-first-name">First name</Label>
              <Input
                id="clerk-signup-first-name"
                autoComplete="given-name"
                placeholder="First name"
                className="h-11"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                onFocus={() => setActiveField('text')}
                onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
                required
              />
            </div>
          )}
          {missingFields.includes('last_name') && (
            <div>
              <Label htmlFor="clerk-signup-last-name">Last name</Label>
              <Input
                id="clerk-signup-last-name"
                autoComplete="family-name"
                placeholder="Last name"
                className="h-11"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                onFocus={() => setActiveField('text')}
                onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
                required
              />
            </div>
          )}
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
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {passwordChecks.map((check) => (
                    <div
                      key={check.label}
                      className={`flex items-center gap-1.5 text-[11px] ${
                        check.ok
                          ? 'font-medium text-[var(--rc-success-text)]'
                          : 'text-[var(--rc-text-secondary)]'
                      }`}
                    >
                      <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{check.label}</span>
                    </div>
                  ))}
                </div>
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
                  onChange={(e) => {
                    if (error) clearFeedback();
                    setConfirmPassword(e.target.value);
                  }}
                  onFocus={() => setActiveField('confirm')}
                  onBlur={() => setActiveField((c) => (c === 'confirm' ? null : c))}
                  required
                />
                {confirmPassword.length > 0 && (
                  <p
                    className={`mt-1 text-[11px] font-medium ${
                      password === confirmPassword
                        ? 'text-[var(--rc-success-text)]'
                        : 'text-[var(--rc-danger-text)]'
                    }`}
                  >
                    {password === confirmPassword ? 'Passwords match' : 'Passwords do not match'}
                  </p>
                )}
              </div>
            </>
          )}
          {missingFields.includes('legal_accepted') && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3 text-xs text-[var(--rc-text-secondary)]">
              <input
                type="checkbox"
                checked={legalAccepted}
                onChange={(e) => setLegalAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)] focus:ring-[var(--rc-primary)]"
              />
              <span>
                I agree to RoadCode&apos;s{' '}
                <Link
                  to="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[var(--rc-primary)] underline"
                >
                  Privacy Notice
                </Link>{' '}
                and consent to creating my account.
              </span>
            </label>
          )}
          <Button type="submit" loading={submitting} disabled={!clerkReady || finalizing} className="h-11 w-full font-semibold">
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
                if (error) clearFeedback();
                setIdentifier(e.target.value);
                updateLook(e.target.value, 28, -0.15);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
            <p className="mt-1 text-[11px] text-[var(--rc-text-secondary)]">
              Use your email address or sign-in username (changing your RoadCode handle does not rename your sign-in username).
            </p>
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
          <Button type="submit" loading={submitting} disabled={!clerkReady || finalizing} className="h-11 w-full font-semibold">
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
          <Button type="submit" loading={submitting} disabled={!clerkReady || finalizing} className="h-11 w-full font-semibold">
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
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Enter 6-digit code"
              maxLength={8}
              className="h-11 text-center font-mono text-base tracking-[0.25em]"
              value={otpCode}
              onChange={(e) => {
                if (error) clearFeedback();
                setOtpCode(e.target.value.replace(/[^\d\s]/g, ''));
                updateLook(e.target.value, 6, 0);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
          </div>
          <Button type="submit" loading={submitting} disabled={!clerkReady || finalizing} className="h-11 w-full font-semibold">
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
          <Button type="submit" loading={submitting} disabled={!clerkReady || finalizing} className="h-11 w-full font-semibold">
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
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Enter 6-digit code"
              maxLength={8}
              className="h-11 text-center font-mono text-base tracking-[0.25em]"
              value={otpCode}
              onChange={(e) => {
                if (error) clearFeedback();
                setOtpCode(e.target.value.replace(/[^\d\s]/g, ''));
                updateLook(e.target.value, 6, 0);
              }}
              onFocus={() => setActiveField('text')}
              onBlur={() => setActiveField((c) => (c === 'text' ? null : c))}
              required
            />
          </div>
          <Button type="submit" loading={submitting} disabled={!clerkReady || finalizing} className="h-11 w-full font-semibold">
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
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {passwordChecks.map((check) => (
                <div
                  key={check.label}
                  className={`flex items-center gap-1.5 text-[11px] ${
                    check.ok
                      ? 'font-medium text-[var(--rc-success-text)]'
                      : 'text-[var(--rc-text-secondary)]'
                  }`}
                >
                  <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{check.label}</span>
                </div>
              ))}
            </div>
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
              onChange={(e) => {
                if (error) clearFeedback();
                setConfirmPassword(e.target.value);
              }}
              onFocus={() => setActiveField('confirm')}
              onBlur={() => setActiveField((c) => (c === 'confirm' ? null : c))}
              required
            />
            {confirmPassword.length > 0 && (
              <p
                className={`mt-1 text-[11px] font-medium ${
                  password === confirmPassword
                    ? 'text-[var(--rc-success-text)]'
                    : 'text-[var(--rc-danger-text)]'
                }`}
              >
                {password === confirmPassword ? 'Passwords match' : 'Passwords do not match'}
              </p>
            )}
          </div>
          <Button type="submit" loading={submitting} disabled={!clerkReady || finalizing} className="h-11 w-full font-semibold">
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
