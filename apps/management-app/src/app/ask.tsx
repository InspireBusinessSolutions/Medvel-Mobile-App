import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import type { AskAnswer, FigureUnit, OpenDue } from '@/backend/types';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Bone } from '@/components/insights/Skeleton';
import { BottomSheet, ChangeChip, OptionRow } from '@/components/insights/ui';
import { askHistory, type AskTurn } from '@/insights/askHistory';
import { recentQuestions, useRecentQuestions } from '@/insights/recentQuestions';
import { ASK_SUGGESTIONS, answerCompare, answerRows, figureLink, leadSentence, understoodText, type AnswerRow } from '@/insights/askText';
import { FIGURES } from '@/insights/catalogue';
import { useInsights } from '@/insights/InsightsProvider';
import { formatValue } from '@/insights/periods';
import { useWide, wideBody } from '@/insights/useWide';
import { useSession } from '@/session/SessionProvider';
import { colors, palette } from '@/theme';

const MAX_LENGTH = 300;

function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.kind === 'network' || e.kind === 'timeout') return 'Could not reach the server. Check the connection and ask again.';
    if (e.kind === 'rate_limited') return 'Too many questions just now. Try again in a minute.';
    if (e.kind === 'invalid') return e.message || 'That question could not be read. Try asking it another way.';
  }
  return e instanceof Error && e.message ? e.message : 'Could not answer that just now.';
}

