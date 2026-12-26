import type { TicketStatus } from './ticket-status';
import type { Permission, Role } from './types';
import { resolvePermissions } from './permissions';

export type TicketActionId =
  | 'claim'
  | 'assign'
  | 'start'
  | 'classify'
  | 'publish_solution'
  | 'confirm_resolved'
  | 'report_still_broken'
  | 'propose_slots'
  | 'accept_slot'
  | 'counter_propose'
  | 'record_outcome'
  | 'resolve'
  | 'reopen'
  | 'create_follow_up'
  | 'cancel'
  | 'comment'
  | 'attach'
  | 'comment_internal'
  | 'link';

export interface AvailableAction {
  id: TicketActionId;
  enabled: boolean;
  reason?: string;
  destructive?: boolean;
  needsReason?: boolean;
}

export interface TicketActionContext {
  status: TicketStatus;
  roles: Role[];
  permissions?: Permission[];
  isAssignee?: boolean;
  isRequester?: boolean;
  rounds?: number;
  resolvedAt?: string;
  now?: Date;
  allowedActions?: TicketActionId[];
}

function hasPermission(permissions: Permission[], permission: Permission): boolean {
  return permissions.includes(permission);
}

export function availableActions(context: TicketActionContext): AvailableAction[] {
  const {
    status,
    roles,
    permissions: serverPermissions,
    isAssignee = false,
    isRequester = false,
    rounds = 0,
    resolvedAt,
    now = new Date(),
    allowedActions,
  } = context;

  const permissions = resolvePermissions(roles, serverPermissions);
  const isAdmin = roles.includes('admin');
  const isStaff = roles.includes('helper') || isAdmin;
  const terminal = status === 'closed' || status === 'cancelled';

  const make = (
    id: TicketActionId,
    enabled: boolean,
    reason?: string,
    options?: { destructive?: boolean; needsReason?: boolean },
  ): AvailableAction => ({
    id,
    enabled,
    ...(reason ? { reason } : {}),
    ...(options?.destructive ? { destructive: true } : {}),
    ...(options?.needsReason ? { needsReason: true } : {}),
  });

  const result: AvailableAction[] = [];

  // claim
  const canClaim = hasPermission(permissions, 'ticket:claim:unassigned');
  result.push(
    make(
      'claim',
      canClaim && status === 'open' && !isAssignee,
      !canClaim
        ? 'Requires claim permission'
        : status !== 'open'
          ? 'Ticket must be open'
          : 'Ticket already assigned',
    ),
  );

  // assign
  const canAssign = isAdmin && hasPermission(permissions, 'ticket:assign');
  result.push(
    make(
      'assign',
      canAssign && !terminal,
      !canAssign ? 'Admin only' : terminal ? 'Ticket is closed' : undefined,
    ),
  );

  // start
  const canStart = (isAssignee || isAdmin) && status === 'assigned';
  result.push(
    make(
      'start',
      canStart,
      status !== 'assigned'
        ? 'Ticket must be assigned'
        : !(isAssignee || isAdmin)
          ? 'Assignee or admin only'
          : undefined,
    ),
  );

  // classify
  const canClassify =
    (isAssignee || isAdmin) && ['in_progress', 'awaiting_user', 'scheduling'].includes(status);
  result.push(
    make(
      'classify',
      canClassify,
      !(isAssignee || isAdmin)
        ? 'Assignee or admin only'
        : !['in_progress', 'awaiting_user', 'scheduling'].includes(status)
          ? 'Ticket status does not allow classification'
          : undefined,
    ),
  );

  // publish_solution
  const canPublish = (isAssignee || isAdmin) && status === 'in_progress';
  result.push(
    make(
      'publish_solution',
      canPublish,
      !(isAssignee || isAdmin)
        ? 'Assignee or admin only'
        : status !== 'in_progress'
          ? 'Ticket must be in progress'
          : undefined,
    ),
  );

  // confirm_resolved / report_still_broken
  const canConfirm = isRequester && status === 'awaiting_user';
  result.push(
    make(
      'confirm_resolved',
      canConfirm,
      !isRequester
        ? 'Requester only'
        : status !== 'awaiting_user'
          ? 'Ticket must be awaiting user'
          : undefined,
    ),
  );
  result.push(
    make(
      'report_still_broken',
      canConfirm,
      !isRequester
        ? 'Requester only'
        : status !== 'awaiting_user'
          ? 'Ticket must be awaiting user'
          : undefined,
    ),
  );

  // propose_slots
  const canPropose = (isAssignee || isAdmin) && status === 'scheduling';
  result.push(
    make(
      'propose_slots',
      canPropose && rounds < 3,
      !(isAssignee || isAdmin)
        ? 'Assignee or admin only'
        : status !== 'scheduling'
          ? 'Ticket must be scheduling'
          : rounds >= 3
            ? 'Maximum rounds reached; admin required'
            : undefined,
    ),
  );

  // accept_slot
  const canAccept = isRequester && status === 'scheduling';
  result.push(
    make(
      'accept_slot',
      canAccept,
      !isRequester
        ? 'Requester only'
        : status !== 'scheduling'
          ? 'Ticket must be scheduling'
          : undefined,
    ),
  );

  // counter_propose
  const canCounter = (isRequester || isAssignee || isAdmin) && status === 'scheduling';
  result.push(
    make(
      'counter_propose',
      canCounter && rounds < 3,
      !canCounter
        ? 'Requester, assignee or admin only'
        : rounds >= 3
          ? 'Maximum rounds reached; admin required'
          : undefined,
    ),
  );

  // record_outcome
  const canRecordOutcome = (isAssignee || isAdmin) && status === 'scheduled';
  result.push(
    make(
      'record_outcome',
      canRecordOutcome,
      !(isAssignee || isAdmin)
        ? 'Assignee or admin only'
        : status !== 'scheduled'
          ? 'Ticket must be scheduled'
          : undefined,
    ),
  );

  // resolve
  const canResolve =
    (isAssignee || isAdmin) && ['in_progress', 'awaiting_user', 'scheduled'].includes(status);
  result.push(
    make(
      'resolve',
      canResolve,
      !(isAssignee || isAdmin)
        ? 'Assignee or admin only'
        : !['in_progress', 'awaiting_user', 'scheduled'].includes(status)
          ? 'Ticket status does not allow resolution'
          : undefined,
    ),
  );

  // reopen
  let reopenEnabled = false;
  let reopenReason: string | undefined = 'Requester only';
  if (isRequester) {
    if (status !== 'resolved') {
      reopenReason = 'Ticket must be resolved';
    } else if (!resolvedAt) {
      reopenReason = 'Resolution time unknown';
    } else {
      const resolvedDate = new Date(resolvedAt);
      const diffDays = (now.getTime() - resolvedDate.getTime()) / 86_400_000;
      if (diffDays <= 7) {
        reopenEnabled = true;
        reopenReason = undefined;
      } else {
        reopenReason = 'Reopen window has passed; create a follow-up ticket';
      }
    }
  }
  result.push(make('reopen', reopenEnabled, reopenReason));

  // create_follow_up
  const canFollowUp = isRequester && ['resolved', 'closed'].includes(status);
  result.push(
    make(
      'create_follow_up',
      canFollowUp,
      !isRequester
        ? 'Requester only'
        : !['resolved', 'closed'].includes(status)
          ? 'Ticket must be resolved or closed'
          : undefined,
    ),
  );

  // cancel
  const canCancelAdmin = isAdmin && hasPermission(permissions, 'ticket:cancel:any');
  const canCancelOwner =
    isRequester &&
    hasPermission(permissions, 'ticket:cancel:own') &&
    !['resolved', 'closed', 'cancelled'].includes(status);
  result.push(
    make(
      'cancel',
      (canCancelAdmin || canCancelOwner) && !terminal,
      terminal
        ? 'Terminal tickets cannot be cancelled'
        : !(canCancelAdmin || canCancelOwner)
          ? 'Not allowed to cancel this ticket'
          : undefined,
      { destructive: true, needsReason: true },
    ),
  );

  // comment / attach / comment_internal / link
  const canComment =
    !terminal &&
    (hasPermission(permissions, 'ticket:comment:own') ||
      hasPermission(permissions, 'ticket:comment:assigned') ||
      hasPermission(permissions, 'ticket:comment:any'));
  result.push(
    make(
      'comment',
      canComment,
      !canComment ? 'Not allowed to comment' : terminal ? 'Ticket is closed' : undefined,
    ),
  );
  result.push(
    make(
      'attach',
      canComment,
      !canComment ? 'Not allowed to attach files' : terminal ? 'Ticket is closed' : undefined,
    ),
  );
  result.push(
    make(
      'comment_internal',
      !terminal && (isStaff || isAdmin),
      !(isStaff || isAdmin) ? 'Staff only' : terminal ? 'Ticket is closed' : undefined,
    ),
  );
  result.push(
    make(
      'link',
      (isAssignee || isAdmin) && !terminal,
      !(isAssignee || isAdmin)
        ? 'Assignee or admin only'
        : terminal
          ? 'Ticket is closed'
          : undefined,
    ),
  );

  if (allowedActions && allowedActions.length > 0) {
    const allowed = new Set(allowedActions);
    return result.map((action) => ({
      ...action,
      enabled: allowed.has(action.id),
      ...(allowed.has(action.id) ? {} : { reason: action.reason ?? 'Not allowed by server' }),
    }));
  }

  return result;
}
