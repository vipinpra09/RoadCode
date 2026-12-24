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
import type { PandaState } from '../components/auth/PandaMascot';
import { PasswordInput } from '../components/auth/PasswordInput';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { Dialog } from '../components/ui/dialog';
import { Input, Label } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { apiRequest, setCsrfToken } from '../lib/api';

const authInputClass =
  'h-11 rounded-xl border-slate-200/90 bg-white/95 shadow-sm transition-[border-color,box-shadow,background-color] duration-150 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700/80 dark:bg-[#0B0F14] dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20';

export function LoginPage() {
  const { setUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [serverError, setServerError] = useState<string | null>(null);
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [recoverError, setRecoverError] = useState<string | null>(null);
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);
  const [copiedRecoveryCode, setCopiedRecoveryCode] = useState(false);

  // Interactive panda state drivers
  const [activeField, setActiveField] = useState<'username' | 'password' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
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
      const data = await apiRequest<{ user: AuthUser; csrfToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setCsrfToken(data.csrfToken);
      setStatusOverride('success');
      toast({ variant: 'success', title: `Welcome back, ${data.user.name || data.user.username}!` });
      // Allow the celebratory panda animation to play briefly after auth succeeds
      successTimerRef.current = setTimeout(() => {
        setUser(data.user);
        navigate('/dashboard');
      }, 950);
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
        user: AuthUser;
        newRecoveryCode: string;
        csrfToken: string;
      }>('/auth/recover', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setCsrfToken(data.csrfToken);
      setUser(data.user);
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
        title="Login · RoadCode"
        description="Sign in to your RoadCode learning workspace."
        canonicalPath="/login"
        noindex
      />

      <div className="mb-6">
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <UserCheck className="size-3.5" aria-hidden="true" />
          Username &amp; password only — no email required
        </div>
        <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-[1.75rem] dark:text-white">
          Welcome back
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          Sign in with your RoadCode username and password to continue your learning roadmaps.
        </p>
      </div>

      <form onSubmit={handleSubmit(onLogin, onInvalidSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300"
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
            <p role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
              {errors.username.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">Password</Label>
            <button
              type="button"
              onClick={() => setRecoverOpen(true)}
              className="mb-1.5 text-xs font-medium text-emerald-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 rounded dark:text-emerald-400"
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
            <p role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          disabled={statusOverride === 'success'}
          loading={isSubmitting}
          className="h-11 w-full rounded-xl bg-emerald-700 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-emerald-800 hover:shadow-md focus-visible:ring-emerald-600 active:scale-[0.985] dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Lock className="size-4" aria-hidden="true" />
          {statusOverride === 'success' ? 'Signing you in…' : 'Sign In'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
        New to RoadCode?{' '}
        <Link
          to="/register"
          className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
        >
          Create an account
        </Link>
        {' · '}
        <Link
          to="/privacy"
          className="font-semibold text-slate-600 hover:underline dark:text-slate-300"
        >
          Privacy Notice
        </Link>
      </p>

      <Dialog
        open={recoverOpen}
        onClose={() => setRecoverOpen(false)}
        title="Recover Account with Recovery Code"
        description="Because RoadCode collects no email or phone number, a valid one-time recovery code is required to reset your password."
      >
        <form onSubmit={recoverForm.handleSubmit(onRecover)} className="space-y-4">
          {recoverError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300"
            >
              {recoverError}
            </div>
          )}
          <div>
            <Label htmlFor="rec-username">Username</Label>
            <Input id="rec-username" {...recoverForm.register('username')} />
            {recoverForm.formState.errors.username && (
              <p className="mt-1 text-xs text-red-600">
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
            <Input
              id="rec-pass"
              type="password"
              {...recoverForm.register('newPassword')}
            />
            {recoverForm.formState.errors.newPassword && (
              <p className="mt-1 text-xs text-red-600">
                {recoverForm.formState.errors.newPassword.message}
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="rec-confirm">Confirm New Password</Label>
            <Input
              id="rec-confirm"
              type="password"
              {...recoverForm.register('confirmNewPassword')}
            />
            {recoverForm.formState.errors.confirmNewPassword && (
              <p className="mt-1 text-xs text-red-600">
                {recoverForm.formState.errors.confirmNewPassword.message}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setRecoverOpen(false)}>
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
          navigate('/dashboard');
        }}
        title="Save Your New Recovery Code"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Your password has been reset. Save this one-time recovery code in a secure place — it
            won&apos;t be shown again.
          </p>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-base font-bold tracking-wider text-navy-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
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
                <Check className="h-4 w-4 text-emerald-600" />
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
                navigate('/dashboard');
              }}
            >
              Continue to Dashboard
            </Button>
          </div>
        </div>
      </Dialog>
    </AuthLayout>
  );
}
