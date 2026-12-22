import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import type { ChangeEvent, LabTest, Medicine, RecordSummary, ResultFlag, VitalsRow } from '@/backend/types';
import { Button, Card, EmptyState, Icon, ListRow, LoadError, Notice, SectionTitle, Updated, page, type IconName } from '@/components/ui';
import { CHANGE_KIND, changeTone } from '@/data/attention';
import { clockOf } from '@/lib/work';
import { TrendChart, parseRange } from '@/components/ui/Chart';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { openDocument } from '@/data/openDocument';
import { useCachedLoad, type CachedLoad } from '@/data/useCachedLoad';
import { day, fileSize, flagLabel, isCritical, vitalOut, when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors, font } from '@/theme';

export type RecordTab = 'summary' | 'labs' | 'vitals' | 'medicines' | 'notes' | 'radiology' | 'documents' | 'visits';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "18 Dec" for chart labels. */
const shortDay = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

/** Scroll area for one tab: skeleton first, saved copy offline, pull to reload. */
function TabBody<T>({ load, label, children }: { load: CachedLoad<T>; label: string; children: (data: T) => ReactNode }) {
  const { status } = useSession();
  return (
    <ScrollView contentContainerStyle={page.content} refreshControl={<RefreshControl refreshing={load.pulling} onRefresh={() => load.reload(true)} tintColor={colors.brand} />}>
      {load.loading && load.data == null ? (
        <Skeleton variant="details" label={`Loading ${label}`} />
      ) : load.data != null ? (
        <>
          {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData /> : null}
          {children(load.data)}
          <View style={{ alignItems: 'center' }}>
            <Updated at={load.updatedAt} offline={load.fromCache && status === 'offline'} />
          </View>
        </>
      ) : load.error ? (
        <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} />
      ) : null}
    </ScrollView>
  );
}

/** `.edl` label with its value underneath. */
function Field({ label, value, danger }: { label: string; value: string | null | undefined; danger?: boolean }) {
  if (!value) return null;
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label.toUpperCase()}</Text>
      <Text style={[s.fieldValue, danger && { color: colors.danger, fontWeight: '700' }]}>{value}</Text>
    </View>
  );
}

/** `.dz`: a small status chip (doses, vitals). */
function Dz({ children, tone }: { children: string; tone?: 'ok' | 'due' | 'miss' }) {
  const c = tone === 'ok' ? [colors.brandSoft, colors.brand] : tone === 'due' ? [colors.infoSoft, colors.info] : tone === 'miss' ? [colors.dangerSoft, colors.danger] : [colors.subtle, '#475569'];
  return (
    <View style={[s.dz, { backgroundColor: c[0] }]}>
      <Text style={[s.dzText, { color: c[1] }]}>{children}</Text>
    </View>
  );
}

/** `.fl2`: H / L / CRITICAL / OK flag. */
function Flag({ flag }: { flag: ResultFlag | null }) {
  const k = isCritical(flag) ? 'C' : flag === 'HIGH' ? 'H' : flag === 'LOW' ? 'L' : 'N';
  const c = { C: [colors.danger, '#fff'], H: [colors.warnSoft, colors.warnDeep], L: [colors.infoSoft, colors.info], N: [colors.brandSoft, colors.brand] }[k];
  return (
    <View style={[s.flag, { backgroundColor: c[0] }]}>
      <Text style={[s.flagText, { color: c[1] }]}>{k === 'C' ? 'CRITICAL' : k === 'N' ? 'OK' : k}</Text>
    </View>
  );
}

/** `.ck2` round status icon. */
function StatusDot({ icon, tone }: { icon: IconName; tone: 'wait' | 'ok' | 'blk' }) {
  const c = tone === 'ok' ? [colors.brandSoft, colors.brand] : tone === 'blk' ? [colors.dangerSoft, colors.danger] : [colors.infoSoft, colors.info];
  return (
    <View style={[s.ci, { backgroundColor: c[0] }]}>
      <Icon name={icon} color={c[1]} size={14} />
    </View>
  );
}

// ---------- Summary ----------

