import { StyleSheet, View } from 'react-native';

import type { AlertStep } from '@/backend/types';
import { when } from '@/lib/clinical';
import { colors } from '@/theme';

import { Card, SectionTitle } from './ui';
import { Text } from './ui/Text';

/** "What happened": who was told, when it arrived, who answered. */
export function AlertTimeline({ steps }: { steps: AlertStep[] }) {
  return (
    <Card style={{ gap: 8 }}>
      <SectionTitle inCard>What happened</SectionTitle>
      {steps.map((t) => (
        <View key={t.id} style={s.step}>
          <Text style={s.at}>{when(t.at)}</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>{[t.label, t.by ?? t.person].filter(Boolean).join(' · ')}</Text>
            {t.by && t.person && t.by !== t.person ? <Text style={s.line}>{`To ${t.person}`}</Text> : null}
            {t.note ? <Text style={s.line}>{t.note}</Text> : null}
          </View>
        </View>
      ))}
    </Card>
  );
}

const s = StyleSheet.create({
  step: { flexDirection: 'row', gap: 12 },
  at: { width: 104, fontSize: 12.5, lineHeight: 20, color: colors.muted },
  label: { fontSize: 13.5, lineHeight: 20, fontWeight: '600', color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
});
