import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { AuthCardLayout } from '../components/AuthCardLayout';
import { ErrorAlert } from '../components/ErrorAlert';
import { FormInput } from '../components/FormInput';
import { useRegisterMutation } from '../hooks/use-auth-mutations';
import { registerSchema } from '../schemas/auth.schema';
import type { RegisterFormValues } from '../schemas/auth.schema';

/**
 * Registration page with Zod client validation, server conflict handling, and post-signup redirect.
 */
export function RegisterPage() {
  const navigate = useNavigate();
  const registerMutation = useRegisterMutation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  });

  const onSubmit = (values: RegisterFormValues) => {
    if (registerMutation.isPending) return;
    registerMutation.mutate(values, {
      onSuccess: (auth) => {
        navigate(auth.user.role === 'admin' ? '/admin' : '/events', {
          replace: true,
        });
      },
    });
  };

  return (
    <AuthCardLayout
      title="Create Account"
      subtitle="Join EventPass to browse, book, and manage your tickets."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-ink hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <ErrorAlert message={registerMutation.error?.message} />

        <FormInput
          id="register-name"
          label="Full Name"
          type="text"
          autoComplete="name"
          placeholder="Alex Harry"
          error={errors.name?.message}
          {...register('name')}
        />

        <FormInput
          id="register-email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="alex@example.com"
          error={errors.email?.message}
          {...register('email')}
        />

        <FormInput
          id="register-password"
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          enablePasswordToggle
          error={errors.password?.message}
          {...register('password')}
        />

        <button
          type="submit"
          disabled={registerMutation.isPending}
          className="w-full rounded-full bg-prestiva-cta px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60 transition cursor-pointer"
        >
          {registerMutation.isPending
            ? 'Creating account...'
            : 'Create Account'}
        </button>
      </form>
    </AuthCardLayout>
  );
}
