import { useState } from 'react';
import { View } from 'react-native';

import type { Delegates } from '@/backend/types';
import { Choice } from '@/components/Choice';
import { Button, Hint, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { useAction } from '@/components/useAction';
import { CardSec, Empty, PCard, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { day } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** DA-DIS-03: who may sign discharge summaries for me. */
export default function DelegatesScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<Delegates>('delegates', () => backend.getDelegates());
  const act = useAction();
  const [q, setQ] = useState('');
  const run = (key: string, fn: () => Promise<unknown>) => void act.run(key, fn).then((ok) => { if (ok) { setQ(''); void load.reload(); } });
  return (
    <WorkScreen title="Who signs for me" subtitle="Discharge summaries of your patients" load={load} label="your delegates">
      {(d) => {
        const people = d.doctors.filter((x) => !d.mine.some((m) => m.doctorId === x.id) && `${x.name} ${x.department ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, q.trim() ? 20 : 6);
        return (
          <>
            {act.error ? <Notice tone="r">{act.error}</Notice> : null}
            <PCard>
              <CardSec>MAY SIGN FOR ME</CardSec>
              {d.mine.length ? d.mine.map((m) => (
                <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', color: colors.text }}>{m.name}</Text>
                    <Text style={{ fontSize: 12.5, color: colors.muted }}>{`Since ${day(m.since)}`}</Text>
                  </View>
                  <Button size="small" kind="secondary" label="Remove" accessibilityLabel={`Remove ${m.name}`} busy={act.busy === m.id} disabled={!!act.busy} onPress={() => run(m.id, () => backend.removeDelegate(m.id))} />
                </View>
              )) : <Empty>Nobody. Only you can sign.</Empty>}
            </PCard>
            {d.iSignFor.length ? <Notice tone="b" icon="info">{`You may sign for ${d.iSignFor.join(', ')}.`}</Notice> : null}
            <PCard style={{ gap: 8 }}>
              <CardSec>ADD A DOCTOR</CardSec>
              <TextField label="Find a doctor" hideLabel placeholder="Name or department" value={q} onChange={setQ} autoCorrect={false} />
              {people.map((x) => <Choice key={x.id} label={x.name} detail={x.department} on={false} disabled={!!act.busy} onPress={() => run(x.id, () => backend.addDelegate(x.id))} />)}
            </PCard>
            <Hint>They can open your admitted patients’ discharge summaries, edit them and sign for you. The summary shows who signed, and for whom.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}
