import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Counter, DoctorHome, DoctorStatus, FollowUpItem, OpdToday, OtList } from '@/backend/types';
import { TopBar } from '@/components/TopBar';
import { Icon, ListRow, LoadError, Pill, clock } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { HOSPITAL_TIME_ZONE } from '@/config';
import { CHANGE_KIND, attentionItems, changeTone, flatChanges, openAttention, type AttentionItem } from '@/data/attention';
import { MY_PATIENTS_KEY, loadMyPatients, unseenEvents } from '@/data/myPatients';
import { seenSnapshot, useSeenVersion } from '@/data/seen';
import { useCachedLoad } from '@/data/useCachedLoad';
import { getCached, putCached } from '@/cache/offlineCache';
import { when } from '@/lib/clinical';
import { dayLabelIn, formatCount, formatInrShort, greetingFor } from '@/lib/format';
import { useNow } from '@/lib/useNow';
import { clockOf, isInsured, mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors, floatShadow, font, palette, sev } from '@/theme';

const EVERY_2_MIN = 2 * 60 * 1000;
const openRecord = (visitId: string, tab: string) => router.push({ pathname: '/patient/[visitId]', params: { visitId, tab } });

/**
 * Prototype Home. DA-HOME-02..05: today so far (against the same weekday last
 * week), what needs this doctor now, and what changed on their patients since
 * they last looked at each one.
 */