export function SummaryTab({ record, onTab, news = [], lastLooked = null }: { record: CachedLoad<RecordSummary>; onTab: (t: RecordTab) => void; news?: ChangeEvent[]; lastLooked?: string | null }) {
  return (
    <TabBody load={record} label="summary">
      {(r) => (
        <>
          {!r.editable ? <Notice tone="b">This visit is closed. The record is read-only.</Notice> : null}
          {news.length ? (
            <Card style={{ paddingBottom: 6 }}>
              <SectionTitle inCard right={`${news.length} change${news.length === 1 ? '' : 's'}`}>
                {lastLooked ? `What’s new since ${clockOf(lastLooked)}` : 'What’s new'}
              </SectionTitle>
              {news.map((e, i) => (
                <ListRow key={`${e.kind}-${e.at}-${i}`} first={i === 0} icon={CHANGE_KIND[e.kind].icon} tone={changeTone(e)} title={e.title} time={clockOf(e.at)} body={e.detail} onPress={CHANGE_KIND[e.kind].tab !== 'summary' ? () => onTab(CHANGE_KIND[e.kind].tab as RecordTab) : undefined} />
              ))}
            </Card>
          ) : null}

          <View style={s.qa}>
            {r.editable ? <QuickAction icon="edit" label="Progress note" onPress={() => router.push({ pathname: '/note/[visitId]', params: { visitId: r.visitId } })} /> : null}
            {r.editable ? <QuickAction icon="doc" label="Case sheet" onPress={() => router.push({ pathname: '/case-sheet/[visitId]', params: { visitId: r.visitId } })} /> : null}
            <QuickAction icon="rep" label="Compare visits" onPress={() => router.push({ pathname: '/compare/[visitId]', params: { visitId: r.visitId } })} />
            <QuickAction icon="flask" label="Results" onPress={() => onTab('labs')} />
            <QuickAction icon="pill" label="Medicines" onPress={() => onTab('medicines')} />
            <QuickAction icon="pulse" label="Vitals" onPress={() => onTab('vitals')} />
          </View>

          <Card>
            <SectionTitle inCard right={r.latestVitals ? when(r.latestVitals.recordedAt) : undefined}>
              Latest vitals
            </SectionTitle>
            {r.latestVitals ? <VitalChips v={r.latestVitals} /> : <Text style={s.muted}>No vitals recorded yet.</Text>}
          </Card>

          <Card style={{ gap: 12 }}>
            <SectionTitle inCard>Patient</SectionTitle>
            <Field label="Chief complaint" value={r.chiefComplaint} />
            <Field label="Diagnosis" value={r.diagnosis} />
            <Field label="Chronic conditions" value={r.chronicConditions} />
            <Field label="Blood group" value={r.bloodGroup} />
            <Field label="Payer" value={r.payer} />
            <Field label="Admitted" value={`${when(r.admittedAt)}${r.type === 'IPD' && r.status === 'ACTIVE' ? ` · day ${r.dayOfStay}` : ''}`} />
            <Field label="Discharged" value={r.dischargedAt ? when(r.dischargedAt) : null} />
          </Card>

          <Card style={{ gap: 12 }}>
            <SectionTitle
              inCard
              right={
                r.editable ? (
                  <Text style={s.link} onPress={() => router.push({ pathname: '/case-sheet/[visitId]', params: { visitId: r.visitId } })} accessibilityRole="link">
                    {r.caseSheet ? 'Edit' : 'Write'}
                  </Text>
                ) : null
              }>
              Case sheet
            </SectionTitle>
            {r.caseSheet ? (
              <>
                <Field label="History of present illness" value={r.caseSheet.historyOfPresentIllness} />
                <Field label="Examination" value={r.caseSheet.examinationFindings} />
                <Field label="Diagnosis" value={r.caseSheet.diagnosis} />
                <Field label="Plan" value={r.caseSheet.treatmentPlan} />
                <Text style={s.small}>{`${r.caseSheet.doctorName} · ${when(r.caseSheet.updatedAt)}`}</Text>
              </>
            ) : (
              <Text style={s.muted}>No case sheet yet.</Text>
            )}
          </Card>

          <Card>
            <SectionTitle inCard>Care team</SectionTitle>
            <View style={s.amt}>
              <Text style={s.text}>{r.treatingDoctor}</Text>
              <Text style={s.amtRight}>Treating</Text>
            </View>
            {r.careTeam.map((m, i) => (
              <View key={i} style={[s.amt, i === r.careTeam.length - 1 && { borderBottomWidth: 0 }]}>
                <Text style={s.text}>{m.name}</Text>
                <Text style={s.amtRight}>{m.role}</Text>
              </View>
            ))}
          </Card>
        </>
      )}
    </TabBody>
  );
}

