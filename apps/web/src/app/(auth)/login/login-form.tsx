'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { startNavigationProgress } from '@/components/app/navigation-progress';
import { AuthShell, authLink } from '@/components/auth/auth-shell';
import { Field, FormAlert } from '@/components/auth/field';
import { Button } from '@/components/ui/button';
import { authClient, authErrorMessage } from '@/lib/auth-client';
import { safeRedirect } from '@/lib/safe-redirect';
import { cn } from '@/lib/utils';
import { fieldErrors, signInSchema, type FieldErrors } from '@/lib/validation';

type Values = { email: string; password: string };

export function LoginForm({
  next,
  passwordReset,
  guestHref,
}: {
  next?: string;
  passwordReset?: boolean;
  /** The public request link, for people without an account. */
  guestHref?: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Values>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<Values>>({});
  const [formError, setFormError] = useState<string>();
  const [loading, setLoading] = useState(false);

  const set = (key: keyof Values) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    const parsed = signInSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));

    setLoading(true);
    const { error } = await authClient.signIn.email({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (error) {
      setLoading(false);
      if (error.code === 'EMAIL_NOT_VERIFIED') {
        startNavigationProgress();
        router.push(`/check-email?email=${encodeURIComponent(parsed.data.email)}`);
        return;
      }
      return setFormError(authErrorMessage(error.code, error.message));
    }
    startNavigationProgress();
    router.replace(safeRedirect(next));
    router.refresh();
  }

  return (
    <AuthShell
      title={
        <>
          La Costeña USA
          <br />
          <span className="font-light">
            Marketing Projects
            <br />
            Start Here
          </span>
        </>
      }
      description="Sign in to send and follow your requests."
      footer={
        <>
          New to Creative Hub?{' '}
          <Link href="/register" className={authLink}>
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <FormAlert
          tone="info"
          message={
            passwordReset ? 'Your password is changed. Sign in with the new one.' : undefined
          }
        />
        <FormAlert message={formError} />
        <Field
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          autoFocus
          placeholder="name@company.com"
          value={values.email}
          onChange={set('email')}
          error={errors.email}
        />
        <Field
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          value={values.password}
          onChange={set('password')}
          error={errors.password}
        />
        <div className="flex items-center justify-between gap-4">
          <Link
            href={`/forgot-password${values.email ? `?email=${encodeURIComponent(values.email)}` : ''}`}
            className={cn(authLink, 'text-[15px]')}
          >
            Forgot password?
          </Link>
          <Button type="submit" variant="ink" size="xl" loading={loading}>
            Sign in →
          </Button>
        </div>
      </form>
      {guestHref && (
        <div className="mt-5 border-t border-hairline pt-4 text-center">
          <p className="text-[14px] text-subtle">
            No account, but need something from the creative team?
          </p>
          <Button
            asChild
            variant="secondary"
            size="xl"
            className="mt-2.5 w-full bg-field text-[15px]"
          >
            <Link href={guestHref}>Send a request without signing in</Link>
          </Button>
        </div>
      )}
    </AuthShell>
  );
}
