import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { AuthCardLayout } from '../components/AuthCardLayout';
import { ErrorAlert } from '../components/ErrorAlert';
import { FormInput } from '../components/FormInput';
import { useLoginMutation } from '../hooks/use-auth-mutations';
import { loginSchema } from '../schemas/auth.schema';
import type { LoginFormValues } from '../schemas/auth.schema';

/**
 * Login page with Zod client validation, server error banner, and post-login redirect.
 */
export function LoginPage() {
  const navigate = useNavigate();
  const loginMutation = useLoginMutation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = (values: LoginFormValues) => {
    if (loginMutation.isPending) return;
    loginMutation.mutate(values, {
      onSuccess: (auth) => {
        navigate(auth.user.role === 'admin' ? '/admin' : '/events', {
          replace: true,
        });
      },
    });
  };

  return (
    <AuthCardLayout
      title="Sign In"
      subtitle="Access your upcoming events and digital passes."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-medium text-ink hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <ErrorAlert message={loginMutation.error?.message} />

        <FormInput
          id="login-email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="alex@example.com"
          error={errors.email?.message}
          {...register('email')}
        />

        <FormInput
          id="login-password"
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          enablePasswordToggle
          error={errors.password?.message}
          {...register('password')}
        />

        <button
          type="submit"
          disabled={loginMutation.isPending}
          className="w-full rounded-full bg-prestiva-cta px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60 transition cursor-pointer"
        >
          {loginMutation.isPending ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
    </AuthCardLayout>
  );
}