/** `.qa` button: icon over a short label. */
function QuickAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.qaBtn, pressed && s.qaBtnOn]}>
      <Icon name={icon} color={colors.brand} />
      <Text style={s.qaText}>{label}</Text>
    </Pressable>
  );
}

function VitalChips({ v }: { v: VitalsRow }) {
  const items: { k: string; label: string; out: boolean }[] = [];
  if (v.bpSystolic != null && v.bpDiastolic != null) items.push({ k: 'bp', label: `BP ${v.bpSystolic}/${v.bpDiastolic}`, out: vitalOut('bpSystolic', v.bpSystolic) || vitalOut('bpDiastolic', v.bpDiastolic) });
  if (v.pulse != null) items.push({ k: 'hr', label: `Pulse ${v.pulse}`, out: vitalOut('pulse', v.pulse) });
  if (v.temperatureC != null) items.push({ k: 't', label: `${v.temperatureC.toFixed(1)} °C`, out: vitalOut('temperatureC', v.temperatureC) });
  if (v.spo2 != null) items.push({ k: 'o2', label: `SpO₂ ${v.spo2}%`, out: vitalOut('spo2', v.spo2) });
  if (v.weightKg != null) items.push({ k: 'w', label: `${v.weightKg} kg`, out: false });
  return (
    <View style={s.wrap}>
      {items.map((i) => (
        <Dz key={i.k} tone={i.out ? 'miss' : undefined}>
          {i.label}
        </Dz>
      ))}
    </View>
  );
}

// ---------- Vitals ----------

const VITALS: { key: 'pulse' | 'spo2' | 'temperatureC' | 'bpSystolic'; label: string }[] = [
  { key: 'pulse', label: 'Pulse' },
  { key: 'spo2', label: 'SpO₂' },
  { key: 'temperatureC', label: 'Temp' },
  { key: 'bpSystolic', label: 'Systolic BP' },
];

export function VitalsTab({ visitId }: { visitId: string }) {
  const { backend } = useSession();
  const load = useCachedLoad(`p:${visitId}:vitals`, () => backend.getVitals(visitId));
  const [metric, setMetric] = useState<(typeof VITALS)[number]['key']>('pulse');
  return (
    <TabBody load={load} label="vitals">
      {(rows) => {
        if (rows.length === 0)
          return (
            <Card>
              <EmptyState icon="pulse" title="No vitals recorded" />
            </Card>
          );
        // rows are newest first; the chart reads left to right, oldest first.
        const series = rows
          .filter((r) => r[metric] != null)
          .slice(0, 8)
          .reverse();
        return (
          <>
            {rows.length > 1 ? (
              <Card>
                <SectionTitle inCard right={`Last ${series.length}`}>
                  Trend
                </SectionTitle>
                <View style={s.mchips}>
                  {VITALS.map((m) => (
                    <Pressable key={m.key} onPress={() => setMetric(m.key)} accessibilityRole="button" accessibilityState={{ selected: metric === m.key }} style={[s.mchip, metric === m.key && s.mchipOn]}>
                      <Text style={[s.mchipText, metric === m.key && { color: '#fff' }]}>{m.label}</Text>
                    </Pressable>
                  ))}
                </View>
                {series.length ? <TrendChart values={series.map((r) => r[metric] as number)} labels={series.map((r) => shortDay(r.recordedAt))} label={`${metric} trend`} /> : <Text style={s.muted}>Not recorded in these readings.</Text>}
              </Card>
            ) : null}
            <Card style={{ paddingVertical: 8 }}>
              <SectionTitle inCard>Readings</SectionTitle>
              {rows.map((v, i) => (
                <View key={v.id} style={[s.reading, i === rows.length - 1 && { borderBottomWidth: 0 }]}>
                  <Text style={s.readingTime}>{when(v.recordedAt)}</Text>
                  <VitalChips v={v} />
                </View>
              ))}
            </Card>
          </>
        );
      }}
    </TabBody>
  );
}

