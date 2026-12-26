import type {
  Appointment,
  AppointmentId,
  Attachment,
  AttachmentId,
  AuditEntry,
  AuditEntryId,
  Category,
  CategoryId,
  Comment,
  CommentId,
  DailyStat,
  IsoDateString,
  Notification,
  NotificationId,
  Session,
  SlotId,
  SlotProposal,
  SolutionStep,
  SolutionVersion,
  SolutionVersionId,
  Ticket,
  TicketEvent,
  TicketEventId,
  TicketId,
  TicketStatus,
  UserId,
} from '../../domain';
import { resolvePermissions } from '../../domain';
import type { SimulatedEmail } from '../ports';
import {
  computeAuditHash,
  DEMO_PASSWORD,
  MOCK_DB_VERSION,
  type BaselineResolution,
  type MockDb,
  type StoredUser,
} from './store';

function asId<T extends string>(value: string): T {
  return value as T;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 3_600_000);
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function atUtcDayTime(base: Date, dayOffset: number, hours: number, minutes = 0): Date {
  return new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + dayOffset, hours, minutes, 0, 0),
  );
}

const CORE_PEOPLE: Array<{
  id: string;
  displayName: string;
  email: string;
  department: string;
  roles: ('requester' | 'helper' | 'admin')[];
}> = [
  {
    id: 'u-wanjiru',
    displayName: 'Wanjiru Mwangi',
    email: 'wanjiru.mwangi@demo.example',
    department: 'Finance',
    roles: ['requester'],
  },
  {
    id: 'u-brian',
    displayName: 'Brian Otieno',
    email: 'brian.otieno@demo.example',
    department: 'Marketing',
    roles: ['requester'],
  },
  {
    id: 'u-aisha',
    displayName: 'Aisha Hassan',
    email: 'aisha.hassan@demo.example',
    department: 'HR',
    roles: ['requester'],
  },
  {
    id: 'u-kevin',
    displayName: 'Kevin Kiptoo',
    email: 'kevin.kiptoo@demo.example',
    department: 'IT Support',
    roles: ['requester', 'helper'],
  },
  {
    id: 'u-grace',
    displayName: 'Grace Njeri',
    email: 'grace.njeri@demo.example',
    department: 'IT Support',
    roles: ['requester', 'helper'],
  },
  {
    id: 'u-faith',
    displayName: 'Faith Wambui',
    email: 'faith.wambui@demo.example',
    department: 'IT Operations',
    roles: ['requester', 'admin'],
  },
  {
    id: 'u-samuel',
    displayName: 'Samuel Kamau',
    email: 'samuel.kamau@demo.example',
    department: 'IT Operations',
    roles: ['requester', 'admin'],
  },
];

const EXTRA_NAMES = [
  'David Njoroge',
  'Mercy Wambui',
  'Peter Ochieng',
  'Esther Wanjiku',
  'Daniel Mutua',
  'Cynthia Achieng',
  'Joseph Kariuki',
  'Lilian Chebet',
  'Michael Wekesa',
  'Naomi Atieno',
  'Patrick Mwangi',
  'Ruth Wafula',
  'Dennis Omondi',
  'Brenda Nyambura',
  'Simon Gitau',
  'Diana Kerubo',
  'George Maina',
  'Alice Muthoni',
  'Victor Barasa',
  'Purity Wairimu',
  'Benard Kiprotich',
  'Joan Wanjala',
  'Erick Njuguna',
  'Sarah Auma',
  'Nicholas Kilonzo',
  'Irene Njoki',
  'Felix Odhiambo',
  'Agnes Wanjiru',
  'Martin Karanja',
];

const EXTRA_DEPARTMENTS = [
  'Finance',
  'Marketing',
  'HR',
  'Sales',
  'Operations',
  'Legal',
  'Procurement',
  'Customer Care',
  'Logistics',
  'Research',
];

const LONG_CONTENT_NAME =
  'Maximiliana Wanjiku Nyambura Wangari Akinyi Otieno Kamau Muthoni Njoroge Kariuki Chebet Wafula Nafula Barasa Ochieng Odhiambo Onyango';

const CATEGORY_DEFS: Array<{
  id: string;
  name: string;
  parentId: string | null;
  order: number;
  active?: boolean;
}> = [
  { id: 'cat-hardware', name: 'Hardware', parentId: null, order: 0 },
  { id: 'cat-printer', name: 'Printer', parentId: 'cat-hardware', order: 0 },
  { id: 'cat-laptop', name: 'Laptop', parentId: 'cat-hardware', order: 1 },
  { id: 'cat-monitor', name: 'Monitor', parentId: 'cat-hardware', order: 2 },
  { id: 'cat-peripherals', name: 'Peripherals', parentId: 'cat-hardware', order: 3 },
  { id: 'cat-fax', name: 'Fax (retired)', parentId: 'cat-hardware', order: 4, active: false },
  { id: 'cat-software', name: 'Software', parentId: null, order: 1 },
  { id: 'cat-email', name: 'Email', parentId: 'cat-software', order: 0 },
  { id: 'cat-vpn', name: 'VPN', parentId: 'cat-software', order: 1 },
  { id: 'cat-office', name: 'Office apps', parentId: 'cat-software', order: 2 },
  { id: 'cat-os', name: 'Operating system', parentId: 'cat-software', order: 3 },
  { id: 'cat-network', name: 'Network', parentId: null, order: 2 },
  { id: 'cat-wifi', name: 'Wi-Fi', parentId: 'cat-network', order: 0 },
  { id: 'cat-lan', name: 'LAN', parentId: 'cat-network', order: 1 },
  { id: 'cat-remote', name: 'Remote access', parentId: 'cat-network', order: 2 },
  { id: 'cat-accounts', name: 'Accounts and access', parentId: null, order: 3 },
  { id: 'cat-password', name: 'Password', parentId: 'cat-accounts', order: 0 },
  { id: 'cat-permissions', name: 'Permissions', parentId: 'cat-accounts', order: 1 },
  { id: 'cat-mfa', name: 'MFA', parentId: 'cat-accounts', order: 2 },
];

const ACTIVE_LEAF_IDS = [
  'cat-printer',
  'cat-laptop',
  'cat-monitor',
  'cat-peripherals',
  'cat-email',
  'cat-vpn',
  'cat-office',
  'cat-os',
  'cat-wifi',
  'cat-lan',
  'cat-remote',
  'cat-password',
  'cat-permissions',
  'cat-mfa',
  'cat-printer',
  'cat-laptop',
];

