import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import type { CriticalAckKind, CriticalAlertDetail, CriticalTimelineEvent, DoctorOption, DoctorStatusKind } from '@/backend/types';
import { statusColor } from '@/components/StatusPicker';
import { Button, Hint, Icon, Notice, Pill, TextInput } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { CardSec, CheckRow, PCard, Sheet, SheetLabel, WorkScreen, type CheckState } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { ApiError } from '@/api/client';
import { flagLabel, when } from '@/lib/clinical';
import { minutesText, nextStep, patientBits, routedLabel } from '@/lib/critical';
import { useNow } from '@/lib/useNow';
import { useSession } from '@/session/SessionProvider';
import { colors, font, palette } from '@/theme';

const STATUS_TEXT: Record<DoctorStatusKind, string> = { IN_OPD: 'In OPD', AVAILABLE: 'Available', IN_PROCEDURE: 'In procedure', DND: 'Do not disturb', OFF_DUTY: 'Off duty' };

/** Who was told, as the prototype's "Who has been told" list. */
function TimelineRow({ e, last }: { e: CriticalTimelineEvent; last: boolean }) {
  const state: CheckState = e.kind === 'PUSH_FAILED' || e.kind === 'NO_RECIPIENT' || e.kind === 'CALL_DUE' ? 'blk' : e.kind === 'WITHDRAWN' ? 'na' : 'ok';
  const who = e.kind === 'ACKNOWLEDGED' || e.kind === 'REASSIGNED' ? e.by : e.person;
  const title = `${when(e.at)} · ${e.label}${who ? ` · ${who}` : ''}${e.kind === 'REASSIGNED' && e.person ? ` → ${e.person}` : ''}`;
  return <CheckRow state={state} title={title} sub={e.note} last={last} />;
}

/**
 * Critical result (4.4, DA-CRIT-03): the value, the range and earlier values,
 * who has been told, and the three answers: acting, known/expected (with a
 * reason), or not my patient (pass it on).
 */
