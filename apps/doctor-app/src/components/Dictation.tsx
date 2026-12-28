import { AudioQuality, IOSOutputFormat, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { deleteTemporary, sendFile } from '@/data/upload';
import { colors } from '@/theme';

import { Button, LightChip, Notice } from './ui';
import { Text } from './ui/Text';

/** Speech, not music: small files that still transcribe well. */
const VOICE: RecordingOptions = {
  extension: '.m4a', sampleRate: 16_000, numberOfChannels: 1, bitRate: 48_000,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.HIGH, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
  web: { mimeType: 'audio/webm', bitsPerSecond: 48_000 },
};
/** Long speech goes to the server in pieces, so nothing long is lost and nothing stays on the phone. */
const PIECE_SECONDS = 45;
const LONGEST_SECONDS = 30 * 60;
const LANGUAGES = [['hi', 'Hindi / Hinglish'], ['en', 'English'], ['te', 'Telugu'], ['ta', 'Tamil'], ['kn', 'Kannada']] as const;
let lastLanguage: string = 'hi';
const AWAKE = 'dictation';

/**
 * DA-AI-02, 05: records speech and gives back the words. Each recording is
 * deleted from the phone as soon as it was sent, and is not kept on the server.
 */
export function Dictation({ visitId, feature, label, onText, onBusy, disabled }: { visitId: string; feature: 'voiceNotes' | 'scribe'; label: string; onText: (text: string) => void; onBusy?: (busy: boolean) => void; disabled?: boolean }) {
  const recorder = useAudioRecorder(VOICE);
  const [language, setLanguage] = useState(lastLanguage);
  const [state, setState] = useState<'idle' | 'on' | 'reading'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const run = useRef({ live: false, started: 0, begun: 0, turning: false, words: [] as string[], queue: Promise.resolve(), lost: 0, gone: false });

  const send = (uri: string, length: number) => {
    const r = run.current;
    r.queue = r.queue.then(async () => {
      try {
        const got = await sendFile<{ text: string }>(`/doctor/patients/${encodeURIComponent(visitId)}/ai/transcribe`, 'audio', { uri, name: 'speech.webm' }, { feature, language, seconds: String(Math.max(1, Math.round(length))) });
        if (got.text) r.words.push(got.text);
      } catch (e) {
        r.lost += 1;
        if (!r.gone) setError(e instanceof Error ? e.message : 'A part was not understood.');
      } finally {
        deleteTemporary(uri);
      }
    });
  };
  const begin = async () => {
    await recorder.prepareToRecordAsync();
    recorder.record();
    run.current.started = Date.now();
  };
  const cut = async () => {
    const length = (Date.now() - run.current.started) / 1000;
    await recorder.stop();
    if (recorder.uri && length >= 1) send(recorder.uri, length);
  };

  const start = async () => {
    setError(null);
    try {
      if (!(await requestRecordingPermissionsAsync()).granted) throw new Error('MedVel Doctor may not use the microphone. Allow it in the phone’s settings.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      Object.assign(run.current, { live: true, begun: Date.now(), turning: false, words: [], lost: 0, queue: Promise.resolve() });
      await begin();
      void activateKeepAwakeAsync(AWAKE).catch(() => undefined);
      setSeconds(0);
      setState('on');
      onBusy?.(true);
    } catch (e) {
      run.current.live = false;
      setError(e instanceof Error ? e.message : 'The microphone could not be used.');
    }
  };
  const stop = async () => {
    const r = run.current;
    if (!r.live) return;
    r.live = false;
    setState('reading');
    void deactivateKeepAwake(AWAKE).catch(() => undefined);
    try {
      // A piece being changed over finishes first.
      while (r.turning) await new Promise((ok) => setTimeout(ok, 50));
      await cut();
      await setAudioModeAsync({ allowsRecording: false });
    } catch {
      setError('The recording stopped early.');
    }
    await r.queue;
    if (r.gone) return;
    setState('idle');
    onBusy?.(false);
    if (r.words.length) onText(r.words.join(' '));
    else if (!r.lost) setError('Nothing was heard. Try again, closer to the phone.');
    if (r.words.length && r.lost) setError(`${r.lost} part${r.lost === 1 ? '' : 's'} of the recording could not be read. Check that nothing is missing.`);
  };

  const latest = useRef({ stop, cut, begin });
  useEffect(() => { latest.current = { stop, cut, begin }; });
  useEffect(() => {
    if (state !== 'on') return;
    const timer = setInterval(() => {
      const r = run.current;
      setSeconds(Math.round((Date.now() - r.begun) / 1000));
      if (!r.live || r.turning) return;
      if (Date.now() - r.begun > LONGEST_SECONDS * 1000) void latest.current.stop();
      else if (Date.now() - r.started > PIECE_SECONDS * 1000) {
        r.turning = true;
        void (async () => {
          try { await latest.current.cut(); await latest.current.begin(); } catch { setError('The recording stopped early.'); } finally { r.turning = false; }
        })();
      }
    }, 500);
    // The microphone never runs while the app is in the background.
    const away = AppState.addEventListener('change', (next) => { if (next === 'background') void latest.current.stop(); });
    return () => { clearInterval(timer); away.remove(); };
  }, [state]);
  useEffect(() => {
    const r = run.current;
    r.gone = false;
    return () => {
      r.gone = true;
      if (!r.live) return;
      r.live = false;
      void deactivateKeepAwake(AWAKE).catch(() => undefined);
      // Left the screen while speaking: the recording is thrown away.
      void (async () => { try { await recorder.stop(); if (recorder.uri) deleteTemporary(recorder.uri); } catch { /* already released */ } })();
    };
  }, [recorder]);

  return (
    <View style={s.box}>
      {state === 'idle' ? (
        <>
          <View style={s.wrap}>{LANGUAGES.map(([k, name]) => <LightChip key={k} label={name} on={language === k} onPress={() => { setLanguage(k); lastLanguage = k; }} />)}</View>
          <Button size="small" kind="secondary" icon="mic" label={label} disabled={disabled} onPress={() => void start()} />
        </>
      ) : state === 'on' ? (
        <>
          <Text style={s.live} accessibilityLiveRegion="polite">{`● Listening  ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}</Text>
          <Button size="small" kind="danger" label="Stop" onPress={() => void stop()} />
        </>
      ) : <Text style={s.text}>Turning speech into words…</Text>}
      {error ? <Notice tone="a">{error}</Notice> : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  live: { fontSize: 15, fontWeight: '700', color: colors.danger },
  text: { fontSize: 13.5, color: colors.muted },
});
