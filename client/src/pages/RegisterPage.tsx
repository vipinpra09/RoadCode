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
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { markOnboardingPending } from '../components/onboarding/OnboardingGuideModal';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '../components/ui/card';
import { Input, Label } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { apiRequest, setCsrfToken } from '../lib/api';
import { z } from 'zod';

export function RegisterPage() {
  const { setUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [serverError, setServerError] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [registeredUser, setRegisteredUser] = useState<AuthUser | null>(null);
  const [copied, setCopied] = useState(false);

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

  const consentAccepted = watch('consentAccepted');
  const isAdultConfirmed = watch('isAdultConfirmed');

  const passwordVal = watch('password') || '';
  const checks = [
    { label: 'At least 8 characters', ok: passwordVal.length >= 8 },
    { label: 'Uppercase & lowercase letters', ok: /[A-Z]/.test(passwordVal) && /[a-z]/.test(passwordVal) },
    { label: 'At least one number', ok: /[0-9]/.test(passwordVal) },
    { label: 'At least one special character', ok: /[^A-Za-z0-9]/.test(passwordVal) },
  ];

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    if (!values.name || !values.name.trim()) {
      setServerError('Please enter your name.');
      return;
    }
    if (!values.isAdultConfirmed) {
      setServerError('Please confirm you are 18 years or older (DPDP Section 9).');
      return;
    }
    if (!values.consentAccepted) {
      setServerError('Please review the Privacy Notice and check the consent box to create your account.');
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
      toast({
        variant: 'success',
        title: 'Account created',
        description: 'Save your one-time recovery code before continuing.',
      });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
    }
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

  return (
    <main className="flex min-h-screen flex-col justify-center roadcode-dot-canvas px-4 py-12">
      <SeoHead
        title="Register · RoadCode"
        description="Create a free RoadCode account to track CS roadmaps and study sessions."
        canonicalPath="/register"
        noindex
      />
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link to="/">
            <RoadcodeLogo />
          </Link>
        </div>

        {recoveryCode ? (
          <Card className="border-blue-200 shadow-elevated">
            <CardHeader>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h1 className="mt-3 font-display text-lg font-bold leading-none tracking-tight text-navy-900 dark:text-slate-100">
                Save Your Recovery Code
              </h1>
              <CardDescription>
                Welcome,{' '}
                <span className="font-semibold text-navy-900">
                  {registeredUser?.name || registeredUser?.username}
                </span>
                !
                This code is shown only once and only its cryptographic hash is stored.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                <code className="font-mono text-base font-bold tracking-wider text-navy-900">
                  {recoveryCode}
                </code>
              </div>

              <div className="flex gap-2.5">
                <Button variant="outline" className="flex-1" onClick={handleCopy}>
                  {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy Code'}
                </Button>
                <Button variant="outline" className="flex-1" onClick={handleDownload}>
                  <Download className="h-4 w-4" />
                  Download .txt
                </Button>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <p>
                  Because RoadCode does not collect an email address or phone number, password
                  recovery cannot be guaranteed if you lose this recovery code.
                </p>
              </div>

              <Button variant="gradient" className="w-full" onClick={finishRegistration}>
                I&apos;ve Saved My Code — Enter Dashboard
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="shadow-elevated">
            <CardHeader>
              <div className="mb-3 inline-flex items-center gap-1.5 self-start rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <UserCheck className="h-3.5 w-3.5" />
                No email or phone number required
              </div>
              <h1 className="font-display text-2xl font-bold leading-none tracking-tight text-navy-900 dark:text-slate-100">
                Create your RoadCode account
              </h1>
              <CardDescription>
                Choose a unique username and a strong password to start building your
                learning roadmaps.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                {serverError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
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
                    {...register('name')}
                  />
                  {errors.name && (
                    <p className="mt-1 text-xs font-medium text-red-600">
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
                      {...register('course')}
                    />
                    {errors.course && (
                      <p className="mt-1 text-xs font-medium text-red-600">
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
                      {...register('department')}
                    />
                    {errors.department && (
                      <p className="mt-1 text-xs font-medium text-red-600">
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
                    placeholder="e.g. alex_builds"
                    {...register('username')}
                  />
                  <p className="mt-1 text-xs text-slate-400">
                    3–20 characters: letters, numbers, and underscores only.
                  </p>
                  {errors.username && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {errors.username.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="reg-password">Password</Label>
                  <Input
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Create a strong password"
                    {...register('password')}
                  />
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {checks.map((c) => (
                      <div
                        key={c.label}
                        className={`flex items-center gap-1.5 text-[11px] ${
                          c.ok ? 'text-emerald-700 font-medium' : 'text-slate-400'
                        }`}
                      >
                        <Check className="h-3 w-3 shrink-0" />
                        <span>{c.label}</span>
                      </div>
                    ))}
                  </div>
                  {errors.password && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="reg-confirm">Confirm Password</Label>
                  <Input
                    id="reg-confirm"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    {...register('confirmPassword')}
                  />
                  {errors.confirmPassword && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {errors.confirmPassword.message}
                    </p>
                  )}
                </div>

                {/* DPDP Section 5 Just-in-Time Notice & Section 6/9 Unchecked Affirmative Consents */}
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
                  <p className="font-semibold text-navy-900 dark:text-slate-100">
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
                      className="font-semibold text-blue-600 underline"
                    >
                      Read full English / हिन्दी Privacy Notice
                    </Link>
                    .
                  </p>

                  <label className="flex cursor-pointer items-start gap-2 pt-1">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      {...register('isAdultConfirmed')}
                    />
                    <span>
                      I confirm I am 18 years or older (Section 9 DPDP Act).
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      {...register('consentAccepted')}
                    />
                    <span>
                      I consent to RoadCode processing my username and learning data for my account.
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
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
                  variant="gradient"
                  className="w-full"
                  loading={isSubmitting}
                  disabled={!consentAccepted || !isAdultConfirmed}
                >
                  <Lock className="h-4 w-4" />
                  Create Account
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-slate-500">
                Already have an account?{' '}
                <Link to="/login" className="font-semibold text-blue-600 hover:underline">
                  Log in
                </Link>
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
