import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { RecordSummary, ReferrerChannel, ReferrerLink, ReferrerLinks } from '@/backend/types';
import { Choice } from '@/components/Choice';
import { KeyboardForm } from '@/components/KeyboardForm';
import { Button, Card, EmptyState, Hint, LightChip, LoadError, Notice, Pill, SectionTitle, Updated } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const CHANNEL: Record<ReferrerChannel, string> = { SMS: 'SMS', WHATSAPP: 'WhatsApp', EMAIL: 'Email' };
const SECTION: Record<string, string> = { admissionStatus: 'admission status', diagnosis: 'diagnosis', procedure: 'procedures', dischargeSummary: 'discharge summary' };
const EVENT: Record<string, string> = {
  OPEN: 'Link opened',
  OTP_SENT: 'Code sent to their phone',
  OTP_WRONG: 'Wrong code entered',
  VERIFIED: 'Code accepted',
  CONTENT_VIEW: 'Update read',
  FULL_RECORD_VIEW: 'Full record read',
  REFUSED: 'Opening refused',
  REVOKED: 'Link stopped',
};
const sections = (keys: string[]) => keys.map((k) => SECTION[k] ?? k).join(', ');

/** 4.9: keeping the outside doctor who referred this patient informed, with the patient's consent. */
export function ExternalReferralUpdatesTab({ record }: { record: RecordSummary }) {
  const { backend, status } = useSession();
  const load = useCachedLoad<ReferrerLinks>(`referrer:${record.visitId}`, () => backend.getReferrerLinks(record.visitId), { everyMs: 60_000 });
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const d = load.data;

  const act = async (name: string, run: () => Promise<void>) => {
    if (status === 'offline') {
      setError('This needs a connection. Nothing was changed.');
      return false;
    }
    setBusy(name);
    setError(null);
    try {
      await run();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
      return false;
    } finally {
      await load.reload();
      setBusy(null);
    }
  };

  return (
    <KeyboardForm contentContainerStyle={s.content}>
      {!d ? (
        load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /> : <Skeleton variant="details" label="Loading referrer updates" />
      ) : (
        <>
          {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData /> : null}
          {error ? <Notice tone="r">{error}</Notice> : null}
          {d.canManage && !adding && record.status === 'ACTIVE' ? <Button label="Keep a referring doctor informed" icon="plus" onPress={() => setAdding(true)} /> : null}
          {adding ? <NewLink d={d} busy={busy === 'new'} onCancel={() => setAdding(false)} onSend={async (input) => { if (await act('new', () => backend.createReferrerLink(record.visitId, input))) setAdding(false); }} /> : null}
          {d.links.map((l) => (
            <LinkCard key={l.id} l={l} policyFull={d.policy.fullRecordEnabled} canManage={d.canManage} busy={busy} onRevoke={() => void act(`revoke:${l.id}`, () => backend.revokeReferrerLink(l.id))} onApprove={() => void act(`full:${l.id}`, () => backend.approveReferrerFullRecord(l.id))} onResend={(id) => void act(`send:${id}`, () => backend.resendReferrerUpdate(id))} />
          ))}
          {!d.links.length && !adding ? (
            <Card>
              <EmptyState icon="link" title="Nobody outside is kept informed" message={d.canManage ? 'With the patient’s consent, the doctor who sent them in gets a secure link when they are admitted, operated on and discharged.' : 'Only the treating doctor can start this.'} />
            </Card>
          ) : null}
          <Hint>{`A link shows ${sections(d.policy.sections)}. It works for ${hours(d.policy.linkLifetimeHours)} and opens only with a one-time code sent to the doctor’s phone. The hospital sets what is shown.`}</Hint>
          <Updated at={load.updatedAt} offline={status === 'offline'} />
        </>
      )}
    </KeyboardForm>
  );
}

const hours = (h: number) => (h % 24 === 0 ? `${h / 24} day${h === 24 ? '' : 's'}` : `${h} hours`);

type NewInput = Parameters<ReturnType<typeof useSession>['backend']['createReferrerLink']>[1];

