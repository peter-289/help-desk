import { formatDate, formatDateTime, formatDurationMs } from './format';

export function formatUtc(utcDateString: string, locale = 'en-US'): string {
  return formatDateTime(new Date(utcDateString), locale, 'UTC');
}

export function formatInTimeZone(date: Date, timeZone: string, locale = 'en-US'): string {
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(date);
}

export function formatDateInTimeZone(date: Date, timeZone: string, locale = 'en-US'): string {
  return formatDate(date, locale, timeZone);
}

export function formatDuration(start: Date, end: Date): string {
  return formatDurationMs(end.getTime() - start.getTime());
}

export function formatTimeInZone(
  iso: string,
  timeZone: string,
  locale = 'en-US',
  options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' },
): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(new Date(iso));
}

export function formatDayKey(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).formatToParts(new Date(iso));
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}
