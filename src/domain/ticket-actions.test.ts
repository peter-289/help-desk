import { describe, expect, it } from 'vitest';
import { resolvePermissions } from './permissions';
import { availableActions, type TicketActionInput } from './ticket-actions';
import { TICKET_STATUSES, type TicketStatus } from './ticket-status';
import type { Principal, Role, TicketActionId, UserId } from './types';

const REQUESTER_ID = 'u-requester' as UserId;
const OTHER_REQUESTER_ID = 'u-other' as UserId;
const HELPER_ID = 'u-helper' as UserId;
const OTHER_HELPER_ID = 'u-other-helper' as UserId;
const ADMIN_ID = 'u-admin' as UserId;

function principal(userId: UserId, roles: Role[]): Principal {
  return {
    userId,
    email: `${userId}@demo.example`,
    displayName: userId,
    roles,
    permissions: resolvePermissions(roles),
    mfaEnabled: roles.includes('helper') || roles.includes('admin'),
    mfaVerifiedAt: null,
    emailVerified: true,
    timezone: 'Africa/Nairobi',
  };
}

const owner = principal(REQUESTER_ID, ['requester']);
const otherRequester = principal(OTHER_REQUESTER_ID, ['requester']);
const assignee = principal(HELPER_ID, ['helper']);
const otherHelper = principal(OTHER_HELPER_ID, ['helper']);
const admin = principal(ADMIN_ID, ['admin']);

const NOW = new Date('2026-01-15T12:00:00.000Z');

function ticketFor(status: TicketStatus, overrides: Partial<TicketActionInput> = {}): TicketActionInput {
  return {
    status,
    complexity: 'simple',
    requesterId: REQUESTER_ID,
    assigneeId: status === 'open' ? null : HELPER_ID,
    resolvedAt: status === 'resolved' ? '2026-01-13T12:00:00.000Z' : null,
    rounds: 0,
    hasOpenProposal: status === 'scheduling',
    scheduledStart: status === 'scheduled' ? '2026-01-15T10:00:00.000Z' : null,
    ...overrides,
  };
}

function enabledIds(ticket: TicketActionInput, actor: Principal): TicketActionId[] {
  return availableActions(ticket, actor, NOW)
    .filter((action) => action.enabled)
    .map((action) => action.id)
    .sort();
}

// Table-driven expected enabled actions for every status and persona.
const EXPECTED: Record<TicketStatus, Record<string, TicketActionId[]>> = {
  open: {
    owner: ['attach', 'cancel', 'comment'],
    otherRequester: [],
    assignee: ['attach', 'claim', 'comment', 'comment_internal'],
    otherHelper: ['attach', 'claim', 'comment', 'comment_internal'],
    admin: ['assign', 'attach', 'cancel', 'comment', 'comment_internal', 'link', 'resolve'],
  },
  assigned: {
    owner: ['attach', 'cancel', 'comment'],
    otherRequester: [],
    assignee: ['attach', 'comment', 'comment_internal', 'link', 'start'],
    otherHelper: [],
    admin: ['assign', 'attach', 'cancel', 'comment', 'comment_internal', 'link', 'resolve', 'start'],
  },
  in_progress: {
    owner: ['attach', 'cancel', 'comment'],
    otherRequester: [],
    assignee: [
      'attach',
      'classify',
      'comment',
      'comment_internal',
      'link',
      'publish_solution',
      'resolve',
    ],
    otherHelper: [],
    admin: [
      'assign',
      'attach',
      'cancel',
      'classify',
      'comment',
      'comment_internal',
      'link',
      'publish_solution',
      'resolve',
    ],
  },
  awaiting_user: {
    owner: ['attach', 'cancel', 'comment', 'confirm_resolved', 'report_still_broken'],
    otherRequester: [],
    assignee: ['attach', 'classify', 'comment', 'comment_internal', 'link', 'resolve'],
    otherHelper: [],
    admin: ['assign', 'attach', 'cancel', 'classify', 'comment', 'comment_internal', 'link', 'resolve'],
  },
  scheduling: {
    owner: ['accept_slot', 'attach', 'cancel', 'comment', 'counter_propose'],
    otherRequester: [],
    assignee: [
      'attach',
      'classify',
      'comment',
      'comment_internal',
      'counter_propose',
      'link',
      'propose_slots',
    ],
    otherHelper: [],
    admin: [
      'assign',
      'attach',
      'cancel',
      'classify',
      'comment',
      'comment_internal',
      'counter_propose',
      'link',
      'propose_slots',
      'resolve',
    ],
  },
  scheduled: {
    owner: ['attach', 'cancel', 'comment'],
    otherRequester: [],
    assignee: ['attach', 'comment', 'comment_internal', 'link', 'record_outcome', 'resolve'],
    otherHelper: [],
    admin: [
      'assign',
      'attach',
      'cancel',
      'comment',
      'comment_internal',
      'link',
      'record_outcome',
      'resolve',
    ],
  },
  resolved: {
    owner: ['attach', 'comment', 'create_follow_up', 'reopen'],
    otherRequester: [],
    assignee: ['attach', 'comment', 'comment_internal', 'link'],
    otherHelper: [],
    admin: ['assign', 'attach', 'cancel', 'comment', 'comment_internal', 'link', 'resolve'],
  },
  closed: {
    owner: ['create_follow_up'],
    otherRequester: [],
    assignee: [],
    otherHelper: [],
    admin: [],
  },
  cancelled: {
    owner: [],
    otherRequester: [],
    assignee: [],
    otherHelper: [],
    admin: [],
  },
};