function NewLink({ d, busy, onSend, onCancel }: { d: ReferrerLinks; busy: boolean; onSend: (i: NewInput) => Promise<void>; onCancel: () => void }) {
  const first = d.contacts[0];
  const [contact, setContact] = useState<string | null>(first?.referralId ?? null);
  const [name, setName] = useState(first?.name ?? '');
  const [phone, setPhone] = useState(first?.phone ?? '');
  const [email, setEmail] = useState('');
  const [channel, setChannel] = useState<ReferrerChannel>(d.channels.find((c) => !c.missing)?.channel ?? 'SMS');
  const [consent, setConsent] = useState(false);
  const [evidence, setEvidence] = useState('');
  const [full, setFull] = useState(false);
  const missing = d.channels.find((c) => c.channel === channel)?.missing ?? null;
  const ready = consent && !missing && name.trim().length > 1 && phone.replace(/\D/g, '').length >= 10 && evidence.trim().length >= 3 && (channel !== 'EMAIL' || /\S+@\S+\.\S+/.test(email));
  return (
    <Card style={{ gap: 12 }}>
      <SectionTitle inCard>Referring doctor</SectionTitle>
      {d.contacts.length > 1
        ? d.contacts.map((c) => (
            <Choice
              key={c.referralId}
              label={c.name}
              detail={[c.source, c.phone].filter(Boolean).join(' · ')}
              on={contact === c.referralId}
              onPress={() => {
                setContact(c.referralId);
                setName(c.name);
                setPhone(c.phone ?? '');
              }}
            />
          ))
        : null}
      <TextField label="Doctor’s name" value={name} onChange={setName} maxLength={120} editable={!busy} />
      <TextField label="Mobile number" value={phone} onChange={setPhone} keyboardType="phone-pad" maxLength={20} editable={!busy} placeholder="The one-time code goes to this phone" />
      <View style={s.chips}>
        {d.channels.map((c) => (
          <LightChip key={c.channel} label={CHANNEL[c.channel]} on={channel === c.channel} onPress={() => setChannel(c.channel)} />
        ))}
      </View>
      {missing ? <Notice tone="a">{missing}</Notice> : null}
      {channel === 'EMAIL' ? <TextField label="Email" value={email} onChange={setEmail} keyboardType="email-address" autoCapitalize="none" maxLength={200} editable={!busy} /> : null}
      <Choice multi label="The patient agrees" detail={`To share ${sections(d.policy.sections)} with this doctor`} on={consent} onPress={() => setConsent((v) => !v)} disabled={busy} />
      {consent ? <TextArea label="How consent was given" value={evidence} onChange={setEvidence} minHeight={60} maxLength={500} editable={!busy} placeholder="For example: signed form, or told me at the bedside with the daughter present" /> : null}
      {d.policy.fullRecordEnabled && consent ? <Choice multi label="The patient also agrees to share the full record" detail="Opens only after you approve it separately" on={full} onPress={() => setFull((v) => !v)} disabled={busy} /> : null}
      <Button
        label={`Send link by ${CHANNEL[channel]}`}
        busy={busy}
        disabled={busy || !ready}
        onPress={() => void onSend({ ...(contact ? { referralId: contact } : {}), recipientName: name.trim(), phone: phone.trim(), ...(channel === 'EMAIL' ? { email: email.trim() } : {}), channel, consentGiven: true, consentEvidence: evidence.trim(), fullRecordRequested: full && d.policy.fullRecordEnabled })}
      />
      <Button label="Cancel" kind="secondary" size="small" onPress={onCancel} disabled={busy} />
    </Card>
  );
}

