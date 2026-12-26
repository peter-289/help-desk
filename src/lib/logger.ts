type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const emailRegex = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export function redactPii(input: string): string {
  return input.replace(emailRegex, '[redacted-email]');
}

function isProduction(): boolean {
  return import.meta.env.PROD === true;
}

export function log(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
  if (isProduction() && (level === 'debug' || level === 'info')) {
    return;
  }
  const safeMessage = redactPii(message);
  const safeMeta = meta
    ? (JSON.parse(
        JSON.stringify(meta, (_key, value: unknown) => {
          if (typeof value === 'string') {
            return redactPii(value);
          }
          return value;
        }),
      ) as Record<string, unknown>)
    : undefined;

  if (level === 'error') {
    console.error(safeMessage, safeMeta ?? '');
  } else if (level === 'warn') {
    console.warn(safeMessage, safeMeta ?? '');
  } else if (level === 'info') {
    console.info(safeMessage, safeMeta ?? '');
  } else {
    console.debug(safeMessage, safeMeta ?? '');
  }
}
