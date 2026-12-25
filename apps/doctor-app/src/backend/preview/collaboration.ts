/** DEVELOPMENT ONLY: made-up chats, consults, referrer updates and insurance queries (see adapter.ts). */
import type { Backend, ChatConversation, ChatMessage, ChatRecipient, ConsultDetail, ConsultTargets, InsuranceQueryDetail, ReferrerLinks } from '../types';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const ahead = (ms: number) => new Date(Date.now() + ms).toISOString();
const now = () => new Date().toISOString();
const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(v), 120));
const find = <T extends { id: string }>(rows: T[], id: string): T => {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error('Not found.');
  return row;
};

const ME = 'u-preview';
const NAME = 'Dr. Priya Nair';

const PEOPLE: ChatRecipient[] = [
  { id: 'n1', name: 'Sr. Anitha Mathew', role: 'NURSE', department: 'Ward 3', category: 'Nurses', onDuty: true, careRole: 'In-charge of Ward 3', recommended: true },
  { id: 'dm', name: 'Dr. Kiran Shetty', role: 'DOCTOR', department: 'General Medicine', category: 'Doctors', onDuty: true, careRole: 'On duty in the department', recommended: true },
  { id: 'dc', name: 'Dr. Arjun Mehta', role: 'DOCTOR', department: 'Cardiology', category: 'Doctors', onDuty: true, careRole: null, recommended: false },
  { id: 'ph', name: 'Ward pharmacy', role: 'RECEPTIONIST', department: 'Pharmacy', category: 'Pharmacy', onDuty: true, careRole: null, recommended: false },
  { id: 'pt', name: 'Neha Kulkarni', role: 'RECEPTIONIST', department: 'Physiotherapy', category: 'Physiotherapy', onDuty: false, careRole: null, recommended: false },
  { id: 'di', name: 'Sneha Rao', role: 'RECEPTIONIST', department: 'Dietetics', category: 'Dietitians', onDuty: false, careRole: null, recommended: false },
  { id: 'bi', name: 'TPA desk', role: 'ACCOUNTANT', department: 'Billing', category: 'Billing and TPA desk', onDuty: true, careRole: null, recommended: false },
];
const me = { id: ME, name: NAME, role: 'DOCTOR', department: 'General Medicine' };
const member = (id: string) => {
  const p = PEOPLE.find((x) => x.id === id)!;
  return { id: p.id, name: p.name, role: p.role, department: p.department };
};
const message = (id: string, conversationId: string, from: string, text: string, at: string, more: Partial<ChatMessage> = {}): ChatMessage => ({ id, conversationId, kind: 'USER', senderId: from, senderName: from === ME ? NAME : member(from).name, clientMessageId: null, text, createdAt: at, attachments: [], readBy: [], readersTotal: 1, ...more });

const MESSAGES: Record<string, ChatMessage[]> = {
  c1: [
    message('m1', 'c1', 'n1', 'Bed 12: fever 38.9 again, SpO2 92% on 2 L.', ago(50 * MIN), { readersTotal: 2 }),
    message('m2', 'c1', ME, 'Please send blood cultures and start 4 L. I am coming up.', ago(44 * MIN), { readersTotal: 2, readBy: [{ userId: 'n1', name: 'Sr. Anitha Mathew' }] }),
    message('m3', 'c1', 'dm', 'Cultures sent. X-ray is booked for 11.', ago(12 * MIN), { readersTotal: 2 }),
  ],
  c2: [message('m4', 'c2', 'dc', 'Can we talk about the echo of C2-05 after rounds?', ago(3 * HOUR))],
  c3: [],
};
const CHATS: ChatConversation[] = [
  { id: 'c1', kind: 'GROUP', title: 'W3-12 team', patientId: 'pt-p1', visitId: 'p1', patientName: 'Ramesh Kumar', mrn: 'MV-204518', createdAt: ago(DAY), updatedAt: ago(12 * MIN), members: [me, member('n1'), member('dm')], member: true, canJoin: false, lastMessage: null, unreadCount: 1 },
  { id: 'c2', kind: 'DIRECT', title: null, patientId: null, visitId: null, patientName: null, mrn: null, createdAt: ago(2 * DAY), updatedAt: ago(3 * HOUR), members: [me, member('dc')], member: true, canJoin: false, lastMessage: null, unreadCount: 0 },
  { id: 'c3', kind: 'GROUP', title: null, patientId: 'pt-p1', visitId: 'p1', patientName: 'Ramesh Kumar', mrn: 'MV-204518', createdAt: ago(5 * HOUR), updatedAt: ago(5 * HOUR), members: [member('n1'), member('ph')], member: false, canJoin: true, lastMessage: null, unreadCount: 0 },
];
const chatDto = (c: ChatConversation): ChatConversation => {
  const last = c.member ? MESSAGES[c.id]?.at(-1) : undefined;
  return { ...c, lastMessage: last ? { id: last.id, text: last.text, hasAttachment: last.attachments.length > 0, senderId: last.senderId, senderName: last.senderName, createdAt: last.createdAt } : null };
};