export default function HomeScreen() {
  const { backend, user, cacheOwner, status } = useSession();
  const home = useCachedLoad<DoctorHome>('home', () => backend.getHome(), { everyMs: EVERY_2_MIN });
  const mine = useCachedLoad(MY_PATIENTS_KEY, () => loadMyPatients(backend, cacheOwner), { everyMs: EVERY_2_MIN });
  const ot = useCachedLoad<OtList>('ot', () => backend.listMyOtBookings(), { everyMs: EVERY_2_MIN });
  const opd = useCachedLoad<OpdToday>('opd', () => backend.getOpdToday(), { everyMs: EVERY_2_MIN });
  const seenVersion = useSeenVersion();
  const offline = status === 'offline';

  const news = useMemo(() => {
    void seenVersion;
    return mine.data ? unseenEvents(mine.data.events, seenSnapshot(cacheOwner)) : new Map();
  }, [mine.data, cacheOwner, seenVersion]);
  const changes = useMemo(() => (mine.data ? flatChanges(mine.data.patients, news) : []), [mine.data, news]);
  const h = home.data;
  const items = useMemo(() => attentionItems(h), [h]);
  const reloadAll = async () => {
    await Promise.all([home.reload(true), mine.reload(true), ot.reload(true), opd.reload(true)]);
  };
  const now = new Date();
  const tz = HOSPITAL_TIME_ZONE;
  const criticalNew = changes.filter((c) => c.e.severity === 'critical').length;
  const savedAt = home.updatedAt ?? mine.updatedAt;

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <TopBar />
      <ScrollView style={s.scroll} contentContainerStyle={{ flexGrow: 1 }} refreshControl={<RefreshControl refreshing={home.pulling || mine.pulling} onRefresh={reloadAll} tintColor="#fff" />}>
        <View style={s.hd}>
          <View style={{ gap: 2 }}>
            <Text style={s.sub}>{greetingFor(now, tz)}</Text>
            <Text style={s.t1} accessibilityRole="header" numberOfLines={1}>
              {user?.name ?? 'Doctor'}
            </Text>
            <Text style={s.sub}>{[dayLabelIn(now, tz), mine.data ? `${changes.length} change${changes.length === 1 ? '' : 's'} since you last looked` : user?.departmentName].filter(Boolean).join(' · ')}</Text>
          </View>
          {h ? <TodayStrip h={h} /> : null}
          <DoctorStatusControl />
          <View style={s.row}>
            <View style={s.needsLab}>
              <Text style={s.lab}>NEEDS YOU NOW</Text>
              {items.length ? (
                <>
                  <Text style={s.lab}> · </Text>
                  <View style={s.nwc}>
                    <Text style={s.nwcText}>{items.length}</Text>
                  </View>
                </>
              ) : null}
            </View>
            <Pressable onPress={() => router.push('/notifications')} accessibilityRole="button" style={s.lnk} hitSlop={6}>
              <Text style={s.lnkText}>See all</Text>
              <Icon name="right" color={colors.accent} size={14} />
            </Pressable>
          </View>
        </View>

        <View style={s.bd}>
          {home.loading && !h ? (
            <View style={{ paddingTop: 8 }}>
              <Skeleton variant="home" label="Loading today" />
            </View>
          ) : h ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.attScroll} contentContainerStyle={s.att} snapToInterval={262} decelerationRate="fast">
              {items.length ? (
                items.map((it) => <AttentionCard key={it.id} it={it} />)
              ) : (
                <View style={[s.ac, { borderLeftColor: colors.brand }]}>
                  <Text style={s.acTitle}>All clear</Text>
                  <Text style={s.acText}>Nothing needs you right now.</Text>
                </View>
              )}
            </ScrollView>
          ) : home.error ? (
            <View style={{ paddingTop: 8 }}>
              <LoadError error={home.error} onRetry={() => void home.reload()} hasData={false} />
            </View>
          ) : null}
          {h && home.error ? <LoadError error={home.error} onRetry={() => void home.reload()} hasData /> : null}

          <HowHomeWorks />
          {h ? <Tiles h={h} patients={mine.data?.patients ?? null} criticalNew={criticalNew} withNews={news.size} needs={items.length} changes={changes.length} /> : null}

          <View style={s.atn}>
            <View style={[s.row, { paddingHorizontal: 6, paddingBottom: 6 }]}>
              <Text style={s.atl}>Since you last looked</Text>
              {mine.data ? <Pill>{`${changes.length} new`}</Pill> : null}
            </View>
            {mine.loading && !mine.data ? (
              <View style={{ padding: 6 }}>
                <Skeleton variant="list" label="Loading changes" />
              </View>
            ) : mine.data ? (
              changes.length ? (
                changes.slice(0, 12).map(({ p, e }, i) => (
                  <View key={`${e.visitId}-${e.kind}-${e.at}-${i}`} style={s.arWrap}>
                    <ListRow icon={CHANGE_KIND[e.kind].icon} tone={changeTone(e)} title={e.title} body={`${when(e.at)} · ${p.name}${e.detail ? ` · ${e.detail}` : ''}`} chevron onPress={() => openRecord(p.visitId, CHANGE_KIND[e.kind].tab)} />
                  </View>
                ))
              ) : (
                <Text style={s.nothing}>Nothing new. New admissions, results, vitals, nurse notes, completed orders and missed medicines on your patients show here until you open the patient.</Text>
              )
            ) : mine.error ? (
              <View style={{ padding: 6 }}>
                <LoadError error={mine.error} onRetry={() => void mine.reload()} hasData={false} />
              </View>
            ) : null}
            {changes.length > 12 ? (
              <Pressable onPress={() => router.push({ pathname: '/notifications', params: { tab: 'changes' } })} accessibilityRole="button" style={s.more}>
                <Text style={s.moreText}>{`See all ${changes.length}`}</Text>
                <Icon name="right" color={colors.brand} size={14} />
              </Pressable>
            ) : null}
          </View>

          <YourDay ot={ot.data} opd={opd.data} />

          {savedAt ? <Text style={s.asof}>{`${offline ? 'Offline · ' : ''}Saved on this phone at ${clock(savedAt)} · opens instantly, even without signal`}</Text> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const STATUS_OPTIONS: { value: DoctorStatus; label: string }[] = [
  { value: 'AVAILABLE', label: 'Available' },
  { value: 'IN_OT', label: 'In OT' },
  { value: 'IN_OPD', label: 'In OPD' },
  { value: 'OFF_DUTY', label: 'Off duty' },
];

function DoctorStatusControl() {
  const { backend, status: sessionStatus } = useSession();
  const [state, setState] = useState<Awaited<ReturnType<typeof backend.getDoctorStatus>> | null>(null);
  const [saving, setSaving] = useState(false);

  // The schedule moves on by itself (clinic starts, operation ends), so keep it current while Home is open.
  useFocusEffect(
    useCallback(() => {
      if (sessionStatus === 'offline') return;
      let live = true;
      const refresh = () =>
        void backend
          .getDoctorStatus()
          .then((value) => live && setState(value))
          .catch(() => undefined);
      refresh();
      const timer = setInterval(refresh, EVERY_2_MIN);
      return () => {
        live = false;
        clearInterval(timer);
      };
    }, [backend, sessionStatus]),
  );

  const setStatus = async (value: DoctorStatus | null) => {
    if (sessionStatus === 'offline') {
      Alert.alert('No connection', 'Doctor status needs a connection to update.');
      return;
    }
    setSaving(true);
    try {
      setState(await backend.setDoctorStatus(value));
    } catch (e) {
      Alert.alert('Status not updated', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  const active = state?.status ?? null;
  return (
    <View style={s.statusBox}>
      <View style={s.statusHead}>
        <Text style={s.statusTitle}>My status</Text>
        {state?.source === 'SCHEDULE' ? <Text style={s.statusSource}>from schedule</Text> : null}
        {state?.source === 'MANUAL' ? (
          <Pressable disabled={saving} onPress={() => void setStatus(null)} accessibilityRole="button" hitSlop={8}>
            <Text style={s.statusFollow}>Set by you · follow schedule</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.statusOptions}>
        {STATUS_OPTIONS.map((option) => {
          const on = active === option.value;
          return (
            <Pressable key={option.value} disabled={saving} onPress={() => void setStatus(option.value)} accessibilityRole="button" accessibilityState={{ selected: on, disabled: saving }} style={[s.statusOption, on && s.statusOptionOn]}>
              <Text style={[s.statusOptionText, on && s.statusOptionTextOn]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const fmtCount = (c: Counter) => (c.value == null ? '—' : formatCount(c.value));
function vsLastWeek(c: Counter): string {
  if (c.value == null) return c.unavailable ?? 'Not available';
  if (c.compareValue == null) return 'Today';
  const d = c.value - c.compareValue;
  return d === 0 ? 'Same as last week' : `${d > 0 ? '+' : '−'}${Math.abs(d)} vs last week`;
}

/** `.today`: OP seen, IP under me, admitted, discharged and billed, each against the same weekday last week. */
function TodayStrip({ h }: { h: DoctorHome }) {
  const c = h.counters;
  const cell = (counter: Counter, label: string, money?: boolean) => {
    const v = counter.value;
    const fmt = (n: number) => (money ? formatInrShort(n) : formatCount(n));
    return (
      <View style={[s.tgCell, money && { flex: 1.25 }]} accessible accessibilityLabel={`${label}: ${v == null ? 'not available' : fmt(v)}${counter.compareValue != null ? `, same day last week ${fmt(counter.compareValue)}` : ''}`}>
        <Text style={s.tgValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {v == null ? '—' : fmt(v)}
        </Text>
        <Text style={s.tgLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
        <Text style={s.tgWas} numberOfLines={1}>
          {counter.compareValue == null ? ' ' : `was ${fmt(counter.compareValue)}`}
        </Text>
      </View>
    );
  };
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/performance', params: { period: 'day' } })}
      accessibilityRole="button"
      accessibilityLabel="Today so far. Open week, month, quarter and year figures"
      style={({ pressed }) => [s.today, pressed && { borderColor: colors.accent }]}>
      <View style={s.tr}>
        <Text style={s.trLab}>TODAY SO FAR</Text>
        <View style={s.trEmRow}>
          <Text style={s.trEm}>Week, month, year</Text>
          <Icon name="right" color={colors.accent} size={13} />
        </View>
      </View>
      <View style={s.tg}>
        {cell(c.opSeen, 'OP seen')}
        {cell(c.ipUnderMe, 'Your IP')}
        {cell(c.admitted, 'Admitted')}
        {cell(c.discharged, 'Discharged')}
        {cell(c.billed, 'Billed', true)}
      </View>
      <Text style={s.tgWas}>“was”: the same weekday last week</Text>
    </Pressable>
  );
}

/** `.tipc`: a one-time explainer under Needs you now; Got it hides it on this phone. */
function HowHomeWorks() {
  const { cacheOwner } = useSession();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!cacheOwner) return;
    let live = true;
    void getCached<boolean>(cacheOwner, 'homeTipDone')
      .catch(() => null)
      .then((r) => live && setShow(!r?.data));
    return () => {
      live = false;
    };
  }, [cacheOwner]);
  if (!show) return null;
  return (
    <View style={s.tip}>
      <Text style={s.tipText}>
        <Text style={s.tipTitle}>{'How Home works\n'}</Text>
        Cards under “Needs you now” are things only you can do. Tap one to deal with it: it disappears when done.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setShow(false);
          if (cacheOwner) void putCached(cacheOwner, 'homeTipDone', true).catch(() => undefined);
        }}
        style={s.tipBtn}>
        <Text style={s.tipBtnText}>Got it</Text>
      </Pressable>
    </View>
  );
}

/** `.ac`: a "Needs you now" card with a coloured left edge. */
function AttentionCard({ it }: { it: AttentionItem }) {
  const col = sev[it.tone][1];
  const body = (
    <>
      <View style={s.ak}>
        {it.tone === 'r' ? <Icon name="warn" color={col} size={13} /> : null}
        <Text style={[s.akText, { color: col }]}>{it.label}</Text>
      </View>
      <Text style={s.acTitle}>{it.title}</Text>
      <Text style={s.acText} numberOfLines={2}>
        {it.detail}
      </Text>
    </>
  );
  // Answer sits beside the opening area, not inside it: a screen reader cannot reach a button within a button.
  return (
    <View style={[s.ac, { borderLeftColor: col }]}>
      {it.visitId || it.screen || it.criticalAlertId || it.consultId || it.insuranceQueryId || it.followUpId ? (
        <Pressable onPress={() => openAttention(it)} accessibilityRole="button" accessibilityLabel={`${it.label}: ${it.title}. ${it.detail}`} style={({ pressed }) => [{ flexGrow: 1 }, pressed && { opacity: 0.85 }]}>
          {body}
        </Pressable>
      ) : body}
      {it.criticalAlertId ? (
        <Pressable onPress={() => openAttention(it)} accessibilityRole="button" accessibilityLabel={`Answer ${it.title}`} hitSlop={8} style={s.acBtn}>
          <Text style={s.acBtnText}>Answer</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The `.qt` tiles: my patients and the rest of my working day. */
function Tiles({ h, patients, criticalNew, withNews, needs, changes }: { h: DoctorHome; patients: { payer: string }[] | null; criticalNew: number; withNews: number; needs: number; changes: number }) {
  const { backend } = useSession();
  const w = h.work;
  const er = w?.er;
  const otW = w?.ot;
  const opdW = w?.opd;
  const pend = w?.pendingResults;
  const insured = patients ? patients.filter((p) => isInsured(p.payer)).length : null;
  const dis = w?.dischargesToday ?? h.counters.discharged.value;
  const dash = '—';
  const consults = h.needsAttention.consultRequests;
  const unseen = (consults ?? []).filter((q) => q.status === 'REQUESTED').length;
  const queries = h.needsAttention.insuranceQueries;
  const late = (queries ?? []).filter((q) => q.overdue).length;
  const unread = useCachedLoad<number>('chats:unread', () => backend.getChatUnreadCount()).data;
  const reviews = useCachedLoad<FollowUpItem[]>('follow-ups', () => backend.listFollowUps(), { everyMs: EVERY_2_MIN }).data;
  const flagged = (reviews ?? []).filter((f) => f.bucket === 'flagged').length;
  const missed = (reviews ?? []).filter((f) => f.bucket === 'missed').length;
  return (
    <View style={s.qt}>
      <Tile value={patients ? patients.length : (h.counters.ipUnderMe.value ?? dash)} label="My inpatients" em={criticalNew ? `${criticalNew} critical new` : withNews ? `${withNews} with news` : 'All seen'} emColor={criticalNew ? colors.danger : withNews ? colors.warn : colors.brand} onPress={() => router.navigate('/patients')} />
      <Tile value={er ? er.open : dash} label="In ER for you" em={!er ? 'Not available' : er.waiting ? `${er.waiting} waiting ${mins(er.longestWaitMinutes ?? 0)}` : er.open ? 'All seen' : 'Nobody in ER'} emColor={er?.waiting ? colors.danger : colors.muted} onPress={() => router.push('/er')} />
      <Tile value={otW ? otW.today : dash} label="OT today" em={!otW ? 'Not available' : otW.nextAt ? `Next at ${clockOf(otW.nextAt)}` : otW.upcoming ? `${otW.upcoming} this week` : 'None booked'} emColor={colors.violet} onPress={() => router.push('/ot')} />
      <Tile value={dis ?? dash} label="Discharges today" em={vsLastWeek(h.counters.discharged)} emColor={colors.warnDeep} onPress={() => router.push('/discharges')} />
      <Tile value={insured ?? dash} label="Insured patients" em={patients ? `${patients.length - (insured ?? 0)} self pay` : 'Loading'} emColor={colors.warnDeep} onPress={() => router.push('/insured')} />
      <Tile value={fmtCount(h.counters.admitted)} label="Admitted today" em={vsLastWeek(h.counters.admitted)} emColor={colors.info} onPress={() => router.navigate('/calendar')} />
      <Tile value={opdW ? opdW.waiting : dash} label="Waiting in OPD" em={opdW ? `${opdW.seen} seen · ${opdW.booked} booked` : 'Not available'} emColor={colors.brand} onPress={() => router.navigate('/opd')} />
      <Tile value={pend ? pend.count : dash} label="Pending results" em={pend ? (pend.afterDischarge ? `${pend.afterDischarge} after discharge` : 'On your patients') : 'Not available'} emColor={colors.info} onPress={() => router.push('/pending')} />
      <Tile value={consults?.length ?? dash} label="Consults for you" em={!consults ? 'Not available' : unseen ? `${unseen} not seen yet` : consults.length ? 'Opinion to add' : 'None waiting'} emColor={unseen ? colors.danger : colors.violet} onPress={() => router.push('/consults')} />
      <Tile value={queries?.length ?? dash} label="TPA queries" em={!queries ? 'Not available' : late ? `${late} overdue` : queries.length ? 'To answer' : 'None waiting'} emColor={late ? colors.danger : colors.warnDeep} onPress={() => router.push('/insurance-queries')} />
      <Tile value={reviews ? reviews.filter((f) => f.bucket !== 'done').length : dash} label="Follow-ups" em={!reviews ? 'Loading' : flagged ? `${flagged} need${flagged === 1 ? 's' : ''} a look` : missed ? `${missed} missed` : 'At home'} emColor={flagged ? colors.danger : missed ? colors.warnDeep : colors.muted} onPress={() => router.push('/follow-ups')} />
      <Tile value={unread ?? dash} label="Unread messages" em={unread ? 'Open chats' : 'All read'} emColor={unread ? colors.brand : colors.muted} onPress={() => router.push('/chats')} />
      <Tile value={needs} label="Needs you" em={`${changes} change${changes === 1 ? '' : 's'} new`} emColor={colors.muted} onPress={() => router.push('/notifications')} />
    </View>
  );
}

type DayItem = { at: string; title: string; sub: string; state: 'done' | 'now' | ''; onPress: () => void };

/** "Your day" (`.tl2` timeline): today's OPD and OT cases in time order. */
function YourDay({ ot, opd }: { ot: OtList | null; opd: OpdToday | null }) {
  const now = useNow();
  if (!ot && !opd) return null;
  const items: DayItem[] = [];
  if (opd?.patients.length) {
    const c = opd.counts;
    const first = opd.patients[0].at;
    items.push({
      at: first,
      title: 'OPD',
      sub: [c.waiting ? `${c.waiting} waiting` : null, c.booked ? `${c.booked} booked` : null, c.seen ? `${c.seen} seen` : null].filter(Boolean).join(' · ') || 'No one booked',
      state: c.waiting || (c.booked && Date.parse(first) <= now) ? 'now' : c.booked ? '' : 'done',
      onPress: () => router.navigate('/opd'),
    });
  }
  for (const b of ot?.bookings.filter((x) => x.today) ?? []) {
    items.push({
      at: b.at,
      title: b.procedure,
      sub: [b.name, b.theatre, b.stage === 'booked' || b.stage === 'sent' ? (b.missing.length ? `${b.missing.length} of ${b.checks.length} checks missing` : 'ready') : null].filter(Boolean).join(' · '),
      state: b.stage === 'past' || b.stage === 'done' ? 'done' : b.stage === 'booked' || b.stage === 'sent' ? '' : 'now',
      onPress: () => router.push({ pathname: '/ot-case/[bookingId]', params: { bookingId: b.id } }),
    });
  }
  items.sort((x, y) => x.at.localeCompare(y.at));
  return (
    <View style={s.dayCard}>
      <View style={[s.row, { paddingHorizontal: 6, paddingBottom: 6 }]}>
        <Text style={s.atl}>Your day</Text>
        <Pressable onPress={() => router.navigate('/calendar')} accessibilityRole="button" style={s.lnk} hitSlop={6}>
          <Text style={[s.lnkText, { color: colors.brand }]}>Calendar</Text>
          <Icon name="right" color={colors.brand} size={14} />
        </Pressable>
      </View>
      {items.length ? (
        items.map((it, i) => (
          <Pressable key={`${it.at}-${i}`} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={`${clockOf(it.at)}, ${it.title}, ${it.sub}`} style={({ pressed }) => [s.tli, pressed && { backgroundColor: colors.subtle }]}>
            <Text style={[s.tlt, it.state === 'now' && { color: colors.brand, fontWeight: '700' }]}>{clockOf(it.at)}</Text>
            <View style={s.tlb}>
              <View style={s.tlLine} />
              <View style={[s.tlDot, it.state === 'now' && s.tlDotNow, it.state === 'done' && { backgroundColor: colors.faint }]} />
            </View>
            <View style={[s.tlc, it.state === 'done' && { opacity: 0.55 }]}>
              <Text style={s.tlcB}>{it.title}</Text>
              <Text style={s.tlcS}>{it.sub}</Text>
            </View>
          </Pressable>
        ))
      ) : (
        <Text style={s.nothing}>Nothing booked in OPD or theatre for you today.</Text>
      )}
    </View>
  );
}

/** `.qtile` */
function Tile({ value, label, em, emColor, onPress }: { value: string | number; label: string; em: string; emColor: string; onPress?: () => void }) {
  const inner = (
    <>
      <Text style={s.qtV}>{value}</Text>
      <Text style={s.qtL}>{label}</Text>
      <Text style={[s.qtE, { color: emColor }]}>{em}</Text>
    </>
  );
  if (!onPress) return <View style={s.qtile}>{inner}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. ${em}`} style={({ pressed }) => [s.qtile, pressed && { opacity: 0.85 }]}>
      {inner}
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  scroll: { flex: 1, backgroundColor: colors.bg },
  hd: { backgroundColor: colors.brandDark, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 60, gap: 12, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  sub: { fontSize: 13, color: colors.onDarkMuted },
  t1: { fontFamily: font.display, fontSize: 26, lineHeight: 31, fontWeight: '700', color: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  needsLab: { flexDirection: 'row', alignItems: 'center' },
  lab: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.92, color: '#fff' },
  nwc: { backgroundColor: colors.badge, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  nwcText: { color: '#fff', fontSize: 11.5, fontWeight: '600' },
  lnk: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6 },
  lnkText: { color: colors.accent, fontWeight: '600', fontSize: 13.5 },
  today: { backgroundColor: colors.brandDarkRaised, borderWidth: 1, borderColor: colors.brandBorder, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, gap: 8 },
  tr: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  trLab: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.7, color: colors.onDarkMuted },
  trEm: { fontSize: 11.5, fontWeight: '600', color: colors.accent },
  trEmRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  tg: { flexDirection: 'row', gap: 6 },
  tgCell: { flex: 1 },
  tgValue: { fontFamily: font.display, fontSize: 20, lineHeight: 24, fontWeight: '700', color: '#fff' },
  tgLabel: { fontSize: 11, lineHeight: 14, color: colors.onDarkMuted },
  tgWas: { fontSize: 10.5, lineHeight: 14, color: colors.onDarkMuted },
  statusBox: { backgroundColor: colors.brandDarkRaised, borderWidth: 1, borderColor: colors.brandBorder, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  statusHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusTitle: { color: '#fff', fontSize: 13, fontWeight: '700' },
  statusSource: { color: colors.onDarkMuted, fontSize: 11 },
  statusFollow: { color: colors.accent, fontSize: 11.5, fontWeight: '600' },
  statusOptions: { gap: 7 },
  statusOption: { borderRadius: 14, borderWidth: 1, borderColor: colors.brandBorder, paddingHorizontal: 10, height: 32, alignItems: 'center', justifyContent: 'center' },
  statusOptionOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  statusOptionText: { color: colors.onDarkMuted, fontSize: 12, fontWeight: '700' },
  statusOptionTextOn: { color: colors.brandDark },
  bd: { gap: 14, paddingHorizontal: 16, paddingBottom: 32, marginTop: -52 },
  attScroll: { marginHorizontal: -16, flexGrow: 0 },
  att: { gap: 10, paddingHorizontal: 16, paddingBottom: 6 },
  ac: { width: 252, minHeight: 118, backgroundColor: colors.card, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, gap: 5, borderLeftWidth: 4, ...floatShadow },
  ak: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  akText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.66 },
  acTitle: { fontSize: 14.5, lineHeight: 19, fontWeight: '700', color: colors.text },
  acText: { fontSize: 12.5, lineHeight: 17.5, color: colors.muted },
  acBtn: { alignSelf: 'flex-start', paddingVertical: 4 },
  acBtnText: { fontSize: 13, fontWeight: '700', color: colors.danger },
  tip: { backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  tipText: { flex: 1, fontSize: 13, lineHeight: 19, color: '#78350f' },
  tipTitle: { fontSize: 14, fontWeight: '700', color: '#78350f' },
  tipBtn: { backgroundColor: '#78350f', borderRadius: 10, paddingVertical: 7, paddingHorizontal: 10 },
  tipBtnText: { color: '#fff', fontWeight: '600', fontSize: 12.5 },
  qt: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  qtile: { width: '31.9%', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 10, gap: 2 },
  qtV: { fontFamily: font.display, fontSize: 24, lineHeight: 28, fontWeight: '700', color: colors.text },
  qtL: { fontSize: 12, lineHeight: 15.6, color: colors.muted },
  qtE: { fontSize: 11, fontWeight: '700' },
  atn: { backgroundColor: colors.card, borderRadius: 20, paddingTop: 12, paddingHorizontal: 10, paddingBottom: 6, boxShadow: '0 10px 28px rgba(15, 23, 42, 0.12)' },
  atl: { fontFamily: font.display, fontSize: 16, fontWeight: '700', color: colors.text },
  arWrap: { marginHorizontal: -4 },
  nothing: { fontSize: 13, lineHeight: 19, color: colors.muted, padding: 8, paddingBottom: 10, borderTopWidth: 1, borderTopColor: colors.divider },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: 12, paddingBottom: 6, borderTopWidth: 1, borderTopColor: colors.divider },
  moreText: { color: colors.brand, fontWeight: '600', fontSize: 13.5 },
  dayCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 10 },
  tli: { flexDirection: 'row', gap: 12, alignItems: 'stretch', borderRadius: 12, paddingHorizontal: 6 },
  tlt: { width: 56, fontSize: 12, color: colors.muted, paddingTop: 11, textAlign: 'right' },
  tlb: { width: 14, alignItems: 'center' },
  tlLine: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: colors.border },
  tlDot: { marginTop: 14, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: '#fff', backgroundColor: palette.ink300 },
  tlDotNow: { backgroundColor: colors.brandBright, boxShadow: '0 0 0 4px #ccfbf1' },
  tlc: { flex: 1, paddingTop: 9, paddingBottom: 11 },
  tlcB: { fontSize: 14, fontWeight: '700', color: colors.text },
  tlcS: { fontSize: 12.5, color: colors.muted },
  asof: { fontSize: 12, color: colors.muted, textAlign: 'center' },
});
