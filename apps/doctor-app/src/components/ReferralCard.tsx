import { StyleSheet, View } from 'react-native';

import type { ReferralSource } from '@/backend/types';
import { useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

import { Card, SectionTitle } from './ui';
import { Text } from './ui/Text';

/** DA-REF-05: who sent this patient in. Nothing shows for a patient who came on their own. */
export function ReferralCard({ visitId }: { visitId: string }) {
  const { backend } = useSession();
  const { data } = useCachedLoad<ReferralSource[]>(`p:${visitId}:referral`, () => backend.getReferralSource(visitId));
  const rows = (data ?? []).filter((r) => r.externalDoctor || r.source || r.remarks);
  if (!rows.length) return null;
  return (
    <Card style={{ gap: 10 }}>
      <SectionTitle inCard>Referred by</SectionTitle>
      {rows.map((r) => (
        <View key={r.id} style={{ gap: 2 }}>
          <Text style={s.name}>{r.externalDoctor ?? r.source}</Text>
          <Text style={s.line}>{[r.externalDoctor ? r.source : null, r.phone, r.address].filter(Boolean).join(' · ') || 'No contact details recorded'}</Text>
          {r.referredTo ? <Text style={s.line}>{`Referred to ${r.referredTo}`}</Text> : null}
          {r.remarks ? <Text style={s.line}>{r.remarks}</Text> : null}
        </View>
      ))}
    </Card>
  );
}

const s = StyleSheet.create({
  name: { fontSize: 14.5, fontWeight: '700', color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
});
