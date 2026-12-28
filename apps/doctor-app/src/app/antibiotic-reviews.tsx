import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { AntibioticReviews } from '@/backend/types';
import { Button, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useAction } from '@/components/useAction';
import { Empty, PCard, Pc2, Sheet, SmallButton, WorkScreen } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { bedLabel, when } from '@/lib/clinical';
import { frequencyText } from '@/lib/prescribing';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

type Review = AntibioticReviews['reviews'][number];
const STATE = { later: ['Later', ''], due: ['Due now', 'a'], overdue: ['Over 72 hours', 'r'] } as const;

/** DA-RX-05: each antibiotic again after 48 to 72 hours, with the culture beside it. */
export default function AntibioticReviewsScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<AntibioticReviews>('antibiotic-reviews', () => backend.getAntibioticReviews());
  const [open, setOpen] = useState<Review | null>(null);
  return (
    <WorkScreen title="Antibiotic reviews" subtitle="After 48 to 72 hours" load={load} label="antibiotic reviews">
      {(d) => (
        <>
          {!d.reviews.length ? <Empty>No antibiotics waiting for a review.</Empty> : null}
          {d.reviews.map((r) => (
            <PCard key={r.id}>
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Text style={{ flex: 1, fontWeight: '700', color: colors.text }}>{`${r.name} · ${bedLabel(r)}`}</Text>
                  <Pc2 tone={STATE[r.state][1]}>{STATE[r.state][0]}</Pc2>
                </View>
                <Text style={{ color: colors.text }}>{`${r.medicine} ${r.dosage}, ${frequencyText(r.frequency)}`}</Text>
                <Text style={{ color: colors.muted, fontSize: 12.5 }}>{`Started ${when(r.startedAt)} · review from ${when(r.dueAt)}`}</Text>
                {r.cultures.length ? r.cultures.map((c, i) => <Text key={i} style={{ color: c.ready ? colors.text : colors.warn, fontSize: 13 }}>{`${c.test}: ${c.result ?? `not ready (sent ${when(c.orderedAt)})`}`}</Text>) : <Text style={{ color: colors.warn, fontSize: 13 }}>No culture was sent.</Text>}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <SmallButton primary label="Decide" accessibilityLabel={`Decide on ${r.medicine} for ${r.name}`} onPress={() => setOpen(r)} />
                  <SmallButton label="Open patient" accessibilityLabel={`Open ${r.name}`} onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: r.visitId } })} />
                </View>
              </View>
            </PCard>
          ))}
          {open ? <Decide key={open.id} r={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); invalidate(`p:${open.visitId}:`); void load.reload(); }} /> : null}
        </>
      )}
    </WorkScreen>
  );
}

function Decide({ r, onClose, onDone }: { r: Review; onClose: () => void; onDone: () => void }) {
  const { backend } = useSession();
  const act = useAction();
  const [note, setNote] = useState('');
  const save = (outcome: 'CONTINUE' | 'CHANGE' | 'STOP') => void act.run(outcome, () => backend.reviewAntibiotic(r.id, outcome, note.trim() || undefined)).then((ok) => {
    if (!ok) return;
    onDone();
    if (outcome === 'CHANGE') router.push({ pathname: '/prescribe/[visitId]', params: { visitId: r.visitId } });
  });
  return (
    <Sheet visible title={`${r.medicine}: 48-hour review`} onClose={onClose}>
      <View style={{ gap: 12 }}>
        <TextArea label="Note (needed to stop)" value={note} onChange={setNote} placeholder="For example: culture negative, no fever for 24 hours" minHeight={60} maxLength={500} />
        {act.error ? <Notice tone="r">{act.error}</Notice> : null}
        <Button label="Continue it" busy={act.busy === 'CONTINUE'} onPress={() => save('CONTINUE')} />
        <Button kind="secondary" label="Stop it and prescribe another" busy={act.busy === 'CHANGE'} onPress={() => save('CHANGE')} />
        <Button kind="danger" label="Stop it" disabled={!note.trim()} busy={act.busy === 'STOP'} onPress={() => save('STOP')} />
      </View>
    </Sheet>
  );
}