function LinkCard({ l, policyFull, canManage, busy, onRevoke, onApprove, onResend }: { l: ReferrerLink; policyFull: boolean; canManage: boolean; busy: string | null; onRevoke: () => void; onApprove: () => void; onResend: (messageId: string) => void }) {
  const [log, setLog] = useState(false);
  const [asking, setAsking] = useState(false);
  const live = !l.revokedAt;
  return (
    <Card style={{ gap: 10 }}>
      <View style={s.between}>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{l.recipientName}</Text>
          <Text style={s.line}>{`${CHANNEL[l.deliveryChannel]} · ${l.deliveryChannel === 'EMAIL' ? (l.recipientEmail ?? l.recipientPhone) : l.recipientPhone}`}</Text>
        </View>
        <Pill tone={!live ? 'critical' : l.finished ? 'neutral' : 'good'}>{!live ? 'Stopped' : l.finished ? 'Complete' : 'Active'}</Pill>
      </View>
      {l.messages.map((m) => (
        <View key={m.id} style={s.update}>
          <View style={{ flex: 1 }}>
            <Text style={s.updateTitle}>{m.title}</Text>
            <Text style={[s.line, m.status === 'FAILED' && { color: colors.danger }]}>
              {m.status === 'FAILED' ? `Not sent${m.error ? `: ${m.error}` : ''}` : m.status === 'PENDING' ? 'Being sent' : [`Sent ${m.sentAt ? when(m.sentAt) : ''}`, m.views ? `read ${m.views} time${m.views === 1 ? '' : 's'}` : 'not read yet', m.expired ? 'link expired' : m.expiresAt ? `works until ${when(m.expiresAt)}` : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {live && canManage && (m.status === 'FAILED' || m.expired) ? <Button label="Send again" size="small" kind="secondary" onPress={() => onResend(m.id)} busy={busy === `send:${m.id}`} disabled={!!busy} /> : null}
        </View>
      ))}
      <Text style={s.line}>{`Consent recorded ${when(l.consentGivenAt)}${l.consentRecordedBy ? ` by ${l.consentRecordedBy}` : ''}${l.consentEvidence ? `: ${l.consentEvidence}` : ''}`}</Text>
      {l.revokedAt ? <Text style={[s.line, { color: colors.danger }]}>{`Stopped ${when(l.revokedAt)}. The links no longer open.`}</Text> : null}
      {l.fullRecordApprovedAt ? (
        <Notice tone="b">{`Full record approved ${when(l.fullRecordApprovedAt)}${l.fullRecordApprovedBy ? ` by ${l.fullRecordApprovedBy}` : ''}`}</Notice>
      ) : l.fullRecordRequested && live ? (
        policyFull ? canManage ? <Button label="Approve sharing the full record" kind="secondary" onPress={onApprove} busy={busy === `full:${l.id}`} disabled={!!busy} /> : <Text style={s.line}>The full record waits for the treating doctor’s approval.</Text> : <Text style={s.line}>This hospital does not share full records.</Text>
      ) : null}
      <Button label={log ? 'Hide who opened it' : `Who opened it (${l.accesses.length})`} kind="secondary" size="small" onPress={() => setLog((v) => !v)} />
      {log ? (
        l.accesses.length ? (
          l.accesses.map((a) => (
            <View key={a.id} style={s.kv}>
              <Text style={[s.line, { width: 104 }]}>{when(a.at)}</Text>
              <Text style={[s.line, { flex: 1, color: a.event === 'REFUSED' || a.event === 'OTP_WRONG' ? colors.danger : colors.text }]}>{[EVENT[a.event] ?? a.event, a.update, a.ipAddress ? `from ${a.ipAddress}` : null].filter(Boolean).join(' · ')}</Text>
            </View>
          ))
        ) : (
          <Text style={s.line}>Nobody has opened a link yet.</Text>
        )
      ) : null}
      {live && canManage ? (
        asking ? (
          <View style={{ gap: 8 }}>
            <Text style={s.line}>{`${l.recipientName} can no longer open any link, and gets no more updates. This cannot be undone.`}</Text>
            <Button label="Stop sharing now" kind="danger" onPress={onRevoke} busy={busy === `revoke:${l.id}`} disabled={!!busy} />
            <Button label="Keep sharing" kind="secondary" size="small" onPress={() => setAsking(false)} disabled={!!busy} />
          </View>
        ) : (
          <Button label="Stop sharing" kind="danger" size="small" onPress={() => setAsking(true)} disabled={!!busy} />
        )
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  name: { fontSize: 15.5, fontWeight: '700', color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
  update: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.divider },
  updateTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  kv: { flexDirection: 'row', gap: 10 },
});
