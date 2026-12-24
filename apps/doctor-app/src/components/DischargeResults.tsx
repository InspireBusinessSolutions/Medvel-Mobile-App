import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import type { ResultAfterDischarge } from '@/backend/types';
import { setInboxCount } from '@/data/inboxCount';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { clearAlertPush } from '@/device/push';
import { flagLabel, when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

import { Card, LoadError, Pill, SectionTitle } from './ui';
import { Text } from './ui/Text';
import { TextArea } from './ui/TextArea';
import { SmallButton } from './work';

/** DA-PEND-02: results that came in after the patient went home, each waiting until it is marked reviewed. */
export function DischargeResults() {
  const { backend } = useSession();
  const load = useCachedLoad<ResultAfterDischarge[]>('discharge-results', () => backend.listDischargeResults(), { everyMs: 30_000 });
  const rows = load.data ?? [];
  const reviewed = async (r: ResultAfterDischarge, note: string) => {
    await backend.reviewDischargeResult(r.id, note.trim() || undefined);
    void clearAlertPush(r.id);
    void backend.getUnreadNotificationCount().then(setInboxCount).catch(() => undefined);
    invalidate('home');
    await load.reload();
  };
  return (
    <>
      <SectionTitle right={rows.length ? String(rows.length) : undefined}>Results after discharge</SectionTitle>
      {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={!!load.data} /> : null}
      {load.data && !rows.length ? (
        <Card>
          <Text style={s.muted}>No results waiting for review.</Text>
        </Card>
      ) : null}
      {rows.map((r) => (
        <ResultCard key={r.id} r={r} onReviewed={(note) => reviewed(r, note)} />
      ))}
    </>
  );
}

function ResultCard({ r, onReviewed }: { r: ResultAfterDischarge; onReviewed: (note: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scan = r.kind === 'radiology';
  const flag = flagLabel(r.flag);
  const value = `${r.value ?? '—'}${r.unit ? ` ${r.unit}` : ''}`;
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onReviewed(note);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
      setBusy(false);
    }
  };
  const call = () => Linking.openURL(`tel:${r.contactPhone}`).catch(() => setError(`This device cannot place calls. The number is ${r.contactPhone}.`));
  return (
    <Card tone={r.critical ? 'critical' : 'warn'} style={{ gap: 8 }}>
      <View style={s.top}>
        <Text style={s.name}>{r.patientName}</Text>
        {r.critical ? <Pill tone="critical">{flag ?? 'Critical'}</Pill> : flag ? <Pill tone="warn">{flag}</Pill> : null}
      </View>
      <View>
        <Text style={s.test}>{scan ? r.test : `${r.test}: ${value}`}</Text>
        {scan && r.value ? <Text style={s.line}>{r.value}</Text> : null}
        {r.previousValue ? <Text style={[s.line, s.corrected]}>{`Corrected by the ${scan ? 'radiologist' : 'lab'}. It was ${r.previousValue}${scan || !r.unit ? '' : ` ${r.unit}`}.`}</Text> : null}
        <Text style={s.line}>{[`${scan ? 'Reported' : 'Result'} ${when(r.at)}`, `${r.fromEr ? 'left the ER' : 'discharged'} ${when(r.dischargedAt)}`, r.mrn].filter(Boolean).join(' · ')}</Text>
      </View>
      {error ? (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {open ? (
        <>
          <TextArea label="Note (optional)" value={note} onChange={setNote} placeholder="For example: called the patient, antibiotic changed" minHeight={56} maxLength={1000} editable={!busy} />
          <View style={s.actions}>
            <SmallButton primary label={busy ? 'Saving…' : 'Confirm reviewed'} onPress={() => void save()} />
            <SmallButton label="Cancel" onPress={() => setOpen(false)} />
          </View>
        </>
      ) : (
        <View style={s.actions}>
          <SmallButton primary label="Mark reviewed" onPress={() => setOpen(true)} />
          {r.contactPhone ? <SmallButton label="Call patient" icon="phone" onPress={() => void call()} /> : null}
          {r.visitId ? <SmallButton label="Open record" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: r.visitId!, tab: scan ? 'radiology' : 'labs' } })} /> : null}
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  test: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
  corrected: { color: colors.warnText, fontWeight: '600' },
  muted: { fontSize: 13.5, color: colors.muted },
  error: { fontSize: 13, lineHeight: 19, color: colors.danger },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