describe('availableActions status/persona matrix', () => {
  for (const status of TICKET_STATUSES) {
    it(`returns every action with reasons for ${status}`, () => {
      const actions = availableActions(ticketFor(status), owner, NOW);
      expect(actions.length).toBeGreaterThanOrEqual(17);
      for (const action of actions) {
        if (!action.enabled) {
          expect(action.reason, `${action.id} should explain disabled state`).toBeTruthy();
        } else {
          expect(action.reason).toBeUndefined();
        }
      }
    });

    for (const [persona, actor] of Object.entries({
      owner,
      otherRequester,
      assignee,
      otherHelper,
      admin,
    })) {
      it(`matches the expected enabled actions for ${status} / ${persona}`, () => {
        expect(enabledIds(ticketFor(status), actor)).toEqual(EXPECTED[status][persona]);
      });
    }
  }

  it('marks cancel as destructive and reason-requiring', () => {
    const cancel = availableActions(ticketFor('open'), owner, NOW).find((a) => a.id === 'cancel');
    expect(cancel).toMatchObject({ enabled: true, destructive: true, needsReason: true });
  });
});

describe('availableActions rules', () => {
  it('disables publish_solution with a reason when complexity is unassessed', () => {
    const action = availableActions(ticketFor('in_progress', { complexity: 'unassessed' }), assignee, NOW).find(
      (a) => a.id === 'publish_solution',
    );
    expect(action).toMatchObject({ enabled: false, reason: 'Classify as simple first' });
  });

  it('disables publish_solution for complex tickets', () => {
    const action = availableActions(ticketFor('in_progress', { complexity: 'complex' }), assignee, NOW).find(
      (a) => a.id === 'publish_solution',
    );
    expect(action?.enabled).toBe(false);
    expect(action?.reason).toContain('Complex tickets');
  });

  it('requires a requester-relevant status for acceptance', () => {
    const action = availableActions(ticketFor('scheduling', { hasOpenProposal: false }), owner, NOW).find(
      (a) => a.id === 'accept_slot',
    );
    expect(action).toMatchObject({ enabled: false, reason: 'There is no open proposal to accept' });
  });

  it('blocks slot proposals at 3 rounds for helpers and allows admins to step in', () => {
    const round3 = ticketFor('scheduling', { rounds: 3 });
    const helperPropose = availableActions(round3, assignee, NOW).find((a) => a.id === 'propose_slots');
    const helperCounter = availableActions(round3, assignee, NOW).find((a) => a.id === 'counter_propose');
    const requesterCounter = availableActions(round3, owner, NOW).find((a) => a.id === 'counter_propose');
    expect(helperPropose?.enabled).toBe(false);
    expect(helperPropose?.reason).toContain('Maximum 3 rounds');
    expect(helperCounter?.enabled).toBe(false);
    expect(requesterCounter?.enabled).toBe(false);
    expect(enabledIds(round3, admin)).toEqual(EXPECTED.scheduling.admin);
  });

  it('records outcome only after the scheduled slot has started', () => {
    const future = ticketFor('scheduled', { scheduledStart: '2026-01-15T13:00:00.000Z' });
    const action = availableActions(future, assignee, NOW).find((a) => a.id === 'record_outcome');
    expect(action).toMatchObject({ enabled: false, reason: 'The scheduled visit has not started yet' });
  });

  it('opens the reopen window for exactly 7 days', () => {
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    const atBoundary = ticketFor('resolved', {
      resolvedAt: new Date(NOW.getTime() - sevenDays).toISOString(),
    });
    const pastBoundary = ticketFor('resolved', {
      resolvedAt: new Date(NOW.getTime() - sevenDays - 1).toISOString(),
    });
    expect(enabledIds(atBoundary, owner)).toContain('reopen');
    const expired = availableActions(pastBoundary, owner, NOW).find((a) => a.id === 'reopen');
    expect(expired?.enabled).toBe(false);
    expect(expired?.reason).toContain('create a follow-up');
    expect(enabledIds(pastBoundary, owner)).toContain('create_follow_up');
  });

  it('disables reopen when resolvedAt is missing', () => {
    const missing = ticketFor('resolved', { resolvedAt: null });
    const action = availableActions(missing, owner, NOW).find((a) => a.id === 'reopen');
    expect(action).toMatchObject({ enabled: false, reason: 'Resolution time is unknown' });
  });

  it('only disables comment and attach for terminal statuses', () => {
    for (const status of ['closed', 'cancelled'] as const) {
      const actions = availableActions(ticketFor(status), owner, NOW);
      expect(actions.find((a) => a.id === 'comment')?.enabled).toBe(false);
      expect(actions.find((a) => a.id === 'attach')?.enabled).toBe(false);
      expect(actions.find((a) => a.id === 'comment')?.reason).toBe('Ticket is read-only');
    }
  });

  it('overrides computed actions with server allowedActions when present', () => {
    const ticket = ticketFor('in_progress', { allowedActions: ['resolve', 'comment'] });
    const actions = availableActions(ticket, assignee, NOW);
    const enabled = actions.filter((action) => action.enabled).map((action) => action.id);
    expect(enabled.sort()).toEqual(['comment', 'resolve']);
    const blocked = actions.find((a) => a.id === 'publish_solution');
    expect(blocked).toMatchObject({ enabled: false, reason: 'Not allowed by the server' });
  });

  it('does not re-enable actions already disabled when applying server allowedActions', () => {
    const ticket = ticketFor('open', { allowedActions: ['resolve'] });
    const resolve = availableActions(ticket, otherRequester, NOW).find((a) => a.id === 'resolve');
    expect(resolve?.enabled).toBe(false);
    expect(resolve?.reason).not.toBe('Not allowed by the server');
  });

  it('explains permission-based denials', () => {
    const ticket = ticketFor('open');
    expect(enabledIds(ticket, otherRequester)).toEqual([]);
    expect(availableActions(ticket, otherRequester, NOW).find((a) => a.id === 'comment')?.reason).toBe(
      'You do not have access to this ticket',
    );
    expect(availableActions(ticket, owner, NOW).find((a) => a.id === 'start')?.reason).toBe(
      'Only the assignee or an admin can start',
    );
    expect(availableActions(ticket, admin, NOW).find((a) => a.id === 'start')?.reason).toBe(
      'Ticket must be assigned',
    );
    expect(
      availableActions(ticketFor('resolved'), owner, NOW).find((a) => a.id === 'cancel')?.reason,
    ).toBe('Ticket can only be cancelled before resolution');
    expect(availableActions(ticket, otherRequester, NOW).find((a) => a.id === 'cancel')?.reason).toBe(
      'You cannot cancel this ticket',
    );
    expect(availableActions(ticket, admin, NOW).find((a) => a.id === 'create_follow_up')?.reason).toBe(
      'Only the requester can create a follow-up',
    );
    expect(availableActions(ticket, owner, NOW).find((a) => a.id === 'assign')?.reason).toBe(
      'Admin permission required',
    );
  });

  it('allows requester cancellation before resolution but not once resolved', () => {
    expect(enabledIds(ticketFor('in_progress'), owner)).toContain('cancel');
    expect(enabledIds(ticketFor('resolved'), owner)).not.toContain('cancel');
  });

  it('handles cancelled admin cancellation and resolve', () => {
    expect(enabledIds(ticketFor('cancelled'), admin)).toEqual([]);
  });
});
