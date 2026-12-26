import { describe, expect, it } from 'vitest';
import { resolvePermissions } from './permissions';

describe('resolvePermissions', () => {
  it('merges additive roles', () => {
    const permissions = resolvePermissions(['requester', 'helper']);
    expect(permissions).toContain('ticket:create');
    expect(permissions).toContain('ticket:claim:unassigned');
  });
});
