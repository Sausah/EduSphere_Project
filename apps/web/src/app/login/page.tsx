'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@edusphere/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '@/features/auth/AuthContext';
import { ApiClientError } from '@/lib/api-client';

const DEV_DEMO_ACCOUNTS = [
  { role: 'Learner', email: 'learner@edusphere.local', pw: 'Learner@123!' },
  { role: 'Instructor', email: 'instructor@edusphere.local', pw: 'Instructor@123!' },
  { role: 'Course Author', email: 'author@edusphere.local', pw: 'Author@123!' },
  { role: 'Assessor', email: 'assessor@edusphere.local', pw: 'Assessor@123!' },
  { role: 'Admin', email: 'admin@edusphere.local', pw: 'Admin@123!' },
] as const;

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const expiredReason = searchParams.get('reason') === 'session_expired';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      await login(values);
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to reach authentication service. Please try again.');
      }
    }
  };

  const fillDemo = (email: string, pw: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', pw, { shouldValidate: true });
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-white shadow-xl">
        <div className="mb-6">
          <Link href="/" className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
            EduSphere LMS
          </Link>
          <h1 className="mt-2 text-2xl font-bold">Sign in to your account</h1>
          <p className="mt-1 text-sm text-slate-400">
            Access your role-based learning, authoring, or assessment workspace.
          </p>
        </div>

        {expiredReason && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"
          >
            Your session expired. Please sign in again.
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-200">
              Email address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              {...register('email')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              placeholder="you@edusphere.local"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-200">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              {...register('password')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              placeholder="••••••••"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-800 pt-5">
          <p className="text-xs font-medium text-slate-400">
            Development-only synthetic demo accounts (authenticates via Argon2id):
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {DEV_DEMO_ACCOUNTS.map((demo) => (
              <button
                key={demo.email}
                type="button"
                onClick={() => fillDemo(demo.email, demo.pw)}
                className="rounded-md border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-left text-xs text-slate-200 hover:border-indigo-500 hover:bg-slate-800"
              >
                {demo.role}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-slate-400">
          New learner?{' '}
          <Link href="/register" className="font-medium text-indigo-400 hover:text-indigo-300">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <LoginFormContent />
    </Suspense>
  );
}