// ---------- Labs ----------

export function LabsTab({ visitId }: { visitId: string }) {
  const { backend } = useSession();
  const load = useCachedLoad(`p:${visitId}:labs`, () => backend.getLabs(visitId));
  return (
    <TabBody load={load} label="lab results">
      {(labs) => (
        <>
          {labs.pending.length ? (
            <Card style={{ paddingBottom: 6 }}>
              <SectionTitle inCard right={String(labs.pending.length)}>
                Results pending
              </SectionTitle>
              {labs.pending.map((p, i) => (
                <View key={`${p.orderId}-${p.test}`} style={[s.ck2, i === labs.pending.length - 1 && { borderBottomWidth: 0 }]}>
                  <StatusDot icon="clock" tone={p.daysPending >= 2 ? 'blk' : 'wait'} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.text}>{p.test}</Text>
                    <Text style={s.small}>{`Ordered ${when(p.orderedAt)} · ${p.daysPending ? `waiting ${p.daysPending} day${p.daysPending === 1 ? '' : 's'}` : 'today'}`}</Text>
                  </View>
                </View>
              ))}
            </Card>
          ) : null}
          <Card style={{ paddingBottom: 6 }}>
            <SectionTitle inCard right="Last year">
              Lab results
            </SectionTitle>
            {labs.tests.length === 0 ? <EmptyState icon="flask" title="No results yet" message="Results from the last year show here." /> : labs.tests.map((t, i) => <LabRow key={t.key} t={t} last={i === labs.tests.length - 1} />)}
          </Card>
        </>
      )}
    </TabBody>
  );
}

