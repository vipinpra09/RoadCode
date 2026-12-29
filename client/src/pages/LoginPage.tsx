import { zodResolver } from '@hookform/resolvers/zod';
import {
  loginSchema,
  recoverAccountSchema,
  type AuthUser,
  type LoginInput,
  type RecoverAccountInput,
} from '@roadcode/shared';
import { Check, Copy, KeyRound, Lock, UserCheck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/auth/AuthLayout';
import { ClerkEntryPage } from '../components/auth/ClerkEntryPage';
import { OAuthButtons } from '../components/auth/OAuthButtons';
import type { PandaState } from '../components/auth/PandaMascot';
import { PasswordInput } from '../components/auth/PasswordInput';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { Dialog } from '../components/ui/dialog';
import { Input, Label } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useClerkConfig } from '../hooks/useClerkConfig';
import { useToast } from '../hooks/useToast';
import { apiRequest, setCsrfToken } from '../lib/api';
import { savePendingChallengeMeta } from '../lib/clerkConfig';

const authInputClass =
  'h-11';

export function LoginPage({ adminEntry = false }: { adminEntry?: boolean }) {
  const { ready, restrictedPasswordLogin } = useClerkConfig();
  if (!adminEntry && (!ready || restrictedPasswordLogin)) return <ClerkEntryPage />;
  return <PasswordLoginPage adminEntry={adminEntry} />;
}

