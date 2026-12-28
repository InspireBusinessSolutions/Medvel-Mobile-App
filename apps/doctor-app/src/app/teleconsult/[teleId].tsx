import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import type { Teleconsult } from '@/backend/types';
import { PatientPhoto } from '@/components/CheckIns';
import { Button, Hint, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useAction } from '@/components/useAction';
import { CardSec, PCard, Pc2, WorkScreen } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { ageSex } from '@/lib/clinical';
import { SINCE, TELE_LEVEL, telePayment, teleState } from '@/lib/tele';
import { useNow } from '@/lib/useNow';
import { clockOf } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** DA-OPD-04: one teleconsultation: the patient's answers, video or chat, the record and the prescription, and the end. */
export default function TeleconsultScreen() {
  const { teleId } = useLocalSearchParams<{ teleId: string }>();
  const { backend } = useSession();
  const load = useCachedLoad<Teleconsult>(`teleconsults:${teleId}`, () => backend.getTeleconsult(teleId), { everyMs: 4000 });
  const { busy, error, run } = useAction();
  const now = useNow();
  const [text, setText] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  const after = () => { invalidate('teleconsults'); invalidate('opd'); void load.reload(); };
  const video = () => run('video', async () => { await WebBrowser.openBrowserAsync(await backend.getTeleVideoLink(teleId)); }).then(after);
  const start = async (t: Teleconsult, withoutPayment?: boolean) => {
    if (await run(withoutPayment ? 'unpaid' : 'start', () => backend.startTeleconsult(teleId, withoutPayment)) && t.kind === 'VIDEO') await video();
    after();
  };
  const end = async (leaveUnsigned?: boolean) => {
    let sent = '';
    if (!(await run('end', async () => { sent = (await backend.endTeleconsult(teleId, leaveUnsigned)).prescriptionSent; }))) return;
    setLeaving(false);
    setDone(sent === 'sent' ? 'Finished. The prescription is on its way to the patient.' : sent === 'none' ? 'Finished. No prescription was sent.' : `Finished, but the prescription was not sent: ${sent}`);
    after();
  };

  return (
    <WorkScreen title={load.data?.patient ?? 'Teleconsult'} subtitle={load.data ? [ageSex(load.data.age, load.data.gender), load.data.mrn, `${load.data.kind === 'VIDEO' ? 'Video' : 'Chat'} at ${clockOf(load.data.at)}`].filter(Boolean).join(' · ') : null} load={load} label="the teleconsultation">
      {(t) => {
        const pay = telePayment(t);
        const open = t.state === 'booked' || t.state === 'ready';
        const live = t.state === 'with_doctor';
        const here = live && t.here;
        return (
          <>
            {done ? <Notice tone="g">{done}</Notice> : null}
            {error ? <Notice tone="r">{error}</Notice> : null}
            <PCard style={{ gap: 6 }}>
              <CardSec right={live ? (here ? 'Patient is online' : 'Patient is not online') : teleState(t, now)}>BEFORE THE CONSULTATION</CardSec>
              {t.triage ? (
                <>
                  <View style={s.wrap}>
                    <Pc2 tone={TELE_LEVEL[t.triage.level].tone}>{TELE_LEVEL[t.triage.level].text}</Pc2>
                    {pay ? <Pc2 tone={pay.tone}>{pay.text}</Pc2> : null}
                  </View>
                  <Text style={s.problem}>{t.triage.problem || 'The patient wrote nothing about the problem.'}</Text>
                  {[...t.triage.reasons, t.triage.since ? SINCE[t.triage.since] : null].filter(Boolean).map((r) => <Text key={r} style={s.line}>{`• ${r}`}</Text>)}
                  <Text style={s.line}>• Agreed to an online consultation</Text>
                </>
              ) : (
                <Text style={s.line}>The patient has not opened the link yet. They must answer the questions and agree before you can start.</Text>
              )}
            </PCard>

            {open && t.triage ? (
              <>
                <Button label={t.kind === 'VIDEO' ? 'Start video call' : 'Start chat'} busy={busy === 'start'} disabled={!!busy} onPress={() => void start(t)} />
                {t.payment === 'WAITING' ? <Button kind="secondary" label="Start without payment" busy={busy === 'unpaid'} disabled={!!busy} onPress={() => void start(t, true)} /> : null}
              </>
            ) : null}
            {open && t.phone ? <Button kind="secondary" label="Call the patient's phone" onPress={() => void Linking.openURL(`tel:${t.phone}`)} /> : null}
            {open && Date.parse(t.at) < now ? <Button kind="secondary" label="Patient did not join" busy={busy === 'noshow'} disabled={!!busy} onPress={() => void run('noshow', () => backend.teleNoShow(teleId)).then(after)} /> : null}

            {live && t.kind === 'VIDEO' ? <Button label="Open the video call" busy={busy === 'video'} disabled={!!busy} onPress={() => void video()} /> : null}
            {t.visitId ? (
              <View style={s.row}>
                <View style={s.half}><Button kind="secondary" label="Patient record" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: t.visitId!, tab: 'summary' } })} /></View>
                <View style={s.half}><Button kind="secondary" label={t.prescription ? 'Prescription' : 'Prescribe'} onPress={() => router.push({ pathname: '/prescribe/[visitId]', params: { visitId: t.visitId! } })} /></View>
              </View>
            ) : null}

            {t.messages.length || live ? (
              <PCard style={{ gap: 8 }}>
                <CardSec>CHAT</CardSec>
                {t.messages.length ? t.messages.map((m) => (
                  <View key={m.id} style={[s.bubble, m.from === 'DOCTOR' ? s.mine : null]}>
                    {m.documentId ? <PatientPhoto documentId={m.documentId} label="Photo sent by the patient" /> : <Text style={s.text}>{m.text}</Text>}
                    <Text style={s.time}>{`${m.from === 'DOCTOR' ? 'You' : 'Patient'}, ${clockOf(m.at)}`}</Text>
                  </View>
                )) : <Text style={s.line}>No messages yet.</Text>}
                {live ? (
                  <>
                    <TextArea label="Message to the patient" value={text} onChange={setText} minHeight={56} maxLength={2000} />
                    <Button size="small" label="Send" busy={busy === 'send'} disabled={!!busy || !text.trim()} onPress={() => void run('send', () => backend.sendTeleMessage(teleId, text.trim())).then((ok) => { if (ok) setText(''); void load.reload(); })} />
                  </>
                ) : null}
              </PCard>
            ) : null}

            {live ? (
              leaving && t.prescription === 'draft' ? (
                <Notice tone="a" title="The prescription is not signed">
                  The patient cannot get it until you sign.
                </Notice>
              ) : null
            ) : null}
            {live && leaving && t.prescription === 'draft' ? (
              <>
                <Button label="Go to the prescription" onPress={() => { setLeaving(false); router.push({ pathname: '/prescribe/[visitId]', params: { visitId: t.visitId! } }); }} />
                <Button kind="secondary" label="End without sending it" busy={busy === 'end'} disabled={!!busy} onPress={() => void end(true)} />
              </>
            ) : live ? (
              <Button kind="secondary" label={t.prescription === 'signed' ? 'End and send the prescription' : 'End the consultation'} busy={busy === 'end'} disabled={!!busy} onPress={() => (t.prescription === 'draft' ? setLeaving(true) : void end())} />
            ) : null}
            <Hint>{t.kind === 'VIDEO' ? 'The video opens in the browser with the patient’s history under it. It goes directly between the two devices and is not recorded.' : 'The patient writes from a web page; nothing has to be installed.'} Narcotic and controlled medicines cannot be prescribed in a teleconsultation.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  problem: { fontSize: 15, color: colors.text },
  line: { fontSize: 13.5, color: colors.muted },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  bubble: { alignSelf: 'flex-start', maxWidth: '85%', borderRadius: 14, padding: 10, gap: 3, backgroundColor: colors.bg },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.brandSoft },
  text: { fontSize: 15, color: colors.text },
  time: { fontSize: 11.5, color: colors.muted },
});
