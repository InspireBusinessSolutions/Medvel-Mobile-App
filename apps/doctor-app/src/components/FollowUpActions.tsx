import { useState } from 'react';
import { Linking, Platform, StyleSheet } from 'react-native';

import type { Backend, FollowUpChange, FollowUpDetail, FollowUpItem } from '@/backend/types';
import { invalidate } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { CHANNEL, NOT_EMERGENCY, isAhead, isOpen } from '@/lib/followUps';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

import { Choice } from './Choice';
import { ReviewTime } from './ReviewTime';
import { Button, Card, Hint, Notice, SectionTitle } from './ui';
import { Text } from './ui/Text';
import { TextArea } from './ui/TextArea';

export type FollowUpAction = 'message' | 'move' | 'fine';
export const isAction = (v: unknown): v is FollowUpAction => v === 'message' || v === 'move' || v === 'fine';

/** Opens the phone's dialler and notes that I called. */
export async function callPatient(backend: Backend, f: Pick<FollowUpItem, 'id' | 'contactPhone'>) {
  if (!f.contactPhone) return;
  await Linking.openURL(`tel:${f.contactPhone}`);
  await backend.updateFollowUp(f.id, { action: 'CALL' }).catch(() => undefined);
  invalidate(`follow-up:${f.id}`);
}

/** DA-FU-02: call, message, bring forward, "seen, fine". One form is open at a time. */
export function FollowUpActions({ f, first, onChanged, onDirty }: { f: FollowUpDetail; first?: FollowUpAction | null; onChanged: () => Promise<void>; onDirty: (dirty: boolean) => void }) {
  const { backend, status } = useSession();
  const [open, setOpen] = useState<FollowUpAction | null>(first ?? null);
  const [text, setText] = useState('');
  const [at, setAt] = useState<string | null>(null);
  const [cancelReview, setCancelReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const ahead = isAhead(f);
  const flagged = f.status === 'FLAGGED';

  const type = (v: string) => {
    setText(v);
    onDirty(!!v.trim());
  };
  const show = (a: FollowUpAction | null) => {
    setOpen(a);
    type('');
    setAt(null);
    setCancelReview(false);
    setError(null);
    setDone(null);
  };
  const send = async (change: FollowUpChange, after: string) => {
    if (status === 'offline') return setError('This needs a connection. Nothing was changed.');
    setBusy(true);
    setError(null);
    try {
      const next = await backend.updateFollowUp(f.id, change);
      const failed = change.action === 'MESSAGE' && change.text ? next.messages.find((m) => m.kind === 'DOCTOR') : undefined;
      show(null);
      if (failed?.error) setError(`Not sent yet: ${failed.error}`);
      else setDone(after);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      // Also after a refusal: a colleague or the patient may have changed it.
      await onChanged();
      setBusy(false);
    }
  };
  const fromMyPhone = async () => {
    setError(null);
    try {
      const body = encodeURIComponent(`${text.trim() ? `${text.trim()} ` : ''}${NOT_EMERGENCY}`);
      await Linking.openURL(`sms:${f.contactPhone}${Platform.OS === 'ios' ? '&' : '?'}body=${body}`);
      await send({ action: 'MESSAGE' }, 'Noted that you wrote from your own phone.');
    } catch {
      setError('This phone could not open its messages.');
    }
  };

  if (!isOpen(f)) return null;
  return (
    <Card style={{ gap: 10 }}>
      {done ? <Notice tone="g">{done}</Notice> : null}
      {error ? <Notice tone="r">{error}</Notice> : null}
      {open === null ? (
        <>
          {!ahead || flagged ? <Button label="Seen, fine" icon="check" onPress={() => show('fine')} disabled={busy} /> : null}
          {f.contactPhone ? <Button label="Call the patient" icon="call" kind="secondary" onPress={() => void callPatient(backend, f)} disabled={busy} /> : <Hint>No phone number is on the patient’s record.</Hint>}
          <Button label="Send a message" icon="msg" kind="secondary" onPress={() => show('message')} disabled={busy} />
          <Button label={ahead ? 'Bring the review forward' : 'Book a new time'} icon="cal" kind="secondary" onPress={() => show('move')} disabled={busy} />
          {ahead && !flagged ? <Button label="Close without a review" kind="secondary" size="small" onPress={() => show('fine')} disabled={busy} /> : null}
        </>
      ) : open === 'message' ? (
        <>
          <TextArea label="Message to the patient" value={text} onChange={type} minHeight={96} maxLength={600} editable={!busy} placeholder="For example: please drink enough water and take the tablet after food" />
          {f.canMessage ? (
            <>
              <Button label={`Send by ${CHANNEL[f.channel]} from the hospital`} onPress={() => void send({ action: 'MESSAGE', text: text.trim() }, 'Sent to the patient.')} busy={busy} disabled={busy || !text.trim()} />
              <Hint>Your name, the hospital’s name and “not for emergencies” are added.</Hint>
            </>
          ) : (
            <Hint>{f.consentAt && !f.consentWithdrawnAt ? `${CHANNEL[f.channel]} is not set up at this hospital yet.` : 'The patient has not agreed to messages from the hospital.'}</Hint>
          )}
          {f.contactPhone ? <Button label="Write from my own phone" kind="secondary" onPress={() => void fromMyPhone()} disabled={busy} /> : null}
        </>
      ) : open === 'move' ? (
        <>
          <SectionTitle inCard>{ahead ? 'Bring the review forward' : 'Book a new time'}</SectionTitle>
          <Text style={s.line}>{`${ahead ? 'Now booked for' : 'It was on'} ${when(f.dueDate)}.`}</Text>
          <ReviewTime firstDate={null} value={at} booked={f.dueDate} onChange={setAt} />
          <Button label={at ? `Book ${when(at)}` : 'Choose a time'} onPress={() => void send({ action: 'MOVE', reviewAt: at! }, `The review is now ${when(at!)}.`)} busy={busy} disabled={busy || !at || at === f.dueDate} />
          <Hint>{f.consentAt && !f.consentWithdrawnAt ? 'The patient is told the new time.' : 'The patient gets no messages: tell them the new time yourself.'}</Hint>
        </>
      ) : (
        <>
          <TextArea label="Note (optional)" value={text} onChange={type} minHeight={72} maxLength={1000} editable={!busy} placeholder="What you found or advised" />
          {ahead && flagged ? <Choice multi label={`Also cancel the review on ${when(f.dueDate)}`} on={cancelReview} onPress={() => setCancelReview((v) => !v)} disabled={busy} /> : null}
          {ahead && !flagged ? <Notice tone="a">{`This cancels the appointment on ${when(f.dueDate)} and ends the check-ins.`}</Notice> : null}
          <Button
            label={ahead && !flagged ? 'Cancel the review and close' : 'Seen, fine'}
            onPress={() => void send({ action: 'SEEN_FINE', ...(text.trim() ? { note: text.trim() } : {}), ...(ahead && (!flagged || cancelReview) ? { close: true } : {}) }, 'Saved.')}
            busy={busy}
            disabled={busy}
          />
        </>
      )}
      {open ? <Button label="Back" kind="secondary" size="small" onPress={() => show(null)} disabled={busy} /> : null}
    </Card>
  );
}

const s = StyleSheet.create({ line: { fontSize: 13, lineHeight: 19, color: colors.muted } });