function PasswordLoginPage({ adminEntry }: { adminEntry: boolean }) {
  const { setUser } = useAuth();
  const { enabled: clerkEnabled } = useClerkConfig();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [serverError, setServerError] = useState<string | null>(null);
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [recoverError, setRecoverError] = useState<string | null>(null);
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);
  const [recoveryNeedsSignIn, setRecoveryNeedsSignIn] = useState(false);
  const [copiedRecoveryCode, setCopiedRecoveryCode] = useState(false);

  // Interactive panda state drivers
  const [activeField, setActiveField] = useState<'username' | 'password' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showRecoverPassword, setShowRecoverPassword] = useState(false);
  const [showRecoverConfirm, setShowRecoverConfirm] = useState(false);
  const [statusOverride, setStatusOverride] = useState<'success' | 'error' | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
    };
  }, []);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  });

  const recoverForm = useForm<RecoverAccountInput>({
    resolver: zodResolver(recoverAccountSchema),
    defaultValues: {
      username: '',
      recoveryCode: '',
      newPassword: '',
      confirmNewPassword: '',
    },
  });

  const usernameVal = watch('username') || '';
  const usernameField = register('username');
  const passwordField = register('password');

  const triggerErrorState = () => {
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    setStatusOverride('error');
    errorTimerRef.current = setTimeout(() => {
      setStatusOverride((current) => (current === 'error' ? null : current));
    }, 2400);
  };

  const pandaState: PandaState = useMemo(() => {
    if (statusOverride === 'success') return 'success';
    if (statusOverride === 'error') return 'error';
    if (activeField === 'password') {
      return showPassword ? 'password-visible' : 'password';
    }
    if (activeField === 'username') return 'typing';
    return 'idle';
  }, [activeField, showPassword, statusOverride]);

  const lookProgress = Math.min(1, usernameVal.length / 20);
  const lookY = activeField === 'password' ? 0.35 : -0.15;

  const onLogin = async (values: LoginInput) => {
    setServerError(null);
    setStatusOverride(null);
    try {
      const data = await apiRequest<{
        status?: 'CLERK_VERIFICATION_REQUIRED';
        challengeExpiresAt?: string;
        maskedUsername?: string;
        alreadyLinked?: boolean;
        user?: AuthUser;
        csrfToken?: string;
      }>(adminEntry ? '/auth/admin/login' : '/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });

      if (data.status === 'CLERK_VERIFICATION_REQUIRED' && data.challengeExpiresAt && data.maskedUsername) {
        savePendingChallengeMeta({
          challengeExpiresAt: data.challengeExpiresAt,
          maskedUsername: data.maskedUsername,
          alreadyLinked: Boolean(data.alreadyLinked),
        });
        toast({
          title: 'Password verified',
          description: 'Complete identity verification with Google or GitHub to continue.',
        });
        navigate('/verify-clerk');
        return;
      }

      if (data.csrfToken) setCsrfToken(data.csrfToken);
      setStatusOverride('success');
      if (data.user) {
        toast({ variant: 'success', title: `Welcome back, ${data.user.name || data.user.username}!` });
        // Allow the celebratory panda animation to play briefly after auth succeeds
        const authedUser = data.user;
        successTimerRef.current = setTimeout(() => {
          setUser(authedUser);
          if (adminEntry) {
            navigate(authedUser.role === 'ADMIN' ? '/admin' : '/dashboard', { replace: true });
          } else {
            navigate('/dashboard');
          }
        }, 950);
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Login failed');
      triggerErrorState();
    }
  };

  const onInvalidSubmit = () => {
    triggerErrorState();
  };

  const onRecover = async (values: RecoverAccountInput) => {
    setRecoverError(null);
    try {
      const data = await apiRequest<{
        status?: 'SIGN_IN_REQUIRED';
        user?: AuthUser;
        newRecoveryCode: string;
        csrfToken?: string;
      }>('/auth/recover', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      const needsSignIn = data.status === 'SIGN_IN_REQUIRED';
      setRecoveryNeedsSignIn(needsSignIn);
      setCsrfToken(data.csrfToken ?? null);
      if (needsSignIn) {
        savePendingChallengeMeta(null);
        setUser(null);
        recoverForm.reset();
      } else if (data.user) {
        setUser(data.user);
      }
      setRecoverOpen(false);
      setNewRecoveryCode(data.newRecoveryCode);
      setCopiedRecoveryCode(false);
    } catch (err) {
      setRecoverError(err instanceof Error ? err.message : 'Recovery failed');
    }
  };

  return (
    <AuthLayout
      pandaState={pandaState}
      lookProgress={lookProgress}
      lookY={lookY}
      compactForm
      showcaseTitle="Welcome back, learner."
      showcaseSubtitle="Pick up right where you left off with your roadmaps, notes, and daily streak."
    >
      <SeoHead
        title={adminEntry ? "Password Sign In · RoadCode" : "Login · RoadCode"}
        description="Sign in to your RoadCode workspace with your username and password to track roadmaps and download study resources."
        canonicalPath={adminEntry ? "/admin" : "/login"}
        robots="noindex, follow"
      />

      <div className="mb-6">
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-3 py-1 text-xs font-medium text-[var(--rc-success-text)]">
          <UserCheck className="size-3.5" aria-hidden="true" />
          Username &amp; password only — no email required
        </div>
        <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-[var(--rc-text)] sm:text-[1.75rem]">
          {adminEntry ? "Password sign-in" : "Welcome back"}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
          {adminEntry ? "Enter your RoadCode username and password." : "Sign in with Google, GitHub, or your existing RoadCode username and password."}
        </p>
      </div>

      {clerkEnabled && !adminEntry && (
        <div className="mb-5 space-y-4">
          <OAuthButtons
            redirectUrl="/onboarding"
            onError={(message) => {
              setServerError(message);
              triggerErrorState();
            }}
          />
          <div className="relative flex items-center">
            <div className="w-full border-t border-[var(--rc-border)]" />
            <span className="shrink-0 bg-[var(--rc-surface)] px-3 text-[11px] font-medium uppercase tracking-wider text-[var(--rc-text-secondary)]">
              Or existing account
            </span>
            <div className="w-full border-t border-[var(--rc-border)]" />
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(onLogin, onInvalidSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--rc-danger-text)]"
          >
            {serverError}
          </div>
        )}

        <div>
          <Label htmlFor="login-username">Username</Label>
          <Input
            id="login-username"
            autoComplete="username"
            spellCheck={false}
            placeholder="Your username…"
            className={authInputClass}
            {...usernameField}
            onChange={(e) => {
              if (serverError) setServerError(null);
              usernameField.onChange(e);
            }}
            onFocus={() => {
              if (statusOverride === 'error') setStatusOverride(null);
              setActiveField('username');
            }}
            onBlur={(e) => {
              usernameField.onBlur(e);
              setActiveField((current) => (current === 'username' ? null : current));
            }}
          />
          {errors.username && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--rc-danger-text)]">
              {errors.username.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">Password</Label>
            <button
              type="button"
              onClick={() => {
                setRecoverError(null);
                setShowRecoverPassword(false);
                setShowRecoverConfirm(false);
                setRecoverOpen(true);
              }}
              className="mb-1.5 rounded text-xs font-medium text-[var(--rc-primary)] hover:text-[var(--rc-primary-hover)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--rc-surface)]"
            >
              Use recovery code
            </button>
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            placeholder="Your password"
            visible={showPassword}
            onVisibilityChange={(nextVisible) => {
              if (statusOverride === 'error') setStatusOverride(null);
              setShowPassword(nextVisible);
            }}
            {...passwordField}
            onChange={(e) => {
              if (serverError) setServerError(null);
              passwordField.onChange(e);
            }}
            onFocus={() => {
              if (statusOverride === 'error') setStatusOverride(null);
              setActiveField('password');
            }}
            onBlur={(e) => {
              passwordField.onBlur(e);
              setActiveField((current) => (current === 'password' ? null : current));
            }}
          />
          {errors.password && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--rc-danger-text)]">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          disabled={statusOverride === 'success'}
          loading={isSubmitting}
          className="h-11 w-full font-semibold"
        >
          <Lock className="size-4" aria-hidden="true" />
          {statusOverride === 'success' ? 'Signing you in…' : 'Sign In'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-[var(--rc-text-secondary)]">
        {adminEntry ? '' : 'New to RoadCode? '}
        <Link
          to={adminEntry ? '/login' : '/register'}
          className="font-semibold text-[var(--rc-primary)] hover:text-[var(--rc-primary-hover)] hover:underline"
        >
          {adminEntry ? "Sign in with Google or GitHub" : "Create an account"}
        </Link>
        {' · '}
        <Link
          to="/privacy"
          className="font-semibold text-[var(--rc-text)] hover:underline"
        >
          Privacy Notice
        </Link>
      </p>

      <Dialog
        open={recoverOpen}
        onClose={() => {
          setRecoverError(null);
          setRecoverOpen(false);
        }}
        title="Recover Account with Recovery Code"
        description="Because RoadCode collects no email or phone number, a valid one-time recovery code is required to reset your password."
      >
        <form onSubmit={recoverForm.handleSubmit(onRecover)} className="space-y-4">
          {recoverError && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-3 py-2 text-sm text-[var(--rc-danger-text)]"
            >
              {recoverError}
            </div>
          )}
          <div>
            <Label htmlFor="rec-username">Username</Label>
            <Input id="rec-username" {...recoverForm.register('username')} />
            {recoverForm.formState.errors.username && (
              <p className="mt-1 text-xs text-[var(--rc-danger-text)]">
                {recoverForm.formState.errors.username.message}
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="rec-code">Recovery Code</Label>
            <Input
              id="rec-code"
              placeholder="ROADCODE-XXXX-XXXX-XXXX-XXXX"
              {...recoverForm.register('recoveryCode')}
            />
          </div>
          <div>
            <Label htmlFor="rec-pass">New Password</Label>
            <PasswordInput
              id="rec-pass"
              autoComplete="new-password"
              visible={showRecoverPassword}
              onVisibilityChange={setShowRecoverPassword}
              {...recoverForm.register('newPassword')}
            />
            {recoverForm.formState.errors.newPassword && (
              <p className="mt-1 text-xs text-[var(--rc-danger-text)]">
                {recoverForm.formState.errors.newPassword.message}
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="rec-confirm">Confirm New Password</Label>
            <PasswordInput
              id="rec-confirm"
              autoComplete="new-password"
              visible={showRecoverConfirm}
              onVisibilityChange={setShowRecoverConfirm}
              {...recoverForm.register('confirmNewPassword')}
            />
            {recoverForm.formState.errors.confirmNewPassword && (
              <p className="mt-1 text-xs text-[var(--rc-danger-text)]">
                {recoverForm.formState.errors.confirmNewPassword.message}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRecoverError(null);
                setRecoverOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="gradient"
              loading={recoverForm.formState.isSubmitting}
            >
              <KeyRound className="h-4 w-4" />
              Reset Password
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(newRecoveryCode)}
        onClose={() => {
          setNewRecoveryCode(null);
          if (!recoveryNeedsSignIn) navigate('/dashboard');
        }}
        title="Save Your New Recovery Code"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--rc-text-secondary)]">
            Your password has been reset. Save this one-time recovery code in a secure place — it
            won&apos;t be shown again.
          </p>
          <div className="flex items-center justify-between rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-4 py-3 font-mono text-base font-bold tracking-wider text-[var(--rc-text)]">
            <span>{newRecoveryCode}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                if (!newRecoveryCode) return;
                await navigator.clipboard.writeText(newRecoveryCode);
                setCopiedRecoveryCode(true);
                toast({ variant: 'success', title: 'Recovery code copied' });
              }}
            >
              {copiedRecoveryCode ? (
                <Check className="h-4 w-4 text-[var(--rc-success-text)]" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copiedRecoveryCode ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="gradient"
              onClick={() => {
                setNewRecoveryCode(null);
                if (!recoveryNeedsSignIn) navigate('/dashboard');
              }}
            >
              {recoveryNeedsSignIn ? 'Return to Sign In' : 'Continue to Dashboard'}
            </Button>
          </div>
        </div>
      </Dialog>
    </AuthLayout>
  );
}
