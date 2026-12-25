import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Gender, NewsFields, NewsSettingsInput, NewsSummary } from '@/backend/types';
import { when } from '@/lib/clinical';
import { NEWS_ALERT, NEWS_URGENT, NOT_USED, fieldsOf, newsBadge, overdueText, trendText } from '@/lib/news';
import { colors, font, sev } from '@/theme';

import { Card, Hint, Icon, SectionTitle } from './ui';
import { Text } from './ui/Text';
import { Pc2 } from './work';

/** NEWS2 with its trend, and "vitals overdue" (DA-EWS-01, DA-EWS-03). */
export function NewsChips({ n }: { n: NewsFields }) {
  const badge = newsBadge(n);
  const late = overdueText(n);
  return (
    <>
      <View accessible accessibilityLabel={badge.say}>
        <Pc2 tone={badge.tone}>{badge.text}</Pc2>
      </View>
      {late ? <Pc2 tone="r">{late}</Pc2> : null}
    </>
  );
}

/** The score with the points of each sign, and the signs that are missing. */
export function NewsCard({ n, gender, onChange }: { n: NewsSummary; gender?: Gender | null; onChange?: (input: NewsSettingsInput) => Promise<void> }) {
  const badge = newsBadge(fieldsOf(n));
  const late = overdueText(n);
  // The parts belong to the scored set; newer vitals may lack signs.
  const newer = n.missing.length > 0 && !!n.vitalsRecordedAt;
  return (
    <Card style={{ gap: 8 }}>
      <SectionTitle inCard right={n.score != null && n.observedAt && !n.excluded ? when(n.observedAt) : undefined}>
        Early-warning score (NEWS2)
      </SectionTitle>
      {n.excluded ? (
        <Text style={s.line}>{NOT_USED[n.excluded]}</Text>
      ) : n.score == null ? (
        <Text style={s.line}>{n.vitalsRecordedAt ? 'No score yet: it needs all seven signs.' : 'No score yet: no vitals recorded.'}</Text>
      ) : (
        <>
          <View style={s.top}>
            <Text style={[s.score, { color: sev[badge.tone][1] }]} accessibilityLabel={badge.say}>
              {trendText(n.score, n.previousScore, n.complete)}
            </Text>
            <Text style={s.meaning}>{n.score >= NEWS_URGENT ? 'Urgent: see the patient now' : n.score >= NEWS_ALERT ? 'High: needs a doctor’s review' : 'Low'}</Text>
          </View>
          {n.complete ? null : <Text style={s.warn}>High even without the missing signs, so it is at least this.</Text>}
          <View>
            {n.parts.map((p) => (
              <View key={p.sign} style={s.part} accessible accessibilityLabel={`${p.label} ${p.value}: ${p.points} points`}>
                <Text style={s.sign}>{p.label}</Text>
                <Text style={s.value}>{p.value}</Text>
                <Text style={[s.points, p.points > 0 && { color: p.points === 3 ? colors.danger : colors.warnText }]}>{p.points}</Text>
              </View>
            ))}
          </View>
        </>
      )}
      {newer && !n.excluded ? <Text style={s.warn}>{`Not in the latest vitals: ${n.missing.join(', ')}.`}</Text> : null}
      {late ? <Text style={[s.warn, { color: colors.danger }]}>{late}</Text> : null}
      {onChange ? <NewsSettings scale2={n.scale2} excluded={n.excluded} gender={gender} onChange={onChange} /> : null}
    </Card>
  );
}

/** The doctor's ticks: scale 2 for long-term low oxygen, and pregnancy, where NEWS2 is not used (DA-EWS-03). */
export function NewsSettings({ scale2, excluded, gender, onChange }: { scale2: boolean; excluded: 'CHILD' | 'PREGNANCY' | null | undefined; gender?: Gender | null; onChange: (input: NewsSettingsInput) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (excluded === 'CHILD') return null;
  const save = async (input: NewsSettingsInput) => {
    setBusy(true);
    setError(null);
    try {
      await onChange(input);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={s.settings}>
      {excluded ? null : <Tick label="Long-term low oxygen: use SpO₂ scale 2" detail="For a confirmed target of 88–92%, for example in COPD" on={scale2} disabled={busy} onPress={() => void save({ scale2: !scale2 })} />}
      {gender !== 'MALE' || excluded === 'PREGNANCY' ? <Tick label="Pregnant: do not use NEWS2" detail="No score and no early-warning alerts" on={excluded === 'PREGNANCY'} disabled={busy} onPress={() => void save({ excludedReason: excluded === 'PREGNANCY' ? null : 'PREGNANCY' })} /> : null}
      {error ? (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {scale2 && !excluded ? <Hint style={{ paddingHorizontal: 0 }}>On oxygen, scale 2 also gives points for SpO₂ above 92%.</Hint> : null}
    </View>
  );
}

function Tick({ label, detail, on, disabled, onPress }: { label: string; detail: string; on: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled }} accessibilityLabel={label} style={({ pressed }) => [s.tick, pressed && { backgroundColor: colors.hover }, disabled && { opacity: 0.6 }]}>
      <View style={[s.box, on && s.boxOn]}>{on ? <Icon name="check" color="#fff" size={14} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={s.tickLabel}>{label}</Text>
        <Text style={s.small}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  score: { fontFamily: font.display, fontSize: 30, lineHeight: 38, fontWeight: '700' },
  meaning: { flex: 1, fontSize: 13.5, fontWeight: '600', color: colors.text },
  part: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.divider },
  sign: { width: 116, fontSize: 13, color: colors.muted },
  value: { flex: 1, fontSize: 13.5, color: colors.text },
  points: { minWidth: 20, textAlign: 'right', fontSize: 14, fontWeight: '700', color: colors.muted },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
  warn: { fontSize: 13, lineHeight: 19, fontWeight: '600', color: colors.warnText },
  error: { fontSize: 13, lineHeight: 19, color: colors.danger },
  settings: { gap: 4, borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 6 },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 6, borderRadius: 10 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.inputBorder, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  tickLabel: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: colors.text },
  small: { fontSize: 12.5, lineHeight: 17, color: colors.muted },
});
