import type {
  Complexity,
  IsoDateString,
  Permission,
  Principal,
  TicketActionId,
  UserId,
} from './types';
import type { TicketStatus } from './ticket-status';

export interface TicketActionInput {
  status: TicketStatus;
  complexity: Complexity;
  requesterId: UserId;
  assigneeId: UserId | null;
  resolvedAt: IsoDateString | null;
  allowedActions?: TicketActionId[];
  rounds?: number;
  hasOpenProposal?: boolean;
  scheduledStart?: IsoDateString | null;
}

export interface AvailableAction {
  id: TicketActionId;
  enabled: boolean;
  reason?: string;
  destructive?: boolean;
  needsReason?: boolean;
}

const TERMINAL_STATUSES: readonly TicketStatus[] = ['closed', 'cancelled'];
const MAX_ROUNDS = 3;
const REOPEN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function isTerminal(status: TicketStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function availableActions(
  ticket: TicketActionInput,
  principal: Principal,
  now: Date = new Date(),
): AvailableAction[] {
  const { status, complexity, requesterId, assigneeId, resolvedAt, rounds = 0 } = ticket;
  const isRequester = requesterId === principal.userId;
  const isAssignee = assigneeId === principal.userId;
  const isAdmin = principal.roles.includes('admin');
  const isStaff = principal.roles.includes('helper') || isAdmin;
  const terminal = isTerminal(status);
  const has = (permission: Permission): boolean => principal.permissions.includes(permission);
  const canRead =
    (has('ticket:read:own') && isRequester) ||
    (has('ticket:read:assigned') && isAssignee) ||
    (has('ticket:read:unassigned') && assigneeId === null) ||
    has('ticket:read:any');

  const make = (
    id: TicketActionId,
    enabled: boolean,
    reason?: string,
    options?: { destructive?: boolean; needsReason?: boolean },
  ): AvailableAction => ({
    id,
    enabled,
    ...(!enabled && reason ? { reason } : {}),
    ...(options?.destructive ? { destructive: true } : {}),
    ...(options?.needsReason ? { needsReason: true } : {}),
  });

  const result: AvailableAction[] = [];

  // claim
  const canClaim = has('ticket:claim:unassigned');
  let claimReason: string | undefined;
  if (!canClaim) claimReason = 'Requires claim permission';
  else if (status !== 'open') claimReason = 'Ticket must be open';
  else if (assigneeId !== null) claimReason = 'Ticket is already assigned';
  result.push(make('claim', canClaim && status === 'open' && assigneeId === null, claimReason));

  // assign
  const canAssign = isAdmin && has('ticket:assign');
  result.push(
    make(
      'assign',
      canAssign && !terminal,
      !canAssign ? 'Admin permission required' : terminal ? 'Ticket is read-only' : undefined,
    ),
  );

  // start
  const canStart = (isAssignee || isAdmin) && status === 'assigned';
  result.push(
    make(
      'start',
      canStart,
      !(isAssignee || isAdmin)
        ? 'Only the assignee or an admin can start'
        : status !== 'assigned'
          ? 'Ticket must be assigned'
          : undefined,
    ),
  );

  // classify
  const classifyStatuses: readonly TicketStatus[] = ['in_progress', 'awaiting_user', 'scheduling'];
  const canClassify = (isAssignee || isAdmin) && classifyStatuses.includes(status);
  result.push(
    make(
      'classify',
      canClassify,
      !(isAssignee || isAdmin)
        ? 'Only the assignee or an admin can classify'
        : !classifyStatuses.includes(status)
          ? 'Ticket cannot be classified in its current status'
          : undefined,
    ),
  );

  // publish_solution
  let publishReason: string | undefined;
  if (!(isAssignee || isAdmin)) publishReason = 'Only the assignee or an admin can publish a solution';
  else if (status !== 'in_progress') publishReason = 'Ticket must be in progress';
  else if (complexity === 'unassessed') publishReason = 'Classify as simple first';
  else if (complexity === 'complex') publishReason = 'Complex tickets are handled with an on-site visit';
  result.push(
    make(
      'publish_solution',
      (isAssignee || isAdmin) && status === 'in_progress' && complexity === 'simple',
      publishReason,
    ),
  );

  // confirm_resolved / report_still_broken
  const canConfirm = isRequester && status === 'awaiting_user';
  result.push(
    make(
      'confirm_resolved',
      canConfirm,
      !isRequester
        ? 'Only the requester can confirm resolution'
        : status !== 'awaiting_user'
          ? 'Ticket must be awaiting the requester'
          : undefined,
    ),
  );
  result.push(
    make(
      'report_still_broken',
      canConfirm,
      !isRequester
        ? 'Only the requester can report that it is still broken'
        : status !== 'awaiting_user'
          ? 'Ticket must be awaiting the requester'
          : undefined,
    ),
  );

  // propose_slots
  const canProposeRole = isAssignee || isAdmin;
  const proposeAllowed = canProposeRole && status === 'scheduling' && (rounds < MAX_ROUNDS || isAdmin);
  let proposeReason: string | undefined;
  if (!canProposeRole) proposeReason = 'Only the assignee or an admin can propose slots';
  else if (status !== 'scheduling') proposeReason = 'Ticket must be scheduling';
  else if (rounds >= MAX_ROUNDS && !isAdmin)
    proposeReason = 'Maximum 3 rounds reached; an admin must step in';
  result.push(make('propose_slots', proposeAllowed, proposeReason));

  // accept_slot
  const acceptAllowed = isRequester && status === 'scheduling' && ticket.hasOpenProposal === true;
  result.push(
    make(
      'accept_slot',
      acceptAllowed,
      !isRequester
        ? 'Only the requester can accept a slot'
        : status !== 'scheduling'
          ? 'Ticket must be scheduling'
          : !ticket.hasOpenProposal
            ? 'There is no open proposal to accept'
            : undefined,
    ),
  );

  // counter_propose
  const canCounterRole = isRequester || isAssignee || isAdmin;
  const counterAllowed =
    canCounterRole && status === 'scheduling' && (rounds < MAX_ROUNDS || isAdmin);
  let counterReason: string | undefined;
  if (!canCounterRole) counterReason = 'Only the requester, assignee or admin can counter-propose';
  else if (status !== 'scheduling') counterReason = 'Ticket must be scheduling';
  else if (rounds >= MAX_ROUNDS && !isAdmin)
    counterReason = 'Maximum 3 rounds reached; an admin must step in';
  result.push(make('counter_propose', counterAllowed, counterReason));

  // record_outcome
  const slotStarted = ticket.scheduledStart
    ? new Date(ticket.scheduledStart).getTime() <= now.getTime()
    : false;
  const canRecordRole = isAssignee || isAdmin;
  const recordAllowed = canRecordRole && status === 'scheduled' && slotStarted;
  let recordReason: string | undefined;
  if (!canRecordRole) recordReason = 'Only the assignee or an admin can record the visit outcome';
  else if (status !== 'scheduled') recordReason = 'Ticket must be scheduled';
  else if (!slotStarted) recordReason = 'The scheduled visit has not started yet';
  result.push(make('record_outcome', recordAllowed, recordReason));

  // resolve
  let resolveAllowed = false;
  let resolveReason: string | undefined;
  if (isAdmin) {
    resolveAllowed = !terminal;
    if (terminal) resolveReason = 'Ticket is read-only';
  } else if (isAssignee) {
    resolveAllowed = ['in_progress', 'awaiting_user', 'scheduled'].includes(status);
    if (!resolveAllowed) resolveReason = 'Ticket cannot be resolved in its current status';
  } else {
    resolveReason = 'Only the assignee or an admin can resolve';
  }
  result.push(make('resolve', resolveAllowed, resolveReason));

  // reopen
  let reopenAllowed = false;
  let reopenReason: string | undefined;
  if (!isRequester) {
    reopenReason = 'Only the requester can reopen';
  } else if (status !== 'resolved') {
    reopenReason = 'Only resolved tickets can be reopened';
  } else if (!resolvedAt) {
    reopenReason = 'Resolution time is unknown';
  } else {
    const diff = now.getTime() - new Date(resolvedAt).getTime();
    if (diff >= 0 && diff <= REOPEN_WINDOW_MS) {
      reopenAllowed = true;
    } else {
      reopenReason = 'Reopen window has passed; create a follow-up ticket';
    }
  }
  result.push(make('reopen', reopenAllowed, reopenReason));

  // create_follow_up
  const followUpAllowed = isRequester && ['resolved', 'closed'].includes(status);
  result.push(
    make(
      'create_follow_up',
      followUpAllowed,
      !isRequester
        ? 'Only the requester can create a follow-up'
        : !['resolved', 'closed'].includes(status)
          ? 'Ticket must be resolved or closed'
          : undefined,
    ),
  );

  // cancel
  const cancelAdmin = isAdmin && has('ticket:cancel:any') && !terminal;
  const cancelOwner =
    isRequester && has('ticket:cancel:own') && !terminal && status !== 'resolved';
  let cancelReason: string | undefined;
  if (terminal) cancelReason = 'Ticket is read-only';
  else if (!cancelAdmin && !cancelOwner) {
    cancelReason = isRequester
      ? 'Ticket can only be cancelled before resolution'
      : 'You cannot cancel this ticket';
  }
  result.push(
    make('cancel', cancelAdmin || cancelOwner, cancelReason, {
      destructive: true,
      needsReason: true,
    }),
  );

  // comment / attach
  const canInteract = canRead && !terminal;
  result.push(
    make(
      'comment',
      canInteract,
      !canRead ? 'You do not have access to this ticket' : terminal ? 'Ticket is read-only' : undefined,
    ),
  );
  result.push(
    make(
      'attach',
      canInteract,
      !canRead ? 'You do not have access to this ticket' : terminal ? 'Ticket is read-only' : undefined,
    ),
  );

  // comment_internal
  const canInternal = canRead && isStaff && !terminal;
  result.push(
    make(
      'comment_internal',
      canInternal,
      !isStaff
        ? 'Only staff can add internal notes'
        : !canRead
          ? 'You do not have access to this ticket'
          : terminal
            ? 'Ticket is read-only'
            : undefined,
    ),
  );

  // link
  result.push(
    make(
      'link',
      (isAssignee || isAdmin) && !terminal,
      !(isAssignee || isAdmin)
        ? 'Only the assignee or an admin can link tickets'
        : terminal
          ? 'Ticket is read-only'
          : undefined,
    ),
  );

  if (ticket.allowedActions !== undefined) {
    const allowed = new Set(ticket.allowedActions);
    return result.map((action) => {
      if (!action.enabled) return action;
      if (allowed.has(action.id)) return action;
      return { ...action, enabled: false, reason: 'Not allowed by the server' };
    });
  }

  return result;
}
