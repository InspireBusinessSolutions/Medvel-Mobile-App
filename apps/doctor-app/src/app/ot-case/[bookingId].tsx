import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { OtBookingDetail, OtCheck } from '@/backend/types';
import { OperationNotes } from '@/components/OperationNotes';
import { STAGE, bloodGroupText, isBefore, ready } from '@/components/ot';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Hint, LoadError, Notice, Pill, SectionTitle, Updated, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { Amt, CheckRow, SmallButton } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { ageSex, when } from '@/lib/clinical';
import { clockOf, dayName, mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** One operation: when and where, what is still missing, the team, and the notes afterwards. */
export default function OtCaseScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { backend, status } = useSession();
  const load = useCachedLoad<OtBookingDetail>(`ot:${bookingId}`, () => backend.getOtBooking(bookingId), { everyMs: 60_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const b = load.data;
  const tick = async (c: OtCheck, state: 'DONE' | 'NOT_NEEDED' | null) => {
    if (status === 'offline') return setError('This needs a connection. Nothing was changed.');
    setBusy(c.key);
    setError(null);
    try {
      await backend.setOtCheck(bookingId, c.key, state);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      // The list too; the theatre may have started meanwhile.
      invalidate('ot');
      await load.reload();
      setBusy(null);
    }
  };
  const before = !!b && isBefore(b);
  const facts: [string, string | null][] = b
    ? [
        ['Theatre', [b.theatre, b.location].filter(Boolean).join(', ')],
        ['Planned', `${clockOf(b.at)} to ${clockOf(b.endsAt)} · ${mins(b.durationMinutes)}`],
        ['Diagnosis', b.diagnosis],
        ['Anaesthesia', b.anesthesiaType],
        ['Blood group', bloodGroupText(b.bloodGroup)],
        ['Equipment', b.equipmentRequired],
        ['Remarks', b.remarks],
      ]
    : [];
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader
        title={b?.procedure ?? 'Operation'}
        subtitle={b ? [`${b.name} ${ageSex(b.age, b.gender)}`.trim(), [b.ward, b.bed].filter(Boolean).join(' '), `${b.today ? 'today' : dayName(b.date)} ${clockOf(b.at)}`].filter(Boolean).join(' · ') : undefined}
        extra={
          b ? (
            <View style={s.pills}>
              <Pill onDark="accent">{STAGE[b.stage].label}</Pill>
              {b.emergency ? <Pill tone="critical">Emergency</Pill> : null}
              {b.infective ? <Pill tone="critical">Infective</Pill> : null}
              {b.standby ? <Pill onDark="muted">Standby</Pill> : null}
            </View>
          ) : null
        }
      />
      <View style={page.body}>
        <ScrollView style={page.fill} contentContainerStyle={s.content}>
          {!b ? (
            load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /> : <Skeleton variant="details" label="Loading the operation" />
          ) : (
            <>
              {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData /> : null}
              {error ? <Notice tone="r">{error}</Notice> : null}
              {b.missing.length ? (
                <Notice tone="a" title="Not ready yet">
                  {`Missing: ${b.missing.map((m) => m.charAt(0).toLowerCase() + m.slice(1)).join(', ')}.`}
                </Notice>
              ) : null}
              {b.operationNotes ? <OperationNotes notes={b.operationNotes} /> : null}
              {b.stage === 'done' && !b.operationNotes ? <Notice tone="b">The operation notes have not been written yet.</Notice> : null}

              <Card style={{ gap: 4 }}>
                <SectionTitle inCard right={`${ready(b)} of ${b.checks.length}`}>
                  Ready for theatre
                </SectionTitle>
                {b.checks.map((c) => (
                  <View key={c.key} style={s.check}>
                    <CheckRow last state={c.state === 'DONE' ? 'ok' : c.state === 'NOT_NEEDED' ? 'na' : before ? 'blk' : 'wait'} title={c.label} sub={[c.state === 'NOT_NEEDED' ? 'Not needed' : c.done ? null : 'Not recorded', c.source, c.at ? when(c.at) : null, c.note].filter(Boolean).join(' · ')} />
                    {before ? (
                      <View style={s.ticks}>
                        {!c.done ? (
                          <>
                            <SmallButton label={busy === c.key ? 'Saving…' : 'Mark done'} primary onPress={() => (busy ? undefined : void tick(c, 'DONE'))} />
                            <SmallButton label="Not needed" onPress={() => (busy ? undefined : void tick(c, 'NOT_NEEDED'))} />
                          </>
                        ) : c.ticked ? (
                          <SmallButton label={busy === c.key ? 'Saving…' : 'Take back'} onPress={() => (busy ? undefined : void tick(c, null))} />
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ))}
                <Text style={[s.line, b.lateToSend && { color: colors.danger, fontWeight: '600' }]}>
                  {b.inTheatreAt ? `In theatre since ${when(b.inTheatreAt)}` : b.sentAt ? `Left the ward ${when(b.sentAt)}${b.sentBy ? ` (${b.sentBy})` : ''}` : before && b.visitId ? `${b.lateToSend ? 'Should have left the ward by' : 'Leaves the ward by'} ${when(b.sendBy)}` : ''}
                </Text>
              </Card>

              <Card>
                <SectionTitle inCard>Details</SectionTitle>
                {facts
                  .filter(([, v]) => v)
                  .map(([label, value]) => (
                    <View key={label} style={s.fact}>
                      <Text style={s.factLabel}>{label}</Text>
                      <Text style={s.factValue}>{value}</Text>
                    </View>
                  ))}
              </Card>
              {b.team.length ? (
                <Card>
                  <SectionTitle inCard>Team</SectionTitle>
                  {b.team.map((t) => (
                    <Amt key={`${t.role}-${t.name}`} label={t.role} value={t.name} />
                  ))}
                </Card>
              ) : null}
              {b.visitId ? <Button label="Open patient record" kind="secondary" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: b.visitId!, tab: 'summary' } })} /> : null}
              {before ? <Hint>Your ticks show at the nursing station too. Items the theatre has already recorded are ticked by themselves.</Hint> : null}
              <Updated at={load.updatedAt} offline={status === 'offline'} />
            </>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  check: { borderBottomWidth: 1, borderBottomColor: colors.divider, paddingBottom: 6 },
  ticks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 40 },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted, marginTop: 6 },
  fact: { flexDirection: 'row', gap: 10, paddingVertical: 7 },
  factLabel: { width: 104, fontSize: 13, lineHeight: 19, color: colors.muted },
  factValue: { flex: 1, fontSize: 13.5, lineHeight: 19, color: colors.text },
});
