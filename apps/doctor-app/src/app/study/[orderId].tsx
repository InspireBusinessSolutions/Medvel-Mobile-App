import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { StudyFrame, StudyViewer } from '@/backend/types';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Chip, ChipRow, LoadError, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { signedImage } from '@/data/openDocument';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** Usual CT windows (centre, width) in Hounsfield units. */
const CT_WINDOWS = [
  { label: 'Soft tissue', center: 40, width: 400 },
  { label: 'Lung', center: -600, width: 1500 },
  { label: 'Bone', center: 400, width: 1800 },
  { label: 'Brain', center: 40, width: 80 },
];

/**
 * DA-PT-13: DICOM viewer. The server (or the hospital's PACS) draws each frame;
 * the phone zooms, moves between images and asks for another window.
 */
export default function StudyScreen() {
  const { orderId, visitId } = useLocalSearchParams<{ orderId: string; visitId: string }>();
  const { backend } = useSession();
  const load = useCachedLoad<StudyViewer>(`p:${visitId}:study:${orderId}`, () => backend.getStudyViewer(visitId, orderId));
  const [seriesId, setSeriesId] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [window, setWindow] = useState<{ center: number; width: number } | undefined>();
  const [trackWidth, setTrackWidth] = useState(1);

  const study = load.data;
  const series = study?.series.find((x) => x.id === seriesId) ?? study?.series[0];
  // Every frame of every image in the series, in order.
  const slides = series?.instances.flatMap((image) => Array.from({ length: image.frames }, (_, frame) => ({ image, frame }))) ?? [];
  const at = Math.min(index, Math.max(0, slides.length - 1));
  const slide = slides[at];
  const path = (i: number): string | null => {
    const x = slides[i];
    if (!x || !series || x.image.problem) return null;
    const f: StudyFrame = { source: series.source, instance: x.image.id, frame: x.frame, window: x.image.canWindow ? window : undefined };
    return backend.studyFramePath(visitId, orderId, f);
  };
  const go = (i: number) => setIndex(Math.max(0, Math.min(slides.length - 1, i)));
  const onTrack = (e: GestureResponderEvent) => go(Math.round((e.nativeEvent.locationX / trackWidth) * (slides.length - 1)));

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <ScreenHeader title={study?.title ?? 'Radiology images'} subtitle={study ? `${study.studyNumber} · ${when(study.orderedAt)}` : undefined} />
      {load.error && !study ? <View style={{ padding: 16 }}><LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /></View> : null}
      {load.loading && !study ? <ActivityIndicator color="#fff" style={{ marginTop: 60 }} /> : null}
      {study ? (
        <View style={s.fill}>
          <View style={s.top}>
            {study.otherPatientIds.length ? <Notice tone="r" icon="warn" title="Check the patient">{`These images carry another patient ID: ${study.otherPatientIds.join(', ')}. Confirm with radiology before using them.`}</Notice> : null}
            {study.pacs === 'unavailable' ? <Notice tone="a">The hospital’s PACS did not answer. Only images uploaded in MedVel are shown.</Notice> : null}
            {study.series.length > 1 ? <ChipRow>{study.series.map((x) => <Chip key={x.id} label={`${x.description} (${x.instances.length})`} on={x.id === series?.id} onPress={() => { setSeriesId(x.id); setIndex(0); setWindow(undefined); }} />)}</ChipRow> : null}
          </View>
          {slide ? (
            <>
              <Frame path={path(at)} next={path(at + 1)} problem={slide.image.problem} label={`Image ${at + 1} of ${slides.length}`} resetKey={series!.id} />
              <View style={s.bottom}>
                {slide.image.canWindow && series?.modality === 'CT' ? (
                  <ChipRow>
                    <Chip label="As stored" on={!window} onPress={() => setWindow(undefined)} />
                    {CT_WINDOWS.map((w) => <Chip key={w.label} label={w.label} on={window?.center === w.center && window.width === w.width} onPress={() => setWindow({ center: w.center, width: w.width })} />)}
                  </ChipRow>
                ) : null}
                {slides.length > 1 ? (
                  <View style={s.steps}>
                    <Pressable onPress={() => go(at - 1)} disabled={at === 0} accessibilityRole="button" accessibilityLabel="Previous image" style={s.step}><Text style={s.stepText}>‹</Text></Pressable>
                    <View style={s.track} onLayout={(e) => setTrackWidth(Math.max(1, e.nativeEvent.layout.width))} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={onTrack} onResponderMove={onTrack} accessibilityRole="adjustable" accessibilityLabel={`Image ${at + 1} of ${slides.length}`}>
                      <View pointerEvents="none" style={s.rail} />
                      <View pointerEvents="none" style={[s.knob, { left: `${(at / (slides.length - 1)) * 100}%` }]} />
                    </View>
                    <Pressable onPress={() => go(at + 1)} disabled={at === slides.length - 1} accessibilityRole="button" accessibilityLabel="Next image" style={s.step}><Text style={s.stepText}>›</Text></Pressable>
                  </View>
                ) : null}
                <Text style={s.count}>{`${at + 1} / ${slides.length}${series?.source === 'pacs' ? ' · from PACS' : ''} · pinch to zoom, double-tap to reset`}</Text>
                <Text style={s.count}>For viewing on the phone, not for primary reporting.</Text>
              </View>
            </>
          ) : (
            <View style={{ padding: 16 }}>
              <Notice tone="b" icon="img" title="No images to show">{study.pacs === 'no_study' ? 'The PACS has no study with this number yet.' : study.pacs === 'not_linked' ? 'No images were uploaded, and this hospital’s PACS is not linked to MedVel.' : 'No images were uploaded for this study.'}</Notice>
            </View>
          )}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function Frame({ path, next, problem, label, resetKey }: { path: string | null; next: string | null; problem: string | null; label: string; resetKey: string }) {
  const [source, setSource] = useState<{ path: string; uri: string; headers?: Record<string, string> } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const scale = useSharedValue(1);
  const startScale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  useEffect(() => {
    let live = true;
    if (!path) return;
    signedImage(path).then((r) => { if (live) { setSource({ path, ...r }); setFailed(null); } }).catch(() => { if (live) setFailed(path); });
    // The next image is fetched ahead, so moving through a series is smooth.
    if (next) signedImage(next).then((r) => (r.headers ? Image.prefetch(r.uri, { cachePolicy: 'memory', headers: r.headers }) : null)).catch(() => undefined);
    return () => { live = false; };
  }, [path, next, tries]);
  useEffect(() => {
    scale.set(1);
    x.set(0);
    y.set(0);
  }, [resetKey, scale, x, y]);

  const pinch = Gesture.Pinch().onStart(() => { startScale.set(scale.get()); }).onUpdate((e) => { scale.set(Math.min(10, Math.max(1, startScale.get() * e.scale))); });
  const pan = Gesture.Pan().onStart(() => { startX.set(x.get()); startY.set(y.get()); }).onUpdate((e) => { if (scale.get() > 1) { x.set(startX.get() + e.translationX); y.set(startY.get() + e.translationY); } });
  const reset = Gesture.Tap().numberOfTaps(2).onEnd(() => { scale.set(1); x.set(0); y.set(0); });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));

  if (problem) return <View style={s.stage}><Text style={s.problem}>{problem}</Text></View>;
  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, reset)}>
      <View style={s.stage} collapsable={false}>
        <Animated.View style={[s.fill, { width: '100%' }, moved]}>
          {source ? <Image source={{ uri: source.uri, headers: source.headers }} cachePolicy="memory" contentFit="contain" style={s.fill} accessibilityLabel={label} onError={() => setFailed(source.path)} /> : null}
        </Animated.View>
        {/* A picture that failed must never leave the previous one looking like this one. */}
        {failed && failed === path ? (
          <View style={s.failed}>
            <Text style={s.problem}>This image could not be loaded.</Text>
            <Text style={s.retry} accessibilityRole="button" onPress={() => { setFailed(null); setSource(null); setTries(tries + 1); }}>Try again</Text>
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  fill: { flex: 1 },
  top: { padding: 14, gap: 10, backgroundColor: colors.brandDark },
  stage: { flex: 1, backgroundColor: '#000', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  failed: { ...StyleSheet.absoluteFill, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 10 },
  problem: { color: '#fff', fontSize: 14, textAlign: 'center', paddingHorizontal: 28 },
  retry: { color: colors.accent, fontSize: 15, fontWeight: '700', padding: 10 },
  bottom: { padding: 14, gap: 10, backgroundColor: colors.brandDark },
  steps: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  step: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandDarkRaised },
  stepText: { color: '#fff', fontSize: 26, lineHeight: 30 },
  track: { flex: 1, height: 44, justifyContent: 'center' },
  rail: { height: 4, borderRadius: 2, backgroundColor: colors.brandBorder },
  knob: { position: 'absolute', width: 18, height: 18, marginLeft: -9, borderRadius: 9, backgroundColor: colors.accent },
  count: { color: colors.onDarkMuted, fontSize: 12.5, textAlign: 'center' },
});
