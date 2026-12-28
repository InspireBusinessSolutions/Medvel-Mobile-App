import type { CheckInState, FollowUpBucket, FollowUpItem, PatientCheckIn, ReferrerChannel } from '@/backend/types';
import { HOSPITAL_TIME_ZONE } from '@/config';
import type { Sev } from '@/theme';

import { dateKeyIn } from './format';
import { dateKeyOf } from './work';

export const CHANNEL: Record<ReferrerChannel, string> = { SMS: 'SMS', WHATSAPP: 'WhatsApp', EMAIL: 'Email' };

/** In the order the doctor should work through them (DA-FU-02). */
export const BUCKETS: { key: FollowUpBucket; title: string; tone: Sev }[] = [
  { key: 'flagged', title: 'NEEDS A LOOK', tone: 'r' },
  { key: 'missed', title: 'MISSED REVIEW', tone: 'a' },
  { key: 'dueToday', title: 'DUE TODAY', tone: 'b' },
  { key: 'noResponse', title: 'DID NOT ANSWER A CHECK-IN', tone: 'a' },
  { key: 'upcoming', title: 'UPCOMING', tone: 'n' },
  { key: 'done', title: 'CLOSED, LAST 2 WEEKS', tone: 'g' },
];

const STATUS: Record<FollowUpItem['status'], { label: string; tone: Sev }> = {
  DUE: { label: 'Booked', tone: 'b' },
  MISSED: { label: 'Missed', tone: 'a' },
  FLAGGED: { label: 'Flagged', tone: 'r' },
  ATTENDED: { label: 'Came for the review', tone: 'g' },
  SEEN_FINE: { label: 'Seen, fine', tone: 'g' },
};

/** The day may be over before the server has marked it missed. */
export const statusOf = (f: Pick<FollowUpItem, 'status' | 'bucket'>) => (f.bucket === 'missed' ? STATUS.MISSED : STATUS[f.status]);

export const CHECK_IN_STATE: Record<CheckInState, { label: string; tone: Sev }> = {
  flagged: { label: 'Check-in flagged', tone: 'r' },
  no_response: { label: 'No response', tone: 'a' },
  not_sent: { label: 'Check-in not sent', tone: 'a' },
  fine: { label: 'Check-in fine', tone: 'g' },
  due: { label: 'Check-in due', tone: 'b' },
  stopped: { label: 'Messages stopped', tone: 'n' },
};

export const CHECK_IN: Record<PatientCheckIn['status'], { label: string; tone: Sev }> = {
  DUE: { label: 'Planned', tone: 'n' },
  SENT: { label: 'Sent, no answer yet', tone: 'b' },
  FINE: { label: 'Fine', tone: 'g' },
  FLAGGED: { label: 'Flagged', tone: 'r' },
  NO_RESPONSE: { label: 'No response', tone: 'a' },
  NOT_SENT: { label: 'Could not be sent', tone: 'a' },
  CANCELLED: { label: 'Cancelled', tone: 'n' },
};

export const EVENT: Record<string, string> = {
  BOOKED: 'Review booked',
  MOVED: 'Review moved',
  CONSENT: 'Patient agreed to messages',
  CONSENT_WITHDRAWN: 'Messages stopped',
  FLAGGED: 'Check-in flagged',
  SEEN_FINE: 'Marked seen, fine',
  CALL: 'Called the patient',
  MESSAGE: 'Message to the patient',
  ATTENDED: 'Came for the review',
  MISSED: 'Did not come',
};

export const isOpen = (f: Pick<FollowUpItem, 'status'>) => f.status === 'DUE' || f.status === 'MISSED' || f.status === 'FLAGGED';

/** The review is on a later hospital day, so "seen, fine" does not end the follow-up by itself. */
export const isAhead = (f: Pick<FollowUpItem, 'dueDate'>) => dateKeyOf(f.dueDate, HOSPITAL_TIME_ZONE) > dateKeyIn(new Date(), HOSPITAL_TIME_ZONE);

export const NOT_EMERGENCY = 'This is not for emergencies: call 108 or come to the ER.';
