import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { AnswerItem, AnswerLink, QuestionReply, ReadyQuestions } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TopBar } from '@/components/TopBar';
import { Button, Hint, LightChip, ListRow, LoadError, Notice, page } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { useAction } from '@/components/useAction';
import { PCard } from '@/components/work';
import { useAi } from '@/data/useAi';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** The answer's source in the record. */
function open(link: AnswerLink) {
  switch (link.to) {
    case 'patient': return router.push({ pathname: '/patient/[visitId]', params: { visitId: link.visitId, tab: link.tab === 'results' ? 'labs' : link.tab } });
    case 'critical': return router.push({ pathname: '/critical/[alertId]', params: { alertId: link.id } });
    case 'consult': return router.push({ pathname: '/consult/[consultId]', params: { consultId: link.id } });
    case 'insurance': return router.push({ pathname: '/insurance-query/[queryId]', params: { queryId: link.id } });
    case 'follow_up': return router.push({ pathname: '/follow-up/[followUpId]', params: { followUpId: link.id } });
    case 'ot': return router.push({ pathname: '/ot-case/[bookingId]', params: { bookingId: link.id } });
    case 'discharge': return router.push({ pathname: '/discharge/[visitId]', params: { visitId: link.visitId } });
    case 'antibiotics': return router.push('/antibiotic-reviews');
  }
}
const SHOWN = 8;

/** DA-AI-01: quick questions about my patients: ready ones to tap, or typed key words. DA-AI-08 only when the hospital switched it on. */
export default function AskScreen() {
  const { backend } = useSession();
  const ready = useCachedLoad<ReadyQuestions>('ready-questions', () => backend.getReadyQuestions());
  const ai = useAi();
  const { busy, error, run } = useAction();
  const [text, setText] = useState('');
  const [turns, setTurns] = useState<{ n: number; question: string; reply: QuestionReply }[]>([]);

  const ask = (question: string, more: { key?: string; visitId?: string } = {}) => {
    if (!question.trim()) return;
    void run('ask', async () => {
      const reply = await backend.askQuestion({ question: question.trim(), ...more });
      setTurns((old) => [{ n: (old[0]?.n ?? 0) + 1, question: question.trim(), reply }, ...old].slice(0, 20));
      setText('');
    });
  };
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <TopBar />
      <ScreenHeader title="Quick questions" subtitle="About your patients, from the record" onBack={() => router.back()} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          <TextField label="Your question" value={text} onChange={setText} placeholder={ai.freeQuestions ? 'Ask in English or Hinglish' : 'creat trend bed 12'} autoCapitalize="none" autoCorrect={false} maxLength={300} />
          <Button label="Ask" icon="search" busy={busy === 'ask'} disabled={!text.trim()} onPress={() => ask(text)} />
          {error ? <Notice tone="r">{error}</Notice> : null}
          {ready.error && !ready.data ? <LoadError error={ready.error} onRetry={() => void ready.reload()} hasData={false} /> : null}
          {ready.data ? (
            <ScrollView horizontal={turns.length > 0} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={turns.length ? s.line : s.wrap}>
              {ready.data.ready.map((q) => <LightChip key={q.key} label={q.text} on={false} onPress={() => ask(q.text, { key: q.key })} />)}
            </ScrollView>
          ) : null}
          {!turns.length && ready.data ? (
            <PCard style={{ gap: 6 }}>
              <Text style={s.title}>Or type key words</Text>
              {ready.data.examples.map((e) => <Text key={e} style={s.example} accessibilityRole="button" onPress={() => setText(e)}>{e}</Text>)}
            </PCard>
          ) : null}
          {turns.map((t) => <Turn key={t.n} question={t.question} reply={t.reply} onChoose={(visitId) => ask(t.question, { visitId })} />)}
          <Hint>{`Answers come only from the hospital record of patients you may open. They are not treatment advice. Questions are logged.${ai.freeQuestions ? ' A question the app does not know is read by AI; patient details are not sent.' : ''}`}</Hint>
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

function Turn({ question, reply, onChoose }: { question: string; reply: QuestionReply; onChoose: (visitId: string) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.asked}>{question}</Text>
      {!reply.understood ? <Notice tone="b" title="Not understood">{reply.note ?? 'Try a ready question, or key words such as “K bed 12”, “pending cultures” or “who is on heparin”.'}</Notice> : null}
      {reply.answers.map((a, i) => (
        <PCard key={i} style={{ gap: 4 }}>
          <Text style={s.title}>{`${a.title}${a.items.length > 1 ? ` (${a.items.length})` : ''}`}</Text>
          {a.choose ? a.choose.map((c) => <LightChip key={c.visitId} label={c.label} on={false} onPress={() => onChoose(c.visitId)} />) : null}
          {!a.choose && !a.items.length ? <Text style={s.meta}>{a.empty}</Text> : null}
          <Items items={a.items} />
        </PCard>
      ))}
      {reply.usedAi ? <Text style={s.meta}>Your question was read by AI. The answer comes from the record.</Text> : null}
    </View>
  );
}
function Items({ items }: { items: AnswerItem[] }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {(all ? items : items.slice(0, SHOWN)).map((it, i) => (
        <ListRow key={i} first={i === 0} icon={it.tone ? 'warn' : 'info'} tone={it.tone === 'red' ? 'r' : it.tone === 'amber' ? 'a' : 'n'} title={it.title} body={[it.detail, it.at ? when(it.at) : null].filter(Boolean).join(' · ') || null} chevron={!!it.link} onPress={it.link ? () => open(it.link!) : undefined} />
      ))}
      {!all && items.length > SHOWN ? <Text style={s.example} accessibilityRole="button" onPress={() => setAll(true)}>{`Show all ${items.length}`}</Text> : null}
    </>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 36, paddingBottom: 48, gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  line: { gap: 8 },
  title: { fontSize: 14, fontWeight: '700', color: colors.text },
  asked: { alignSelf: 'flex-end', maxWidth: '88%', fontSize: 14, fontWeight: '600', color: '#fff', backgroundColor: colors.brand, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9, overflow: 'hidden' },
  example: { fontSize: 14, fontWeight: '600', color: colors.brandText, paddingVertical: 8 },
  meta: { fontSize: 12.5, color: colors.muted },
});
