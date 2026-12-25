import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { PatientCheckIn } from '@/backend/types';
import { storedImage } from '@/data/openDocument';
import { when } from '@/lib/clinical';
import { CHECK_IN } from '@/lib/followUps';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

import { PILL } from './ConsultRow';
import { Card, Pill, RoundButton, SectionTitle } from './ui';
import { Text } from './ui/Text';

/** DA-FU-04: each check-in with the patient's answers and photo, newest first. */
export function CheckIns({ checkIns, templateName }: { checkIns: PatientCheckIn[]; templateName: string | null }) {
  if (!checkIns.length) return null;
  return (
    <Card style={{ gap: 14 }}>
      <SectionTitle inCard right={templateName ?? undefined}>
        Check-ins at home
      </SectionTitle>
      {[...checkIns].reverse().map((c) => (
        <View key={c.id} style={{ gap: 4 }}>
          <View style={s.head}>
            <Text style={s.day}>{`Day ${c.day}`}</Text>
            <Text style={s.line}>{c.submittedAt ? `answered ${when(c.submittedAt)}` : c.sentAt ? `sent ${when(c.sentAt)}` : when(c.scheduledAt)}</Text>
            <Pill tone={PILL[CHECK_IN[c.status].tone]}>{CHECK_IN[c.status].label}</Pill>
          </View>
          {c.answers.map((a) => (
            <Text key={a.question} style={[s.line, a.flagged && s.flagged]}>
              {a.question} <Text style={[s.answer, a.flagged && s.flagged]}>{a.answer}</Text>
            </Text>
          ))}
          {/* Readings out of range are flags without a question. */}
          {c.flags.filter((f) => !c.answers.some((a) => a.flagged && f.includes(a.question))).length ? <Text style={s.flagged}>{c.flags.join(' · ')}</Text> : null}
          {c.note ? <Text style={s.answer}>{`“${c.note}”`}</Text> : null}
          {c.photoDocumentId ? <PatientPhoto documentId={c.photoDocumentId} label={`Photo from day ${c.day}`} /> : null}
        </View>
      ))}
    </Card>
  );
}

/** Shown inside the app only, never saved on the phone. */
export function PatientPhoto({ documentId, label }: { documentId: string; label: string }) {
  const { backend } = useSession();
  const insets = useSafeAreaInsets();
  const [source, setSource] = useState<{ uri: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    storedImage(backend.documentFilePath(documentId))
      .then((r) => live && setSource(r))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [backend, documentId]);
  if (failed) return <Text style={s.line}>The photo could not be loaded.</Text>;
  if (!source) return <ActivityIndicator color={colors.brand} />;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="imagebutton" accessibilityLabel={label} style={s.photo}>
        <Image source={source} cachePolicy="memory" contentFit="cover" style={StyleSheet.absoluteFill} onError={() => setFailed(true)} />
      </Pressable>
      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <View style={[s.viewer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={s.viewerHead}>
            <Text style={s.viewerTitle}>{label}</Text>
            <RoundButton icon="x" label="Close photo" onPress={() => setOpen(false)} />
          </View>
          <Image source={source} cachePolicy="memory" contentFit="contain" style={{ flex: 1 }} accessibilityLabel={label} />
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  day: { fontSize: 14, fontWeight: '700', color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
  answer: { fontSize: 13, lineHeight: 19, fontWeight: '600', color: colors.text },
  flagged: { fontSize: 13, lineHeight: 19, fontWeight: '700', color: colors.danger },
  photo: { width: 132, height: 132, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.subtle, marginTop: 4 },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerHead: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  viewerTitle: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '600' },
});
