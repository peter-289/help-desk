import { cn } from '../../../lib/cn';
import { authCopy } from '../copy';
import { normalizeMfaCode } from '../password';
import { inputClassName } from './TextField';

export interface MfaCodeInputProps {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: (() => void) | undefined;
  error?: string | undefined;
  hint?: string | undefined;
}

export function MfaCodeInput({
  id,
  name,
  value,
  onChange,
  onBlur,
  error,
  hint,
}: MfaCodeInputProps) {
  const hintText = hint ?? authCopy.mfa.codeInputHint;
  const describedBy = [hintText ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter((item): item is string => item !== null)
    .join(' ');
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium text-primary">
        {authCopy.mfa.codeLabel}
      </label>
      <input
        id={id}
        name={name}
        value={value}
        onChange={(event) => onChange(normalizeMfaCode(event.currentTarget.value))}
        onPaste={(event) => {
          event.preventDefault();
          onChange(normalizeMfaCode(event.clipboardData.getData('text')));
        }}
        onBlur={onBlur}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        placeholder={authCopy.mfa.codePlaceholder}
        className={cn(
          inputClassName,
          'text-center font-mono text-lg tracking-widest',
          error ? 'border-danger-border' : '',
        )}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
      />
      <p id={`${id}-hint`} className="text-xs text-secondary">
        {hintText}
      </p>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
    </div>
  );
}
