import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LogIn } from 'lucide-react';
import type { DemoPersonaId } from '../../../api/ports';
import { Button } from '../../../ui';
import { useFeatureFlags } from '../../common';
import { useAuth } from '../hooks/useAuth';
import { authCopy } from '../copy';
import { apiErrorMessage } from '../errors';
import { resolvePostAuthPath, safeNextOrNull } from '../landing';
import { loginSchema, type LoginFormValues } from '../schemas';
import { AuthAlert } from './AuthAlert';
import { TextField } from './TextField';

interface DemoQuickAccount {
  persona: DemoPersonaId;
  label: string;
  email: string;
  description: string;
  buttonLabel: string;
}

const demoQuickAccounts: DemoQuickAccount[] = [
  {
    persona: 'requester',
    label: 'Requester',
    email: authCopy.login.demoRequesterEmail,
    description: authCopy.login.quickRequesterDescription,
    buttonLabel: authCopy.login.quickRequester,
  },
  {
    persona: 'helper',
    label: 'Helper',
    email: authCopy.login.demoHelperEmail,
    description: authCopy.login.quickHelperDescription,
    buttonLabel: authCopy.login.quickHelper,
  },
  {
    persona: 'admin',
    label: 'Admin',
    email: authCopy.login.demoAdminEmail,
    description: authCopy.login.quickAdminDescription,
    buttonLabel: authCopy.login.quickAdmin,
  },
];

export function LoginForm() {
  const { status, principal, login, signInPersona } = useAuth();
  const flags = useFeatureFlags();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNextOrNull(searchParams.get('next'));
  const reason = searchParams.get('reason');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [pendingPersona, setPendingPersona] = useState<DemoPersonaId | null>(null);

  const reasonMessage =
    reason === 'expired'
      ? authCopy.login.sessionExpired
      : reason === 'revoked'
        ? authCopy.login.sessionRevoked
        : reason === 'reuse_detected'
          ? authCopy.login.sessionReuse
          : null;

  if (status === 'restoring') {
    return (
      <section aria-labelledby="login-title" className="space-y-4">
        <h1 id="login-title" className="text-xl font-semibold text-primary">
          {authCopy.login.title}
        </h1>
        <p role="status" className="text-sm text-secondary">
          {authCopy.common.checkingSession}
        </p>
      </section>
    );
  }

  if (status === 'authenticated' && principal) {
    return <Navigate to={resolvePostAuthPath(next, principal)} replace />;
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await login(values, next);
      if (result.kind === 'authenticated') {
        navigate(resolvePostAuthPath(next, result.principal), { replace: true });
      } else {
        navigate('/mfa', { replace: true });
      }
    } catch (error) {
      setFormError(apiErrorMessage(error, authCopy.login.invalidCredentials));
    }
  });

  const signInQuick = async (persona: DemoPersonaId) => {
    setDemoError(null);
    setPendingPersona(persona);
    try {
      const signedIn = await signInPersona(persona);
      navigate(resolvePostAuthPath(next, signedIn), { replace: true });
    } catch (error) {
      setDemoError(apiErrorMessage(error, authCopy.errors.generic));
    } finally {
      setPendingPersona(null);
    }
  };

  return (
    <section aria-labelledby="login-title" className="space-y-5">
      <div className="space-y-1">
        <h1 id="login-title" className="text-xl font-semibold text-primary">
          {authCopy.login.title}
        </h1>
        <p className="text-sm text-secondary">{authCopy.login.description}</p>
      </div>

      {reasonMessage ? <AuthAlert tone="warning">{reasonMessage}</AuthAlert> : null}
      {formError ? <AuthAlert tone="error">{formError}</AuthAlert> : null}

      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <TextField
          id="login-email"
          label={authCopy.login.emailLabel}
          type="email"
          autoComplete="email"
          placeholder={authCopy.login.emailPlaceholder}
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          id="login-password"
          label={authCopy.login.passwordLabel}
          type="password"
          autoComplete="current-password"
          placeholder={authCopy.login.passwordPlaceholder}
          error={errors.password?.message}
          labelAction={
            <Link to="/forgot-password" className="text-xs font-medium text-link hover:underline">
              {authCopy.login.forgotLink}
            </Link>
          }
          {...register('password')}
        />
        <Button type="submit" tone="brand" variant="solid" className="w-full" disabled={isSubmitting}>
          <LogIn aria-hidden="true" className="mr-2 size-4" />
          {isSubmitting ? authCopy.login.submitting : authCopy.login.submit}
        </Button>
      </form>

      <p className="text-sm text-secondary">
        {authCopy.login.registerPrompt}{' '}
        <Link to="/register" className="font-medium text-link hover:underline">
          {authCopy.login.registerLink}
        </Link>
      </p>

      {flags.demoMode ? (
        <section
          aria-labelledby="demo-accounts-title"
          className="space-y-3 rounded-md border border-subtle bg-canvas p-3"
        >
          <div className="space-y-1">
            <h2 id="demo-accounts-title" className="text-sm font-semibold text-primary">
              {authCopy.login.demoHeading}
            </h2>
            <p className="text-xs text-secondary">
              {authCopy.login.demoHint}{' '}
              <code className="rounded-sm bg-subtle px-1 py-0.5 font-mono text-primary">
                {authCopy.login.demoPassword}
              </code>
              . {authCopy.login.demoMfaHint}{' '}
              <code className="rounded-sm bg-subtle px-1 py-0.5 font-mono text-primary">
                {authCopy.login.demoMfaCode}
              </code>
              .
            </p>
          </div>
          {demoError ? <AuthAlert tone="error">{demoError}</AuthAlert> : null}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary">
              {authCopy.login.demoPersonasHeading}
            </h3>
            <ul className="space-y-2">
              {demoQuickAccounts.map((account) => (
                <li
                  key={account.persona}
                  className="flex flex-col gap-2 rounded-md border border-subtle bg-surface p-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-primary">{account.label}</p>
                    <p className="truncate text-xs text-secondary">{account.email}</p>
                    <p className="text-xs text-tertiary">{account.description}</p>
                  </div>
                  <Button
                    tone="neutral"
                    variant="outline"
                    className="shrink-0"
                    disabled={pendingPersona !== null}
                    onClick={() => {
                      void signInQuick(account.persona);
                    }}
                  >
                    {pendingPersona === account.persona
                      ? authCopy.login.personaSigningIn
                      : account.buttonLabel}
                  </Button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-tertiary">{authCopy.login.demoAccountsHint}</p>
          </div>
        </section>
      ) : null}
    </section>
  );
}
