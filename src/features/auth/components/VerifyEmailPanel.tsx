import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { useApi } from '../../../api/context';
import { Button } from '../../../ui';
import { authCopy } from '../copy';
import { apiErrorMessage } from '../errors';
import {
  resendVerificationSchema,
  type ResendVerificationValues,
} from '../schemas';
import { AuthAlert } from './AuthAlert';
import { TextField } from './TextField';

function tokenFromLocation(location: { hash: string; search: string }): string | null {
  const hash = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash;
  const hashParams = new URLSearchParams(hash);
  const hashToken = hashParams.get('token');
  if (hashToken) {
    return hashToken;
  }
  return new URLSearchParams(location.search).get('token');
}

function ResendVerificationForm() {
  const api = useApi();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResendVerificationValues>({
    resolver: zodResolver(resendVerificationSchema),
    defaultValues: { email: '' },
  });
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await api.auth.resendVerification(values.email);
      setConfirmation(authCopy.verify.resendConfirmation);
    } catch (error) {
      setFormError(apiErrorMessage(error, authCopy.errors.generic));
    }
  });

  if (confirmation) {
    return <AuthAlert tone="success">{confirmation}</AuthAlert>;
  }

  return (
    <section aria-labelledby="resend-title" className="space-y-3">
      <h2 id="resend-title" className="text-sm font-semibold text-primary">
        {authCopy.verify.resendHeading}
      </h2>
      {formError ? <AuthAlert tone="error">{formError}</AuthAlert> : null}
      <form className="space-y-3" onSubmit={onSubmit} noValidate>
        <TextField
          id="resend-email"
          label={authCopy.verify.resendEmailLabel}
          type="email"
          autoComplete="email"
          placeholder={authCopy.login.emailPlaceholder}
          error={errors.email?.message}
          {...register('email')}
        />
        <Button
          type="submit"
          tone="neutral"
          variant="outline"
          className="w-full"
          disabled={isSubmitting}
        >
          <MailCheck aria-hidden="true" className="mr-2 size-4" />
          {isSubmitting ? authCopy.verify.resendSubmitting : authCopy.verify.resendSubmit}
        </Button>
      </form>
    </section>
  );
}

export function VerifyEmailPanel() {
  const api = useApi();
  const location = useLocation();
  const token = tokenFromLocation(location);
  const [status, setStatus] = useState<'idle' | 'verifying' | 'success' | 'error'>(
    token ? 'verifying' : 'idle',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }
    const controller = new AbortController();
    let active = true;
    api.auth
      .verifyEmail({ token }, controller.signal)
      .then(() => {
        if (active) {
          setStatus('success');
        }
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        setErrorMessage(apiErrorMessage(error, authCopy.verify.errorTitle));
        setStatus('error');
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [api, token]);

  if (status === 'verifying') {
    return (
      <section aria-labelledby="verify-title" className="space-y-3">
        <h1 id="verify-title" className="text-xl font-semibold text-primary">
          {authCopy.verify.title}
        </h1>
        <p role="status" className="text-sm text-secondary">
          {authCopy.verify.verifying}
        </p>
      </section>
    );
  }

  if (status === 'success') {
    return (
      <section aria-labelledby="verify-title" className="space-y-4">
        <h1 id="verify-title" className="text-xl font-semibold text-primary">
          {authCopy.verify.successTitle}
        </h1>
        <AuthAlert tone="success">{authCopy.verify.successDescription}</AuthAlert>
        <Link to="/login" className="inline-block text-sm font-medium text-link hover:underline">
          {authCopy.register.signInLink}
        </Link>
      </section>
    );
  }

  return (
    <section aria-labelledby="verify-title" className="space-y-4">
      <div className="space-y-1">
        <h1 id="verify-title" className="text-xl font-semibold text-primary">
          {authCopy.verify.title}
        </h1>
        <p className="text-sm text-secondary">{authCopy.verify.description}</p>
      </div>
      {status === 'error' ? (
        <AuthAlert tone="error">
          <p className="font-medium">{authCopy.verify.errorTitle}</p>
          <p>{errorMessage ?? authCopy.verify.missingToken}</p>
        </AuthAlert>
      ) : (
        <AuthAlert tone="info">{authCopy.verify.missingToken}</AuthAlert>
      )}
      <ResendVerificationForm />
    </section>
  );
}
