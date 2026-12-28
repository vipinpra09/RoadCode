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
import { PasswordInput } from '../components/auth/PasswordInput';
import { markOnboardingPending } from '../components/onboarding/OnboardingGuideModal';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { Input, Label } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useClerkConfig } from '../hooks/useClerkConfig';
import { useToast } from '../hooks/useToast';
import { apiRequest, setCsrfToken } from '../lib/api';
import { hasActivePendingChallenge } from '../lib/clerkConfig';

type Mode = 'checking' | 'check_failed' | 'clerk_complete' | 'choose' | 'new' | 'link';

function OnboardingInner() {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const { restrictedPasswordLogin } = useClerkConfig();
  const { signUp } = useSignUp();
  const { user: clerkUser } = useUser();
  const clerk = useClerk();
  const { signOut } = clerk;
  const { setUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<Mode>('checking');
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [clerkUsername, setClerkUsername] = useState('');
  const [clerkPassword, setClerkPassword] = useState('');
  const [clerkCompleting, setClerkCompleting] = useState(false);
  const [showParentalConsent, setShowParentalConsent] = useState(false);
  const [parentalToken, setParentalToken] = useState('');
  const checkedRef = useRef(false);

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
      const token = await getToken();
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
      setMode(restrictedPasswordLogin ? 'new' : 'choose');
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Could not verify your Clerk session.',
      );
      setMode('check_failed');
    }
  }, [clerkUser?.fullName, getToken, navigate, onboardingForm, restrictedPasswordLogin, setUser, toast]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      if (signUp?.status === 'missing_requirements') {
        setMode('clerk_complete');
        return;
      }
      if (signUp?.status === 'complete') {
        void signUp.finalize().catch(() => {
          navigate('/login', { replace: true });
        });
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
  }, [isLoaded, isSignedIn, signUp, signUp?.status, navigate, checkSession, restrictedPasswordLogin]);

  const missingFields = signUp?.missingFields ?? [];
  const clerkCredentialsRequired = restrictedPasswordLogin &&
    (missingFields.includes('username') || missingFields.includes('password'));

  const handleCompleteClerkSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signUp) return;
    setServerError(null);
    setClerkCompleting(true);
    try {
      const params: Record<string, string> = {};
      if (missingFields.includes('username')) {
        params.username = clerkUsername.trim();
      }
      if (missingFields.includes('password')) {
        params.password = clerkPassword;
      }
      if (Object.keys(params).length > 0) {
        const updateRes = await signUp.update(params);
        if (updateRes.error) {
          setServerError(updateRes.error.message || 'Could not complete sign-up.');
          setClerkCompleting(false);
          return;
        }
      }
      // Read the live status off clerk.client.signUp (not the pre-await closure snapshot).
      const liveSignUp = clerk.client?.signUp;
      const liveStatus = liveSignUp?.status ?? signUp.status;
      if (liveStatus === 'complete') {
        const finRes = await signUp.finalize();
        if (finRes.error) {
          setServerError(finRes.error.message || 'Could not activate your session.');
          setClerkCompleting(false);
          return;
        }
        if (!restrictedPasswordLogin && hasActivePendingChallenge()) {
          navigate('/verify-clerk', { replace: true });
          return;
        }
        checkedRef.current = false;
        setMode('checking');
      } else {
        const stillMissing = liveSignUp?.missingFields ?? signUp.missingFields;
        const unverified = liveSignUp?.unverifiedFields ?? signUp.unverifiedFields;
        setServerError(
          stillMissing.length > 0
            ? `Additional details required: ${stillMissing.join(', ')}.`
            : unverified.length > 0
              ? `Verification required for: ${unverified.join(', ')}.`
              : `Additional verification is still required (${liveStatus}).`,
        );
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not complete Clerk verification.');
    } finally {
      setClerkCompleting(false);
    }
  };

  const onNewAccountSubmit = async (values: ClerkOnboardingInput) => {
    setServerError(null);
    try {
      const token = await getToken();
      if (!token) {
        setServerError('Your Clerk session expired. Please sign in again.');
        return;
      }
      const trimmedToken = parentalToken.trim();
      if (showParentalConsent && trimmedToken.length < 10) {
        setServerError('Please enter a valid guardian consent token, or close the under-18 section.');
        return;
      }
      const payload: ClerkOnboardingInput = {
        ...values,
        ...(showParentalConsent
          ? { isAdultConfirmed: false, parentalConsentToken: trimmedToken }
          : { isAdultConfirmed: undefined, parentalConsentToken: undefined }),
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
        setServerError('Your Clerk session expired. Please sign in again.');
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
    await signOut().catch(() => undefined);
    navigate('/login', { replace: true });
  };

  const consentAccepted = onboardingForm.watch('consentAccepted');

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

      {mode === 'checking' ? (
        <div className="flex flex-col items-center justify-center space-y-3 py-10 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--rc-primary)] border-t-transparent" />
          <p className="text-sm text-[var(--rc-text-secondary)]">Checking your RoadCode account…</p>
        </div>
      ) : (
        <div className="space-y-5">
          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--rc-danger-text)]"
            >
              {serverError}
            </div>
          )}

          {mode === 'check_failed' && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void checkSession()}>Retry account check</Button>
              <Button type="button" variant="outline" onClick={() => void handleCancel()}>
                Return to Sign In
              </Button>
            </div>
          )}

          {mode === 'clerk_complete' && clerkCredentialsRequired && (
            <p role="alert" className="text-sm text-[var(--rc-text-secondary)]">
              Google or GitHub sign-up is temporarily unavailable. Please try again later.
            </p>
          )}

          {mode === 'clerk_complete' && !clerkCredentialsRequired && (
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
                  Our identity provider needs a couple of extra details before finishing your OAuth sign-up.
                </p>
              </div>
              <form onSubmit={handleCompleteClerkSignUp} className="space-y-4">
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
                  </div>
                )}
                <Button
                  type="submit"
                  loading={clerkCompleting}
                  className="h-11 w-full font-semibold"
                >
                  Continue
                </Button>
              </form>
            </>
          )}

          {mode === 'choose' && (
            <>
              <div>
                <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-3 py-1 text-xs font-medium text-[var(--rc-success-text)]">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Verified with Clerk
                </div>
                <h1 className="font-display text-2xl font-bold text-[var(--rc-text)]">
                  Do you already have a RoadCode account?
                </h1>
                <p className="mt-1.5 text-sm text-[var(--rc-text-secondary)]">
                  We never auto-create duplicate accounts. Link your existing RoadCode profile to keep all your progress, or create a brand-new account.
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
                  Confirm your current username and password to securely connect it to your verified OAuth login.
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
                    Privacy Notice (DPDP Act 2023)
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

                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)]"
                      {...onboardingForm.register('aiConsent')}
                    />
                    <span>
                      <strong className="text-[var(--rc-text)]">Optional:</strong> Allow AI prompts to be processed by Google Gemini (Indian PII masked).
                    </span>
                  </label>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowParentalConsent((prev) => {
                          if (prev) setParentalToken('');
                          return !prev;
                        });
                        setServerError(null);
                      }}
                      className="text-[11px] font-medium text-[var(--rc-primary)] hover:underline"
                    >
                      {showParentalConsent
                        ? 'Hide guardian consent token'
                        : 'Under 18? Provide a guardian consent token (DPDP Section 9)'}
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
                  disabled={!consentAccepted}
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
            OAuth onboarding is not enabled
          </h1>
          <Link
            to="/register"
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[var(--rc-button)] px-4 text-sm font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
          >
            Create a legacy account
          </Link>
        </div>
      </AuthLayout>
    );
  }
  return <OnboardingInner />;
}