const CONSULTS: ConsultDetail[] = [
  {
    id: 'q1', visitId: 'p5', patientName: 'Venkat Rao', ward: 'Ward 3', bed: 'W3-15', department: 'General Medicine', doctorId: ME, doctorName: NAME, requestedById: 'dc', requestedByName: 'Dr. Arjun Mehta', requestedByDepartment: 'Cardiology',
    question: 'Pancreatitis with new fast AF. Please advise on fluids and rate control.', urgency: 'URGENT', status: 'REQUESTED', transfer: false, direction: 'to_me', mustTake: false, requestedAt: ago(6 * MIN), dueAt: ahead(4 * MIN), late: false,
    seenAt: null, opinion: null, opinionAt: null, acceptedAt: null, declinedAt: null, declineReason: null, closedAt: null, escalatedAt: null, seenMinutes: null, opinionMinutes: null, elapsedMinutes: 6,
    steps: [
      { id: 's1', kind: 'REQUESTED', at: ago(6 * MIN), person: NAME, by: 'Dr. Arjun Mehta', note: null },
      { id: 's2', kind: 'NOTIFIED', at: ago(6 * MIN), person: NAME, by: null, note: null },
    ],
  },
  {
    id: 'q2', visitId: 'p1', patientName: 'Ramesh Kumar', ward: 'Ward 3', bed: 'W3-12', department: 'Pulmonology', doctorId: 'dp', doctorName: 'Dr. Farah Khan', requestedById: ME, requestedByName: NAME, requestedByDepartment: 'General Medicine',
    question: 'Right lower lobe pneumonia not improving after 72 hours. Need for CT or change of antibiotics?', urgency: 'ROUTINE', status: 'OPINION_ADDED', transfer: false, direction: 'by_me', mustTake: false, requestedAt: ago(5 * HOUR), dueAt: null, late: false,
    seenAt: ago(4.6 * HOUR), opinion: 'HRCT chest today. Add azithromycin 500 mg once daily. Will review tomorrow.', opinionAt: ago(2 * HOUR), acceptedAt: null, declinedAt: null, declineReason: null, closedAt: null, escalatedAt: null, seenMinutes: 24, opinionMinutes: 180, elapsedMinutes: 180,
    steps: [
      { id: 's3', kind: 'REQUESTED', at: ago(5 * HOUR), person: 'Dr. Farah Khan', by: NAME, note: null },
      { id: 's4', kind: 'SEEN', at: ago(4.6 * HOUR), person: 'Dr. Farah Khan', by: null, note: null },
      { id: 's5', kind: 'OPINION', at: ago(2 * HOUR), person: 'Dr. Farah Khan', by: null, note: 'Visit recorded for billing' },
    ],
  },
];
const TARGETS: ConsultTargets = {
  departments: [
    { id: 'cardio', name: 'Cardiology', onDuty: ['Dr. Arjun Mehta'], head: 'Dr. Arjun Mehta' },
    { id: 'pulmo', name: 'Pulmonology', onDuty: [], head: 'Dr. Farah Khan' },
    { id: 'surg', name: 'General Surgery', onDuty: ['Dr. Rohan Desai'], head: null },
  ],
  doctors: [
    { id: 'dc', name: 'Dr. Arjun Mehta', department: 'Cardiology', onDuty: true },
    { id: 'dp', name: 'Dr. Farah Khan', department: 'Pulmonology', onDuty: false },
    { id: 'ds', name: 'Dr. Rohan Desai', department: 'General Surgery', onDuty: true },
  ],
};

