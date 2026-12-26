import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useApi } from '../../../api/context';
import { Button } from '../../../ui';
import { authCopy } from '../copy';
import { apiErrorMessage } from '../errors';
import { resetPasswordFormSchema, type ResetPasswordFormValues } from '../schemas';
import { AuthAlert } from './AuthAlert';
import { PasswordStrength } from './PasswordStrength';
import { TextField } from './TextField';

function tokenFromLocation(location: { hash: string; search: string }): string | null {
  const hash = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash;
  const hashParams = new URLSearchParams(hash);
  const hashToken = hashParams.get('token');
  if (hashToken) {
    return hashToken;
  }
  const searchParams = new URLSearchParams(location.search);
  return searchParams.get('token');
}

export function ResetPasswordForm() {
  const api = useApi();
  const location = useLocation();
  const token = tokenFromLocation(location);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const [updated, setUpdated] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const passwordValue = watch('password');

  const onSubmit = handleSubmit(async (values) => {
    if (!token) {
      setFormError(authCopy.reset.invalidLink);
      return;
    }
    setFormError(null);
    try {
      await api.auth.resetPassword({ token, password: values.password });
      setUpdated(true);
    } catch (error) {
      setFormError(apiErrorMessage(error, authCopy.reset.invalidLink));
    }
  });

  if (updated) {
    return (
      <section aria-labelledby="reset-title" className="space-y-4">
        <h1 id="reset-title" className="text-xl font-semibold text-primary">
          {authCopy.reset.successTitle}
        </h1>
        <AuthAlert tone="success">{authCopy.reset.successDescription}</AuthAlert>
        <Link to="/login" className="inline-block text-sm font-medium text-link hover:underline">
          {authCopy.forgot.signInLink}
        </Link>
      </section>
    );
  }

  if (!token) {
    return (
      <section aria-labelledby="reset-title" className="space-y-4">
        <h1 id="reset-title" className="text-xl font-semibold text-primary">
          {authCopy.reset.title}
        </h1>
        <AuthAlert tone="error">{authCopy.reset.invalidLink}</AuthAlert>
        <Link
          to="/forgot-password"
          className="inline-block text-sm font-medium text-link hover:underline"
        >
          {authCopy.reset.requestNewLink}
        </Link>
      </section>
    );
  }

  return (
    <section aria-labelledby="reset-title" className="space-y-5">
      <div className="space-y-1">
        <h1 id="reset-title" className="text-xl font-semibold text-primary">
          {authCopy.reset.title}
        </h1>
        <p className="text-sm text-secondary">{authCopy.reset.description}</p>
      </div>

      {formError ? <AuthAlert tone="error">{formError}</AuthAlert> : null}

      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <TextField
          id="reset-password"
          label={authCopy.reset.passwordLabel}
          type="password"
          autoComplete="new-password"
          hint={authCopy.register.passwordHint}
          error={errors.password?.message}
          {...register('password')}
        />
        {passwordValue ? <PasswordStrength password={passwordValue} /> : null}
        <TextField
          id="reset-confirm-password"
          label={authCopy.reset.confirmPasswordLabel}
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" tone="brand" variant="solid" className="w-full" disabled={isSubmitting}>
          <KeyRound aria-hidden="true" className="mr-2 size-4" />
          {isSubmitting ? authCopy.reset.submitting : authCopy.reset.submit}
        </Button>
      </form>
    </section>
  );
}