/** Ask questions about the figures in plain language (P3). Answers come from the user's own access. */
export default function AskScreen() {
  const { backend, cacheOwner } = useSession();
  const recent = useRecentQuestions(cacheOwner);
  const [historyOpen, setHistoryOpen] = useState(false);
  const { branchId, canSee } = useInsights();
  const wide = useWide();
  const turns = useSyncExternalStore(askHistory.subscribe, askHistory.get);
  // The saved chat for this account, from earlier visits.
  useEffect(() => {
    if (cacheOwner) void askHistory.load(cacheOwner);
  }, [cacheOwner]);
  const [text, setText] = useState('');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Where the newest question starts, and the visible height: the content is kept at least
  // that tall so the newest question can always be scrolled to the top, even when short.
  const [viewHeight, setViewHeight] = useState(0);
  const [latestY, setLatestY] = useState(0);
  const shownId = useRef<string | null>(null);
  const showLatest = (id: string, y: number) => {
    setLatestY(y);
    if (shownId.current === id) return;
    shownId.current = id;
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }));
  };
  const busy = turns.some((t) => t.status === 'asking');
  const suggestions = ASK_SUGGESTIONS.filter((x) => (x.needs === 'dues' ? canSee('outstanding') : canSee(x.needs)));

  const answer = async (id: string, question: string) => {
    try {
      const reply = await backend.ask(question, branchId);
      askHistory.finish(id, { answer: reply });
      // Saved for next time only when it was a question the app could answer.
      if (cacheOwner && reply.kind !== 'unknown') recentQuestions.add(cacheOwner, question);
    } catch (e) {
      askHistory.finish(id, { error: errorText(e) });
    }
  };
  const ask = async (raw: string) => {
    const question = raw.trim().slice(0, MAX_LENGTH);
    if (question.length < 2 || busy) return;
    setText('');
    await answer(askHistory.start(question), question);
  };
  /** Regenerate: the same question again, answered afresh in the same place. */
  const again = async (t: AskTurn) => {
    if (busy) return;
    askHistory.restart(t.id);
    await answer(t.id, t.question);
  };

  return (
    <SafeAreaView style={st.screen} edges={['top', 'bottom']}>
      <ScreenHeader
        title="Ask"
        subtitle="Questions about the figures, in plain words"
        right={
          <Pressable
            onPress={() => setHistoryOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={recent.length ? `Recent questions, ${recent.length}` : 'Recent questions'}
            hitSlop={6}
            style={({ pressed }) => [st.historyBtn, pressed && { opacity: 0.7 }]}>
            <MaterialCommunityIcons name="history" size={22} color="#fff" />
          </Pressable>
        }
      />
      <BottomSheet visible={historyOpen} title="Recent questions" onClose={() => setHistoryOpen(false)}>
        {recent.length || turns.length ? (
          <>
            {recent.map((q) => (
              <OptionRow
                key={q}
                title={q}
                disabled={busy}
                left={<Ionicons name="time-outline" size={18} color={colors.muted} />}
                onPress={() => {
                  setHistoryOpen(false);
                  void ask(q);
                }}
              />
            ))}
            <Pressable
              onPress={() => {
                if (cacheOwner) recentQuestions.clear(cacheOwner);
                askHistory.clearChat();
                setHistoryOpen(false);
              }}
              accessibilityHint="Deletes the questions and answers saved on this phone"
              accessibilityRole="button"
              style={({ pressed }) => [st.clearRow, pressed && { opacity: 0.6 }]}>
              <Ionicons name="trash-outline" size={16} color={colors.danger} />
              <Text style={st.clearRowText}>Clear history</Text>
            </Pressable>
          </>
        ) : (
          <Text style={st.historyEmpty}>No questions yet. Questions you ask are listed here, newest first, so you can ask them again with one tap.</Text>
        )}
      </BottomSheet>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView
          ref={scroll}
          contentContainerStyle={[st.body, wide && wideBody, { minHeight: viewHeight + latestY }]}
          keyboardShouldPersistTaps="handled"
          onLayout={(e) => setViewHeight(e.nativeEvent.layout.height)}>
          {/* Suggestions stay at the top; each new question appears below them and the view
              moves up so that question sits at the top with its answer under it. */}
          {turns.length === 0 ? (
            <View style={st.intro}>
              <View style={st.botBig}>
                <MaterialCommunityIcons name="robot-happy-outline" size={34} color={colors.brandText} />
              </View>
              <Text style={st.introTitle}>Ask about your figures</Text>
              <Text style={st.introText}>
                For example revenue, collections, OPD, admissions, beds or dues, for a day, week, month or year, by department or doctor. Answers use only the figures you can see in this app.
              </Text>
            </View>
          ) : null}
          <View style={st.chips}>
            {suggestions.map((x) => (
              <Pressable key={x.text} onPress={() => void ask(x.text)} disabled={busy} accessibilityRole="button" accessibilityHint="Asks this question" style={({ pressed }) => [st.chip, pressed && { backgroundColor: palette.brand100 }, busy && { opacity: 0.5 }]}>
                <Text style={st.chipText}>{x.text}</Text>
              </Pressable>
            ))}
          </View>
          {turns.map((t, i) => (
            <View
              key={t.id}
              onLayout={i === turns.length - 1 ? (e) => showLatest(t.id, e.nativeEvent.layout.y) : undefined}>
              <Turn turn={t} busy={busy} onAgain={() => void again(t)} />
            </View>
          ))}
        </ScrollView>
        <View style={st.inputBar}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Ask a question…"
            placeholderTextColor={colors.faint}
            maxLength={MAX_LENGTH}
            returnKeyType="send"
            onSubmitEditing={() => void ask(text)}
            submitBehavior="submit"
            accessibilityLabel="Your question"
            style={st.input}
          />
          <Pressable
            onPress={() => void ask(text)}
            disabled={busy || text.trim().length < 2}
            accessibilityRole="button"
            accessibilityLabel="Ask"
            accessibilityState={{ disabled: busy || text.trim().length < 2 }}
            style={[st.send, (busy || text.trim().length < 2) && { opacity: 0.4 }]}>
            <Ionicons name="arrow-up" size={20} color="#fff" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Turn({ turn, busy, onAgain }: { turn: AskTurn; busy: boolean; onAgain: () => void }) {
  const regenerate = (
    <Pressable
      onPress={onAgain}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="Regenerate this answer"
      accessibilityState={{ disabled: busy }}
      hitSlop={8}
      style={({ pressed }) => [st.again, pressed && { backgroundColor: palette.brand100 }, busy && { opacity: 0.4 }]}>
      <Ionicons name="refresh" size={16} color={colors.brandText} />
      <Text style={st.againText}>Regenerate</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      <View style={st.mine}>
        <Text style={st.mineText}>{turn.question}</Text>
      </View>
      <View style={st.reply}>
        <View style={st.botSmall} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <MaterialCommunityIcons name="robot-outline" size={18} color={colors.brandText} />
        </View>
        <View style={st.answer}>
          {turn.status === 'asking' ? (
            <View accessibilityLabel="Working out the answer" accessibilityLiveRegion="polite" style={{ gap: 8 }}>
              <Bone w="60%" h={12} />
              <Bone w="40%" h={22} />
              <Bone w="90%" h={10} />
            </View>
          ) : turn.status === 'failed' ? (
            <View style={{ gap: 8 }}>
              <Text style={st.errorText}>{turn.error}</Text>
              {regenerate}
            </View>
          ) : turn.answer ? (
            <View style={{ gap: 10 }}>
              <AnswerBody a={turn.answer} />
              <View style={st.answerFoot}>{regenerate}</View>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function AnswerBody({ a }: { a: AskAnswer }) {
  const { branchId, setBranchId } = useInsights();
  const understood = understoodText(a);
  const notes = a.notes.length ? (
    <View style={{ gap: 4 }}>
      {a.notes.map((n) => (
        <Text key={n} style={st.note}>
          {n}
        </Text>
      ))}
    </View>
  ) : null;

  if (a.refused) {
    return (
      <View style={{ gap: 8 }} accessibilityLiveRegion="polite">
        {understood ? <Text style={st.understood}>{understood}</Text> : null}
        <Text style={st.errorText}>{a.refused}</Text>
        {notes}
      </View>
    );
  }
  if (a.kind === 'unknown') {
    return (
      <View style={{ gap: 8 }} accessibilityLiveRegion="polite">
        <Text style={st.plain}>I could not tell which figure you mean. Try naming one, for example “collections this month”, “OPD yesterday”, “bed occupancy” or “who owes us the most”.</Text>
        {notes}
      </View>
    );
  }
  if (a.kind === 'topDues') {
    return (
      <View style={{ gap: 8 }} accessibilityLiveRegion="polite">
        <Text style={st.understood}>{understood}</Text>
        <Dues rows={a.dues ?? []} />
        {notes}
        <Pressable onPress={() => router.push('/dues-ageing')} accessibilityRole="button" style={st.linkBtn}>
          <Text style={st.linkText}>Open dues ageing</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.brandText} />
        </Pressable>
      </View>
    );
  }
  const f = a.figure;
  if (!f) return notes;
  const rows = answerRows(a);
  const lead = leadSentence(a, rows);
  const compare = answerCompare(a);
  const link = figureLink(a);
  const upIsGood = FIGURES[f.figure].upIsGood;
  const open = () => {
    if (!link) return;
    const named = a.understood.branch?.id ?? null;
    if (named && named !== branchId) setBranchId(named);
    router.push(link);
  };
  return (
    <View style={{ gap: 8 }} accessibilityLiveRegion="polite">
      <Text style={st.understood}>{understood}</Text>
      {f.unavailable ? (
        <Text style={st.note}>{f.unavailable}</Text>
      ) : (
        <>
          <Text style={st.total} accessibilityRole="header">
            {formatValue(f.unit, f.total)}
          </Text>
          {compare ? (
            <View style={st.compareRow}>
              <ChangeChip unit={f.unit} cur={f.total} prev={f.compareTotal} upIsGood={upIsGood} />
              <Text style={st.compareText}>
                {compare} ({formatValue(f.unit, f.compareTotal)})
              </Text>
            </View>
          ) : null}
          {f.upTo ? <Text style={st.note}>{`Up to ${f.upTo} today.`}</Text> : null}
          {lead ? <Text style={st.lead}>{lead}</Text> : null}
          {rows.length ? <Rows rows={rows} unit={f.unit} upIsGood={upIsGood} /> : null}
        </>
      )}
      {notes}
      {link ? (
        <Pressable onPress={open} accessibilityRole="button" style={st.linkBtn}>
          <Text style={st.linkText}>Open details</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.brandText} />
        </Pressable>
      ) : null}
      {a.readBy === 'keywords' ? <Text style={st.readBy}>Read by keywords (the AI was not used for this question).</Text> : null}
    </View>
  );
}

function Rows({ rows, unit, upIsGood }: { rows: AnswerRow[]; unit: FigureUnit; upIsGood: boolean }) {
  return (
    <View style={st.rows}>
      {rows.map((r, i) => (
        <View key={`${r.key}-${i}`} style={st.row}>
          <Text style={st.rowLabel} numberOfLines={2}>
            {r.label}
          </Text>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Text style={st.rowValue}>
              {formatValue(unit, r.value)}
              {r.share != null ? <Text style={st.rowShare}>{`  ${Math.round(r.share)}%`}</Text> : null}
            </Text>
            <ChangeChip unit={unit} cur={r.value} prev={r.compareValue} upIsGood={upIsGood} variant="plain" />
          </View>
        </View>
      ))}
    </View>
  );
}

function Dues({ rows }: { rows: OpenDue[] }) {
  if (!rows.length) return <Text style={st.plain}>No open bills.</Text>;
  return (
    <View style={st.rows}>
      {rows.map((d) => (
        <View key={d.id} style={st.row}>
          <View style={{ flex: 1 }}>
            <Text style={st.rowLabel}>{`${d.billNumber} · ${d.uhid}`}</Text>
            <Text style={st.rowSub}>{`${d.payer || d.payerCategory} · ${d.ageDays} days`}</Text>
          </View>
          <Text style={st.rowValue}>{formatValue('money', d.amount)}</Text>
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16, paddingBottom: 24 },
  intro: { alignItems: 'center', gap: 8, paddingVertical: 16 },
  botBig: { width: 64, height: 64, borderRadius: 32, backgroundColor: palette.brand100, alignItems: 'center', justifyContent: 'center' },
  introTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  introText: { fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 20 },
  historyBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandDarkRaised, alignItems: 'center', justifyContent: 'center' },
  clearRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 14 },
  clearRowText: { color: colors.danger, fontSize: 14, fontWeight: '600' },
  historyEmpty: { color: colors.muted, fontSize: 14, lineHeight: 20, padding: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: palette.brand300, backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { color: colors.brandText, fontSize: 13, fontWeight: '600' },
  mine: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.brand, borderRadius: 16, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  mineText: { color: '#fff', fontSize: 15 },
  reply: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  botSmall: { width: 30, height: 30, borderRadius: 15, backgroundColor: palette.brand100, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  answer: { flex: 1, backgroundColor: colors.card, borderRadius: 16, borderTopLeftRadius: 4, borderWidth: 1, borderColor: colors.border, padding: 14 },
  understood: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  total: { fontSize: 26, fontWeight: '800', color: colors.text },
  compareRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  compareText: { fontSize: 13, color: colors.muted },
  lead: { fontSize: 14, color: colors.text, fontWeight: '600' },
  plain: { fontSize: 14, color: colors.text, lineHeight: 20 },
  note: { fontSize: 12, color: colors.warnText },
  errorText: { fontSize: 14, color: colors.danger },
  readBy: { fontSize: 11, color: colors.faint },
  rows: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  rowLabel: { flex: 1, fontSize: 14, color: colors.text },
  rowSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  rowValue: { fontSize: 14, fontWeight: '700', color: colors.text },
  rowShare: { fontSize: 12, fontWeight: '400', color: colors.muted },
  answerFoot: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingTop: 8, flexDirection: 'row' },
  again: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 14 },
  againText: { color: colors.brandText, fontSize: 13, fontWeight: '600' },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', paddingVertical: 4 },
  linkText: { color: colors.brandText, fontWeight: '700', fontSize: 14 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.card },
  input: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: 22, paddingHorizontal: 16, fontSize: 15, color: colors.text, backgroundColor: colors.card },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
});