const QUERIES: InsuranceQueryDetail[] = [
  {
    id: 'i1', visitId: 'p3', patientId: 'pt-p3', patientName: 'Mohammed Irfan', mrn: 'MV-204102', ipNumber: 'IP-26-4102', bed: 'W3-07', ward: 'Ward 3', discharged: false, insurer: 'Star Health', preAuthorizationStatus: 'APPROVED', preAuthorizationReference: 'SH-88213', preAuthorizedAmount: 120000,
    doctorId: ME, doctorName: NAME, subject: 'Justify extended stay', question: 'Approved stay was 4 days. Please justify the stay beyond day 4 with current findings.', answer: null, answeredAt: null, diagnosis: 'Diabetic foot infection, left foot (post debridement)', daysInHospital: 6, dueAt: ago(20 * MIN), receivedAt: ago(4 * HOUR), seenAt: null, status: 'OPEN', overdue: true, responseMinutes: null,
    queryAttachments: [], answerAttachments: [],
    keyResults: [
      { test: 'CRP', value: '96', flag: 'HIGH', at: ago(9 * HOUR) },
      { test: 'White cells', value: '14.2', flag: 'HIGH', at: ago(9 * HOUR) },
    ],
    reports: [
      { kind: 'lab', id: 'r1', title: 'CRP, complete blood count', at: ago(9 * HOUR) },
      { kind: 'radiology', id: 'r2', title: 'X-ray left foot', at: ago(2 * DAY) },
      { kind: 'document', id: 'r3', title: 'Debridement operation note', at: ago(4 * DAY) },
    ],
  },
];

const LINKS: ReferrerLinks = {
  links: [
    {
      id: 'l1', recipientName: 'Dr. S. Venkatesh', recipientPhone: '+91 98450 00000', recipientEmail: null, deliveryChannel: 'SMS', sections: ['admissionStatus', 'diagnosis', 'procedure', 'dischargeSummary'], consentGivenAt: ago(3 * DAY), consentEvidence: 'Signed at admission', consentRecordedBy: 'Admission desk',
      fullRecordRequested: false, fullRecordApprovedAt: null, fullRecordApprovedBy: null, revokedAt: null, finished: false, createdAt: ago(3 * DAY),
      messages: [{ id: 'u1', title: 'Admitted', status: 'SENT', sentAt: ago(3 * DAY), expiresAt: ahead(4 * DAY), expired: false, error: null, views: 1 }],
      views: 1, lastViewedAt: ago(2.8 * DAY),
      accesses: [
        { id: 'a2', event: 'CONTENT_VIEW', at: ago(2.8 * DAY), ipAddress: '203.0.113.7', update: 'Admitted' },
        { id: 'a1', event: 'OPEN', at: ago(2.8 * DAY), ipAddress: '203.0.113.7', update: 'Admitted' },
      ],
    },
  ],
  policy: { sections: ['admissionStatus', 'diagnosis', 'procedure', 'dischargeSummary'], linkLifetimeHours: 168, fullRecordEnabled: false },
  channels: [{ channel: 'SMS', missing: null }, { channel: 'WHATSAPP', missing: null }, { channel: 'EMAIL', missing: 'Email is not set up at this hospital yet.' }],
  contacts: [{ referralId: 'rf1', name: 'Dr. S. Venkatesh', phone: '+919845000000', source: 'Clinic' }],
  canManage: true,
};

/** The consults and queries shown on Home stay in step with what is answered here. */
export const openConsults = () => CONSULTS.filter((q) => q.direction === 'to_me' && !q.opinion && q.status !== 'CLOSED');
export const openQueries = () => QUERIES.filter((q) => q.status === 'OPEN');

