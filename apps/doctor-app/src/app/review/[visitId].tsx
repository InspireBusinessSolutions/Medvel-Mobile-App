import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { FollowUpMessages, RecordSummary, ReferrerChannel, VisitFollowUp } from '@/backend/types';
import { Choice } from '@/components/Choice';
import { followUpKey } from '@/components/FollowUpTab';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ReviewTime } from '@/components/ReviewTime';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Hint, LightChip, LoadError, Notice, SectionTitle, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { CHANNEL, isOpen } from '@/lib/followUps';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** DA-FU-01, 04, 05, 06: the review after discharge or an OPD visit, and what the patient agrees to get at home. */
export default function ReviewScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const load = useCachedLoad<VisitFollowUp>(followUpKey(visitId), () => backend.getVisitFollowUp(visitId));
  const [dirty, setDirty] = useState(false);
  const leave = useLeaveGuard(dirty);
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="Review and follow-up" subtitle={record.data ? record.data.name : undefined} onBack={leave} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {/* Filled in once from the server's copy, not from an old one saved on the phone. */}
          {load.data && !load.fromCache ? <Form visitId={visitId} d={load.data} onDirty={setDirty} /> : load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /> : <Skeleton variant="details" label="Loading the follow-up" />}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

function Form({ visitId, d, onDirty }: { visitId: string; d: VisitFollowUp; onDirty: (v: boolean) => void }) {
  const { backend, status, user } = useSession();
  const [f] = useState(() => (d.followUp && isOpen(d.followUp) ? d.followUp : null));
  const agreed = !!f?.consentAt && !f.consentWithdrawnAt;
  const [opened] = useState(() => Date.now());
  const booked = f && Date.parse(f.dueDate) > opened ? f.dueDate : null;
  const [reviewAt, setReviewAt] = useState<string | null>(booked);
  const [messages, setMessages] = useState(agreed);
  const [consent, setConsent] = useState(agreed);
  const [evidence, setEvidence] = useState(agreed ? (f?.consentEvidence ?? '') : '');
  const [channel, setChannel] = useState<ReferrerChannel>(f?.channel ?? d.channels.find((c) => !c.missing)?.channel ?? 'SMS');
  const [phone, setPhone] = useState(f?.contactPhone ?? d.patientPhone ?? '');
  const [email, setEmail] = useState(f?.contactEmail ?? '');
  const [language, setLanguage] = useState(f?.language ?? 'en');
  const [template, setTemplate] = useState<string | null>(agreed ? f.conditionTemplate : 'GENERAL');
  const chosen = d.templates.find((t) => t.key === template) ?? null;
  const [days, setDays] = useState((agreed && f.checkInDays.length ? f.checkInDays : (chosen?.checkInDays ?? [])).join(', '));
  const [medicineIds, setMedicineIds] = useState<string[]>(() => d.medicines.filter((m) => m.slots.length && (!agreed || f.medicines.some((x) => x.name === m.name))).map((m) => m.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const missing = d.channels.find((c) => c.channel === channel)?.missing ?? null;
  const touch = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    onDirty(true);
  };

  const save = async () => {
    if (!reviewAt) return setError('Choose a time for the review.');
    let next: FollowUpMessages | null | undefined = agreed ? null : undefined;
    if (messages) {
      const dayList = days.split(/[\s,]+/).filter(Boolean).map(Number);
      if (!consent) return setError('Ask the patient first, and tick that they agreed.');
      if (evidence.trim().length < 3) return setError('Write how the patient agreed.');
      if (channel === 'EMAIL' ? !/\S+@\S+\.\S+/.test(email) : phone.replace(/\D/g, '').length < 10) return setError(channel === 'EMAIL' ? 'Enter the patient’s email address.' : 'Enter the patient’s mobile number.');
      if (chosen && (!dayList.length || !dayList.every((n) => Number.isInteger(n) && n >= 1 && n <= 90))) return setError('Write the check-in days as numbers from 1 to 90, for example 2, 7.');
      next = { channel, ...(phone.trim() ? { phone: phone.trim() } : {}), ...(channel === 'EMAIL' ? { email: email.trim() } : {}), language, consentGiven: true, consentEvidence: evidence.trim(), template: chosen?.key ?? null, checkInDays: chosen ? dayList : [], medicineIds };
    }
    if (status === 'offline') return setError('This needs a connection. Nothing was saved.');
    setBusy(true);
    setError(null);
    try {
      await backend.saveVisitFollowUp(visitId, { reviewAt, ...(next === undefined ? {} : { messages: next }) });
      invalidate(followUpKey(visitId));
      invalidate('follow-up');
      invalidate('slots:');
      onDirty(false);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
      // The time may have been taken meanwhile.
      invalidate('slots:');
      setBusy(false);
    }
  };

  return (
    <>
      <Card style={{ gap: 10 }}>
        <SectionTitle inCard>When do you want to see the patient?</SectionTitle>
        {f && f.doctorId !== user?.id ? <Notice tone="a">{`The review is booked with ${f.doctorName}. Saving moves it to you.`}</Notice> : null}
        {d.reviewDate && !f ? <Text style={s.line}>{`The discharge request asks for ${new Date(`${d.reviewDate}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}.`}</Text> : null}
        <ReviewTime firstDate={d.reviewDate} value={reviewAt} booked={booked} onChange={touch(setReviewAt)} />
      </Card>

      <Card style={{ gap: 12 }}>
        <Choice multi label="Check-ins and medicine reminders at home" detail={d.wentHomeAt ? 'The days count from when the patient went home' : 'They start once the patient is discharged'} on={messages} onPress={() => touch(setMessages)(!messages)} disabled={busy} />
        {!messages && agreed ? <Notice tone="a">Saving stops all messages to the patient.</Notice> : null}
        {messages ? (
          <>
            <Notice tone="b" title="Read to the patient">
              “The hospital would like to send you a few questions and medicine reminders after you go home. Your doctor sees your answers. It is not for emergencies: then call 108 or come to the ER. You can stop it at any time.”
            </Notice>
            <Choice multi label="The patient (or their guardian) agreed" on={consent} onPress={() => touch(setConsent)(!consent)} disabled={busy} />
            {consent ? <TextArea label="How they agreed" value={evidence} onChange={touch(setEvidence)} minHeight={56} maxLength={500} editable={!busy} placeholder="For example: told me at the bedside, daughter present" /> : null}

            <SectionTitle inCard>Send by</SectionTitle>
            <View style={s.chips}>
              {d.channels.map((c) => (
                <LightChip key={c.channel} label={CHANNEL[c.channel]} on={channel === c.channel} onPress={() => touch(setChannel)(c.channel)} />
              ))}
            </View>
            {missing ? <Notice tone="a">{`${missing} The messages wait until this is set up.`}</Notice> : null}
            {channel === 'EMAIL' ? (
              <TextField label="Email" value={email} onChange={touch(setEmail)} keyboardType="email-address" autoCapitalize="none" maxLength={200} editable={!busy} />
            ) : (
              <TextField label="Mobile number" value={phone} onChange={touch(setPhone)} keyboardType="phone-pad" maxLength={20} editable={!busy} />
            )}
            <SectionTitle inCard>Language</SectionTitle>
            <View style={s.chips}>
              {d.languages.map((l) => (
                <LightChip key={l.key} label={l.name} on={language === l.key} onPress={() => touch(setLanguage)(l.key)} />
              ))}
            </View>

            <SectionTitle inCard>Check-in questions</SectionTitle>
            <View style={s.chips}>
              <LightChip label="None" on={!chosen} onPress={() => touch(setTemplate)(null)} />
              {d.templates.map((t) => (
                <LightChip
                  key={t.key}
                  label={t.name}
                  on={template === t.key}
                  onPress={() => {
                    touch(setTemplate)(t.key);
                    setDays(t.checkInDays.join(', '));
                  }}
                />
              ))}
            </View>
            {chosen ? (
              <>
                <View>
                  {chosen.questions.map((q) => (
                    <Text key={q} style={s.line}>{`• ${q}`}</Text>
                  ))}
                </View>
                <TextField label="On these days after going home" value={days} onChange={touch(setDays)} keyboardType="numbers-and-punctuation" maxLength={60} editable={!busy} placeholder="2, 7" />
              </>
            ) : null}

            <SectionTitle inCard>Medicine reminders</SectionTitle>
            {d.medicines.length ? (
              d.medicines.map((m) => (
                <Choice
                  key={m.id}
                  multi
                  label={`${m.name} ${m.dosage}`}
                  detail={m.slots.length ? `${m.slots.map((x) => x.toLowerCase()).join(', ')} · ${m.days} day${m.days === 1 ? '' : 's'}` : `${m.frequency}: no fixed times, so no reminder`}
                  on={medicineIds.includes(m.id)}
                  onPress={() => touch(setMedicineIds)(medicineIds.includes(m.id) ? medicineIds.filter((x) => x !== m.id) : [...medicineIds, m.id])}
                  disabled={busy || !m.slots.length}
                />
              ))
            ) : (
              <Hint>There is no prescription for this visit, so there is nothing to remind of.</Hint>
            )}
          </>
        ) : null}
      </Card>
      {error ? <Notice tone="r">{error}</Notice> : null}
      <Button label={reviewAt ? `Save, review ${when(reviewAt)}` : 'Save'} onPress={() => void save()} busy={busy} disabled={busy} />
      <Hint>The appointment is booked with you.</Hint>
    </>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  line: { fontSize: 13, lineHeight: 20, color: colors.muted },
});
