import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, type AuthUser, type RegisterInput } from '@roadcode/shared';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { AuthLayout } from '../components/auth/AuthLayout';
import type { PandaState } from '../components/auth/PandaMascot';
import { PasswordInput } from '../components/auth/PasswordInput';
import { markOnboardingPending } from '../components/onboarding/OnboardingGuideModal';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { Input, Label } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { apiRequest, setCsrfToken } from '../lib/api';

type ActiveRegisterField =
  | 'name'
  | 'course'
  | 'department'
  | 'username'
  | 'password'
  | 'confirmPassword'
  | null;

const authInputClass =
  'h-11 rounded-xl border-slate-200/90 bg-white/95 shadow-sm transition-[border-color,box-shadow,background-color] duration-150 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700/80 dark:bg-[#0B0F14] dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20';

export function RegisterPage() {
  const { setUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [serverError, setServerError] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [registeredUser, setRegisteredUser] = useState<AuthUser | null>(null);
  const [copied, setCopied] = useState(false);

  // Interactive panda state drivers
  const [activeField, setActiveField] = useState<ActiveRegisterField>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [statusOverride, setStatusOverride] = useState<'success' | 'error' | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, []);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof registerSchema>, unknown, z.output<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      course: '',
      department: '',
      username: '',
      password: '',
      confirmPassword: '',
      consentAccepted: false,
      aiConsent: false,
      isAdultConfirmed: false,
    },
  });

  const nameField = register('name');
  const courseField = register('course');
  const departmentField = register('department');
  const usernameField = register('username');
  const passwordField = register('password');
  const confirmPasswordField = register('confirmPassword');

  const nameVal = watch('name') || '';
  const courseVal = watch('course') || '';
  const departmentVal = watch('department') || '';
  const usernameVal = watch('username') || '';
  const passwordVal = watch('password') || '';
  const consentAccepted = watch('consentAccepted');
  const isAdultConfirmed = watch('isAdultConfirmed');

  const checks = [
    { label: 'At least 8 characters', ok: passwordVal.length >= 8 },
    { label: 'Uppercase & lowercase', ok: /[A-Z]/.test(passwordVal) && /[a-z]/.test(passwordVal) },
    { label: 'At least one number', ok: /[0-9]/.test(passwordVal) },
    { label: 'One special character', ok: /[^A-Za-z0-9]/.test(passwordVal) },
  ];

  const triggerErrorState = () => {
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    setStatusOverride('error');
    errorTimerRef.current = setTimeout(() => {
      setStatusOverride((current) => (current === 'error' ? null : current));
    }, 2400);
  };

  const pandaState: PandaState = useMemo(() => {
    if (recoveryCode || statusOverride === 'success') return 'success';
    if (statusOverride === 'error') return 'error';
    if (activeField === 'password') {
      return showPassword ? 'password-visible' : 'password';
    }
    if (activeField === 'confirmPassword') {
      return showConfirmPassword ? 'password-visible' : 'password';
    }
    if (activeField) return 'typing';
    return 'idle';
  }, [activeField, recoveryCode, showConfirmPassword, showPassword, statusOverride]);

  const lookProgress = useMemo(() => {
    switch (activeField) {
      case 'name':
        return Math.min(1, nameVal.length / 24);
      case 'course':
        return Math.min(1, courseVal.length / 18);
      case 'department':
        return Math.min(1, departmentVal.length / 22);
      case 'username':
        return Math.min(1, usernameVal.length / 20);
      default:
        return 0.5;
    }
  }, [activeField, courseVal.length, departmentVal.length, nameVal.length, usernameVal.length]);

  const lookY = useMemo(() => {
    switch (activeField) {
      case 'name':
        return -0.5;
      case 'course':
      case 'department':
        return -0.2;
      case 'username':
        return 0.1;
      case 'password':
      case 'confirmPassword':
        return 0.45;
      default:
        return 0;
    }
  }, [activeField]);

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    setStatusOverride(null);
    if (!values.name || !values.name.trim()) {
      setServerError('Please enter your name.');
      triggerErrorState();
      return;
    }
    if (!values.isAdultConfirmed) {
      setServerError('Please confirm you are 18 years or older (DPDP Section 9).');
      triggerErrorState();
      return;
    }
    if (!values.consentAccepted) {
      setServerError('Please review the Privacy Notice and check the consent box to create your account.');
      triggerErrorState();
      return;
    }
    try {
      const data = await apiRequest<{
        user: AuthUser;
        recoveryCode: string;
        csrfToken: string;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });

      setCsrfToken(data.csrfToken);
      markOnboardingPending(data.user.id);
      setRegisteredUser(data.user);
      setRecoveryCode(data.recoveryCode);
      setStatusOverride('success');
      toast({
        variant: 'success',
        title: 'Account created',
        description: 'Save your one-time recovery code before continuing.',
      });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
      triggerErrorState();
    }
  };

  const onInvalidSubmit = () => {
    triggerErrorState();
  };

  const handleCopy = async () => {
    if (!recoveryCode) return;
    await navigator.clipboard.writeText(recoveryCode);
    setCopied(true);
    toast({ title: 'Recovery code copied to clipboard' });
  };

  const handleDownload = () => {
    if (!recoveryCode || !registeredUser) return;
    const text = `RoadCode Account Recovery Code\nUsername: ${registeredUser.username}\nRecovery Code: ${recoveryCode}\n\nKeep this code somewhere safe. Because RoadCode does not collect emails or phone numbers, this code is the only way to reset a forgotten password.\n`;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roadcode-recovery-${registeredUser.username}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const finishRegistration = () => {
    if (registeredUser) {
      markOnboardingPending(registeredUser.id);
      setUser(registeredUser);
      navigate('/dashboard');
    }
  };

  const focusHandlers = (field: Exclude<ActiveRegisterField, null>) => ({
    onFocus: () => {
      if (statusOverride === 'error') setStatusOverride(null);
      setActiveField(field);
    },
  });

  return (
    <AuthLayout
      pandaState={pandaState}
      lookProgress={lookProgress}
      lookY={lookY}
      showcaseTitle={
        recoveryCode ? 'You are all set!' : 'Grow your CS skills steadily.'
      }
      showcaseSubtitle={
        recoveryCode
          ? 'Save your one-time recovery code safely — it is the key to resetting your password.'
          : 'Create your private RoadCode account in seconds with no email or phone number needed.'
      }
    >
      <SeoHead
        title="Register · RoadCode"
        description="Create a free RoadCode account to track CS roadmaps and study sessions."
        canonicalPath="/register"
        noindex
      />

      {recoveryCode ? (
        <div className="space-y-5">
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
              Save Your Recovery Code
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Welcome,{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {registeredUser?.name || registeredUser?.username}
              </span>
              ! This code is shown only once and only its cryptographic hash is stored.
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 text-center dark:border-emerald-800/50 dark:bg-emerald-950/30">
            <code className="font-mono text-base font-bold tracking-wider text-slate-900 dark:text-emerald-200">
              {recoveryCode}
            </code>
          </div>

          <div className="flex gap-2.5">
            <Button variant="outline" className="flex-1 rounded-xl" onClick={handleCopy}>
              {copied ? (
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy Code'}
            </Button>
            <Button variant="outline" className="flex-1 rounded-xl" onClick={handleDownload}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Download .txt
            </Button>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <p>
              Because RoadCode does not collect an email address or phone number, password
              recovery cannot be guaranteed if you lose this recovery code.
            </p>
          </div>

          <Button
            className="h-11 w-full rounded-xl bg-emerald-700 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-emerald-800 hover:shadow-md focus-visible:ring-emerald-600 active:scale-[0.985] dark:bg-emerald-600 dark:hover:bg-emerald-500"
            onClick={finishRegistration}
          >
            I&apos;ve Saved My Code — Enter Dashboard
          </Button>
        </div>
      ) : (
        <>
          <div className="mb-5">
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              No email or phone number required
            </div>
            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-[1.75rem] dark:text-white">
              Create your account
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Choose a unique username and a strong password to start building your learning
              roadmaps.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit, onInvalidSubmit)} className="space-y-3.5" noValidate>
            {serverError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300"
              >
                {serverError}
              </div>
            )}

            <div>
              <Label htmlFor="reg-name">Full Name</Label>
              <Input
                id="reg-name"
                autoComplete="name"
                placeholder="e.g. Ananya Sharma"
                className={authInputClass}
                {...nameField}
                {...focusHandlers('name')}
                onBlur={(e) => {
                  nameField.onBlur(e);
                  setActiveField((current) => (current === 'name' ? null : current));
                }}
              />
              {errors.name && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="reg-course">
                  Course <span className="font-normal text-slate-400">(optional)</span>
                </Label>
                <Input
                  id="reg-course"
                  placeholder="e.g. B.Tech"
                  className={authInputClass}
                  {...courseField}
                  {...focusHandlers('course')}
                  onBlur={(e) => {
                    courseField.onBlur(e);
                    setActiveField((current) => (current === 'course' ? null : current));
                  }}
                />
                {errors.course && (
                  <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                    {errors.course.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="reg-department">
                  Department <span className="font-normal text-slate-400">(optional)</span>
                </Label>
                <Input
                  id="reg-department"
                  placeholder="e.g. Computer Science"
                  className={authInputClass}
                  {...departmentField}
                  {...focusHandlers('department')}
                  onBlur={(e) => {
                    departmentField.onBlur(e);
                    setActiveField((current) => (current === 'department' ? null : current));
                  }}
                />
                {errors.department && (
                  <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                    {errors.department.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <Label htmlFor="reg-username">Username</Label>
              <Input
                id="reg-username"
                autoComplete="username"
                spellCheck={false}
                placeholder="e.g. alex_builds"
                className={authInputClass}
                {...usernameField}
                {...focusHandlers('username')}
                onBlur={(e) => {
                  usernameField.onBlur(e);
                  setActiveField((current) => (current === 'username' ? null : current));
                }}
              />
              <p className="mt-1 text-xs text-slate-400">
                3–20 characters: letters, numbers, and underscores only.
              </p>
              {errors.username && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.username.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="reg-password">Password</Label>
              <PasswordInput
                id="reg-password"
                autoComplete="new-password"
                placeholder="Create a strong password"
                visible={showPassword}
                onVisibilityChange={(nextVisible) => {
                  if (statusOverride === 'error') setStatusOverride(null);
                  setShowPassword(nextVisible);
                }}
                {...passwordField}
                {...focusHandlers('password')}
                onBlur={(e) => {
                  passwordField.onBlur(e);
                  setActiveField((current) => (current === 'password' ? null : current));
                }}
              />
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {checks.map((c) => (
                  <div
                    key={c.label}
                    className={`flex items-center gap-1.5 text-[11px] ${
                      c.ok
                        ? 'font-medium text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{c.label}</span>
                  </div>
                ))}
              </div>
              {errors.password && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="reg-confirm">Confirm Password</Label>
              <PasswordInput
                id="reg-confirm"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                visible={showConfirmPassword}
                onVisibilityChange={(nextVisible) => {
                  if (statusOverride === 'error') setStatusOverride(null);
                  setShowConfirmPassword(nextVisible);
                }}
                {...confirmPasswordField}
                {...focusHandlers('confirmPassword')}
                onBlur={(e) => {
                  confirmPasswordField.onBlur(e);
                  setActiveField((current) => (current === 'confirmPassword' ? null : current));
                }}
              />
              {errors.confirmPassword && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            {/* DPDP Section 5 Just-in-Time Notice & Section 6/9 Unchecked Affirmative Consents */}
            <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Privacy Notice (DPDP Act 2023 — Section 5)
              </p>
              <p className="leading-relaxed">
                We collect only your <strong>username</strong>, hashed password, learning
                progress, and any optional Course/Department you choose to share. You can export
                or erase all data anytime in Settings.{' '}
                <Link
                  to="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emerald-700 underline dark:text-emerald-400"
                >
                  Read full English / हिन्दी Privacy Notice
                </Link>
                .
              </p>

              <label className="flex cursor-pointer items-start gap-2 pt-1">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  {...register('isAdultConfirmed')}
                />
                <span>I confirm I am 18 years or older (Section 9 DPDP Act).</span>
              </label>

              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  {...register('consentAccepted')}
                />
                <span>
                  I consent to RoadCode processing my username and learning data for my account.
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  {...register('aiConsent')}
                />
                <span>
                  <strong>Optional:</strong> I consent to sending my AI prompts to Google Gemini
                  (with Indian PII automatically masked). You can toggle this anytime in Settings.
                </span>
              </label>
            </div>

            <Button
              type="submit"
              loading={isSubmitting}
              disabled={!consentAccepted || !isAdultConfirmed}
              className="h-11 w-full rounded-xl bg-emerald-700 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-emerald-800 hover:shadow-md focus-visible:ring-emerald-600 active:scale-[0.985] dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Create Account
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-500 dark:text-slate-400">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Log in
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}
