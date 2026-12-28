import { Link } from 'react-router-dom';
import { Clock, RotateCcw } from 'lucide-react';
import { useDemoActions } from '../../features/demo';
import { shellCopy } from './copy';

export function DemoBanner() {
  const demoActions = useDemoActions();

  return (
    <div
      role="region"
      aria-label="Demo mode"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 border-b border-info-border bg-info-bg px-3 py-2 text-xs text-info-fg sm:text-sm"
    >
      <span>{shellCopy.demoBanner}</span>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            void demoActions.reset();
          }}
          className="inline-flex items-center gap-1 rounded-sm border border-info-border bg-canvas px-2 py-1 text-xs font-medium text-info-fg hover:bg-info-bg"
        >
          <RotateCcw aria-hidden="true" className="size-3.5" />
          {shellCopy.resetDemo}
        </button>
        <button
          type="button"
          onClick={() => {
            void demoActions.expireSession();
          }}
          className="inline-flex items-center gap-1 rounded-sm border border-info-border bg-canvas px-2 py-1 text-xs font-medium text-info-fg hover:bg-info-bg"
        >
          <Clock aria-hidden="true" className="size-3.5" />
          {shellCopy.expireSession}
        </button>
        <Link to="/demo" className="font-medium underline underline-offset-2">
          {shellCopy.learnMore}
        </Link>
      </div>
    </div>
  );
}
