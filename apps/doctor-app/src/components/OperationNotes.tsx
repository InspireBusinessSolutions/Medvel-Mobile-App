import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { OperationNotes as Notes, OtFile } from '@/backend/types';
import { openOtFile } from '@/data/openDocument';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

import { Button, Card, Notice, SectionTitle } from './ui';
import { Text } from './ui/Text';

/** DA-OT-04: what was done, once the theatre has written it. */
export function OperationNotes({ notes }: { notes: Notes }) {
  const { status } = useSession();
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = async (file: OtFile) => {
    if (status === 'offline') return setError('Opening a file needs a connection.');
    setOpening(file.id);
    setError(null);
    try {
      await openOtFile(file);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The file could not be opened.');
    } finally {
      setOpening(null);
    }
  };
  const facts: [string, string | null][] = [
    ['Diagnosis after the operation', notes.postOperativeDiagnosis],
    ['Time', notes.from ? `${when(notes.from)}${notes.to ? ` to ${when(notes.to)}` : ''}` : null],
    ['Anaesthesia', notes.anesthesiaType],
    ['Blood lost', notes.bloodLost],
    ['Mop count', notes.mopCount],
    ['Change of plan', notes.planChanged],
  ];
  return (
    <Card style={{ gap: 12 }}>
      <SectionTitle inCard right={notes.operationNumber}>
        Operation notes
      </SectionTitle>
      {facts
        .filter(([, v]) => v)
        .map(([label, value]) => (
          <Block key={label} label={label} value={value!} />
        ))}
      {notes.sections.map((x) => (
        <Block key={x.title} label={x.title} value={x.text} />
      ))}
      {!notes.sections.length ? <Text style={s.line}>The operation is recorded, but no text has been written yet.</Text> : null}
      {error ? <Notice tone="r">{error}</Notice> : null}
      {notes.files.map((f) => (
        <Button key={f.id} label={f.name} icon="doc" kind="secondary" size="small" onPress={() => void open(f)} busy={opening === f.id} disabled={!!opening} />
      ))}
      <Text style={s.line}>{[`${notes.writtenBy ?? 'Theatre'}, ${when(notes.updatedAt)}`, notes.approvedAt ? `approved ${when(notes.approvedAt)}${notes.approvedBy ? ` by ${notes.approvedBy}` : ''}` : 'not approved yet'].join(' · ')}</Text>
    </Card>
  );
}

function Block({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.text} selectable>
        {value}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 12.5, fontWeight: '700', color: colors.label },
  text: { fontSize: 14, lineHeight: 21, color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
});
