import { zodResolver } from '@hookform/resolvers/zod';
import {
  loginSchema,
  recoverAccountSchema,
  type AuthUser,
  type LoginInput,
  type RecoverAccountInput,
} from '@roadcode/shared';
import { Check, Copy, KeyRound, Lock, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { Input, Label } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { apiRequest, setCsrfToken } from '../lib/api';

export function LoginPage() {
  const { setUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [serverError, setServerError] = useState<string | null>(null);
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [recoverError, setRecoverError] = useState<string | null>(null);
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);
  const [copiedRecoveryCode, setCopiedRecoveryCode] = useState(false);

  const {
    register,
    handleSubmit,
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

  const onLogin = async (values: LoginInput) => {
    setServerError(null);
    try {
      const data = await apiRequest<{ user: AuthUser; csrfToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setCsrfToken(data.csrfToken);
      setUser(data.user);
      toast({ variant: 'success', title: `Welcome back, ${data.user.name || data.user.username}!` });
      navigate('/dashboard');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Login failed');
    }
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
    <main className="flex min-h-dvh flex-col justify-center roadcode-dot-canvas px-4 py-12">
      <SeoHead
        title="Login · RoadCode"
        description="Sign in to your RoadCode learning workspace."
        canonicalPath="/login"
        noindex
      />
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link to="/">
            <RoadcodeLogo />
          </Link>
        </div>

        <Card className="shadow-elevated">
          <CardHeader>
            <div className="mb-3 inline-flex items-center gap-1.5 self-start rounded-full border border-blue-200/80 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              <UserCheck className="size-3.5" aria-hidden="true" />
              Username &amp; password only — no email required
            </div>
            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
              Welcome back to RoadCode
            </h1>
            <CardDescription>
              Sign in with your username and password to continue your learning roadmaps.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit(onLogin)} className="space-y-4" noValidate>
              {serverError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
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
                  {...register('username')}
                />
                {errors.username && (
                  <p className="mt-1 text-xs font-medium text-red-600">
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
                    className="mb-1.5 text-xs font-medium text-blue-600 hover:underline"
                  >
                    Use recovery code
                  </button>
                </div>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Your password"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="mt-1 text-xs font-medium text-red-600">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                className="w-full"
                loading={isSubmitting}
              >
                <Lock className="size-4" aria-hidden="true" />
                Sign In
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500">
              New to RoadCode?{' '}
              <Link to="/register" className="font-semibold text-blue-600 hover:underline">
                Create an account
              </Link>
              {' · '}
              <Link to="/privacy" className="font-semibold text-slate-600 hover:underline dark:text-slate-300">
                Privacy Notice
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={recoverOpen}
        onClose={() => setRecoverOpen(false)}
        title="Recover Account with Recovery Code"
        description="Because RoadCode collects no email or phone number, a valid one-time recovery code is required to reset your password."
      >
        <form onSubmit={recoverForm.handleSubmit(onRecover)} className="space-y-4">
          {recoverError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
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
    </main>
  );
}