/** `.lab3`: name, latest value and flag; tap for the trend. */
function LabRow({ t, last }: { t: LabTest; last: boolean }) {
  const [open, setOpen] = useState(false);
  const lastPt = t.points[t.points.length - 1];
  const nums = t.points.filter((p) => p.numeric != null).slice(-8);
  const prev = t.points.slice(0, -1).slice(-3);
  const band = parseRange(t.normalRange);
  const crit = lastPt && isCritical(lastPt.flag);
  return (
    <View style={[s.lab3, last && !open && { borderBottomWidth: 0 }]}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${t.name}: ${lastPt?.value ?? 'no value'} ${t.unit ?? ''}${lastPt && flagLabel(lastPt.flag) ? `, ${flagLabel(lastPt.flag)}` : ''}`}>
        <View style={s.lab3Top}>
          <Text style={s.lab3Name} numberOfLines={2}>
            {t.name}
          </Text>
          {lastPt ? (
            <Text style={[s.lab3Val, crit && { color: colors.danger }]}>
              {lastPt.value ?? '—'}
              {t.unit ? <Text style={s.lab3Unit}>{` ${t.unit}`}</Text> : null}
            </Text>
          ) : null}
          {lastPt ? <Flag flag={lastPt.flag} /> : null}
        </View>
        <Text style={s.small}>{[prev.length ? `Was ${prev.map((p) => p.value ?? '—').join(' → ')}` : 'First result', t.normalRange ? `normal ${t.normalRange}` : null, lastPt ? when(lastPt.at) : null, nums.length >= 2 ? (open ? 'tap to close' : 'tap for trend') : null].filter(Boolean).join(' · ')}</Text>
      </Pressable>
      {open ? (
        <View style={{ marginTop: 8, gap: 4 }}>
          {nums.length >= 2 ? <TrendChart values={nums.map((p) => p.numeric!)} labels={nums.map((p) => shortDay(p.at))} band={band} color={lastPt && lastPt.flag && lastPt.flag !== 'NORMAL' ? colors.warn : colors.brand} label={`${t.name} trend`} /> : null}
          {[...t.points].reverse().map((p, i) => (
            <View key={i} style={s.amt}>
              <Text style={s.small}>{when(p.at)}</Text>
              <Text style={[s.text, isCritical(p.flag) && { color: colors.danger, fontWeight: '700' }]}>{`${p.value ?? '—'}${flagLabel(p.flag) ? ` (${flagLabel(p.flag)})` : ''}`}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ---------- Radiology ----------

export function RadiologyTab({ visitId }: { visitId: string }) {
  const { backend } = useSession();
  const load = useCachedLoad(`p:${visitId}:radiology`, () => backend.getRadiology(visitId));
  const [open, setOpen] = useState<string | null>(null);
  return (
    <TabBody load={load} label="radiology">
      {(studies) => (
        <Card style={{ paddingBottom: 6 }}>
          <SectionTitle inCard>Radiology</SectionTitle>
          {studies.length === 0 ? (
            <EmptyState icon="img" title="No radiology for this visit" />
          ) : (
            studies.map((r, i) => (
              <Pressable key={r.id} onPress={() => setOpen(open === r.id ? null : r.id)} accessibilityRole="button" accessibilityState={{ expanded: open === r.id }} style={[s.lab3, i === studies.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={s.lab3Top}>
                  <Text style={s.lab3Name}>{r.title ?? `${r.modality} ${r.bodyPart}`}</Text>
                  <Dz tone={r.reportedAt ? 'ok' : 'due'}>{r.reportedAt ? 'Reported' : r.status.replace(/_/g, ' ').toLowerCase()}</Dz>
                  <Icon name="img" color={colors.brand} size={18} />
                </View>
                <Text style={s.small}>{[r.studyNumber, `ordered ${when(r.orderedAt)}`, r.reportedAt ? `reported ${when(r.reportedAt)}` : null, r.imageCount ? `${r.imageCount} image${r.imageCount === 1 ? '' : 's'} on the hospital system` : null].filter(Boolean).join(' · ')}</Text>
                {r.impression && open !== r.id ? (
                  <Text style={[s.text, { marginTop: 4 }]} numberOfLines={2}>
                    {r.impression}
                  </Text>
                ) : null}
                {open === r.id ? (
                  <View style={{ gap: 10, marginTop: 8 }}>
                    <Field label="Impression" value={r.impression} />
                    <Field label="Findings" value={r.findings} />
                  </View>
                ) : null}
              </Pressable>
            ))
          )}
        </Card>
      )}
    </TabBody>
  );
}

// ---------- Medicines ----------

export function MedicinesTab({ visitId }: { visitId: string }) {
  const { backend } = useSession();
  const load = useCachedLoad(`p:${visitId}:medicines`, () => backend.getMedicines(visitId));
  return (
    <TabBody load={load} label="medicines">
      {(m) => (
        <Card style={{ paddingBottom: 6 }}>
          <SectionTitle inCard right={m.prescribedBy ? `By ${m.prescribedBy}` : 'Doses as charted'}>
            Medicine chart
          </SectionTitle>
          {m.items.length === 0 ? <EmptyState icon="pill" title="No medicines prescribed" /> : m.items.map((item, i) => <MedicineRow key={item.id} m={item} last={i === m.items.length - 1} />)}
        </Card>
      )}
    </TabBody>
  );
}

const SLOT: Record<string, string> = { MORNING: 'Morn', AFTERNOON: 'Aft', EVENING: 'Eve', NIGHT: 'Night' };

/** `.med`: name, dose line and the latest doses as chips; tap for two weeks. */
function MedicineRow({ m, last }: { m: Medicine; last: boolean }) {
  const [open, setOpen] = useState(false);
  const doses = m.doses.slice(0, open ? 14 : 6);
  return (
    <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${m.drugName} ${m.dosage}, ${m.frequency}; given ${m.given}, missed ${m.missed}, held ${m.held}`} style={[s.med, last && { borderBottomWidth: 0 }]}>
      <View style={s.medTop}>
        <Text style={s.medName}>{`${m.drugName} ${m.dosage}`}</Text>
        {m.missed ? <Dz tone="miss">{`Missed ${m.missed}`}</Dz> : m.held ? <Dz>{`Held ${m.held}`}</Dz> : null}
      </View>
      <Text style={s.small}>{[m.frequency, `${m.durationDays} days`, `from ${day(m.startedAt)}`, m.instructions].filter(Boolean).join(' · ')}</Text>
      {doses.length ? (
        <View style={[s.wrap, { marginTop: 6 }]}>
          {doses.map((d, i) => (
            <Dz key={i} tone={d.status === 'GIVEN' ? 'ok' : 'miss'}>{`${shortDay(d.date)} ${SLOT[d.slot] ?? d.slot} ${d.status === 'GIVEN' ? '✓' : d.status === 'MISSED' ? 'missed' : 'held'}`}</Dz>
          ))}
        </View>
      ) : (
        <Text style={[s.small, { marginTop: 4 }]}>No doses charted yet</Text>
      )}
      {open && m.doses.some((d) => d.note) ? (
        <View style={{ marginTop: 6, gap: 2 }}>
          {m.doses
            .slice(0, 14)
            .filter((d) => d.note)
            .map((d, i) => (
              <Text key={i} style={s.small}>{`${shortDay(d.date)} ${SLOT[d.slot] ?? d.slot}: ${d.note} (${d.by})`}</Text>
            ))}
        </View>
      ) : null}
      {m.doses.length > 6 ? <Text style={[s.small, { marginTop: 4, color: colors.brand }]}>{open ? 'Show less' : `Given ${m.given} · tap for two weeks`}</Text> : null}
    </Pressable>
  );
}

