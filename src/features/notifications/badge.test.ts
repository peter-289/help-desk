import { describe, expect, it } from 'vitest';
import { formatUnreadBadge } from './badge';

describe('formatUnreadBadge', () => {
  it('shows the exact count up to nine', () => {
    expect(formatUnreadBadge(0)).toBe('0');
    expect(formatUnreadBadge(3)).toBe('3');
    expect(formatUnreadBadge(9)).toBe('9');
  });

  it('caps double-digit counts at 9+', () => {
    expect(formatUnreadBadge(10)).toBe('9+');
    expect(formatUnreadBadge(42)).toBe('9+');
  });

  it('never renders a negative count', () => {
    expect(formatUnreadBadge(-2)).toBe('0');
  });
});