export default function CriticalResultScreen() {
  const { alertId } = useLocalSearchParams<{ alertId: string }>();
  const { backend, status } = useSession();
  const load = useCachedLoad<CriticalAlertDetail>(`crit:${alertId}`, () => backend.getCriticalResult(alertId), { everyMs: 60 * 1000 });
  const [fresh, setFresh] = useState<{ d: CriticalAlertDetail; loadedAt: number | null } | null>(null);
  const [busy, setBusy] = useState<'acting' | 'known' | 'pass' | null>(null);
  const [sheet, setSheet] = useState<'known' | 'pass' | null>(null);
  const [reason, setReason] = useState('');
  const [query, setQuery] = useState('');
  const [doctors, setDoctors] = useState<DoctorOption[] | null>(null);
  const [picked, setPicked] = useState<DoctorOption | null>(null);
  const now = useNow(30_000);
  const offline = status === 'offline';

  // What this screen just saved, until the next load from the server.
  const data = fresh && load.updatedAt === fresh.loadedAt ? fresh.d : load.data;
  const shown = { ...load, data };

  const done = (d: CriticalAlertDetail, message: string) => {
    setFresh({ d, loadedAt: load.updatedAt });
    setSheet(null);
    setReason('');
    setPicked(null);
    invalidate('crit:');
    invalidate('home');
    Alert.alert(message);
  };
  const failed = (e: unknown) => {
    // Someone else acknowledged it, or the lab withdrew it: show the latest.
    if (e instanceof ApiError && e.status === 409) void load.reload();
    Alert.alert('Not saved', e instanceof Error ? e.message : 'Try again.');
  };

  const acknowledge = async (kind: CriticalAckKind) => {
    setBusy(kind === 'ACTING' ? 'acting' : 'known');
    try {
      const d = await backend.acknowledgeCriticalResult(alertId, kind, kind === 'KNOWN_EXPECTED' ? reason : undefined);
      done(d, 'Acknowledged. The escalation has stopped.');
    } catch (e) {
      failed(e);
    } finally {
      setBusy(null);
    }
  };

  const openPass = async () => {
    setSheet('pass');
    if (!doctors) await searchDoctors('');
  };
  const searchDoctors = async (q: string) => {
    setQuery(q);
    try {
      setDoctors(await backend.listDoctors(q.trim()));
    } catch {
      setDoctors([]);
    }
  };
  const pass = async () => {
    if (!picked) return;
    setBusy('pass');
    try {
      const d = await backend.reassignCriticalResult(alertId, picked.id, reason.trim());
      done(d, `Passed to ${picked.name}. Their clock starts now.`);
    } catch (e) {
      failed(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <WorkScreen title="Critical result" subtitle={data ? [data.patientName, patientBits(data)].filter(Boolean).join(' · ') : null} load={shown} label="critical result">
      {(d) => {
        const open = d.status === 'OPEN';
        const minutes = open ? Math.max(0, Math.floor((now - Date.parse(d.releasedAt)) / 60_000)) : d.minutesOpen;
        const routed = routedLabel(d.routedAs);
        return (
          <>
            <PCard style={{ borderWidth: 2, borderColor: open ? '#fecaca' : d.status === 'ACKNOWLEDGED' ? '#99f6e4' : colors.border, gap: 6 }}>
              <View style={s.row}>
                <Pill tone="critical">{flagLabel(d.flag)?.toUpperCase() ?? 'CRITICAL'}</Pill>
                <Text style={s.muted}>{`Released ${when(d.releasedAt)}`}</Text>
              </View>
              <View style={s.valueRow} accessible accessibilityLabel={`${d.test} ${d.value} ${d.unit ?? ''}`}>
                <Text style={s.value}>{d.value}</Text>
                <Text style={s.unit}>{[d.unit, d.test].filter(Boolean).join(' ')}</Text>
              </View>
              <Text style={s.muted}>{[d.normalRange ? `Normal ${d.normalRange}` : null, d.mrn].filter(Boolean).join(' · ')}</Text>
              {d.previous.length ? (
                <Text style={s.prev}>{`Earlier: ${d.previous.map((p) => `${p.value} (${when(p.at)})`).join(' · ')}`}</Text>
              ) : (
                <Text style={s.prev}>No earlier result of this test.</Text>
              )}
            </PCard>

            {open ? (
              <Notice tone="r" icon="clock" title={`Not acknowledged for ${minutesText(minutes)}`}>
                {nextStep(d, d.escalation, now)}
              </Notice>
            ) : d.status === 'ACKNOWLEDGED' && d.acknowledged ? (
              <Notice tone="g" title={`Acknowledged by ${d.acknowledged.byMe ? 'you' : d.acknowledged.by} at ${when(d.acknowledged.at)}`}>
                {[`${minutesText(d.minutesOpen)} after release.`, d.acknowledged.kind === 'KNOWN_EXPECTED' ? 'Known / expected.' : 'Acting on it.', d.acknowledged.note].filter(Boolean).join(' ')}
              </Notice>
            ) : (
              <Notice tone="a" title="Withdrawn by the lab">
                The value was corrected, the sample is being taken again, or the test was cancelled. Nothing to do.
              </Notice>
            )}

            {routed || !d.assignedToMe ? <Notice tone="b">{[routed, d.assignedToMe ? null : `Now with ${d.assignedTo.name}.`].filter(Boolean).join(' ')}</Notice> : null}

            {d.visitId ? (
              <Pressable onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: d.visitId!, tab: 'labs' } })} accessibilityRole="button" style={({ pressed }) => [s.open, pressed && { backgroundColor: palette.ink50 }]}>
                <Icon name="doc" color={colors.brand} size={18} />
                <Text style={s.openText}>Open patient record</Text>
                <Icon name="right" color={colors.muted} size={16} />
              </Pressable>
            ) : null}

            <PCard>
              <CardSec>WHO HAS BEEN TOLD</CardSec>
              {d.timeline.map((e, i) => (
                <TimelineRow key={e.id} e={e} last={i === d.timeline.length - 1} />
              ))}
            </PCard>

            {d.canAct ? (
              <View style={{ gap: 8 }}>
                <Button label="Seen – I’m acting on it" icon="check" onPress={() => void acknowledge('ACTING')} busy={busy === 'acting'} disabled={offline || !!busy} />
                <Button label="Seen – known / expected" kind="secondary" onPress={() => setSheet('known')} disabled={offline || !!busy} />
                <Button label="Not my patient – pass it on" kind="secondary" onPress={() => void openPass()} disabled={offline || !!busy} />
                {offline ? <Hint>You are offline. Acknowledging needs a connection.</Hint> : null}
              </View>
            ) : null}

            <Sheet visible={sheet === 'known'} title="Known / expected" onClose={() => setSheet(null)}>
              <TextArea label="Why is this expected?" placeholder="For example: known CKD, on dialysis plan" value={reason} onChange={setReason} minHeight={80} maxLength={500} />
              <Hint>Repeats of this test on this patient, in the same direction, will be logged without an alarm for 24 hours.</Hint>
              <Button label="Acknowledge" onPress={() => void acknowledge('KNOWN_EXPECTED')} busy={busy === 'known'} disabled={reason.trim().length < 3 || !!busy} />
            </Sheet>

            <Sheet visible={sheet === 'pass'} title="Pass it to another doctor" onClose={() => setSheet(null)}>
              <TextInput value={query} onChangeText={(t) => void searchDoctors(t)} placeholder="Search doctors" placeholderTextColor={colors.faint} style={s.search} accessibilityLabel="Search doctors" autoCorrect={false} />
              <SheetLabel>DOCTORS · ON DUTY FIRST</SheetLabel>
              {doctors == null ? (
                <Text style={s.muted}>Loading…</Text>
              ) : doctors.length ? (
                doctors.map((doc) => (
                  <Pressable key={doc.id} onPress={() => setPicked(doc)} accessibilityRole="radio" accessibilityState={{ selected: picked?.id === doc.id }} style={[s.opt, picked?.id === doc.id && s.optOn]}>
                    <View style={[s.dot, { backgroundColor: doc.status ? statusColor(doc.status) : doc.onDuty ? colors.brand : colors.faint }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.optName}>{doc.name}</Text>
                      <Text style={s.muted}>{[doc.department, doc.onDuty ? 'On duty now' : 'Not on duty', doc.status ? STATUS_TEXT[doc.status] : null].filter(Boolean).join(' · ')}</Text>
                    </View>
                    {picked?.id === doc.id ? <Icon name="check" color={colors.brand} size={18} /> : null}
                  </Pressable>
                ))
              ) : (
                <Text style={s.muted}>No doctor found.</Text>
              )}
              <TextArea label="Reason" placeholder="For example: patient transferred to surgery" value={reason} onChange={setReason} minHeight={64} maxLength={500} />
              <Button label={picked ? `Pass to ${picked.name}` : 'Choose a doctor'} onPress={() => void pass()} busy={busy === 'pass'} disabled={!picked || reason.trim().length < 3 || !!busy} />
              <Hint>They are alerted now and the escalation clock starts again. You can still see this result.</Hint>
            </Sheet>
          </>
        );
      }}
    </WorkScreen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  muted: { fontSize: 12.5, color: colors.muted },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 4 },
  value: { fontFamily: font.display, fontSize: 34, fontWeight: '700', color: colors.danger },
  unit: { fontSize: 15, fontWeight: '600', color: colors.text, flexShrink: 1 },
  prev: { fontSize: 13, color: colors.label },
  open: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 13 },
  openText: { flex: 1, fontSize: 14.5, fontWeight: '600', color: colors.text },
  search: { height: 44, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: 12, paddingHorizontal: 12, fontSize: 15, color: colors.text, marginBottom: 8 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  optOn: { borderColor: colors.brand, backgroundColor: colors.brandPale },
  optName: { fontSize: 14.5, fontWeight: '600', color: colors.text },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
