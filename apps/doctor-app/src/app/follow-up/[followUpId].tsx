import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { FollowUpDetail } from '@/backend/types';
import { AlertTimeline } from '@/components/AlertTimeline';
import { CheckIns } from '@/components/CheckIns';
import { PILL } from '@/components/ConsultRow';
import { FollowUpActions, isAction } from '@/components/FollowUpActions';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, LoadError, Notice, Pill, SectionTitle, Updated, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { day, when } from '@/lib/clinical';
import { CHANNEL, CHECK_IN_STATE, EVENT, statusOf } from '@/lib/followUps';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** One patient after going home: the review, the check-in answers, and what I do about it (4.11). */
export default function FollowUpScreen() {
  const { followUpId, action } = useLocalSearchParams<{ followUpId: string; action?: string }>();
  const { backend, status } = useSession();
  const load = useCachedLoad<FollowUpDetail>(`follow-up:${followUpId}`, () => backend.getFollowUp(followUpId), { everyMs: 60_000 });
  const [dirty, setDirty] = useState(false);
  const leave = useLeaveGuard(dirty);
  const f = load.data;
  const changed = async () => {
    invalidate('follow-ups');
    invalidate('home');
    if (f?.visitId) invalidate(`p:${f.visitId}:follow-up`);
    await load.reload();
  };
  const state = f?.checkInState ? CHECK_IN_STATE[f.checkInState] : null;
  const unsent = f?.messages.filter((m) => m.error && m.status !== 'CANCELLED').slice(0, 3) ?? [];
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title={f?.patientName ?? 'Follow-up'} subtitle={f ? `Review ${when(f.dueDate)}` : undefined} onBack={leave} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {!f ? (
            load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /> : <Skeleton variant="details" label="Loading the follow-up" />
          ) : (
            <>
              {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData /> : null}
              {f.flagReason ? (
                <Notice tone="r" title={`Flagged ${f.flaggedAt ? when(f.flaggedAt) : ''}`}>
                  {f.flagReason}
                </Notice>
              ) : null}
              <Card style={{ gap: 6 }}>
                <View style={s.pills}>
                  <Pill tone={PILL[statusOf(f).tone]}>{statusOf(f).label}</Pill>
                  {state ? <Pill tone={PILL[state.tone]}>{state.label}</Pill> : null}
                </View>
                <Text style={s.line}>
                  {f.consentWithdrawnAt
                    ? `Messages were stopped ${when(f.consentWithdrawnAt)}.`
                    : f.consentAt
                      ? `Agreed to messages by ${CHANNEL[f.channel]} to ${f.channel === 'EMAIL' ? f.contactEmail : f.contactPhone}${f.consentEvidence ? ` (${f.consentEvidence})` : ''}.`
                      : 'The patient gets no messages: only the review is booked.'}
                </Text>
                {f.nextCheckInAt ? <Text style={s.line}>{`Next check-in ${day(f.nextCheckInAt)}.`}</Text> : null}
                {f.medicines.map((m) => (
                  <Text key={m.name} style={s.line}>{`Reminded of ${m.name} ${m.dosage} until ${day(m.until)}`}</Text>
                ))}
              </Card>
              <FollowUpActions f={f} first={isAction(action) ? action : null} onChanged={changed} onDirty={setDirty} />
              {f.visitId ? <Button label="Open patient record" kind="secondary" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: f.visitId!, tab: 'followUp' } })} /> : null}
              <CheckIns checkIns={f.checkIns} templateName={f.templateName} />
              {unsent.length ? (
                <Card style={{ gap: 6 }}>
                  <SectionTitle inCard>Messages that did not go out</SectionTitle>
                  {unsent.map((m) => (
                    <Text key={m.id} style={s.line}>{`${when(m.at)}: ${m.error}`}</Text>
                  ))}
                </Card>
              ) : null}
              <AlertTimeline steps={f.events.map((e) => ({ id: e.id, label: EVENT[e.kind] ?? e.kind, at: e.at, person: null, by: e.by, note: e.note }))} />
              <Updated at={load.updatedAt} offline={status === 'offline'} />
            </>
          )}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
});
