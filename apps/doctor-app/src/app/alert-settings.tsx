import { StyleSheet, View } from 'react-native';

import type { AlertPreferences, NoticeCategory } from '@/backend/types';
import { Choice } from '@/components/Choice';
import { Button, Hint, LightChip, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useAction } from '@/components/useAction';
import { CardSec, PCard, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { NOTICE_KIND } from '@/lib/notices';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const move = (t: string, by: number) => {
  const m = (Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + by + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** DA-NOT-02: quiet hours and which alerts ring. Urgent alerts ignore both. */
export default function AlertSettingsScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<AlertPreferences>('alert-preferences', () => backend.getAlertPreferences());
  const act = useAction();
  const save = (d: AlertPreferences, p: Partial<AlertPreferences>) => void act.run('save', async () => {
    await backend.setAlertPreferences({ muted: d.muted, quietStart: d.quietStart, quietEnd: d.quietEnd, ...p });
    await load.reload();
  });
  const toggle = (d: AlertPreferences, c: NoticeCategory) => save(d, { muted: d.muted.includes(c) ? d.muted.filter((x) => x !== c) : [...d.muted, c] });
  return (
    <WorkScreen title="Alert settings" subtitle="Urgent alerts always ring" load={load} label="your alert settings">
      {(d) => (
        <>
          {act.error ? <Notice tone="r">{act.error}</Notice> : null}
          <Notice tone="b" icon="info" title="These always ring">Critical results, NEWS2 of 7 or more, emergency and urgent consults, ER requests that need you now, and a handover to you. Quiet hours do not hold them.</Notice>
          <PCard style={{ gap: 10 }}>
            <CardSec>QUIET HOURS</CardSec>
            <View style={s.wrap}>
              <LightChip label="Off" on={!d.quietStart} onPress={() => save(d, { quietStart: null, quietEnd: null })} />
              <LightChip label="On" on={!!d.quietStart} onPress={() => (d.quietStart ? undefined : save(d, { quietStart: '22:00', quietEnd: '07:00' }))} />
            </View>
            {d.quietStart && d.quietEnd ? (
              <>
                <Time label="From" value={d.quietStart} busy={!!act.busy} onMove={(b) => save(d, { quietStart: move(d.quietStart!, b) })} />
                <Time label="Until" value={d.quietEnd} busy={!!act.busy} onMove={(b) => save(d, { quietEnd: move(d.quietEnd!, b) })} />
                {d.quietStart === d.quietEnd ? <Notice tone="a">Start and end are the same, so nothing is held.</Notice> : null}
              </>
            ) : null}
            <Hint>Updates that come in quiet hours wait in your notifications. You get one message when quiet hours end.</Hint>
          </PCard>
          <PCard style={{ gap: 8 }}>
            <CardSec>FOR YOUR INFORMATION: WHAT RINGS</CardSec>
            {d.categories.map((c) => (
              <Choice key={c} multi label={NOTICE_KIND[c].label} detail={NOTICE_KIND[c].detail} on={!d.muted.includes(c)} disabled={!!act.busy} onPress={() => toggle(d, c)} />
            ))}
            <Hint>Alerts you switch off are still kept in your notifications.</Hint>
          </PCard>
        </>
      )}
    </WorkScreen>
  );
}

function Time({ label, value, onMove, busy }: { label: string; value: string; onMove: (by: number) => void; busy: boolean }) {
  return (
    <View style={s.time}>
      <Text style={s.label}>{label}</Text>
      <Button size="small" kind="secondary" label="−" accessibilityLabel={`${label}: 30 minutes earlier`} disabled={busy} onPress={() => onMove(-30)} />
      <Text style={s.value}>{value}</Text>
      <Button size="small" kind="secondary" label="+" accessibilityLabel={`${label}: 30 minutes later`} disabled={busy} onPress={() => onMove(30)} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 8 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { flex: 1, fontSize: 14, color: colors.text },
  value: { minWidth: 64, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.text },
});
