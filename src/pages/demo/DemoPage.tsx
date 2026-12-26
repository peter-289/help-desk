import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { DemoPersonaId } from '../../api/ports';
import { Button } from '../../ui';
import {
  apiErrorMessage,
  authCopy,
  landingPathFor,
  parsePersona,
  useAuth,
} from '../../features/auth';
import { demoCopy, useDemoActions } from '../../features/demo';

const personaOrder: DemoPersonaId[] = ['requester', 'helper', 'admin'];

function personaForRoles(roles: readonly string[]): DemoPersonaId {
  if (roles.includes('admin')) return 'admin';
  if (roles.includes('helper')) return 'helper';
  return 'requester';
}

export default function DemoPage() {
  const { status, principal, signInPersona } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const actions = useDemoActions();
  const personaParam = parsePersona(searchParams.get('persona'));
  const rawPersona = searchParams.get('persona');

  const deepLinkStarted = useRef(false);
  const [deepLinkBusy, setDeepLinkBusy] = useState(false);
  const [quickBusy, setQuickBusy] = useState<DemoPersonaId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);
  const [expireDone, setExpireDone] = useState(false);

  useEffect(() => {
    if (!personaParam || status === 'restoring' || deepLinkStarted.current) {
      return;
    }
    deepLinkStarted.current = true;
    let mounted = true;
    setDeepLinkBusy(true);
    setError(null);
    const run = async () => {
      try {
        const alreadyMatches =
          status === 'authenticated' &&
          principal !== null &&
          personaForRoles(principal.roles) === personaParam;
        const nextPrincipal = alreadyMatches ? principal : await signInPersona(personaParam);
        if (mounted && nextPrincipal) {
          navigate(landingPathFor(nextPrincipal), { replace: true });
        }
      } catch (caught) {
        if (mounted) {
          setError(apiErrorMessage(caught, demoCopy.signInError));
          setDeepLinkBusy(false);
        }
      }
    };
    void run();
    return () => {
      mounted = false;
    };
  }, [personaParam, status, principal, signInPersona, navigate]);

  if (rawPersona && !personaParam) {
    return (
      <section aria-labelledby="demo-title" className="space-y-3">
        <h1 id="demo-title" className="text-2xl font-semibold text-primary">
          {demoCopy.title}
        </h1>
        <p role="alert" className="text-sm text-danger-fg">
          {demoCopy.invalidPersona}
        </p>
        <Link to="/demo" className="text-sm font-medium text-link hover:underline">
          {demoCopy.title}
        </Link>
      </section>
    );
  }

  if (deepLinkBusy) {
    return (
      <section aria-labelledby="demo-title" className="space-y-3">
        <h1 id="demo-title" className="text-2xl font-semibold text-primary">
          {demoCopy.title}
        </h1>
        <p role="status" className="text-sm text-secondary">
          {authCopy.login.personaDeepLinkSigningIn}
        </p>
      </section>
    );
  }

  const quickSignIn = async (persona: DemoPersonaId) => {
    setError(null);
    setQuickBusy(persona);
    try {
      const nextPrincipal = await signInPersona(persona);
      navigate(landingPathFor(nextPrincipal));
    } catch (caught) {
      setError(apiErrorMessage(caught, demoCopy.signInError));
    } finally {
      setQuickBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <section aria-labelledby="demo-title" className="space-y-2">
        <h1 id="demo-title" className="text-2xl font-semibold text-primary">
          {demoCopy.title}
        </h1>
        <p className="max-w-3xl text-sm text-secondary">{demoCopy.description}</p>
        {status === 'authenticated' && principal ? (
          <p className="text-xs text-tertiary">
            Currently signed in as {principal.displayName} ({principal.email}).
          </p>
        ) : null}
        {!actions.available ? (
          <p role="alert" className="text-sm text-danger-fg">
            {demoCopy.unavailable}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-danger-fg">
            {error}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="demo-personas-title" className="space-y-3">
        <h2 id="demo-personas-title" className="text-lg font-semibold text-primary">
          {demoCopy.quickHeading}
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {personaOrder.map((persona) => {
            const info = demoCopy.personas[persona];
            return (
              <li
                key={persona}
                className="flex flex-col gap-3 rounded-lg border border-subtle bg-surface p-4"
              >
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-primary">{info.label}</h3>
                  <p className="text-sm font-medium text-primary">{info.name}</p>
                  <p className="break-all text-xs text-secondary">{info.email}</p>
                  <p className="text-sm text-secondary">{info.description}</p>
                </div>
                <Button
                  tone="brand"
                  variant="solid"
                  className="mt-auto w-full"
                  disabled={quickBusy !== null}
                  onClick={() => {
                    void quickSignIn(persona);
                  }}
                >
                  {quickBusy === persona ? demoCopy.deepLinkSigningIn : info.button}
                </Button>
              </li>
            );
          })}
        </ul>
        <Link to="/demo/stories" className="inline-block text-sm font-medium text-link hover:underline">
          {demoCopy.storiesLink}
        </Link>
      </section>

      <section
        aria-labelledby="demo-actions-title"
        className="space-y-3 rounded-lg border border-subtle bg-surface p-4"
      >
        <h2 id="demo-actions-title" className="text-lg font-semibold text-primary">
          {demoCopy.actionsHeading}
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <div className="flex flex-1 flex-col gap-2 rounded-md border border-subtle bg-canvas p-3">
            <p className="text-sm text-secondary">{demoCopy.resetDescription}</p>
            <div>
              <Button
                tone="neutral"
                variant="outline"
                disabled={!actions.available}
                onClick={() => {
                  setResetDone(false);
                  setError(null);
                  void actions
                    .reset()
                    .then(() => {
                      setResetDone(true);
                    })
                    .catch((caught: unknown) => {
                      setError(apiErrorMessage(caught, demoCopy.signInError));
                    });
                }}
              >
                {demoCopy.resetButton}
              </Button>
            </div>
            {resetDone ? (
              <p role="status" className="text-xs text-success-fg">
                {demoCopy.resetDone}
              </p>
            ) : null}
          </div>
          <div className="flex flex-1 flex-col gap-2 rounded-md border border-subtle bg-canvas p-3">
            <p className="text-sm text-secondary">{demoCopy.expireDescription}</p>
            <div>
              <Button
                tone="warning"
                variant="outline"
                disabled={!actions.available}
                onClick={() => {
                  setExpireDone(false);
                  setError(null);
                  void actions
                    .expireSession()
                    .then(() => {
                      setExpireDone(true);
                    })
                    .catch((caught: unknown) => {
                      setError(apiErrorMessage(caught, demoCopy.signInError));
                    });
                }}
              >
                {demoCopy.expireButton}
              </Button>
            </div>
            {expireDone ? (
              <p role="status" className="text-xs text-success-fg">
                {demoCopy.expireDone}
              </p>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
