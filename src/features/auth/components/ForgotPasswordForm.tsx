import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { useApi } from '../../../api/context';
import { Button } from '../../../ui';
import { authCopy } from '../copy';
import { apiErrorMessage } from '../errors';
import { forgotPasswordSchema, type ForgotPasswordFormValues } from '../schemas';
import { AuthAlert } from './AuthAlert';
import { TextField } from './TextField';

export function ForgotPasswordForm() {
  const api = useApi();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = searchParams.get('next');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await api.auth.forgotPassword(values.email);
      setSent(true);
    } catch (error) {
      setFormError(apiErrorMessage(error, authCopy.errors.generic));
    }
  });

  if (sent) {
    return (
      <section aria-labelledby="forgot-title" className="space-y-4">
        <h1 id="forgot-title" className="text-xl font-semibold text-primary">
          {authCopy.forgot.title}
        </h1>
        <AuthAlert tone="success">{authCopy.forgot.confirmation}</AuthAlert>
        <Link to="/login" className="inline-block text-sm font-medium text-link hover:underline">
          {authCopy.common.backToSignIn}
        </Link>
      </section>
    );
  }

  return (
    <section aria-labelledby="forgot-title" className="space-y-5">
      <div className="space-y-1">
        <h1 id="forgot-title" className="text-xl font-semibold text-primary">
          {authCopy.forgot.title}
        </h1>
        <p className="text-sm text-secondary">{authCopy.forgot.description}</p>
      </div>

      {formError ? <AuthAlert tone="error">{formError}</AuthAlert> : null}

      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <TextField
          id="forgot-email"
          label={authCopy.forgot.emailLabel}
          type="email"
          autoComplete="email"
          placeholder={authCopy.login.emailPlaceholder}
          error={errors.email?.message}
          {...register('email')}
        />
        <Button type="submit" tone="brand" variant="solid" className="w-full" disabled={isSubmitting}>
          <MailCheck aria-hidden="true" className="mr-2 size-4" />
          {isSubmitting ? authCopy.forgot.submitting : authCopy.forgot.submit}
        </Button>
      </form>

      <button
        type="button"
        onClick={() => {
          const search = next ? `?next=${encodeURIComponent(next)}` : '';
          navigate(`/login${search}`);
        }}
        className="text-sm font-medium text-link hover:underline"
      >
        {authCopy.forgot.signInLink}
      </button>
    </section>
  );
}
