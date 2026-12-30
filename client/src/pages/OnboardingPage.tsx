import { useAuth as useClerkAuth, useClerk, useSignUp, useUser } from '@clerk/react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  clerkLinkExistingSchema,
  clerkOnboardingSchema,
  type AuthUser,
  type ClerkLinkExistingInput,
  type ClerkOnboardingInput,
} from '@roadcode/shared';
import { Link2, ShieldCheck, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { AuthLayout } from '../components/auth/AuthLayout';
import {
  extractClerkErrorMessage,
  formatClerkFieldLabel,
  getExistingClerkSession,
  getPasswordChecks,
  getSuggestedRoadcodeUsername,
  isValidRoadcodeUsername,
  readClerkPasswordPolicy,
  readLiveSignUp,
} from '../components/auth/clerkAuthHelpers';
import { PasswordInput } from '../components/auth/PasswordInput';
import { useClerkAuthReady } from '../components/auth/useClerkAuthReady';
import { markOnboardingPending } from '../components/onboarding/OnboardingGuideModal';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { Input, Label } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useClerkConfig } from '../hooks/useClerkConfig';
import { useToast } from '../hooks/useToast';
import { apiRequest, setCsrfToken } from '../lib/api';
import { hasActivePendingChallenge } from '../lib/clerkConfig';

type Mode = 'checking' | 'check_failed' | 'finalize_failed' | 'clerk_complete' | 'choose' | 'new' | 'link';

