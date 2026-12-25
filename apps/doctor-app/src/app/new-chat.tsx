import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ChatPatient, ChatRecipient } from '@/backend/types';
import { Choice } from '@/components/Choice';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, EmptyState, GroupLabel, Hint, ListRow, LoadError, Notice, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** Shown per group until it is opened or searched. */
const SHORT = 5;
const CARE_TEAM = 'Looking after this patient';

/** DA-CHAT-01, DA-CHAT-02: choose people, and the patient it is about. */
export default function NewChatScreen() {
  const params = useLocalSearchParams<{ visitId?: string; patientName?: string }>();
  const { backend, status } = useSession();
  const [patient, setPatient] = useState<{ visitId: string; name: string } | null>(params.visitId ? { visitId: params.visitId, name: params.patientName ?? 'this patient' } : null);
  const people = useCachedLoad<ChatRecipient[]>(`chat-recipients:${patient?.visitId ?? 'all'}`, () => backend.listChatRecipients(patient?.visitId));
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<ChatRecipient[]>([]);
  const [open, setOpen] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const groups = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = (people.data ?? []).filter((p) => words.every((x) => `${p.name} ${p.department ?? ''} ${p.category} ${p.careRole ?? ''}`.toLowerCase().includes(x)));
    const team = rows.filter((p) => p.recommended);
    const rest = rows.filter((p) => !p.recommended);
    return [...(team.length ? [{ name: CARE_TEAM, rows: team }] : []), ...[...new Set(rest.map((p) => p.category))].map((name) => ({ name, rows: rest.filter((p) => p.category === name).sort((a, b) => Number(b.onDuty) - Number(a.onDuty)) }))];
  }, [people.data, q]);

  const toggle = (p: ChatRecipient) => setPicked((now) => (now.some((x) => x.id === p.id) ? now.filter((x) => x.id !== p.id) : [...now, p]));
  const start = async () => {
    if (status === 'offline') return setError('Starting a chat needs a connection.');
    setBusy(true);
    setError(null);
    try {
      const chat = await backend.createChat({ ...(patient ? { visitId: patient.visitId } : {}), recipientIds: picked.map((p) => p.id), ...(picked.length > 1 && title.trim() ? { title: title.trim() } : {}) });
      invalidate('chats');
      router.replace({ pathname: '/chat/[conversationId]', params: { conversationId: chat.id, ...(patient ? { visitId: patient.visitId } : {}) } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the chat. Try again.');
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="New chat" subtitle={patient ? `About ${patient.name}` : 'Not linked to a patient'} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {!params.visitId ? <PatientPicker patient={patient} onPick={(p) => { setPatient(p); setPicked([]); }} /> : null}
          {picked.length ? (
            <Card style={{ gap: 10 }}>
              <Text style={s.picked}>{`With ${picked.map((p) => p.name).join(', ')}`}</Text>
              {picked.length > 1 ? <TextField label="Group name (optional)" value={title} onChange={setTitle} maxLength={80} placeholder="For example: Ward 3 round" /> : null}
              {error ? <Notice tone="r">{error}</Notice> : null}
              <Button label={picked.length > 1 ? 'Start group chat' : 'Start chat'} onPress={() => void start()} busy={busy} disabled={busy} />
            </Card>
          ) : null}
          <TextField label="Find a person" hideLabel value={q} onChange={setQ} placeholder="Name, department or role" autoCorrect={false} />
          {people.error ? <LoadError error={people.error} onRetry={() => void people.reload()} hasData={!!people.data} /> : null}
          {people.loading && !people.data ? <Skeleton variant="list" label="Loading people" /> : null}
          {people.data && !groups.length ? <EmptyState icon="search" title="Nobody found" message="Try another name or department." /> : null}
          {groups.map((g) => {
            const all = !!q.trim() || open.includes(g.name) || g.name === CARE_TEAM;
            const rows = all ? g.rows : g.rows.slice(0, SHORT);
            return (
              <View key={g.name} style={{ gap: 6 }}>
                <GroupLabel>{g.name}</GroupLabel>
                {rows.map((p) => (
                  <Choice key={p.id} multi label={p.name} detail={[p.careRole, p.recommended ? p.category : null, p.department].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ')} tag={p.onDuty ? 'On duty' : null} on={picked.some((x) => x.id === p.id)} onPress={() => toggle(p)} />
                ))}
                {rows.length < g.rows.length ? (
                  <Pressable onPress={() => setOpen((o) => [...o, g.name])} accessibilityRole="button" style={{ paddingVertical: 8 }}>
                    <Text style={s.link}>{`Show all ${g.rows.length}`}</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
          {people.data ? <Hint>With one person you continue your earlier chat about the same patient, if there is one.</Hint> : null}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

function PatientPicker({ patient, onPick }: { patient: { visitId: string; name: string } | null; onPick: (p: { visitId: string; name: string } | null) => void }) {
  const { backend } = useSession();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; rows: ChatPatient[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const term = q.trim();
  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    const timer = setTimeout(() => {
      backend
        .findChatPatients(term)
        .then((rows) => {
          if (!live) return;
          setFound({ q: term, rows });
          setError(null);
        })
        .catch((e) => live && setError(e instanceof Error ? e.message : 'Could not search.'));
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [term, backend]);
  if (patient) {
    return (
      <Card style={s.between}>
        <Text style={[s.picked, { flex: 1 }]}>{`About ${patient.name}`}</Text>
        <Button label="Remove" kind="secondary" size="small" onPress={() => onPick(null)} />
      </Card>
    );
  }
  const rows = found?.q === term ? found.rows : null;
  return (
    <Card style={{ gap: 8 }}>
      <TextField label="Link a patient (optional)" value={q} onChange={setQ} placeholder="Name, UHID or IP number" autoCorrect={false} />
      {error ? <Notice tone="r">{error}</Notice> : null}
      {term.length >= 2 && rows
        ? rows.length
          ? rows.map((p, i) => (
              <ListRow
                key={p.visitId}
                first={i === 0}
                icon="user"
                title={p.patientName}
                body={[p.mrn, p.ward, p.bed ? `Bed ${p.bed}` : null, p.doctorName].filter(Boolean).join(' · ')}
                onPress={() => {
                  onPick({ visitId: p.visitId, name: p.patientName });
                  setQ('');
                }}
              />
            ))
          : <Text style={s.muted}>None of your patients matches.</Text>
        : <Text style={s.muted}>Photos and documents can only be sent in a chat linked to a patient.</Text>}
    </Card>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  picked: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.text },
  link: { fontSize: 13.5, fontWeight: '600', color: colors.brand },
  between: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  muted: { fontSize: 13, lineHeight: 19, color: colors.muted },
});