const TICKET_TEMPLATES: Record<string, string[]> = {
  'cat-printer': [
    'Printer on floor {n} shows a paper jam',
    'Cannot print to the Finance printer',
    'Printer prints blank pages',
    'Printer queue is stuck and nothing prints',
  ],
  'cat-laptop': [
    'Laptop will not boot after update',
    'Laptop battery drains in under an hour',
    'Laptop overheats and shuts down',
    'New laptop setup needed for a joiner',
  ],
  'cat-monitor': [
    'Second monitor is not detected',
    'Monitor flickers after waking from sleep',
    'Monitor stand replacement needed',
  ],
  'cat-peripherals': [
    'Wireless keyboard keeps disconnecting',
    'Docking station USB ports stopped working',
    'Headset microphone is not recognised',
  ],
  'cat-email': [
    'Outlook will not sync new mail',
    'Shared mailbox permissions missing',
    'Email attachments fail to send',
  ],
  'cat-vpn': [
    'VPN client fails to connect from home',
    'VPN disconnects every few minutes',
    'VPN asks for credentials in a loop',
  ],
  'cat-office': [
    'Spreadsheet crashes when opening the budget file',
    'Word documents open in read-only mode',
    'Teams microphone is muted in meetings',
  ],
  'cat-os': [
    'Windows update fails with error 0x80070005',
    'Computer is extremely slow after login',
    'Disk space is full after updates',
  ],
  'cat-wifi': [
    'Wi-Fi drops in the third-floor meeting room',
    'Guest Wi-Fi password is not accepted',
    'Slow internet in the annex office',
  ],
  'cat-lan': [
    'Network port in desk row C is dead',
    'Cannot reach the shared file server',
    'Network drive disconnects repeatedly',
  ],
  'cat-remote': [
    'Remote desktop session is refused',
    'Remote access to the finance server times out',
    'Remote desktop screen is black',
  ],
  'cat-password': [
    'Password reset link expired before I could use it',
    'Account locked after password change',
    'Cannot sign in with the new password',
  ],
  'cat-permissions': [
    'Need access to the procurement shared folder',
    'Project folder permissions missing',
    'Cannot edit the team calendar',
  ],
  'cat-mfa': [
    'Authenticator app needs to be moved to a new phone',
    'MFA code is rejected at login',
    'MFA enrollment link did not arrive',
  ],
};

const SOLUTION_STEPS: string[][] = [
  [
    'Check that the device is powered on and connected to the network.',
    'Open the settings menu and confirm the latest update is installed.',
    'Restart the device and wait one minute before trying again.',
    'If the problem continues, reply on this ticket with the exact error message.',
  ],
  [
    'Sign out of the application completely and close all its windows.',
    'Clear the saved cache from the application settings.',
    'Sign in again using your HelpDesk account and repeat the action.',
  ],
  [
    'Move the device closer to the access point and remove any obstructions.',
    'Forget the network on the device and reconnect using the published password.',
    'Restart the device and confirm whether the connection stays stable for five minutes.',
  ],
];

function ticketTitle(categoryId: string, serial: number): string {
  const templates = TICKET_TEMPLATES[categoryId] ?? ['Help desk issue'];
  const template = templates[serial % templates.length] ?? templates[0] ?? 'Help desk issue';
  return template.replace('{n}', String(3 + (serial % 4)));
}

function createTicketTimelineCounts(): TicketStatus[] {
  const groups: Array<[TicketStatus, number]> = [
    ['open', 10],
    ['assigned', 7],
    ['in_progress', 8],
    ['awaiting_user', 6],
    ['scheduling', 6],
    ['scheduled', 4],
    ['resolved', 8],
    ['closed', 6],
    ['cancelled', 5],
  ];
  const list: TicketStatus[] = [];
  for (const [status, count] of groups) {
    for (let i = 0; i < count; i += 1) {
      list.push(status);
    }
  }
  return list;
}

export interface SeedResult {
  db: MockDb;
}

