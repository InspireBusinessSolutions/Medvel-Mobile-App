import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/ui/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import type { EmergencyMatch, PatientRow } from '@/backend/types';
import { PatientCard } from '@/components/PatientCard';
import { TopBar } from '@/components/TopBar';
import { Button, Card, DarkHeader, EmptyState, Hint, Icon, Notice, page } from '@/components/ui';
import { initials } from '@/lib/format';
import { bedLabel } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors, font, radius } from '@/theme';

const MIN_REASON = 10;

/**
 * DA-PT-03: find my patients by name, UHID, IP number or bed.
 * DA-PT-04: a patient not under me can be opened only with emergency
 * (break-glass) access: a reason is required, access lasts 12 hours, and the
 * hospital can see every use.
 */
export default function SearchScreen() {
  const { backend, status } = useSession();
  const [q, setQ] = useState('');
  const [emergency, setEmergency] = useState(false);
  const [results, setResults] = useState<PatientRow[] | null>(null);
  const [matches, setMatches] = useState<EmergencyMatch[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<EmergencyMatch | null>(null);
  const offline = status === 'offline';
  const term = q.trim();
  const min = emergency ? 3 : 2;
  // Results only count for a search long enough to run.
  const searching = term.length >= min && !offline;
  const shownResults = searching ? results : null;
  const shownMatches = searching ? matches : null;

  useEffect(() => {
    if (term.length < min || offline) return;
    let active = true;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        if (emergency) {
          const m = await backend.emergencySearch(term);
          if (active) setMatches(m);
        } else {
          const r = await backend.searchPatients(term);
          if (active) setResults(r);
        }
        if (active) setError(null);
      } catch (e) {
        if (active) setError(e instanceof ApiError && (e.kind === 'network' || e.kind === 'timeout') ? 'No connection. Search needs the internet.' : e instanceof Error ? e.message : 'Search failed.');
      } finally {
        if (active) setBusy(false);
      }
    }, emergency ? 600 : 300);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [term, emergency, min, offline, backend]);

  const switchMode = (on: boolean) => {
    setEmergency(on);
    setResults(null);
    setMatches(null);
    setError(null);
  };

  const header = (
    <View style={s.searchBox}>
      <Icon name="search" size={18} color={colors.muted} />
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder={emergency ? 'Name, UHID or IP number (3+ letters)' : 'Name, bed, UHID or IP number'}
        placeholderTextColor={colors.faint}
        style={s.input}
        autoFocus
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        accessibilityLabel="Search patients"
      />
      {q ? (
        <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
          <Icon name="x" size={18} color={colors.faint} />
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <TopBar />
      <DarkHeader back title={emergency ? 'Emergency access' : 'Find a patient'} subtitle={emergency ? 'Admitted patients not under your care' : 'Your patients: admitted now or seen in the last 30 days'} extra={header} />
      <ScrollView style={page.body} contentContainerStyle={[page.content, { gap: 10 }]} keyboardShouldPersistTaps="handled">
        {emergency ? (
          <Notice tone="r" title="Recorded for the Medical Director">
            Every search and opening of a patient not under your care is recorded.
          </Notice>
        ) : null}
        {offline ? <Hint>Search needs the internet. Your saved patients are on Home and My inpatients.</Hint> : null}
        {error && searching ? <Text style={s.error}>{error}</Text> : null}
        {busy && searching ? <Hint>Searching…</Hint> : null}

        {emergency ? (
          <>
            {shownMatches && shownMatches.length ? (
              <Card style={s.list}>
                {shownMatches.map((item, i) => (
                  <Pressable key={item.visitId} onPress={() => setPicked(item)} accessibilityRole="button" accessibilityLabel={`${item.name}, open with emergency access`} style={({ pressed }) => [s.opt, i === shownMatches.length - 1 && { borderBottomWidth: 0 }, pressed && { backgroundColor: colors.hover }]}>
                    <View style={s.ini}>
                      <Text style={s.iniText}>{initials(item.name)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.name}>{item.name}</Text>
                      <Text style={s.meta}>{[item.mrn, item.ipNumber ? `IP ${item.ipNumber}` : null, bedLabel(item)].filter(Boolean).join(' · ')}</Text>
                      <Text style={s.meta}>{`Under ${item.treatingDoctor}`}</Text>
                    </View>
                    <Icon name="lock" size={17} color={colors.danger} />
                  </Pressable>
                ))}
              </Card>
            ) : shownMatches && !busy ? (
              <Card>
                <EmptyState icon="search" title="No admitted patient found" />
              </Card>
            ) : null}
            <Button label="Back to my patients" kind="secondary" onPress={() => switchMode(false)} />
          </>
        ) : (
          <>
            {shownResults && shownResults.length ? (
              <Card style={s.list}>
                {shownResults.map((item, i) => (
                  <PatientCard key={item.visitId} p={item} last={i === shownResults.length - 1} />
                ))}
              </Card>
            ) : shownResults && !busy ? (
              <Card>
                <EmptyState icon="search" title="None of your patients match" message="Search covers patients under you or your care team: admitted now, or seen in the last 30 days." />
              </Card>
            ) : term.length < min ? (
              <Card>
                <EmptyState icon="search" title="Search your patients" message="Type at least 2 letters." />
              </Card>
            ) : null}
            {offline ? null : (
              <Pressable onPress={() => switchMode(true)} accessibilityRole="button" style={s.emergencyLink}>
                <Icon name="siren" size={18} color={colors.danger} />
                <Text style={s.emergencyText}>Patient not under your care? Emergency access</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>
      <BreakGlassSheet match={picked} onClose={() => setPicked(null)} />
    </SafeAreaView>
  );
}

function BreakGlassSheet({ match, onClose }: { match: EmergencyMatch | null; onClose: () => void }) {
  const { backend } = useSession();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = reason.trim().length >= MIN_REASON;

  const open = async () => {
    if (!match || !ok) return;
    setBusy(true);
    try {
      await backend.openBreakGlass(match.visitId, reason.trim());
      setReason('');
      onClose();
      router.replace({ pathname: '/patient/[visitId]', params: { visitId: match.visitId } });
    } catch (e) {
      Alert.alert('Could not open the record', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={!!match} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.sheet}>
          <Text style={s.sheetTitle} accessibilityRole="header">Emergency access</Text>
          <Text style={s.meta}>{match ? `${match.name} · under ${match.treatingDoctor}` : ''}</Text>
          <Text style={s.sheetText}>You can read this record for 12 hours. Your name, the time and your reason are recorded and reviewed by the Medical Director.</Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="Reason, e.g. called to ICU for cardiac arrest"
            placeholderTextColor={colors.faint}
            multiline
            style={s.reason}
            accessibilityLabel="Reason for emergency access"
            maxLength={500}
          />
          {!ok && reason.length > 0 ? <Text style={s.hint}>{`At least ${MIN_REASON} characters.`}</Text> : null}
          <View style={{ gap: 10, marginTop: 8 }}>
            <Button label="Open record" kind="danger" icon="lock" onPress={open} disabled={!ok} busy={busy} />
            <Button label="Cancel" kind="secondary" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 46, borderRadius: radius.md, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.card },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 0 },
  error: { fontSize: 13, color: colors.danger, paddingHorizontal: 6 },
  list: { paddingVertical: 4, paddingHorizontal: 6 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.divider, borderRadius: 12 },
  ini: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#e0f2ef', alignItems: 'center', justifyContent: 'center' },
  iniText: { color: colors.brand, fontSize: 12, fontWeight: '700' },
  name: { fontSize: 14.5, fontWeight: '700', color: colors.text },
  meta: { fontSize: 12.5, color: colors.muted },
  hint: { fontSize: 12.5, color: colors.muted },
  emergencyLink: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, justifyContent: 'center' },
  emergencyText: { fontSize: 13.5, fontWeight: '600', color: colors.danger },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 16, paddingTop: 20, paddingBottom: 32, gap: 8 },
  sheetTitle: { fontFamily: font.display, fontSize: 17, fontWeight: '700', color: colors.danger },
  sheetText: { fontSize: 13.5, lineHeight: 19, color: colors.label },
  reason: { minHeight: 90, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: 12, fontSize: 15, color: colors.text, textAlignVertical: 'top' },
});