function changeConsult(id: string, next: Partial<ConsultDetail>, kind: ConsultDetail['steps'][number]['kind'], note: string | null = null) {
  const i = CONSULTS.findIndex((q) => q.id === id);
  CONSULTS[i] = { ...CONSULTS[i], ...next, steps: [...CONSULTS[i].steps, { id: `s${Date.now()}`, kind, at: now(), person: NAME, by: null, note }] };
}

export const collaboration = {
  listChats: async (visitId) => wait(CHATS.filter((c) => (visitId ? c.visitId === visitId : c.member)).map(chatDto)),
  getChat: async (id) => wait(chatDto(find(CHATS, id))),
  listChatRecipients: async (visitId) => wait(visitId ? PEOPLE : PEOPLE.map((p) => ({ ...p, recommended: false, careRole: null }))),
  findChatPatients: async (q) => wait([{ visitId: 'p1', patientName: 'Ramesh Kumar', mrn: 'MV-204518', ward: 'Ward 3', bed: 'W3-12', doctorName: NAME }].filter((p) => p.patientName.toLowerCase().includes(q.toLowerCase()))),
  createChat: async (input) => {
    const id = `c${Date.now()}`;
    CHATS.unshift({ id, kind: input.recipientIds.length > 1 ? 'GROUP' : 'DIRECT', title: input.title ?? null, patientId: input.visitId ? `pt-${input.visitId}` : null, visitId: input.visitId ?? null, patientName: input.visitId ? 'Ramesh Kumar' : null, mrn: null, createdAt: now(), updatedAt: now(), members: [me, ...input.recipientIds.map(member)], member: true, canJoin: false, lastMessage: null, unreadCount: 0 });
    MESSAGES[id] = [];
    return wait(chatDto(CHATS[0]));
  },
  joinChat: async (id) => {
    const c = find(CHATS, id);
    c.member = true;
    c.canJoin = false;
    c.members = [...c.members, me];
    MESSAGES[id] = [...(MESSAGES[id] ?? []), { ...message(`j${Date.now()}`, id, ME, `${NAME} joined the chat`, now()), kind: 'SYSTEM' }];
    return wait(chatDto(c));
  },
  getChatMessages: async (id) => wait({ messages: MESSAGES[id] ?? [], hasMore: false }),
  sendChatMessage: async (id, input) => {
    const m = message(`m${Date.now()}`, id, ME, input.text, now(), { clientMessageId: input.clientMessageId, readersTotal: find(CHATS, id).members.length - 1 });
    MESSAGES[id] = [...(MESSAGES[id] ?? []), m];
    return wait(m);
  },
  markChatRead: async (id) => {
    find(CHATS, id).unreadCount = 0;
  },
  getChatUnreadCount: async () => wait(CHATS.reduce((n, c) => n + (c.member ? c.unreadCount : 0), 0)),
  chatFilePath: () => '',
  listConsultRequests: async (visitId) => wait(CONSULTS.filter((q) => !visitId || q.visitId === visitId)),
  getConsultRequest: async (id) => wait(find(CONSULTS, id)),
  getConsultTargets: async () => wait(TARGETS),
  createConsultRequest: async (input) => {
    const doctor = TARGETS.doctors.find((d) => d.id === input.doctorId);
    const department = TARGETS.departments.find((d) => d.id === input.departmentId);
    const id = `q${Date.now()}`;
    CONSULTS.unshift({
      ...CONSULTS[1], id, visitId: input.visitId ?? null, erCaseId: input.erCaseId ?? null, department: doctor?.department ?? department?.name ?? '', doctorId: doctor?.id ?? null, doctorName: doctor?.name ?? null, question: input.question, urgency: input.urgency, status: 'REQUESTED', transfer: input.transfer, direction: 'by_me',
      requestedAt: now(), dueAt: input.urgency === 'ROUTINE' ? null : ahead(10 * MIN), seenAt: null, opinion: null, opinionAt: null, seenMinutes: null, opinionMinutes: null, elapsedMinutes: 0, steps: [{ id: `${id}-1`, kind: 'REQUESTED', at: now(), person: doctor?.name ?? null, by: NAME, note: null }],
    });
    return wait(CONSULTS[0]);
  },
  markConsultSeen: async (id) => changeConsult(id, { status: 'SEEN', seenAt: now(), seenMinutes: 6, mustTake: false, late: false }, 'SEEN'),
  markConsultPatientSeen: async (id) => changeConsult(id, { patientSeenAt: now(), patientSeenMinutes: 9 }, 'PATIENT_SEEN'),
  addConsultOpinion: async (id, opinion) => changeConsult(id, { status: 'OPINION_ADDED', opinion, opinionAt: now(), opinionMinutes: 7 }, 'OPINION'),
  acceptConsultTransfer: async (id) => changeConsult(id, { status: 'CLOSED', acceptedAt: now(), closedAt: now() }, 'ACCEPTED'),
  declineConsultTransfer: async (id, reason) => changeConsult(id, { status: 'CLOSED', declinedAt: now(), declineReason: reason, closedAt: now() }, 'DECLINED', reason),
  closeConsultRequest: async (id) => changeConsult(id, { status: 'CLOSED', closedAt: now() }, 'CLOSED'),
  getConsultMetrics: async (days) =>
    wait({
      days, received: 18, seen: 16, waiting: 1, takenByOthers: 1, medianMinutes: 9, averageMinutes: 21, medianOpinionMinutes: 74, inTimePercent: 88,
      byUrgency: [
        { urgency: 'EMERGENCY', limitMinutes: 2, count: 2, inTime: 2, medianMinutes: 1 },
        { urgency: 'URGENT', limitMinutes: 10, count: 6, inTime: 5, medianMinutes: 7 },
        { urgency: 'ROUTINE', limitMinutes: 1440, count: 8, inTime: 7, medianMinutes: 95 },
      ],
    }),
  getReferralSource: async (visitId) => wait(visitId === 'p1' ? [{ id: 'rf1', source: 'Clinic', externalDoctor: 'Dr. S. Venkatesh', phone: '+91 98450 00000', address: 'Jayanagar, Bengaluru', referredTo: NAME, type: null, remarks: null }] : []),
  getReferrerLinks: async (visitId) => wait(visitId === 'p1' ? { ...LINKS } : { ...LINKS, links: [], contacts: [] }),
  createReferrerLink: async (_visitId, input) => {
    LINKS.links = [{ ...LINKS.links[0], id: `l${Date.now()}`, recipientName: input.recipientName, recipientPhone: input.phone, recipientEmail: input.email ?? null, deliveryChannel: input.channel, consentEvidence: input.consentEvidence, consentGivenAt: now(), consentRecordedBy: NAME, createdAt: now(), revokedAt: null, messages: [{ ...LINKS.links[0].messages[0], id: `u${Date.now()}`, sentAt: now(), views: 0 }], views: 0, accesses: [] }, ...LINKS.links];
  },
  revokeReferrerLink: async (id) => {
    LINKS.links = LINKS.links.map((l) => (l.id === id ? { ...l, revokedAt: now() } : l));
  },
  approveReferrerFullRecord: async (id) => {
    LINKS.links = LINKS.links.map((l) => (l.id === id ? { ...l, fullRecordApprovedAt: now(), fullRecordApprovedBy: NAME } : l));
  },
  resendReferrerUpdate: async () => undefined,
  listInsuranceQueries: async (status) => wait(QUERIES.filter((q) => q.status === status)),
  getInsuranceQuery: async (id) => {
    const q = find(QUERIES, id);
    q.seenAt ??= now();
    return wait({ ...q });
  },
  answerInsuranceQuery: async (id, answer, attachments) => {
    const q = find(QUERIES, id);
    Object.assign(q, { status: 'ANSWERED', answer, answeredAt: now(), overdue: false, responseMinutes: 260, answerAttachments: q.reports.filter((r) => attachments.some((a) => a.id === r.id)).map((r) => ({ id: r.id, title: r.title, fileName: `${r.title}.pdf`, mimeType: 'application/pdf' })) });
  },
} satisfies Partial<Backend>;