function OnboardingInner() {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const { restrictedPasswordLogin } = useClerkConfig();
  const { signUp } = useSignUp();
  const { user: clerkUser } = useUser();
  const clerk = useClerk();
  const { clerkReady, clerkStatus } = useClerkAuthReady(clerk, isLoaded);
  const { setUser, clearClerkSession } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<Mode>('checking');
  const [serverError, setServerError] = useState<string | null>(null);
  const [clerkNotice, setClerkNotice] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [clerkFirstName, setClerkFirstName] = useState('');
  const [clerkLastName, setClerkLastName] = useState('');
  const [clerkUsername, setClerkUsername] = useState('');
  const [clerkPassword, setClerkPassword] = useState('');
  const [clerkLegalAccepted, setClerkLegalAccepted] = useState(false);
  const [clerkOtpCode, setClerkOtpCode] = useState('');
  const [clerkOtpSent, setClerkOtpSent] = useState(false);
  const [clerkCompleting, setClerkCompleting] = useState(false);
  const [showParentalConsent, setShowParentalConsent] = useState(false);
  const [parentalToken, setParentalToken] = useState('');
  const checkedRef = useRef(false);
  const autoFinalizeAttemptedRef = useRef(false);
  const attemptedSetActiveRef = useRef(false);

  const onboardingForm = useForm<
    z.input<typeof clerkOnboardingSchema>,
    unknown,
    ClerkOnboardingInput
  >({
    resolver: zodResolver(clerkOnboardingSchema),
    defaultValues: {
      name: '',
      course: '',
      department: '',
      username: '',
      consentAccepted: false,
      aiConsent: false,
      isAdultConfirmed: false,
    },
  });

  const linkForm = useForm<ClerkLinkExistingInput>({
    resolver: zodResolver(clerkLinkExistingSchema),
    defaultValues: { username: '', password: '' },
  });

  const checkSession = useCallback(async () => {
    setMode('checking');
    setServerError(null);
    try {
      let token = await getToken();
      if (!token) {
        const existingSession = getExistingClerkSession(clerk);
        if (existingSession?.getToken) {
          token = await existingSession.getToken().catch(() => null);
        }
      }
      if (!token) {
        navigate('/login', { replace: true });
        return;
      }
      const res = await apiRequest<{
        status: 'AUTHENTICATED' | 'ONBOARDING_REQUIRED';
        user?: AuthUser;
        csrfToken?: string;
      }>('/auth/clerk/session', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 'AUTHENTICATED' && res.user) {
        if (res.csrfToken) setCsrfToken(res.csrfToken);
        setUser(res.user);
        toast({
          variant: 'success',
          title: `Welcome back, ${res.user.name || res.user.username}!`,
        });
        navigate('/dashboard', { replace: true });
        return;
      }

      if (!restrictedPasswordLogin && clerkUser?.fullName) {
        onboardingForm.setValue('name', clerkUser.fullName.slice(0, 80));
      }
      const suggestedUsername = getSuggestedRoadcodeUsername(clerkUser?.username);
      if (suggestedUsername && !onboardingForm.getValues('username')) {
        onboardingForm.setValue('username', suggestedUsername);
      }
      setMode(restrictedPasswordLogin ? 'new' : 'choose');
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Could not verify your sign-in session.',
      );
      setMode('check_failed');
    }
  }, [clerk, clerkUser?.fullName, clerkUser?.username, getToken, navigate, onboardingForm, restrictedPasswordLogin, setUser, toast]);

  const handleFinalizeSignUp = useCallback(async () => {
    const live = readLiveSignUp(clerk) ?? signUp;
    if (!live) {
      autoFinalizeAttemptedRef.current = false;
      navigate('/login', { replace: true });
      return;
    }
    setMode('checking');
    setServerError(null);
    autoFinalizeAttemptedRef.current = true;
    try {
      const finRes = await live.finalize();
      if (finRes?.error) {
        autoFinalizeAttemptedRef.current = false;
        setServerError(
          extractClerkErrorMessage(finRes.error, 'Could not activate your session. Please try again.'),
        );
        setMode('finalize_failed');
      }
    } catch (err) {
      autoFinalizeAttemptedRef.current = false;
      setServerError(
        extractClerkErrorMessage(err, 'Could not activate your session. Please try again.'),
      );
      setMode('finalize_failed');
    }
  }, [clerk, navigate, signUp]);

  useEffect(() => {
    if (!clerkReady) return;
    if (!isSignedIn) {
      const existingSession = getExistingClerkSession(clerk);
      if (existingSession?.id && typeof clerk.setActive === 'function' && !attemptedSetActiveRef.current) {
        attemptedSetActiveRef.current = true;
        void clerk.setActive({ session: existingSession.id }).catch(() => {
          navigate('/login', { replace: true });
        });
        return;
      }
      if (signUp?.status === 'missing_requirements') {
        setMode('clerk_complete');
        return;
      }
      if (signUp?.status === 'complete') {
        if (mode === 'checking' && !autoFinalizeAttemptedRef.current) {
          void handleFinalizeSignUp();
        }
        return;
      }
      navigate('/login', { replace: true });
      return;
    }
    if (!restrictedPasswordLogin && hasActivePendingChallenge()) {
      navigate('/verify-clerk', { replace: true });
      return;
    }
    if (!checkedRef.current) {
      checkedRef.current = true;
      void checkSession();
    }
  }, [clerk, clerkReady, handleFinalizeSignUp, isSignedIn, mode, signUp, signUp?.status, navigate, checkSession, restrictedPasswordLogin]);

  useEffect(() => {
    if (mode !== 'new') return;
    const activeUser = clerkUser ?? clerk.user;
    if (!restrictedPasswordLogin && activeUser?.fullName && !onboardingForm.getValues('name')) {
      onboardingForm.setValue('name', activeUser.fullName.slice(0, 80));
    }
    const suggestedUsername = getSuggestedRoadcodeUsername(activeUser?.username);
    if (suggestedUsername && !onboardingForm.getValues('username')) {
      onboardingForm.setValue('username', suggestedUsername);
    }
  }, [clerk.user, clerkUser, mode, onboardingForm, restrictedPasswordLogin]);

  const liveSignUpForFields = clerkReady ? readLiveSignUp(clerk) : null;
  const missingFields = Array.from(
    new Set([...(signUp?.missingFields ?? []), ...(liveSignUpForFields?.missingFields ?? [])]),
  );
  const unverifiedFields = Array.from(
    new Set([...(signUp?.unverifiedFields ?? []), ...(liveSignUpForFields?.unverifiedFields ?? [])]),
  );
  const passwordPolicy = readClerkPasswordPolicy(clerkReady ? clerk : null);
  const passwordChecks = getPasswordChecks(clerkPassword, passwordPolicy);
  const firstUnmetPasswordCheck = passwordChecks.find((check) => !check.ok) ?? null;
  const needsEmailOtp =
    unverifiedFields.includes('email_address') && !missingFields.includes('email_address');

  const handleSendClerkEmailCode = async () => {
    const live = readLiveSignUp(clerk) ?? signUp;
    if (!live) return;
    setServerError(null);
    setClerkNotice(null);
    setClerkCompleting(true);
    try {
      const { error } = await live.verifications.sendEmailCode();
      if (error) {
        setServerError(extractClerkErrorMessage(error, 'Could not send verification code.'));
        return;
      }
      setClerkOtpSent(true);
      setClerkNotice('A verification code has been sent to your email address.');
    } catch (err) {
      setServerError(extractClerkErrorMessage(err, 'Could not send verification code.'));
    } finally {
      setClerkCompleting(false);
    }
  };

  const handleCompleteClerkSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const live = readLiveSignUp(clerk) ?? signUp;
    if (!live) return;
    setServerError(null);
    setClerkNotice(null);
    setClerkCompleting(true);
    try {
      if (needsEmailOtp && clerkOtpSent) {
        const cleanCode = clerkOtpCode.replace(/\s+/g, '');
        if (cleanCode.length < 4) {
          setServerError('Enter the verification code sent to your email.');
          setClerkCompleting(false);
          return;
        }
        const verifyRes = await live.verifications.verifyEmailCode({ code: cleanCode });
        if (verifyRes.error) {
          setServerError(extractClerkErrorMessage(verifyRes.error, 'Invalid or expired verification code.'));
          setClerkCompleting(false);
          return;
        }
      } else {
        const params: {
          firstName?: string;
          lastName?: string;
          username?: string;
          password?: string;
          legalAccepted?: boolean;
        } = {};
        if (missingFields.includes('first_name')) {
          const trimmedFirst = clerkFirstName.trim();
          if (!trimmedFirst) {
            setServerError('Please enter your first name.');
            setClerkCompleting(false);
            return;
          }
          params.firstName = trimmedFirst;
        }
        if (missingFields.includes('last_name')) {
          const trimmedLast = clerkLastName.trim();
          if (!trimmedLast) {
            setServerError('Please enter your last name.');
            setClerkCompleting(false);
            return;
          }
          params.lastName = trimmedLast;
        }
        if (missingFields.includes('username')) {
          const trimmedUser = clerkUsername.trim();
          if (!isValidRoadcodeUsername(trimmedUser)) {
            setServerError('Username must be 3–20 characters (letters, numbers, and underscores only).');
            setClerkCompleting(false);
            return;
          }
          params.username = trimmedUser;
        }
        if (missingFields.includes('password')) {
          if (firstUnmetPasswordCheck) {
            setServerError(`Password requirement not met: ${firstUnmetPasswordCheck.label}.`);
            setClerkCompleting(false);
            return;
          }
          params.password = clerkPassword;
        }
        if (missingFields.includes('legal_accepted')) {
          if (!clerkLegalAccepted) {
            setServerError('Please accept the Privacy Notice to finish creating your account.');
            setClerkCompleting(false);
            return;
          }
          params.legalAccepted = true;
        }
        if (Object.keys(params).length > 0) {
          const updateRes = await live.update(params);
          if (updateRes.error) {
            setServerError(extractClerkErrorMessage(updateRes.error, 'Could not complete sign-up.'));
            setClerkCompleting(false);
            return;
          }
        }
      }
      // Read the live status off clerk.client.signUp (not the pre-await closure snapshot).
      const liveSignUp = readLiveSignUp(clerk) ?? live;
      const liveStatus = liveSignUp.status;
      if (liveStatus === 'complete') {
        // Prevent the auto-finalize effect from firing a second concurrent finalize().
        autoFinalizeAttemptedRef.current = true;
        try {
          const finRes = await liveSignUp.finalize();
          if (finRes?.error) {
            autoFinalizeAttemptedRef.current = false;
            setServerError(extractClerkErrorMessage(finRes.error, 'Could not activate your session.'));
            setClerkCompleting(false);
            return;
          }
        } catch (finErr) {
          autoFinalizeAttemptedRef.current = false;
          throw finErr;
        }
        if (!restrictedPasswordLogin && hasActivePendingChallenge()) {
          navigate('/verify-clerk', { replace: true });
          return;
        }
        checkedRef.current = false;
        setMode('checking');
      } else {
        const stillMissing = liveSignUp.missingFields ?? [];
        const stillUnverified = liveSignUp.unverifiedFields ?? [];
        if (stillMissing.length === 0 && stillUnverified.includes('email_address') && !clerkOtpSent) {
          const sendRes = await liveSignUp.verifications.sendEmailCode();
          if (sendRes.error) {
            setServerError(extractClerkErrorMessage(sendRes.error, 'Could not send email verification code.'));
          } else {
            setClerkOtpSent(true);
            setClerkNotice('A verification code has been sent to your email address.');
            setServerError(null);
          }
          return;
        }
        setServerError(
          stillMissing.length > 0
            ? `Please complete these required fields: ${stillMissing.map(formatClerkFieldLabel).join(', ')}.`
            : stillUnverified.length > 0
              ? `Verification required for: ${stillUnverified.map(formatClerkFieldLabel).join(', ')}.`
              : `Additional verification is still required (${formatClerkFieldLabel(liveStatus)}).`,
        );
      }
    } catch (err) {
      setServerError(extractClerkErrorMessage(err, 'Could not complete verification.'));
    } finally {
      setClerkCompleting(false);
    }
  };

  const onNewAccountSubmit = async (values: ClerkOnboardingInput) => {
    setServerError(null);
    try {
      const token = await getToken();
      if (!token) {
        setServerError('Your sign-in session expired. Please sign in again.');
        return;
      }
      const trimmedToken = parentalToken.trim();
      if (showParentalConsent && trimmedToken.length < 10) {
        setServerError('Please enter a valid guardian consent token, or confirm you are 18+.');
        return;
      }
      if (!showParentalConsent && !values.isAdultConfirmed) {
        setServerError('Please confirm you are 18 years or older, or provide a guardian consent token.');
        return;
      }
      const payload: ClerkOnboardingInput = {
        ...values,
        aiConsent: !showParentalConsent && values.isAdultConfirmed ? Boolean(values.aiConsent) : false,
        ...(showParentalConsent
          ? { isAdultConfirmed: false, parentalConsentToken: trimmedToken }
          : { isAdultConfirmed: true, parentalConsentToken: undefined }),
      };
      const res = await apiRequest<{
        user: AuthUser;
        created: boolean;
        csrfToken: string;
      }>('/auth/clerk/onboarding', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });

      setCsrfToken(res.csrfToken);
      if (res.created) markOnboardingPending(res.user.id);
      setUser(res.user);
      toast({
        variant: 'success',
        title: res.created ? 'Account created!' : `Welcome back, ${res.user.name || res.user.username}!`,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not complete onboarding.');
    }
  };

  const onLinkSubmit = async (values: ClerkLinkExistingInput) => {
    setServerError(null);
    try {
      const token = await getToken();
      if (!token) {
        setServerError('Your sign-in session expired. Please sign in again.');
        return;
      }
      const res = await apiRequest<{
        user: AuthUser;
        csrfToken: string;
      }>('/auth/clerk/link-existing', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(values),
      });

      setCsrfToken(res.csrfToken);
      setUser(res.user);
      toast({
        variant: 'success',
        title: 'Existing account linked!',
        description: 'All your prior roadmaps, notes, and history are preserved.',
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not link existing account.');
    }
  };

  const handleCancel = async () => {
    checkedRef.current = false;
    autoFinalizeAttemptedRef.current = false;
    attemptedSetActiveRef.current = false;
    try {
      await clearClerkSession();
    } catch {
      // AuthProvider displays the persistent retry banner when Clerk sign-out fails.
    }
    navigate('/login', { replace: true });
  };

  const consentAccepted = onboardingForm.watch('consentAccepted');
  const isAdultConfirmed = onboardingForm.watch('isAdultConfirmed');

  return (
    <AuthLayout
      pandaState={serverError ? 'error' : mode === 'checking' ? 'idle' : 'typing'}
      showcaseTitle={
        mode === 'link'
          ? 'Connect your existing account.'
          : 'Finish setting up RoadCode.'
      }
      showcaseSubtitle="No extra RoadCode password required when you sign up with Google or GitHub."
    >
      <SeoHead
        title="Onboarding · RoadCode"
        description="Complete your RoadCode account setup or link an existing account."
        canonicalPath="/onboarding"
        robots="noindex, nofollow"
      />

      {mode === 'checking' && !clerkReady && clerkStatus === 'error' ? (
        <div role="alert" className="space-y-4 py-6 text-center">
          <p className="text-sm text-[var(--rc-danger-text)]">
            Sign-in couldn&apos;t load. Please reload the page to continue setup.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" onClick={() => window.location.reload()}>
              Reload page
            </Button>
            <Button type="button" variant="outline" onClick={() => navigate('/login', { replace: true })}>
              Return to Sign In
            </Button>
          </div>
        </div>
      ) : mode === 'checking' ? (
        <div className="flex flex-col items-center justify-center space-y-3 py-10 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--rc-primary)] border-t-transparent" />
          <p className="text-sm text-[var(--rc-text-secondary)]">Checking your RoadCode account…</p>
        </div>
      ) : (
        <div className="space-y-5">
          {clerkNotice && (
            <div
              role="status"
              className="rounded-xl border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-3.5 py-2.5 text-sm text-[var(--rc-success-text)]"
            >
              {clerkNotice}
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--rc-danger-text)]"
            >
              {serverError}
            </div>
          )}

          {(mode === 'check_failed' || mode === 'finalize_failed') && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() =>
                  void (mode === 'finalize_failed' ? handleFinalizeSignUp() : checkSession())
                }
              >
                {mode === 'finalize_failed' ? 'Retry activation' : 'Retry account check'}
              </Button>
              <Button type="button" variant="outline" onClick={() => void handleCancel()}>
                Return to Sign In
              </Button>
            </div>
          )}

          {mode === 'clerk_complete' && (
            <>
              <div>
                <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-3 py-1 text-xs font-medium text-[var(--rc-success-text)]">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Finish identity setup
                </div>
                <h1 className="font-display text-2xl font-bold text-[var(--rc-text)]">
                  Complete your sign-up
                </h1>
                <p className="mt-1.5 text-sm text-[var(--rc-text-secondary)]">
                  {needsEmailOtp && clerkOtpSent
                    ? 'Enter the verification code sent to your email address.'
                    : 'Complete the remaining required details before entering RoadCode.'}
                </p>
              </div>
              <form onSubmit={handleCompleteClerkSignUp} className="space-y-4">
                {missingFields.includes('first_name') && (
                  <div>
                    <Label htmlFor="clerk-ob-first-name">First name</Label>
                    <Input
                      id="clerk-ob-first-name"
                      required
                      autoComplete="given-name"
                      className="h-11"
                      value={clerkFirstName}
                      onChange={(e) => setClerkFirstName(e.target.value)}
                    />
                  </div>
                )}
                {missingFields.includes('last_name') && (
                  <div>
                    <Label htmlFor="clerk-ob-last-name">Last name</Label>
                    <Input
                      id="clerk-ob-last-name"
                      required
                      autoComplete="family-name"
                      className="h-11"
                      value={clerkLastName}
                      onChange={(e) => setClerkLastName(e.target.value)}
                    />
                  </div>
                )}
                {missingFields.includes('username') && (
                  <div>
                    <Label htmlFor="clerk-ob-username">Username</Label>
                    <Input
                      id="clerk-ob-username"
                      required
                      spellCheck={false}
                      placeholder="e.g. alex_builds"
                      className="h-11"
                      value={clerkUsername}
                      onChange={(e) => {
                        setClerkUsername(e.target.value);
                        onboardingForm.setValue('username', e.target.value);
                      }}
                    />
                    <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
                      3–20 characters: letters, numbers, and underscores only.
                    </p>
                  </div>
                )}
                {missingFields.includes('password') && (
                  <div>
                    <Label htmlFor="clerk-ob-password">Password</Label>
                    <PasswordInput
                      id="clerk-ob-password"
                      required
                      autoComplete="new-password"
                      visible={showPassword}
                      onVisibilityChange={setShowPassword}
                      value={clerkPassword}
                      onChange={(e) => setClerkPassword(e.target.value)}
                    />
                    <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
                      {passwordChecks.map((check) => check.label).join(' · ')}
                    </p>
                  </div>
                )}
                {needsEmailOtp && missingFields.length === 0 && (
                  clerkOtpSent ? (
                    <div>
                      <Label htmlFor="clerk-ob-otp">Email verification code</Label>
                      <Input
                        id="clerk-ob-otp"
                        required
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="Enter 6-digit code"
                        maxLength={8}
                        className="h-11 text-center font-mono text-base tracking-[0.25em]"
                        value={clerkOtpCode}
                        onChange={(e) => setClerkOtpCode(e.target.value.replace(/[^\d\s]/g, ''))}
                      />
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      loading={clerkCompleting}
                      className="h-11 w-full font-semibold"
                      onClick={() => void handleSendClerkEmailCode()}
                    >
                      Send email verification code
                    </Button>
                  )
                )}
                {missingFields.includes('legal_accepted') && (
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3 text-xs text-[var(--rc-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={clerkLegalAccepted}
                      onChange={(e) => setClerkLegalAccepted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)]"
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
                {(!needsEmailOtp || missingFields.length > 0 || clerkOtpSent) && (
                  <Button
                    type="submit"
                    loading={clerkCompleting}
                    className="h-11 w-full font-semibold"
                  >
                    Continue
                  </Button>
                )}
              </form>
            </>
          )}

          {mode === 'choose' && (
            <>
              <div>
                <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-3 py-1 text-xs font-medium text-[var(--rc-success-text)]">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Verified
                </div>
                <h1 className="font-display text-2xl font-bold text-[var(--rc-text)]">
                  Do you already have a RoadCode account?
                </h1>
                <p className="mt-1.5 text-sm text-[var(--rc-text-secondary)]">
                  Link your existing RoadCode profile to keep all your progress, or create a brand-new account.
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setServerError(null);
                    setMode('link');
                  }}
                  className="flex w-full items-start gap-3.5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4 text-left transition-colors hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--rc-surface)] text-[var(--rc-primary)]">
                    <Link2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--rc-text)]">
                      Yes — link my existing account
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--rc-text-secondary)]">
                      Verify your existing RoadCode username and password once to preserve all roadmaps, notes, and history.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setServerError(null);
                    setMode('new');
                  }}
                  className="flex w-full items-start gap-3.5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4 text-left transition-colors hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--rc-surface)] text-[var(--rc-primary)]">
                    <UserPlus className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--rc-text)]">
                      No — I&apos;m new to RoadCode
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--rc-text-secondary)]">
                      Choose a username and review privacy consent. No separate password required.
                    </p>
                  </div>
                </button>
              </div>
            </>
          )}

          {mode === 'link' && (
            <>
              <div>
                <h1 className="font-display text-2xl font-bold text-[var(--rc-text)]">
                  Link existing RoadCode account
                </h1>
                <p className="mt-1.5 text-sm text-[var(--rc-text-secondary)]">
                  Confirm your current username and password to connect it to your verified sign-in.
                </p>
              </div>
              <form onSubmit={linkForm.handleSubmit(onLinkSubmit)} className="space-y-4">
                <div>
                  <Label htmlFor="link-username">Existing Username</Label>
                  <Input
                    id="link-username"
                    autoComplete="username"
                    className="h-11"
                    {...linkForm.register('username')}
                  />
                  {linkForm.formState.errors.username && (
                    <p className="mt-1 text-xs text-[var(--rc-danger-text)]">
                      {linkForm.formState.errors.username.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label htmlFor="link-password">Existing Password</Label>
                  <PasswordInput
                    id="link-password"
                    autoComplete="current-password"
                    visible={showPassword}
                    onVisibilityChange={setShowPassword}
                    {...linkForm.register('password')}
                  />
                  {linkForm.formState.errors.password && (
                    <p className="mt-1 text-xs text-[var(--rc-danger-text)]">
                      {linkForm.formState.errors.password.message}
                    </p>
                  )}
                </div>
                <Button
                  type="submit"
                  loading={linkForm.formState.isSubmitting}
                  className="h-11 w-full font-semibold"
                >
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  Link &amp; Sign In
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full text-xs"
                  onClick={() => {
                    setServerError(null);
                    setMode('choose');
                  }}
                >
                  Back to options
                </Button>
              </form>
            </>
          )}

          {mode === 'new' && (
            <>
              <div>
                <h1 className="font-display text-2xl font-bold text-[var(--rc-text)]">
                  Complete your profile
                </h1>
                <p className="mt-1.5 text-sm text-[var(--rc-text-secondary)]">
                  Pick a unique username and confirm your privacy preferences. You won&apos;t need a RoadCode password.
                </p>
              </div>
              <form
                onSubmit={onboardingForm.handleSubmit(onNewAccountSubmit)}
                className="space-y-3.5"
                noValidate
              >
                <div>
                  <Label htmlFor="ob-username">Username</Label>
                  <Input
                    id="ob-username"
                    spellCheck={false}
                    placeholder="e.g. alex_builds"
                    className="h-11"
                    {...onboardingForm.register('username')}
                  />
                  {onboardingForm.formState.errors.username && (
                    <p className="mt-1 text-xs text-[var(--rc-danger-text)]">
                      {onboardingForm.formState.errors.username.message}
                    </p>
                  )}
                </div>

                {!restrictedPasswordLogin && (
                  <>
                    <div>
                      <Label htmlFor="ob-name">Full Name</Label>
                      <Input
                        id="ob-name"
                        placeholder="e.g. Ananya Sharma"
                        className="h-11"
                        {...onboardingForm.register('name')}
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="ob-course">Course (optional)</Label>
                        <Input id="ob-course" className="h-11" {...onboardingForm.register('course')} />
                      </div>
                      <div>
                        <Label htmlFor="ob-dept">Department (optional)</Label>
                        <Input id="ob-dept" className="h-11" {...onboardingForm.register('department')} />
                      </div>
                    </div>

                  </>
                )}

                <div className="space-y-2 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 text-xs text-[var(--rc-text-secondary)]">
                  <p className="font-semibold text-[var(--rc-text)]">
                    Privacy Notice
                  </p>
                  <label className="flex cursor-pointer items-start gap-2 pt-1">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)]"
                      {...onboardingForm.register('consentAccepted')}
                    />
                    <span>
                      I consent to RoadCode processing my username and learning data.{' '}
                      <Link
                        to="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[var(--rc-primary)] underline"
                      >
                        Privacy Notice
                      </Link>
                    </span>
                  </label>

                  {!showParentalConsent && (
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)]"
                        {...onboardingForm.register('isAdultConfirmed', {
                          onChange: (event) => {
                            if (!event.target.checked) {
                              onboardingForm.setValue('aiConsent', false);
                            }
                          },
                        })}
                      />
                      <span>
                        I confirm that I am <strong className="text-[var(--rc-text)]">18 years of age or older</strong>.
                      </span>
                    </label>
                  )}

                  <label
                    className={`flex items-start gap-2 ${
                      !showParentalConsent && isAdultConfirmed
                        ? 'cursor-pointer'
                        : 'cursor-not-allowed opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={showParentalConsent || !isAdultConfirmed}
                      className="mt-0.5 h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)]"
                      {...onboardingForm.register('aiConsent')}
                    />
                    <span>
                      <strong className="text-[var(--rc-text)]">Optional:</strong> Allow AI prompts to be processed by Google Gemini and resource search queries by TinyFish Search API (personal details masked).
                      {showParentalConsent || !isAdultConfirmed ? ' Available after 18+ confirmation.' : ''}
                    </span>
                  </label>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowParentalConsent((prev) => {
                          const next = !prev;
                          if (next) {
                            onboardingForm.setValue('isAdultConfirmed', false);
                            onboardingForm.setValue('aiConsent', false);
                          } else {
                            setParentalToken('');
                          }
                          return next;
                        });
                        setServerError(null);
                      }}
                      className="text-[11px] font-medium text-[var(--rc-primary)] hover:underline"
                    >
                      {showParentalConsent
                        ? 'Hide guardian consent token'
                        : 'Under 18? Provide a guardian consent token'}
                    </button>
                    {showParentalConsent && (
                      <div className="mt-2">
                        <Label htmlFor="ob-parental">Guardian Consent Token</Label>
                        <Input
                          id="ob-parental"
                          placeholder="Paste guardian consent token"
                          className="mt-1 h-10 text-xs"
                          value={parentalToken}
                          onChange={(e) => setParentalToken(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <Button
                  type="submit"
                  loading={onboardingForm.formState.isSubmitting}
                  disabled={!consentAccepted || (!showParentalConsent && !isAdultConfirmed)}
                  className="h-11 w-full font-semibold"
                >
                  Create RoadCode Account
                </Button>
                {!restrictedPasswordLogin && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full text-xs"
                    onClick={() => {
                      setServerError(null);
                      setMode('choose');
                    }}
                  >
                    Back to options
                  </Button>
                )}
              </form>
            </>
          )}

          <div className="border-t border-[var(--rc-border)] pt-3 text-center">
            <button
              type="button"
              onClick={() => void handleCancel()}
              className="text-xs text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)] hover:underline"
            >
              Cancel and sign out
            </button>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}

export function OnboardingPage() {
  const { enabled: clerkEnabled, ready } = useClerkConfig();
  if (!ready) {
    return (
      <AuthLayout pandaState="idle" compactForm>
        <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--rc-primary)] border-t-transparent" />
          <p className="text-sm text-[var(--rc-text-secondary)]">Loading onboarding…</p>
        </div>
      </AuthLayout>
    );
  }
  if (!clerkEnabled) {
    return (
      <AuthLayout pandaState="idle" compactForm>
        <div className="space-y-4 text-center">
          <h1 className="font-display text-xl font-bold text-[var(--rc-text)]">
            Social onboarding is not enabled
          </h1>
          <Link
            to="/register"
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[var(--rc-button)] px-4 text-sm font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
          >
            Create an account
          </Link>
        </div>
      </AuthLayout>
    );
  }
  return <OnboardingInner />;
}
