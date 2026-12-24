import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { RecordSummary, RecordingEvidence, ScribeDraft } from '@/backend/types';
import { Choice } from '@/components/Choice';
import { Dictation } from '@/components/Dictation';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Hint, Notice, page, SectionTitle } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useAction } from '@/components/useAction';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { leaveRxDraft } from '@/data/rxDraft';
import { useAi } from '@/data/useAi';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const EVIDENCE: [RecordingEvidence, string][] = [['PATIENT_SAID_YES', 'The patient agreed'], ['RELATIVE_SAID_YES', 'A relative agreed for the patient'], ['SIGNED_FORM', 'There is a signed form']];
const PARTS = [['subjective', 'Subjective'], ['objective', 'Objective'], ['assessment', 'Assessment'], ['plan', 'Plan']] as const;
type Soap = Pick<ScribeDraft, (typeof PARTS)[number][0]>;

/** DA-AI-05: with the patient's consent, the conversation becomes draft SOAP notes and a draft prescription. */
export default function ScribeScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const ai = useAi();
  const { busy, error, run } = useAction();
  const [evidence, setEvidence] = useState<RecordingEvidence | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [heard, setHeard] = useState('');
  const [listening, setListening] = useState(false);
  const [draft, setDraft] = useState<ScribeDraft | null>(null);
  const [soap, setSoap] = useState<Soap | null>(null);
  const [saved, setSaved] = useState(false);
  const back = useLeaveGuard(listening || (!!heard && !saved));
  const editable = record.data?.editable !== false;

  const write = () => void run('draft', async () => {
    const d = await backend.draftFromConversation(visitId, heard);
    setDraft(d);
    setSoap({ subjective: d.subjective, objective: d.objective, assessment: d.assessment, plan: d.plan });
    setSaved(false);
    if (d.medicines.length) leaveRxDraft(visitId, 'the conversation', d.medicines);
  });
  const text = soap ? PARTS.filter(([k]) => soap[k].trim()).map(([k, l]) => `${l}: ${soap[k].trim()}`).join('\n') : '';
  const save = () => void run('save', async () => { await backend.addProgressNote(visitId, text, 'progress'); invalidate(`p:${visitId}:`); setSaved(true); });

  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="Notes from the conversation" subtitle={record.data?.name} onBack={back} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {error ? <Notice tone="r">{error}</Notice> : null}
          {!ai.scribe ? <Notice tone="b">{ai.limitReached ? 'The hospital’s AI limit for this month is used up.' : 'This is switched off for your hospital, or there is no connection.'}</Notice> : !agreed ? (
            <Card style={{ gap: 10 }}>
              <SectionTitle inCard>Ask first</SectionTitle>
              <Text style={s.text}>“May I record our conversation so that the computer can help write the notes? The recording is not kept.”</Text>
              {EVIDENCE.map(([k, label]) => <Choice key={k} label={label} on={evidence === k} onPress={() => setEvidence(k)} />)}
              <Button label="Continue" busy={busy === 'consent'} disabled={!evidence || !editable} onPress={() => void run('consent', async () => { await backend.giveRecordingConsent(visitId, evidence!); setAgreed(true); })} />
              {!editable ? <Text style={s.meta}>This visit is closed.</Text> : null}
            </Card>
          ) : !draft ? (
            <Card style={{ gap: 12 }}>
              <SectionTitle inCard>Listen</SectionTitle>
              <Text style={s.meta}>Choose the main language, put the phone between you, and talk as usual. Say findings and medicines aloud. Up to 30 minutes.</Text>
              <Dictation visitId={visitId} feature="scribe" label={heard ? 'Record more' : 'Start listening'} onBusy={setListening} onText={(t) => setHeard((old) => [old, t].filter(Boolean).join('\n'))} />
              {heard ? <TextArea label="What was heard" value={heard} onChange={setHeard} minHeight={120} maxLength={60_000} /> : null}
              {heard ? <Button label={busy === 'draft' ? 'Writing…' : 'Write the notes'} busy={busy === 'draft'} disabled={listening || heard.trim().length < 3} onPress={write} /> : null}
            </Card>
          ) : (
            <>
              <Notice tone="a" icon="warn" title="Drafted by AI">Read every line and correct it. Speech recognition makes mistakes with names, doses and numbers.</Notice>
              {draft.unclear.length ? <Notice tone="a" title="Not clear">{draft.unclear.join('\n')}</Notice> : null}
              {soap ? PARTS.map(([k, label]) => <TextArea key={k} label={label} value={soap[k]} onChange={(v) => { setSoap({ ...soap, [k]: v }); setSaved(false); }} minHeight={72} maxLength={2000} />) : null}
              {saved ? <Notice tone="g">Saved as a progress note.</Notice> : <Button label="Save as a progress note" icon="check" busy={busy === 'save'} disabled={!!busy || !text || text.length > 8000} onPress={save} />}
              {draft.tests.length ? <Notice tone="b" title="Tests mentioned">{`${draft.tests.join(', ')}. Order them under Orders.`}</Notice> : null}
              {draft.medicines.length ? <Button kind="secondary" icon="pill" label={`Check the ${draft.medicines.length} medicine${draft.medicines.length === 1 ? '' : 's'} and prescribe`} disabled={!saved} onPress={() => router.push({ pathname: '/prescribe/[visitId]', params: { visitId } })} /> : null}
              {draft.medicines.length && !saved ? <Hint>Save the notes first.</Hint> : null}
            </>
          )}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 36, paddingBottom: 48, gap: 12 },
  text: { fontSize: 14.5, lineHeight: 21, color: colors.text },
  meta: { fontSize: 13, lineHeight: 18, color: colors.muted },
});
