import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck } from 'lucide-react';
import type { MfaEnrollment, Principal } from '../../../domain';
import { useApi } from '../../../api/context';
import { Button } from '../../../ui';
import { useAuth } from '../hooks/useAuth';
import { authCopy } from '../copy';
import { apiErrorMessage } from '../errors';
import { landingPathFor, resolvePostAuthPath } from '../landing';
import { mfaFormSchema, type MfaFormValues } from '../schemas';
import { AuthAlert } from './AuthAlert';
import { MfaCodeInput } from './MfaCodeInput';

function CodeForm({
  submitLabel,
  submittingLabel,
  onSubmitCode,
}: {
  submitLabel: string;
  submittingLabel: string;
  onSubmitCode: (code: string) => Promise<void>;
}) {
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MfaFormValues>({
    resolver: zodResolver(mfaFormSchema),
    defaultValues: { code: '' },
  });
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await onSubmitCode(values.code);
    } catch (error) {
      setFormError(apiErrorMessage(error, authCopy.errors.generic));
    }
  });

  return (
    <form className="space-y-4" onSubmit={onSubmit} noValidate>
      {formError ? <AuthAlert tone="error">{formError}</AuthAlert> : null}
      <Controller
        name="code"
        control={control}
        render={({ field, fieldState }) => (
          <MfaCodeInput
            id="mfa-code"
            name={field.name}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message ?? errors.code?.message}
          />
        )}
      />
      <Button type="submit" tone="brand" variant="solid" className="w-full" disabled={isSubmitting}>
        <ShieldCheck aria-hidden="true" className="mr-2 size-4" />
        {isSubmitting ? submittingLabel : submitLabel}
      </Button>
    </form>
  );
}

