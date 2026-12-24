import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { CodeHit, DiagnosisCode } from '@/backend/types';
import { useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

import { Card, Hint, LightChip, Notice, SectionTitle } from './ui';
import { Text } from './ui/Text';
import { TextField } from './ui/TextField';
import { useAction } from './useAction';
import { SmallButton } from './work';

/** DA-STD-02: the diagnosis in ICD-11 and SNOMED CT. */
export function DiagnosisCodes({ visitId, editable }: { visitId: string; editable: boolean }) {
  const { backend, status } = useSession();
  const load = useCachedLoad<DiagnosisCode[]>(`p:${visitId}:codes`, () => backend.getDiagnosisCodes(visitId));
  const { busy, error, run } = useAction();
  const [adding, setAdding] = useState(false);
  const [system, setSystem] = useState<DiagnosisCode['system']>('ICD-11');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ key: string; hits: CodeHit[]; down: boolean } | null>(null);
  const [own, setOwn] = useState({ code: '', display: '' });
  const words = q.trim();
  const key = `${system}:${words}`;
  useEffect(() => {
    if (words.length < 2 || status === 'offline') return;
    let live = true;
    const t = setTimeout(() => { backend.searchDiagnosisCodes(system, words).then((r) => live && setFound({ key, hits: r.results, down: r.serviceDown }), () => live && setFound({ key, hits: [], down: true })); }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [backend, key, status, system, words]);
  const codes = load.data ?? [];
  const add = (code: string, display: string) => void run('add', async () => { await backend.addDiagnosisCode(visitId, { system, code, display, primary: !codes.length }); await load.reload(); }).then((ok) => { if (ok) { setQ(''); setOwn({ code: '', display: '' }); setAdding(false); } });
  const hits = found?.key === key ? found : null;
  return (
    <Card style={{ gap: 8 }}>
      <SectionTitle inCard right={editable ? <Text style={s.link} accessibilityRole="button" onPress={() => setAdding(!adding)}>{adding ? 'Close' : 'Add a code'}</Text> : undefined}>Diagnosis codes</SectionTitle>
      {load.error && !load.data ? <Text style={s.meta}>The codes could not be loaded.</Text> : null}
      {load.data && !codes.length ? <Text style={s.meta}>No codes yet.</Text> : null}
      {codes.map((c) => (
        <View key={c.id} style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{c.display}</Text>
            <Text style={s.meta}>{`${c.system} ${c.code}${c.primary ? ' · main diagnosis' : ''}`}</Text>
          </View>
          {editable && !c.primary ? <SmallButton label="Main" accessibilityLabel={`Make ${c.display} the main diagnosis`} onPress={() => void run('add', async () => { await backend.addDiagnosisCode(visitId, { system: c.system, code: c.code, display: c.display, primary: true }); await load.reload(); })} /> : null}
          {editable ? <Text style={s.link} accessibilityRole="button" accessibilityLabel={`Remove ${c.display}`} onPress={() => void run('remove', async () => { await backend.removeDiagnosisCode(visitId, c.id); await load.reload(); })}>Remove</Text> : null}
        </View>
      ))}
      {error ? <Notice tone="r">{error}</Notice> : null}
      {adding ? (
        <>
          <View style={s.wrap}>{(['ICD-11', 'SNOMED'] as const).map((k) => <LightChip key={k} label={k === 'SNOMED' ? 'SNOMED CT' : k} on={system === k} onPress={() => setSystem(k)} />)}</View>
          <TextField label="Search by diagnosis or code" value={q} onChange={setQ} placeholder="For example: dengue" />
          {hits?.hits.slice(0, 12).map((h) => (
            <Pressable key={h.code} disabled={!!busy} onPress={() => add(h.code, h.display)} accessibilityRole="button" accessibilityLabel={`Add ${h.display}`} style={s.hit}>
              <Text style={s.name}>{h.display}</Text>
              <Text style={s.meta}>{`${h.code}${h.from === 'hospital' ? ' · used here before' : ''}`}</Text>
            </Pressable>
          ))}
          {hits?.down ? <Text style={s.meta}>The code service did not answer; only codes known here are shown.</Text> : null}
          {hits && !hits.hits.length ? (
            <>
              <Hint>Not found. If you know the code, enter it. It is checked for typing mistakes.</Hint>
              <TextField label="Code" value={own.code} onChange={(code) => setOwn({ ...own, code })} autoCapitalize="characters" autoCorrect={false} />
              <TextField label="Diagnosis" value={own.display} onChange={(display) => setOwn({ ...own, display })} />
              <SmallButton label="Add this code" onPress={() => own.code.trim() && own.display.trim().length > 1 && add(own.code.trim(), own.display.trim())} />
            </>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hit: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: colors.divider, paddingVertical: 6 },
  name: { fontSize: 14, fontWeight: '600', color: colors.text },
  meta: { fontSize: 12.5, color: colors.muted },
  link: { fontSize: 13.5, fontWeight: '600', color: colors.brandText, padding: 6 },
});
