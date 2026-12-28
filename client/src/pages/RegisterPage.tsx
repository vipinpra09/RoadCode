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
import { ClerkEntryPage } from '../components/auth/ClerkEntryPage';
import { OAuthButtons } from '../components/auth/OAuthButtons';
import type { PandaState } from '../components/auth/PandaMascot';
import { PasswordInput } from '../components/auth/PasswordInput';
import { markOnboardingPending } from '../components/onboarding/OnboardingGuideModal';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { Input, Label } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useClerkConfig } from '../hooks/useClerkConfig';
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
  'h-11';

export function RegisterPage() {
  const { ready, restrictedPasswordLogin } = useClerkConfig();
  if (!ready || restrictedPasswordLogin) return <ClerkEntryPage signup />;
  return <PasswordRegisterPage />;
}

function PasswordRegisterPage() {
  const { setUser } = useAuth();
  const { enabled: clerkEnabled } = useClerkConfig();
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
        description="Create a free RoadCode account using just a username and password—no email or phone required."
        canonicalPath="/register"
        robots="noindex, follow"
      />

      {recoveryCode ? (
        <div className="space-y-5">
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold leading-tight tracking-tight text-[var(--rc-text)]">
              Save Your Recovery Code
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
              Welcome,{' '}
              <span className="font-semibold text-[var(--rc-text)]">
                {registeredUser?.name || registeredUser?.username}
              </span>
              ! This code is shown only once and only its cryptographic hash is stored.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--rc-success-border)] bg-[var(--rc-wash)] p-4 text-center">
            <code className="font-mono text-base font-bold tracking-wider text-[var(--rc-text)]">
              {recoveryCode}
            </code>
          </div>

          <div className="flex gap-2.5">
            <Button variant="outline" className="flex-1" onClick={handleCopy}>
              {copied ? (
                <Check className="h-4 w-4 text-[var(--rc-success-text)]" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy Code'}
            </Button>
            <Button variant="outline" className="flex-1" onClick={handleDownload}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Download .txt
            </Button>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] p-3 text-xs text-[var(--rc-warning-text)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-warning)]" aria-hidden="true" />
            <p>
              Because RoadCode does not collect an email address or phone number, password
              recovery cannot be guaranteed if you lose this recovery code.
            </p>
          </div>

          <Button
            className="h-11 w-full font-semibold"
            onClick={finishRegistration}
          >
            I&apos;ve Saved My Code — Enter Dashboard
          </Button>
        </div>
      ) : (
        <>
          <div className="mb-5">
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-3 py-1 text-xs font-medium text-[var(--rc-success-text)]">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              No email or phone number required
            </div>
            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-[var(--rc-text)] sm:text-[1.75rem]">
              Create your account
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
              Sign up quickly with Google or GitHub, or create a username and password account.
            </p>
          </div>

          {clerkEnabled && (
            <div className="mb-4 space-y-3.5">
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
                  Or username &amp; password
                </span>
                <div className="w-full border-t border-[var(--rc-border)]" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit, onInvalidSubmit)} className="space-y-3.5" noValidate>
            {serverError && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--rc-danger-text)]"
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
                <p role="alert" className="mt-1 text-xs font-medium text-[var(--rc-danger-text)]">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="reg-course">
                  Course <span className="font-normal text-[var(--rc-text-secondary)]">(optional)</span>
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
                  <p role="alert" className="mt-1 text-xs font-medium text-[var(--rc-danger-text)]">
                    {errors.course.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="reg-department">
                  Department <span className="font-normal text-[var(--rc-text-secondary)]">(optional)</span>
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
                  <p role="alert" className="mt-1 text-xs font-medium text-[var(--rc-danger-text)]">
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
              <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
                3–20 characters: letters, numbers, and underscores only.
              </p>
              {errors.username && (
                <p role="alert" className="mt-1 text-xs font-medium text-[var(--rc-danger-text)]">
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
                        ? 'font-medium text-[var(--rc-success-text)]'
                        : 'text-[var(--rc-text-secondary)]'
                    }`}
                  >
                    <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{c.label}</span>
                  </div>
                ))}
              </div>
              {errors.password && (
                <p role="alert" className="mt-1 text-xs font-medium text-[var(--rc-danger-text)]">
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
                <p role="alert" className="mt-1 text-xs font-medium text-[var(--rc-danger-text)]">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            {/* DPDP Section 5 Just-in-Time Notice & Section 6/9 Unchecked Affirmative Consents */}
            <div className="space-y-2 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 text-xs text-[var(--rc-text-secondary)]">
              <p className="font-semibold text-[var(--rc-text)]">
                Privacy Notice (DPDP Act 2023 — Section 5)
              </p>
              <p className="leading-relaxed">
                We collect only your <strong className="text-[var(--rc-text)]">username</strong>, hashed password, learning
                progress, and any optional Course/Department you choose to share. You can export
                or erase all data anytime in Settings.{' '}
                <Link
                  to="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[var(--rc-primary)] underline hover:text-[var(--rc-primary-hover)]"
                >
                  Read full English / हिन्दी Privacy Notice
                </Link>
                .
              </p>

              <label className="flex cursor-pointer items-start gap-2 pt-1">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)] focus:ring-[var(--rc-primary)]"
                  {...register('isAdultConfirmed')}
                />
                <span>I confirm I am 18 years or older (Section 9 DPDP Act).</span>
              </label>

              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)] focus:ring-[var(--rc-primary)]"
                  {...register('consentAccepted')}
                />
                <span>
                  I consent to RoadCode processing my username and learning data for my account.
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)] focus:ring-[var(--rc-primary)]"
                  {...register('aiConsent')}
                />
                <span>
                  <strong className="text-[var(--rc-text)]">Optional:</strong> I consent to sending my AI prompts to Google Gemini
                  (with Indian PII automatically masked). You can toggle this anytime in Settings.
                </span>
              </label>
            </div>

            <Button
              type="submit"
              loading={isSubmitting}
              disabled={!consentAccepted || !isAdultConfirmed}
              className="h-11 w-full font-semibold"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Create Account
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-[var(--rc-text-secondary)]">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-[var(--rc-primary)] hover:text-[var(--rc-primary-hover)] hover:underline"
            >
              Log in
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}
