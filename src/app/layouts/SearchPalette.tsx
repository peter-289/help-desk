import { useRef, useState, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog } from '../../ui';
import { shellCopy } from './copy';

export interface SearchRoute {
  label: string;
  route: string;
}

export interface SearchPaletteProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  routes: SearchRoute[];
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}

export function SearchPalette({ open, onOpenChange, routes, returnFocusRef }: SearchPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigatedRef = useRef(false);
  const navigate = useNavigate();

  const normalized = query.trim().toLowerCase();
  const results = routes.filter((route) =>
    normalized ? route.label.toLowerCase().includes(normalized) : true,
  );

  const closeAndFocusReturn = () => {
    onOpenChange(false);
    returnFocusRef.current?.focus();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={shellCopy.search}
      className="shell-dialog-content"
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        inputRef.current?.focus();
      }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (navigatedRef.current) {
          navigatedRef.current = false;
          document.getElementById('main-content')?.focus();
          return;
        }
        returnFocusRef.current?.focus();
      }}
    >
      <div className="mt-3 space-y-3">
        <label htmlFor="global-search-input" className="sr-only">
          {shellCopy.searchPlaceholder}
        </label>
        <input
          ref={inputRef}
          id="global-search-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              closeAndFocusReturn();
            }
          }}
          placeholder={shellCopy.searchPlaceholder}
          className="w-full rounded-md border border-default bg-canvas px-3 py-2 text-sm text-primary placeholder:text-tertiary"
        />
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {results.length > 0 ? (
            results.map((route) => (
              <li key={route.route}>
                <button
                  type="button"
                  onClick={() => {
                    navigatedRef.current = true;
                    setQuery('');
                    onOpenChange(false);
                    navigate(route.route);
                  }}
                  className="w-full rounded-sm px-2 py-2 text-start text-sm text-primary hover:bg-subtle"
                >
                  {route.label}
                </button>
              </li>
            ))
          ) : (
            <li className="px-2 py-1.5 text-sm text-secondary">{shellCopy.searchNoResults}</li>
          )}
        </ul>
      </div>
    </Dialog>
  );
}