export function createSeedDb(anchor: Date, rngSeed = 0x1a2b3c4d): MockDb {
  const rng = mulberry32(rngSeed);
  const anchorIso = anchor.toISOString();
  const now = anchor.getTime();

  // People -----------------------------------------------------------------
  const users: StoredUser[] = [];
  for (const person of CORE_PEOPLE) {
    const staff = person.roles.includes('helper') || person.roles.includes('admin');
    users.push({
      id: asId<UserId>(person.id),
      email: person.email,
      displayName: person.displayName,
      roles: person.roles,
      department: person.department,
      active: true,
      emailVerified: true,
      mfaEnabled: staff,
      mfaVerifiedAt: staff ? addDays(anchor, -2).toISOString() : null,
      timezone: 'Africa/Nairobi',
      createdAt: addDays(anchor, -120).toISOString(),
      updatedAt: addDays(anchor, -30).toISOString(),
      password: DEMO_PASSWORD,
    });
  }
  EXTRA_NAMES.forEach((name, index) => {
    const isLong = index === EXTRA_NAMES.length - 1;
    const displayName = isLong ? LONG_CONTENT_NAME.slice(0, 118) : name;
    const emailBase = isLong
      ? 'maximiliana.wanjiku.nyambura.wangari.akinyi.otieno.kamau.muthoni.njoroge.kariuki'
      : name.toLowerCase().replace(/\s+/g, '.');
    users.push({
      id: asId<UserId>(isLong ? 'u-long-content' : `u-extra-${String(index + 1).padStart(2, '0')}`),
      email: `${emailBase}@demo.example`,
      displayName,
      roles: ['requester'],
      department: isLong
        ? 'Group Procurement and Vendor Management'
        : (EXTRA_DEPARTMENTS[index % EXTRA_DEPARTMENTS.length] ?? 'Operations'),
      active: true,
      emailVerified: true,
      mfaEnabled: false,
      mfaVerifiedAt: null,
      timezone: 'Africa/Nairobi',
      createdAt: addDays(anchor, -(90 + index)).toISOString(),
      updatedAt: addDays(anchor, -20).toISOString(),
      password: DEMO_PASSWORD,
    });
  });

  const userById = new Map(users.map((user) => [user.id, user]));
  const nameOf = (id: string): string => userById.get(asId<UserId>(id))?.displayName ?? 'Unknown user';

  // Categories -------------------------------------------------------------
  const categories: Category[] = CATEGORY_DEFS.map((def) => ({
    id: asId<CategoryId>(def.id),
    name: def.name,
    parentId: def.parentId === null ? null : asId<CategoryId>(def.parentId),
    active: def.active ?? true,
    order: def.order,
  }));
  const activeLeafIds = CATEGORY_DEFS.filter((def) => def.active !== false && def.parentId !== null).map(
    (def) => def.id,
  );

  // Seeded baseline metrics ------------------------------------------------
  const dailyStats: DailyStat[] = [];
  const baselineResolution: BaselineResolution[] = [];
  for (const categoryId of activeLeafIds) {
    baselineResolution.push({
      categoryId,
      averageHours: Math.round((4 + rng() * 30) * 10) / 10,
      count: 8 + Math.floor(rng() * 35),
    });
  }
  for (let offset = 89; offset >= 0; offset -= 1) {
    const day = new Date(
      Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), anchor.getUTCDate() - offset),
    );
    const date = day.toISOString().slice(0, 10);
    for (const categoryId of activeLeafIds) {
      let created: number;
      if (categoryId === 'cat-printer') {
        created = offset < 5 ? 6 + Math.floor(rng() * 4) : 1 + Math.floor(rng() * 3);
      } else if (categoryId === 'cat-mfa') {
        created = rng() < 0.18 ? 1 : 0;
      } else {
        created = rng() < 0.35 ? 0 : 1 + Math.floor(rng() * 3);
      }
      const resolved = created === 0 ? 0 : Math.max(0, created - (rng() < 0.35 ? 1 : 0));
      const simple = Math.floor(created * (0.45 + rng() * 0.25));
      dailyStats.push({
        date,
        categoryId: asId<CategoryId>(categoryId),
        created,
        resolved,
        simple,
        complex: Math.max(0, created - simple),
      });
    }
  }

  // Tickets ----------------------------------------------------------------
  const statuses = createTicketTimelineCounts();
  const statusCounters = new Map<TicketStatus, number>();
  const tickets: Ticket[] = [];
  const events: TicketEvent[] = [];
  const comments: Comment[] = [];
  const attachments: Attachment[] = [];
  const attachmentScanReadyAt: Record<string, IsoDateString> = {};
  const solutionVersions: SolutionVersion[] = [];
  const appointments: Appointment[] = [];
  const notifications: Notification[] = [];
  const emails: SimulatedEmail[] = [];

  let eventCounter = 0;
  let commentCounter = 0;
  let attachmentCounter = 0;
  let solutionCounter = 0;
  let appointmentCounter = 0;
  let slotCounter = 0;
  let notificationCounter = 0;
  let emailCounter = 0;

  const nextEventId = (): TicketEventId =>
    asId<TicketEventId>(`evt-${String(++eventCounter).padStart(4, '0')}`);
  const nextCommentId = (): CommentId =>
    asId<CommentId>(`cmt-${String(++commentCounter).padStart(4, '0')}`);
  const nextAttachmentId = (): AttachmentId =>
    asId<AttachmentId>(`att-${String(++attachmentCounter).padStart(4, '0')}`);
  const nextSolutionId = (): SolutionVersionId =>
    asId<SolutionVersionId>(`sol-${String(++solutionCounter).padStart(4, '0')}`);
  const nextAppointmentId = (): AppointmentId =>
    asId<AppointmentId>(`apt-${String(++appointmentCounter).padStart(4, '0')}`);
  const nextSlotId = (): SlotId =>
    asId<SlotId>(`slot-${String(++slotCounter).padStart(4, '0')}`);
  const nextNotificationId = (): NotificationId =>
    asId<NotificationId>(`ntf-${String(++notificationCounter).padStart(4, '0')}`);

  function addEvent(
    ticketId: TicketId,
    type: TicketEvent['type'],
    actorId: UserId,
    at: Date,
    message: string,
    data?: Record<string, string | number | boolean | null>,
  ): void {
    events.push({
      id: nextEventId(),
      ticketId,
      type,
      actorId,
      at: at.toISOString(),
      message,
      ...(data ? { data } : {}),
    });
  }

  function addEmail(
    to: string,
    subject: string,
    body: string,
    kind: SimulatedEmail['kind'],
    createdAt: Date,
    link: string | null,
  ): void {
    emails.push({
      id: `email-${String(++emailCounter).padStart(4, '0')}`,
      to,
      subject,
      body,
      link,
      kind,
      createdAt: createdAt.toISOString(),
    });
  }

  const coreRequesters = ['u-wanjiru', 'u-brian', 'u-aisha'];

  const longTitle = (
    'Long content stress test: ' +
    'supercalifragilisticexpialidocious '.repeat(6)
  )
    .trim()
    .slice(0, 196);

  const createdTickets: Array<{
    ticket: Ticket;
    statusIndex: number;
    appointment?: Appointment;
    solutionVersionNumber: number | null;
  }> = [];

  statuses.forEach((status, index) => {
    const statusIndex = statusCounters.get(status) ?? 0;
    statusCounters.set(status, statusIndex + 1);

    let categoryId = ACTIVE_LEAF_IDS[(index * 7 + statusIndex) % ACTIVE_LEAF_IDS.length] ?? 'cat-printer';
    if (status === 'open' && statusIndex === 1) categoryId = 'cat-printer';
    const ticketId = asId<TicketId>(`tkt-${String(index + 1).padStart(3, '0')}`);
    const number = 10420 + index;

    let requesterId: string;
    let assigneeId: string | null = null;
    if (status === 'open') {
      requesterId =
        statusIndex === 1
          ? 'u-long-content'
          : statusIndex === 0
            ? 'u-wanjiru'
            : (coreRequesters[index % coreRequesters.length] ?? 'u-brian');
    } else if (status === 'assigned') {
      requesterId = statusIndex === 0 ? 'u-wanjiru' : coreRequesters[statusIndex % 3] ?? 'u-brian';
      assigneeId = statusIndex % 2 === 0 ? 'u-kevin' : 'u-grace';
    } else if (status === 'in_progress') {
      requesterId = statusIndex === 0 ? 'u-wanjiru' : coreRequesters[statusIndex % 3] ?? 'u-brian';
      assigneeId = statusIndex % 2 === 0 ? 'u-kevin' : 'u-grace';
    } else if (status === 'awaiting_user') {
      requesterId = statusIndex === 0 ? 'u-wanjiru' : coreRequesters[statusIndex % 3] ?? 'u-brian';
      assigneeId = statusIndex % 2 === 0 ? 'u-kevin' : 'u-grace';
    } else if (status === 'scheduling') {
      requesterId =
        statusIndex === 0
          ? 'u-wanjiru'
          : statusIndex === 4
            ? 'u-aisha'
            : coreRequesters[statusIndex % 3] ?? 'u-brian';
      assigneeId = statusIndex === 5 ? 'u-grace' : statusIndex % 2 === 0 ? 'u-kevin' : 'u-grace';
    } else if (status === 'scheduled') {
      requesterId =
        statusIndex === 0
          ? 'u-wanjiru'
          : statusIndex === 3
            ? 'u-wanjiru'
            : coreRequesters[statusIndex % 3] ?? 'u-brian';
      assigneeId = statusIndex === 0 || statusIndex === 2 ? 'u-kevin' : 'u-grace';
    } else if (status === 'resolved') {
      requesterId =
        statusIndex === 0 || statusIndex === 2
          ? 'u-wanjiru'
          : coreRequesters[statusIndex % 3] ?? 'u-brian';
      assigneeId = statusIndex % 2 === 0 ? 'u-kevin' : 'u-grace';
    } else if (status === 'closed') {
      requesterId = statusIndex === 0 ? 'u-wanjiru' : coreRequesters[statusIndex % 3] ?? 'u-brian';
      assigneeId = statusIndex % 2 === 0 ? 'u-kevin' : 'u-grace';
    } else {
      requesterId = statusIndex === 0 ? 'u-wanjiru' : coreRequesters[statusIndex % 3] ?? 'u-brian';
      assigneeId = statusIndex === 3 ? 'u-kevin' : statusIndex === 4 ? 'u-grace' : null;
    }
    if (status === 'open') {
      assigneeId = null;
    }

    let complexity: Ticket['complexity'] = 'unassessed';
    if (status === 'awaiting_user' || status === 'resolved' || status === 'closed') {
      complexity = status === 'resolved' && statusIndex === 3 ? 'complex' : 'simple';
    } else if (status === 'scheduling' || status === 'scheduled') {
      complexity = 'complex';
    } else if (status === 'cancelled' && statusIndex === 3) {
      complexity = 'complex';
    } else if (status === 'in_progress') {
      complexity = statusIndex === 0 || statusIndex === 1 ? 'simple' : statusIndex % 3 === 0 ? 'complex' : 'unassessed';
    } else if (status === 'assigned') {
      complexity = 'unassessed';
    }

    const priorityPattern: Array<1 | 2 | 3 | 4> = [3, 2, 4, 1, 2, 3, 4, 2];
    const priority = priorityPattern[(index + statusIndex) % priorityPattern.length] ?? 2;

    let createdAt: Date;
    let updatedAt: Date;
    let resolvedAt: Date | null = null;
    let closedAt: Date | null = null;
    let cancelledAt: Date | null = null;
    let cancellationReason: string | null = null;

    if (status === 'open') {
      createdAt = addDays(anchor, -(2 + statusIndex * 0.8));
      updatedAt = addHours(createdAt, 1);
    } else if (status === 'assigned') {
      createdAt = addDays(anchor, -(3 + statusIndex));
      updatedAt = addHours(createdAt, 2);
    } else if (status === 'in_progress') {
      createdAt = addDays(anchor, -(4 + statusIndex));
      updatedAt = addDays(anchor, -(0.5 + statusIndex * 0.2));
    } else if (status === 'awaiting_user') {
      createdAt = addDays(anchor, -(3 + statusIndex * 2));
      updatedAt = addDays(anchor, -(1 + statusIndex * 0.3));
    } else if (status === 'scheduling') {
      createdAt = addDays(anchor, -(5 + statusIndex));
      updatedAt = addDays(anchor, -(0.2 + statusIndex * 0.15));
    } else if (status === 'scheduled') {
      createdAt = addDays(anchor, -(7 + statusIndex));
      updatedAt = addDays(anchor, -1);
    } else if (status === 'resolved') {
      createdAt = addDays(anchor, -(6 + statusIndex * 2));
      const resolvedDaysAgo = statusIndex === 2 ? 12 : statusIndex === 0 ? 2 : 3 + statusIndex * 1.5;
      resolvedAt = addDays(anchor, -resolvedDaysAgo);
      updatedAt = resolvedAt;
    } else if (status === 'closed') {
      createdAt = addDays(anchor, -(25 + statusIndex * 2));
      resolvedAt = addDays(createdAt, 3);
      closedAt = addDays(resolvedAt, 2);
      updatedAt = closedAt;
    } else {
      createdAt = addDays(anchor, -(4 + statusIndex * 3));
      cancelledAt = addDays(createdAt, 1);
      updatedAt = cancelledAt;
      cancellationReason =
        statusIndex === 3
          ? 'The issue was resolved by the local IT coordinator before the visit.'
          : 'No longer needed; the requester found another workaround.';
    }

    const isLongContent = status === 'open' && statusIndex === 1;
    const baseTitle = isLongContent ? longTitle : ticketTitle(categoryId, statusIndex + index);
    const description = isLongContent
      ? `Unbroken identifier: ${'A'.repeat(320)}\n\nFull description: the printer queue grows without stopping and the issue needs a careful layout test with very long words and lines.`
      : `${baseTitle}. Reported by the ${userById.get(asId<UserId>(requesterId))?.department ?? 'Operations'} team. The issue started recently and affects daily work. Steps already tried: restarted the device and checked the cables.`;
    const title = isLongContent ? longTitle : baseTitle;

    const ticket: Ticket = {
      id: ticketId,
      number,
      title,
      description,
      priority,
      complexity,
      status,
      version: 1,
      categoryId: asId<CategoryId>(categoryId),
      requesterId: asId<UserId>(requesterId),
      assigneeId: assigneeId === null ? null : asId<UserId>(assigneeId),
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
      resolvedAt: resolvedAt === null ? null : resolvedAt.toISOString(),
      closedAt: closedAt === null ? null : closedAt.toISOString(),
      cancelledAt: cancelledAt === null ? null : cancelledAt.toISOString(),
      cancellationReason,
      solutionVersion: null,
      appointmentId: null,
      parentTicketId: null,
    };

    // Solution versions for simple tickets.
    let latestSolutionNumber: number | null = null;
    const solutionNeeded =
      complexity === 'simple' &&
      (status === 'awaiting_user' ||
        status === 'resolved' ||
        status === 'closed' ||
        (status === 'in_progress' && statusIndex === 1));
    if (solutionNeeded) {
      const versions = status === 'awaiting_user' && statusIndex === 1 ? 2 : 1;
      let versionTime = status === 'awaiting_user' ? addDays(updatedAt, -1) : addHours(createdAt, 6);
      for (let v = 1; v <= versions; v += 1) {
        const stepsTemplate = SOLUTION_STEPS[(index + v) % SOLUTION_STEPS.length] ?? SOLUTION_STEPS[0] ?? [];
        const steps: SolutionStep[] = stepsTemplate.map((instruction, stepIndex) => ({
          id: `step-${solutionCounter + 1}-${stepIndex + 1}`,
          order: stepIndex + 1,
          instruction,
          completed: status === 'resolved' || status === 'closed' ? true : stepIndex === 0 && v === 1,
        }));
        if (v === 2) {
          steps[0] = {
            ...(steps[0] ?? { id: `step-${solutionCounter + 1}-1`, order: 1, instruction: 'Check again.', completed: false }),
            instruction:
              'First, confirm the device is plugged in. Then open Settings and reconnect the device.',
          };
        }
        const solutionId = nextSolutionId();
        solutionVersions.push({
          id: solutionId,
          ticketId,
          version: v,
          steps,
          publishedBy: asId<UserId>(assigneeId ?? 'u-kevin'),
          createdAt: versionTime.toISOString(),
        });
        addEvent(
          ticketId,
          'solution_published',
          asId<UserId>(assigneeId ?? 'u-kevin'),
          versionTime,
          `Solution version ${v} published`,
          { version: v },
        );
        if (v === versions) {
          latestSolutionNumber = v;
        }
        versionTime = addHours(versionTime, 1);
      }
      ticket.solutionVersion = latestSolutionNumber;
    }

    // Appointments for scheduling / scheduled / complex resolved / complex cancelled.
    let appointment: Appointment | undefined;
    const needsAppointment =
      status === 'scheduling' ||
      status === 'scheduled' ||
      (status === 'resolved' && complexity === 'complex') ||
      (status === 'cancelled' && complexity === 'complex');

    if (needsAppointment) {
      const appointmentId = nextAppointmentId();
      const createdBy = asId<UserId>(assigneeId ?? 'u-kevin');
      const slots: SlotProposal[] = [];
      let appointmentStatus: Appointment['status'] = 'proposed';
      let rounds = 1;
      let selectedSlotId: SlotId | null = null;
      let scheduledStart: Date | null = null;
      let scheduledEnd: Date | null = null;
      let outcomeNote: string | null = null;
      let appointmentCreatedAt = addHours(createdAt, 4);
      let appointmentUpdatedAt = updatedAt;

      if (status === 'scheduling') {
        rounds = statusIndex === 2 ? 2 : statusIndex === 5 ? 3 : 1;
        appointmentStatus =
          statusIndex === 5 ? 'escalated' : statusIndex === 4 ? 'no_show' : 'proposed';
        if (statusIndex === 4) {
          const pastStart = atUtcDayTime(anchor, -1, 7);
          const pastEnd = atUtcDayTime(anchor, -1, 8);
          const pastSlotId = nextSlotId();
          slots.push({
            id: pastSlotId,
            start: pastStart.toISOString(),
            end: pastEnd.toISOString(),
            proposedBy: createdBy,
            status: 'accepted',
          });
          selectedSlotId = pastSlotId;
          scheduledStart = pastStart;
          scheduledEnd = pastEnd;
          outcomeNote = 'Requester was not available at the scheduled time.';
          appointmentCreatedAt = addDays(anchor, -3);
          for (let i = 0; i < 2; i += 1) {
            const previousSlotId = nextSlotId();
            slots.push({
              id: previousSlotId,
              start: atUtcDayTime(anchor, -2 + i, 9 + i, 30).toISOString(),
              end: atUtcDayTime(anchor, -2 + i, 10 + i, 30).toISOString(),
              proposedBy: createdBy,
              status: 'declined',
            });
          }
        } else {
          if (rounds > 1) {
            const oldSlotId = nextSlotId();
            slots.push({
              id: oldSlotId,
              start: atUtcDayTime(anchor, 1, 12).toISOString(),
              end: atUtcDayTime(anchor, 1, 13).toISOString(),
              proposedBy: createdBy,
              status: 'declined',
            });
          }
          const slotCount = statusIndex === 3 ? 1 : 2;
          for (let i = 0; i < slotCount; i += 1) {
            const start = atUtcDayTime(anchor, 1 + i + (statusIndex % 2), 7 + i, statusIndex % 2 === 0 ? 0 : 30);
            const end = new Date(start.getTime() + 3_600_000);
            slots.push({
              id: nextSlotId(),
              start: start.toISOString(),
              end: end.toISOString(),
              proposedBy: rounds > 1 ? asId<UserId>(requesterId) : createdBy,
              status: 'proposed',
            });
          }
          appointmentCreatedAt = addDays(anchor, -(2 + statusIndex * 0.4));
          if (statusIndex === 2) {
            addEvent(
              ticketId,
              'appointment_countered',
              asId<UserId>(requesterId),
              addDays(anchor, -1.5),
              'Requester suggested new visit times',
            );
          }
          if (statusIndex === 5) {
            addEvent(
              ticketId,
              'appointment_escalated',
              createdBy,
              addDays(anchor, -0.5),
              'Scheduling escalated to an admin after 3 rounds',
              { rounds: 3 },
            );
          }
        }
      } else if (status === 'scheduled') {
        rounds = 1;
        appointmentStatus = 'confirmed';
        const pastStart =
          statusIndex === 0 ? new Date(now - 2 * 3_600_000) : atUtcDayTime(anchor, statusIndex, statusIndex === 3 ? 11 : 7);
        const start = pastStart;
        const end = new Date(start.getTime() + 3_600_000);
        const acceptedSlotId = nextSlotId();
        slots.push({
          id: acceptedSlotId,
          start: start.toISOString(),
          end: end.toISOString(),
          proposedBy: createdBy,
          status: 'accepted',
        });
        const declinedId = nextSlotId();
        slots.push({
          id: declinedId,
          start: addDays(start, 1).toISOString(),
          end: addDays(end, 1).toISOString(),
          proposedBy: asId<UserId>(requesterId),
          status: 'declined',
        });
        selectedSlotId = acceptedSlotId;
        scheduledStart = start;
        scheduledEnd = end;
        appointmentCreatedAt = addDays(anchor, -4);
        appointmentUpdatedAt = addDays(start, -1);
      } else if (status === 'resolved') {
        appointmentStatus = 'completed';
        appointmentCreatedAt = addDays(anchor, -9);
        const start = atUtcDayTime(anchor, -4, 7);
        const end = atUtcDayTime(anchor, -4, 8);
        const acceptedSlotId = nextSlotId();
        slots.push({
          id: acceptedSlotId,
          start: start.toISOString(),
          end: end.toISOString(),
          proposedBy: createdBy,
          status: 'accepted',
        });
        selectedSlotId = acceptedSlotId;
        scheduledStart = start;
        scheduledEnd = end;
        outcomeNote = 'Replaced the network switch port and confirmed connectivity.';
        appointmentUpdatedAt = resolvedAt ?? updatedAt;
      } else {
        appointmentStatus = 'cancelled';
        appointmentCreatedAt = addDays(anchor, -6);
        const oldSlotId = nextSlotId();
        slots.push({
          id: oldSlotId,
          start: atUtcDayTime(anchor, 1, 7).toISOString(),
          end: atUtcDayTime(anchor, 1, 8).toISOString(),
          proposedBy: createdBy,
          status: 'declined',
        });
        outcomeNote = 'Cancelled with the ticket.';
        appointmentUpdatedAt = cancelledAt ?? updatedAt;
      }

      appointment = {
        id: appointmentId,
        ticketId,
        status: appointmentStatus,
        rounds,
        slots,
        selectedSlotId,
        scheduledStart: scheduledStart === null ? null : scheduledStart.toISOString(),
        scheduledEnd: scheduledEnd === null ? null : scheduledEnd.toISOString(),
        createdBy,
        createdAt: appointmentCreatedAt.toISOString(),
        updatedAt: appointmentUpdatedAt.toISOString(),
        outcomeNote,
      };
      appointments.push(appointment);
      ticket.appointmentId = appointmentId;
    }

    // Timeline events.
    addEvent(ticketId, 'created', asId<UserId>(requesterId), addMinutes(createdAt, 0), 'Ticket created');
    if (status !== 'open') {
      addEvent(
        ticketId,
        'claimed',
        asId<UserId>(assigneeId ?? 'u-kevin'),
        addHours(createdAt, 1),
        `Ticket assigned to ${nameOf(assigneeId ?? 'u-kevin')}`,
      );
    }
    if (['in_progress', 'awaiting_user', 'scheduling', 'scheduled', 'resolved', 'closed'].includes(status)) {
      addEvent(
        ticketId,
        'started',
        asId<UserId>(assigneeId ?? 'u-kevin'),
        addHours(createdAt, 2),
        'Work started',
      );
    }
    if (complexity !== 'unassessed' && status !== 'open' && status !== 'assigned') {
      addEvent(
        ticketId,
        'classified',
        asId<UserId>(assigneeId ?? 'u-kevin'),
        addHours(createdAt, 3),
        `Classified as ${complexity}`,
        { complexity },
      );
    }
    if (status === 'in_progress' && statusIndex === 1) {
      addEvent(
        ticketId,
        'still_broken',
        asId<UserId>(requesterId),
        addHours(updatedAt, -4),
        'Requester reported the solution did not work',
      );
    }
    if (appointment) {
      addEvent(
        ticketId,
        'appointment_proposed',
        appointment.createdBy,
        new Date(appointment.createdAt),
        'Visit slots proposed',
      );
      if (appointment.status === 'confirmed' || appointment.status === 'completed') {
        addEvent(
          ticketId,
          'appointment_accepted',
          asId<UserId>(requesterId),
          appointment.scheduledStart ? addHours(new Date(appointment.scheduledStart), -12) : updatedAt,
          'Visit time accepted',
        );
      }
      if (appointment.status === 'completed') {
        addEvent(
          ticketId,
          'outcome_recorded',
          asId<UserId>(assigneeId ?? 'u-kevin'),
          appointment.updatedAt ? new Date(appointment.updatedAt) : updatedAt,
          'Visit completed',
          { outcome: 'completed' },
        );
      }
      if (appointment.status === 'no_show') {
        addEvent(
          ticketId,
          'outcome_recorded',
          asId<UserId>(assigneeId ?? 'u-kevin'),
          updatedAt,
          'Requester was not available; visit rescheduled',
          { outcome: 'no_show' },
        );
      }
      if (appointment.status === 'cancelled') {
        addEvent(
          ticketId,
          'appointment_cancelled',
          asId<UserId>(assigneeId ?? 'u-kevin'),
          updatedAt,
          'Appointment cancelled',
        );
      }
    }
    if (status === 'resolved' || status === 'closed') {
      if (complexity === 'simple') {
        addEvent(
          ticketId,
          'confirmed_resolved',
          asId<UserId>(requesterId),
          resolvedAt ?? updatedAt,
          'Requester confirmed the solution worked',
        );
      }
      addEvent(
        ticketId,
        'resolved',
        asId<UserId>(assigneeId ?? 'u-kevin'),
        resolvedAt ?? updatedAt,
        'Ticket resolved',
      );
    }
    if (status === 'closed' && closedAt) {
      addEvent(ticketId, 'closed', asId<UserId>(assigneeId ?? 'u-kevin'), closedAt, 'Ticket closed');
    }
    if (status === 'cancelled' && cancelledAt) {
      addEvent(
        ticketId,
        'cancelled',
        asId<UserId>(requesterId),
        cancelledAt,
        `Ticket cancelled${cancellationReason ? `: ${cancellationReason}` : ''}`,
      );
    }

    // Seed comments (public and internal).
    if (index % 2 === 0) {
      comments.push({
        id: nextCommentId(),
        ticketId,
        authorId: asId<UserId>(requesterId),
        body: isLongContent
          ? `Long comment stress test ${'B'.repeat(280)}`
          : 'Any update on this? It is affecting the team today.',
        internal: false,
        createdAt: addMinutes(createdAt, 35).toISOString(),
        updatedAt: addMinutes(createdAt, 35).toISOString(),
      });
      addEvent(
        ticketId,
        'comment_added',
        asId<UserId>(requesterId),
        addMinutes(createdAt, 35),
        'Requester added a comment',
      );
    }
    if (index % 3 === 0 && assigneeId) {
      comments.push({
        id: nextCommentId(),
        ticketId,
        authorId: asId<UserId>(assigneeId),
        body: 'Internal note: check the asset tag and recent changes before visiting.',
        internal: true,
        createdAt: addHours(createdAt, 1.5).toISOString(),
        updatedAt: addHours(createdAt, 1.5).toISOString(),
      });
      addEvent(
        ticketId,
        'internal_note_added',
        asId<UserId>(assigneeId),
        addHours(createdAt, 1.5),
        'Internal note added',
      );
    }

    // Seed attachments for selected tickets.
    const attachmentPlan =
      (status === 'open' && (statusIndex === 0 || statusIndex === 1)) ||
      (status === 'in_progress' && statusIndex === 0) ||
      (status === 'assigned' && statusIndex === 1) ||
      (status === 'awaiting_user' && statusIndex === 0) ||
      (status === 'resolved' && statusIndex === 0);
    if (attachmentPlan) {
      const pending = status === 'assigned' && statusIndex === 1;
      const attachmentId = nextAttachmentId();
      const name =
        status === 'open' && statusIndex === 1
          ? `long-attachment-${'x'.repeat(90)}.png`
          : status === 'assigned'
            ? 'network-diagnostic-logs.zip'
            : status === 'awaiting_user'
              ? 'printer-error-photo.png'
              : 'issue-screenshot.pdf';
      const mimeType = name.endsWith('.png') ? 'image/png' : name.endsWith('.zip') ? 'application/zip' : 'application/pdf';
      const uploadedAt = addMinutes(createdAt, 10);
      attachments.push({
        id: attachmentId,
        ticketId,
        name,
        size: 128_000 + index * 4096,
        mimeType,
        scanStatus: pending ? 'pending' : 'clean',
        uploadedBy: asId<UserId>(status === 'assigned' ? assigneeId ?? requesterId : requesterId),
        uploadedAt: uploadedAt.toISOString(),
      });
      attachmentScanReadyAt[attachmentId] = pending
        ? addHours(anchor, 2).toISOString()
        : addMinutes(uploadedAt, 1).toISOString();
      addEvent(ticketId, 'attachment_added', asId<UserId>(requesterId), uploadedAt, `Attachment added: ${name}`);
    }

    if (isLongContent) {
      comments.push({
        id: nextCommentId(),
        ticketId,
        authorId: asId<UserId>('u-kevin'),
        body: `Long internal note: ${'C'.repeat(400)}`,
        internal: true,
        createdAt: addHours(createdAt, 2).toISOString(),
        updatedAt: addHours(createdAt, 2).toISOString(),
      });
    }

    tickets.push(ticket);
    createdTickets.push({
      ticket,
      statusIndex,
      ...(appointment ? { appointment } : {}),
      solutionVersionNumber: latestSolutionNumber,
    });
  });

  // Notifications ----------------------------------------------------------
  const waitingTicket = createdTickets.find(
    (item) => item.ticket.status === 'awaiting_user' && item.statusIndex === 0,
  )?.ticket;
  const schedulingTicket = createdTickets.find(
    (item) => item.ticket.status === 'scheduling' && item.statusIndex === 0,
  )?.ticket;
  const scheduledTicket = createdTickets.find(
    (item) => item.ticket.status === 'scheduled' && item.statusIndex === 1,
  )?.ticket;
  const resolvedTicket = createdTickets.find(
    (item) => item.ticket.status === 'resolved' && item.statusIndex === 0,
  )?.ticket;

  const seedNotifications: Array<{
    userId: string;
    type: string;
    title: string;
    body: string;
    ticketId: TicketId | null;
    read: boolean;
    hoursAgo: number;
  }> = [
    ...(waitingTicket
      ? [
          {
            userId: 'u-wanjiru',
            type: 'solution_published',
            title: 'A solution is ready to try',
            body: 'Kevin Kiptoo published step-by-step instructions on your ticket.',
            ticketId: waitingTicket.id,
            read: false,
            hoursAgo: 20,
          },
        ]
      : []),
    ...(resolvedTicket
      ? [
          {
            userId: 'u-wanjiru',
            type: 'ticket_resolved',
            title: 'Your ticket was resolved',
            body: 'Reply within 7 days if the problem comes back.',
            ticketId: resolvedTicket.id,
            read: false,
            hoursAgo: 40,
          },
        ]
      : []),
    ...(schedulingTicket
      ? [
          {
            userId: 'u-wanjiru',
            type: 'appointment_proposed',
            title: 'Visit times proposed',
            body: 'Choose a slot or suggest another time for your on-site visit.',
            ticketId: schedulingTicket.id,
            read: false,
            hoursAgo: 6,
          },
        ]
      : []),
    ...(scheduledTicket
      ? [
          {
            userId: 'u-brian',
            type: 'appointment_confirmed',
            title: 'Visit confirmed',
            body: 'Your on-site visit has been confirmed. You can add it to your calendar.',
            ticketId: scheduledTicket.id,
            read: true,
            hoursAgo: 10,
          },
        ]
      : []),
    {
      userId: 'u-kevin',
      type: 'ticket_assigned',
      title: 'New ticket in your queue',
      body: 'An unassigned ticket is waiting for a helper.',
      ticketId: createdTickets[2]?.ticket.id ?? null,
      read: false,
      hoursAgo: 3,
    },
    {
      userId: 'u-grace',
      type: 'appointment_escalated',
      title: 'Scheduling needs an admin',
      body: 'A visit reached the 3-round limit and was escalated.',
      ticketId:
        createdTickets.find((item) => item.ticket.status === 'scheduling' && item.statusIndex === 5)
          ?.ticket.id ?? null,
      read: false,
      hoursAgo: 5,
    },
    {
      userId: 'u-faith',
      type: 'appointment_escalated',
      title: 'Escalated scheduling',
      body: 'A complex ticket reached 3 scheduling rounds and needs an admin.',
      ticketId:
        createdTickets.find((item) => item.ticket.status === 'scheduling' && item.statusIndex === 5)
          ?.ticket.id ?? null,
      read: false,
      hoursAgo: 4,
    },
  ];
  for (const item of seedNotifications) {
    if (!item.ticketId) continue;
    notifications.push({
      id: nextNotificationId(),
      userId: asId<UserId>(item.userId),
      type: item.type,
      title: item.title,
      body: item.body,
      ticketId: item.ticketId,
      read: item.read,
      createdAt: addHours(anchor, -item.hoursAgo).toISOString(),
    });
  }

  // Simulated emails -------------------------------------------------------
  if (waitingTicket) {
    addEmail(
      'wanjiru.mwangi@demo.example',
      'A solution is ready to try',
      'Kevin Kiptoo published step-by-step instructions for your ticket.',
      'solution-published',
      addDays(anchor, -1),
      `/tickets/${waitingTicket.id}`,
    );
  }
  if (schedulingTicket) {
    addEmail(
      'wanjiru.mwangi@demo.example',
      'Visit times proposed for your ticket',
      'Choose one of the proposed times or suggest alternative slots.',
      'appointment-proposed',
      addHours(anchor, -6),
      `/tickets/${schedulingTicket.id}`,
    );
  }
  if (scheduledTicket) {
    addEmail(
      'brian.otieno@demo.example',
      'Your visit is confirmed',
      'Your on-site visit has been confirmed. You can add it to your calendar.',
      'appointment-confirmed',
      addHours(anchor, -10),
      '/appointments',
    );
  }
  addEmail(
    'kevin.kiptoo@demo.example',
    'New ticket assigned to you',
    'A requester reported a printer issue and it needs triage.',
    'assignment',
    addHours(anchor, -2),
    '/queue',
  );
  addEmail(
    'wanjiru.mwangi@demo.example',
    'Visit reminder',
    'Your scheduled visit is coming up. Review the details before the helper arrives.',
    'appointment-reminder',
    addHours(anchor, -1),
    '/appointments',
  );

  // Audit trail ------------------------------------------------------------
  const audit: AuditEntry[] = [];
  const auditHashes: string[] = [];
  let auditCounter = 0;
  let previousHash = 'genesis';
  const auditUserIds = ['u-wanjiru', 'u-kevin', 'u-grace', 'u-faith', 'u-samuel', 'u-brian'];
  const auditedTickets = createdTickets.slice(0, 24);
  for (let i = 0; i < auditedTickets.length; i += 1) {
    const item = auditedTickets[i]?.ticket;
    if (!item) continue;
    const actorId = asId<UserId>(auditUserIds[i % auditUserIds.length] ?? 'u-kevin');
    const entry: AuditEntry = {
      id: asId<AuditEntryId>(`aud-${String(++auditCounter).padStart(4, '0')}`),
      at: addHours(new Date(item.createdAt), i % 5).toISOString(),
      actorId,
      actorName: nameOf(actorId),
      action: item.status === 'open' ? 'ticket.created' : 'ticket.updated',
      resourceType: 'ticket',
      resourceId: item.id,
      summary: `Audit record for ${item.title.slice(0, 60)}`,
    };
    audit.push(entry);
    const hash = computeAuditHash(previousHash, entry);
    auditHashes.push(hash);
    previousHash = hash;
  }
  const systemAuditEntries: Array<{ action: string; resourceType: string; resourceId: string; summary: string; actor: string; daysAgo: number }> = [
    { action: 'category.updated', resourceType: 'category', resourceId: 'cat-printer', summary: 'Printer category description updated', actor: 'u-faith', daysAgo: 12 },
    { action: 'user.roles_changed', resourceType: 'user', resourceId: 'u-grace', summary: 'Grace Njeri was granted the helper role', actor: 'u-samuel', daysAgo: 9 },
    { action: 'user.mfa_enrolled', resourceType: 'user', resourceId: 'u-kevin', summary: 'Kevin Kiptoo enrolled in TOTP MFA', actor: 'u-kevin', daysAgo: 8 },
    { action: 'category.created', resourceType: 'category', resourceId: 'cat-fax', summary: 'Fax category marked inactive', actor: 'u-faith', daysAgo: 7 },
    { action: 'audit.verified', resourceType: 'audit', resourceId: 'chain', summary: 'Audit trail integrity verified by admin', actor: 'u-faith', daysAgo: 2 },
  ];
  for (const seed of systemAuditEntries) {
    const actorId = asId<UserId>(seed.actor);
    const entry: AuditEntry = {
      id: asId<AuditEntryId>(`aud-${String(++auditCounter).padStart(4, '0')}`),
      at: addDays(anchor, -seed.daysAgo).toISOString(),
      actorId,
      actorName: nameOf(actorId),
      action: seed.action,
      resourceType: seed.resourceType,
      resourceId: seed.resourceId,
      summary: seed.summary,
    };
    audit.push(entry);
    const hash = computeAuditHash(previousHash, entry);
    auditHashes.push(hash);
    previousHash = hash;
  }
  audit.sort((a, b) => a.at.localeCompare(b.at));
  // Recompute the hash chain after sorting so verification is over the stored order.
  auditHashes.length = 0;
  previousHash = 'genesis';
  for (const entry of audit) {
    const hash = computeAuditHash(previousHash, entry);
    auditHashes.push(hash);
    previousHash = hash;
  }

  // Sessions ---------------------------------------------------------------
  const sessions: Session[] = [];
  let sessionCounter = 0;
  const browsers = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0',
  ];
  for (const person of CORE_PEOPLE) {
    for (let i = 0; i < 2; i += 1) {
      sessions.push({
        id: `sess-seed-${String(++sessionCounter).padStart(3, '0')}`,
        userId: asId<UserId>(person.id),
        createdAt: addDays(anchor, -(10 + i * 5)).toISOString(),
        lastSeenAt: addDays(anchor, -(i === 0 ? 0.2 : 3)).toISOString(),
        userAgent: browsers[(sessionCounter + i) % browsers.length] ?? browsers[0] ?? 'Browser',
        ipAddress: `196.201.214.${10 + (sessionCounter % 200)}`,
        current: false,
      });
    }
  }

  const notificationPrefs: Record<string, { emailUpdates: boolean; inAppUpdates: boolean; appointmentReminders: boolean }> = {};
  for (const user of users) {
    notificationPrefs[user.id] = {
      emailUpdates: true,
      inAppUpdates: true,
      appointmentReminders: true,
    };
  }

  const db: MockDb = {
    version: MOCK_DB_VERSION,
    anchor: anchorIso,
    clockOffsetMs: 0,
    users,
    categories,
    tickets,
    events,
    comments,
    attachments,
    attachmentScanReadyAt,
    solutionVersions,
    appointments,
    notifications,
    notificationPrefs,
    audit,
    auditHashes,
    dailyStats,
    baselineResolution,
    emails,
    sessions,
    verificationTokens: {},
    resetTokens: {},
    idempotency: {},
    counters: {
      user: users.length,
      ticket: tickets.length,
      ticketNumber: 10420 + tickets.length,
      comment: commentCounter,
      event: eventCounter,
      attachment: attachmentCounter,
      appointment: appointmentCounter,
      slot: slotCounter,
      solution: solutionCounter,
      notification: notificationCounter,
      audit: auditCounter,
      email: emailCounter,
      session: sessionCounter,
      category: categories.length,
    },
  };

  return db;
}

export function createPrincipalFromUser(user: StoredUser) {
  return {
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    roles: user.roles,
    permissions: resolvePermissions(user.roles),
    mfaEnabled: user.mfaEnabled,
    mfaVerifiedAt: user.mfaVerifiedAt,
    emailVerified: user.emailVerified,
    timezone: user.timezone,
  };
}