// ---------- Progress notes ----------

export function NotesTab({ visitId, editable }: { visitId: string; editable: boolean }) {
  const { backend } = useSession();
  const load = useCachedLoad(`p:${visitId}:notes`, () => backend.getProgressNotes(visitId));
  return (
    <TabBody load={load} label="progress notes">
      {(notes) => (
        <>
          {editable ? <Button label="Add progress note" icon="edit" onPress={() => router.push({ pathname: '/note/[visitId]', params: { visitId } })} /> : null}
          <Card style={{ paddingBottom: 6 }}>
            <SectionTitle inCard>Notes</SectionTitle>
            {notes.length === 0 ? (
              <EmptyState icon="doc" title="No progress notes yet" />
            ) : (
              notes.map((n, i) => (
                <View key={n.id} style={[s.note2, i === notes.length - 1 && { borderBottomWidth: 0 }]}>
                  <Text style={s.noteMeta}>{`${when(n.at)} · ${n.doctors.join(', ') || 'Doctor'}`}</Text>
                  <Text style={s.noteText}>{n.note || 'Visit recorded, no note.'}</Text>
                </View>
              ))
            )}
          </Card>
        </>
      )}
    </TabBody>
  );
}

// ---------- Documents ----------

export function DocumentsTab({ visitId }: { visitId: string }) {
  const { backend, status } = useSession();
  const load = useCachedLoad(`p:${visitId}:documents`, () => backend.getDocuments(visitId));
  const [opening, setOpening] = useState<string | null>(null);
  return (
    <TabBody load={load} label="documents">
      {(docs) => (
        <Card style={{ paddingBottom: 6 }}>
          <SectionTitle inCard>Documents</SectionTitle>
          {docs.length === 0 ? (
            <EmptyState icon="doc" title="No documents" message="Scanned reports and outside records uploaded at the hospital show here." />
          ) : (
            docs.map((d, i) => (
              <Pressable
                key={d.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${d.title}`}
                onPress={async () => {
                  if (status === 'offline') {
                    Alert.alert('No connection', 'Documents open only when you are connected.');
                    return;
                  }
                  setOpening(d.id);
                  try {
                    await openDocument(d);
                  } catch (e) {
                    Alert.alert('Could not open the document', e instanceof Error ? e.message : 'Try again.');
                  } finally {
                    setOpening(null);
                  }
                }}
                style={({ pressed }) => [s.docRow, i === docs.length - 1 && { borderBottomWidth: 0 }, pressed && { backgroundColor: colors.hover }]}>
                <View style={[s.ci, { width: 36, height: 36, borderRadius: 11, backgroundColor: colors.violetSoft }]}>
                  <Icon name={d.mimeType.startsWith('image/') ? 'img' : 'doc'} color={colors.violet} size={18} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.lab3Name} numberOfLines={1}>
                    {d.title}
                  </Text>
                  <Text style={s.small}>{[d.category, fileSize(d.sizeBytes), when(d.uploadedAt), d.uploadedBy].join(' · ')}</Text>
                </View>
                <Text style={s.link}>{opening === d.id ? 'Opening…' : 'Open'}</Text>
              </Pressable>
            ))
          )}
        </Card>
      )}
    </TabBody>
  );
}

// ---------- Previous visits ----------

export function VisitsTab({ visitId }: { visitId: string }) {
  const { backend } = useSession();
  const load = useCachedLoad(`p:${visitId}:visits`, () => backend.getPreviousVisits(visitId));
  return (
    <TabBody load={load} label="previous visits">
      {(visits) => (
        <Card style={{ paddingBottom: 6 }}>
          <SectionTitle inCard right={visits.length ? 'Tap to compare' : undefined}>
            Past visits
          </SectionTitle>
          {visits.length === 0 ? (
            <EmptyState icon="clock" title="No previous visits" />
          ) : (
            visits.map((v, i) => (
              <Pressable
                key={v.visitId}
                onPress={() => router.push({ pathname: '/compare/[visitId]', params: { visitId, other: v.visitId } })}
                accessibilityRole="button"
                accessibilityLabel={`Compare with the ${v.type} visit of ${day(v.startedAt)}`}
                style={({ pressed }) => [s.note2, i === visits.length - 1 && { borderBottomWidth: 0 }, pressed && { backgroundColor: colors.hover }]}>
                <View style={s.lab3Top}>
                  <Text style={s.lab3Name}>{`${v.type === 'IPD' ? 'Admission' : 'OP visit'} · ${day(v.startedAt)}`}</Text>
                  <Icon name="rep" color={colors.brand} size={17} />
                </View>
                <Text style={s.small}>{[v.number, v.doctorName, v.endedAt ? `to ${day(v.endedAt)}` : null].filter(Boolean).join(' · ')}</Text>
                {v.caseSheet?.diagnosis ? <Text style={s.noteText}>{v.caseSheet.diagnosis}</Text> : v.chiefComplaint ? <Text style={s.noteText}>{v.chiefComplaint}</Text> : null}
              </Pressable>
            ))
          )}
        </Card>
      )}
    </TabBody>
  );
}

const s = StyleSheet.create({
  field: { gap: 3 },
  fieldLabel: { fontSize: 11.5, fontWeight: '600', color: colors.muted, letterSpacing: 0.7 },
  fieldValue: { fontSize: 14, lineHeight: 20, color: colors.text },
  muted: { fontSize: 13.5, color: colors.muted },
  small: { fontSize: 12, lineHeight: 16.5, color: colors.muted },
  text: { fontSize: 13.5, color: colors.text, flexShrink: 1 },
  link: { fontSize: 13.5, fontWeight: '600', color: colors.brandText },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  qa: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  qaBtn: { flexBasis: '31%', flexGrow: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center', gap: 6 },
  qaBtnOn: { borderColor: '#99d5cc', backgroundColor: colors.brandPale },
  qaText: { fontSize: 12, fontWeight: '600', color: colors.text, textAlign: 'center' },
  dz: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  dzText: { fontSize: 11.5, fontWeight: '600' },
  flag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  flagText: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.2 },
  ci: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  ck2: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.divider },
  amt: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 9, paddingHorizontal: 2, borderBottomWidth: 1, borderBottomColor: colors.divider },
  amtRight: { fontSize: 13, color: colors.muted, textAlign: 'right' },
  lab3: { paddingVertical: 10, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: colors.divider, gap: 2 },
  lab3Top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lab3Name: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  lab3Val: { fontFamily: font.display, fontSize: 15, fontWeight: '700', color: colors.text },
  lab3Unit: { fontFamily: 'inter', fontSize: 11, fontWeight: '500', color: colors.muted },
  mchips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  mchip: { height: 32, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.inputBorder, justifyContent: 'center', backgroundColor: colors.card },
  mchipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  mchipText: { fontSize: 12.5, fontWeight: '600', color: colors.label },
  reading: { paddingVertical: 10, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.divider },
  readingTime: { fontSize: 12, fontWeight: '700', color: colors.label },
  med: { paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.divider },
  medTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  medName: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  note2: { paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.divider, gap: 3 },
  noteMeta: { fontSize: 12, color: colors.muted },
  noteText: { fontSize: 13.5, lineHeight: 20, color: colors.text },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.divider },
});