function EnrollmentPanel({
  challengeToken,
  onEnrolled,
}: {
  challengeToken: string;
  onEnrolled: (principal: Principal) => void;
}) {
  const api = useApi();
  const [enrollment, setEnrollment] = useState<MfaEnrollment | null>(null);
  const [loading, setLoading] = useState(true);
  const [startError, setStartError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    api.auth
      .mfaEnrollStart(challengeToken, controller.signal)
      .then((result) => {
        if (active) {
          setEnrollment(result);
          setLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        setStartError(apiErrorMessage(error, authCopy.errors.generic));
        setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [api, challengeToken]);

  if (loading) {
    return (
      <section aria-labelledby="mfa-title" className="space-y-3">
        <h1 id="mfa-title" className="text-xl font-semibold text-primary">
          {authCopy.mfa.enrollTitle}
        </h1>
        <p role="status" className="text-sm text-secondary">
          {authCopy.mfa.loadingEnrollment}
        </p>
      </section>
    );
  }

  if (startError || !enrollment) {
    return (
      <section aria-labelledby="mfa-title" className="space-y-4">
        <h1 id="mfa-title" className="text-xl font-semibold text-primary">
          {authCopy.mfa.enrollTitle}
        </h1>
        <AuthAlert tone="error">{startError ?? authCopy.errors.generic}</AuthAlert>
        <Link to="/login" className="inline-block text-sm font-medium text-link hover:underline">
          {authCopy.mfa.startOver}
        </Link>
      </section>
    );
  }

  const copyRecoveryCodes = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(enrollment.recoveryCodes.join('\n'));
        setCopied('copied');
      } else {
        setCopied('failed');
      }
    } catch {
      setCopied('failed');
    }
  };

  return (
    <section aria-labelledby="mfa-title" className="space-y-4">
      <div className="space-y-1">
        <h1 id="mfa-title" className="text-xl font-semibold text-primary">
          {authCopy.mfa.enrollTitle}
        </h1>
        <p className="text-sm text-secondary">{authCopy.mfa.enrollDescription}</p>
      </div>

      <dl className="space-y-3 rounded-md border border-subtle bg-canvas p-3 text-sm">
        <div className="space-y-1">
          <dt className="font-medium text-primary">{authCopy.mfa.secretLabel}</dt>
          <dd className="break-all rounded-sm bg-subtle px-2 py-1 font-mono text-xs text-primary">
            {enrollment.secret}
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="font-medium text-primary">{authCopy.mfa.otpauthLabel}</dt>
          <dd className="break-all rounded-sm bg-subtle px-2 py-1 font-mono text-xs text-secondary">
            {enrollment.otpauthUrl}
          </dd>
        </div>
      </dl>

      <div className="space-y-2 rounded-md border border-warning-border bg-warning-bg p-3">
        <h2 className="text-sm font-semibold text-warning-fg">{authCopy.mfa.recoveryHeading}</h2>
        <p className="text-xs text-warning-fg">{authCopy.mfa.recoveryWarning}</p>
        <ul
          aria-label={authCopy.mfa.recoveryCodesLabel}
          className="grid grid-cols-2 gap-1 rounded-sm bg-canvas p-2 font-mono text-xs text-primary"
        >
          {enrollment.recoveryCodes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <Button tone="warning" variant="outline" onClick={() => void copyRecoveryCodes()}>
          {authCopy.mfa.copyCodes}
        </Button>
        {copied === 'copied' ? (
          <p role="status" className="text-xs text-success-fg">
            {authCopy.mfa.copiedCodes}
          </p>
        ) : null}
        {copied === 'failed' ? (
          <p role="status" className="text-xs text-warning-fg">
            {authCopy.mfa.copyFailed}
          </p>
        ) : null}
      </div>

      <CodeForm
        submitLabel={authCopy.mfa.confirmSubmit}
        submittingLabel={authCopy.mfa.confirmSubmitting}
        onSubmitCode={async (code) => {
          const result = await api.auth.mfaEnrollConfirm({ challengeToken, code });
          onEnrolled(result.principal);
        }}
      />
    </section>
  );
}

export function MfaPanel() {
  const { status, principal, pendingChallenge, completeSession } = useAuth();
  const api = useApi();
  const navigate = useNavigate();

  if (status === 'restoring') {
    return (
      <section aria-labelledby="mfa-title" className="space-y-3">
        <h1 id="mfa-title" className="text-xl font-semibold text-primary">
          {authCopy.mfa.challengeTitle}
        </h1>
        <p role="status" className="text-sm text-secondary">
          {authCopy.common.checkingSession}
        </p>
      </section>
    );
  }

  if (!pendingChallenge) {
    if (status === 'authenticated' && principal) {
      return (
        <section aria-labelledby="mfa-title" className="space-y-4">
          <h1 id="mfa-title" className="text-xl font-semibold text-primary">
            {authCopy.mfa.alreadySignedInTitle}
          </h1>
          <p className="text-sm text-secondary">{authCopy.mfa.alreadySignedInDescription}</p>
          <Navigate to={landingPathFor(principal)} replace />
          <Link to={landingPathFor(principal)} className="text-sm font-medium text-link hover:underline">
            {authCopy.mfa.goToApp}
          </Link>
        </section>
      );
    }
    return (
      <section aria-labelledby="mfa-title" className="space-y-4">
        <h1 id="mfa-title" className="text-xl font-semibold text-primary">
          {authCopy.mfa.noChallengeTitle}
        </h1>
        <AuthAlert tone="warning">{authCopy.mfa.noChallengeDescription}</AuthAlert>
        <Link to="/login" className="inline-block text-sm font-medium text-link hover:underline">
          {authCopy.mfa.startOver}
        </Link>
      </section>
    );
  }

  const finish = (nextPrincipal: Principal) => {
    const target = resolvePostAuthPath(pendingChallenge.next, nextPrincipal);
    completeSession({
      principal: nextPrincipal,
      accessToken: null,
      expiresAt: null,
    });
    navigate(target, { replace: true });
  };

  if (pendingChallenge.kind === 'mfa_enrollment_required') {
    return (
      <EnrollmentPanel challengeToken={pendingChallenge.token} onEnrolled={finish} />
    );
  }

  return (
    <section aria-labelledby="mfa-title" className="space-y-4">
      <div className="space-y-1">
        <h1 id="mfa-title" className="text-xl font-semibold text-primary">
          {authCopy.mfa.challengeTitle}
        </h1>
        <p className="text-sm text-secondary">{authCopy.mfa.challengeDescription}</p>
      </div>
      <CodeForm
        submitLabel={authCopy.mfa.verifySubmit}
        submittingLabel={authCopy.mfa.verifySubmitting}
        onSubmitCode={async (code) => {
          const result = await api.auth.mfaVerify({
            challengeToken: pendingChallenge.token,
            code,
          });
          finish(result.principal);
        }}
      />
      <Link to="/login" className="inline-block text-sm font-medium text-link hover:underline">
        {authCopy.mfa.startOver}
      </Link>
    </section>
  );
}
