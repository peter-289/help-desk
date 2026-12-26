import { describe, expect, it } from 'vitest';
import {
  formatCompactNumber,
  formatDateTime,
  formatDate,
  formatDuration,
  formatDurationMs,
  formatFileSize,
  formatHours,
  formatPercent,
  formatPriority,
  formatRelativeTime,
  formatTicketNumber,
  getInitials,
} from './format';
import {
  formatDateInTimeZone,
  formatDayKey,
  formatDuration as formatDurationDates,
  formatInTimeZone,
  formatTimeInZone,
  formatUtc,
} from './dates';
import { isSafeRelativePath, sanitizeNext } from './url';
import { redactPii } from './logger';
import { generateId, generateRequestId } from './ids';
import { getFocusableElements } from './a11y';

describe('format helpers', () => {
  it('formats ticket numbers', () => {
    expect(formatTicketNumber(10482)).toBe('HD-10482');
    expect(formatTicketNumber(42)).toBe('HD-00042');
  });

  it('formats relative times across units', () => {
    const now = new Date('2026-01-15T12:00:00Z');
    expect(formatRelativeTime(new Date('2026-01-15T11:59:30Z'), 'en-US', now)).toContain('second');
    expect(formatRelativeTime(new Date('2026-01-15T11:30:00Z'), 'en-US', now)).toBe('30 minutes ago');
    expect(formatRelativeTime(new Date('2026-01-15T10:00:00Z'), 'en-US', now)).toBe('2 hours ago');
    expect(formatRelativeTime(new Date('2026-01-13T12:00:00Z'), 'en-US', now)).toBe('2 days ago');
    expect(formatRelativeTime(new Date('2025-12-10T12:00:00Z'), 'en-US', now)).toContain('month');
    expect(formatRelativeTime(new Date('2023-12-10T12:00:00Z'), 'en-US', now)).toContain('year');
    expect(formatRelativeTime(new Date('2026-01-15T13:30:00Z'), 'en-US', now)).toBe('in 2 hours');
  });

  it('formats dates and times in a timezone', () => {
    const date = new Date('2026-01-15T12:00:00Z');
    expect(formatDateTime(date, 'en-US', 'UTC')).toContain('2026');
    expect(formatDate(date, 'en-US', 'UTC')).toContain('2026');
    expect(formatDate(date, 'en-US', 'UTC')).not.toContain(':');
    expect(formatUtc('2026-01-15T12:00:00Z')).toContain('2026');
    expect(formatInTimeZone(date, 'Africa/Nairobi')).toContain('2026');
    expect(formatDateInTimeZone(date, 'Africa/Nairobi')).toContain('2026');
    expect(formatTimeInZone('2026-01-15T12:00:00Z', 'Africa/Nairobi')).toBe('03:00 PM');
    expect(formatDayKey('2026-01-15T23:00:00Z', 'Africa/Nairobi')).toBe('2026-01-16');
  });

  it('formats durations and hours', () => {
    expect(formatDurationMs(45_000)).toBe('45s');
    expect(formatDurationMs(5 * 60_000)).toBe('5m');
    expect(formatDurationMs(3 * 3_600_000 + 25 * 60_000)).toBe('3h 25m');
    expect(formatDurationMs(2 * 86_400_000 + 3 * 3_600_000)).toBe('2d 3h');
    expect(formatDurationMs(-5)).toBe('0s');
    expect(formatDuration(new Date(0), new Date(3_600_000))).toBe('1h 0m');
    expect(formatDurationDates(new Date(0), new Date(90 * 60_000))).toBe('1h 30m');
    expect(formatHours(12.34)).toBe('12.3h');
  });

  it('formats compact numbers, percentages, file sizes and initials', () => {
    expect(formatCompactNumber(1200)).toBe('1.2K');
    expect(formatPercent(0.256)).toBe('25.6%');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1024)).toBe('1.0 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatFileSize(3 * 1024 * 1024 * 1024)).toBe('3.0 GB');
    expect(formatFileSize(2 * 1024 ** 4)).toBe('2.0 TB');
    expect(formatFileSize(2 * 1024 ** 5)).toBe('2048.0 TB');
    expect(getInitials('Wanjiru Mwangi')).toBe('WM');
    expect(getInitials('  ')).toBe('?');
    expect(getInitials('Cher')).toBe('C');
  });

  it('labels priorities', () => {
    expect(formatPriority(1)).toBe('Low');
    expect(formatPriority(2)).toBe('Normal');
    expect(formatPriority(3)).toBe('High');
    expect(formatPriority(4)).toBe('Urgent');
  });
});

describe('url helpers', () => {
  it('validates safe relative paths', () => {
    expect(isSafeRelativePath('/tickets')).toBe(true);
    expect(isSafeRelativePath('/tickets?status=open#top')).toBe(true);
    expect(isSafeRelativePath('https://evil.example')).toBe(false);
    expect(isSafeRelativePath('//evil.example')).toBe(false);
    expect(isSafeRelativePath('/\\evil')).toBe(false);
    expect(isSafeRelativePath('/%2f%2fevil')).toBe(false);
    expect(isSafeRelativePath('/tickets\n')).toBe(false);
    expect(isSafeRelativePath('javascript:alert(1)')).toBe(false);
    expect(isSafeRelativePath('/x://y')).toBe(false);
  });

  it('sanitizes next parameters', () => {
    expect(sanitizeNext('/queue')).toBe('/queue');
    expect(sanitizeNext('https://evil.example/x')).toBeNull();
    expect(sanitizeNext('//evil.example')).toBeNull();
    expect(sanitizeNext(null)).toBeNull();
    expect(sanitizeNext('')).toBeNull();
  });
});

describe('ids, logger and a11y helpers', () => {
  it('generates request ids and prefixed ids', () => {
    const requestId = generateRequestId();
    expect(requestId).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
    expect(generateId('tkt')).toMatch(/^tkt-[a-z0-9]+$/);
  });

  it('redacts emails from logs and strings', () => {
    expect(redactPii('contact jane.doe@demo.example now')).toBe('contact [redacted-email] now');
    expect(redactPii('no email here')).toBe('no email here');
  });

  it('finds focusable elements in a container', () => {
    document.body.innerHTML = `
      <div id="root">
        <a href="/x">link</a>
        <button>ok</button>
        <button disabled>no</button>
        <input />
        <textarea></textarea>
        <select></select>
        <div tabindex="0">tabbable</div>
        <div tabindex="-1">skip</div>
      </div>`;
    const root = document.getElementById('root');
    expect(root).not.toBeNull();
    const focusable = getFocusableElements(root as HTMLElement);
    expect(focusable).toHaveLength(6);
    document.body.innerHTML = '';
  });
});
