import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { analyse, friendlyError } from '../../lib/claude';
import { prepare } from '../../lib/image';
import { analyseHosted, HostedError, hostedAvailable } from '../../lib/hosted';
import { sampleResults, samples } from '../../lib/demo';
import { useAccount } from '../../lib/account';
import { useGlimpse } from '../../lib/store';
import { brand, colors, modes } from '../../lib/theme';
import type { Mode, Scan } from '../../lib/types';

const HINTS: Record<Mode, string> = {
  receipt: 'Fit the whole receipt inside the frame',
  menu: 'Hold steady over one page of the menu',
  plant: 'Get the leaves and the pot in view',
};

export default function ScanScreen() {
  const { mode: raw } = useLocalSearchParams<{ mode: string }>();
  const mode = (['receipt', 'menu', 'plant'].includes(raw) ? raw : 'receipt') as Mode;
  const meta = modes[mode];
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { apiKey, addScan } = useGlimpse();
  const { session } = useAccount();
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [torch, setTorch] = useState(false);
  const [ready, setReady] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [fallback, setFallback] = useState(false);
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!photo || error) return;
    const loop = Animated.loop(
      Animated.timing(sweep, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [photo, error]);

  const run = async (uri: string, width?: number) => {
    setPhoto(uri);
    setError('');
    setFallback(false);
    if (!apiKey && !hostedAvailable) {
      setError(
        'Add your Claude API key in Settings to analyse your own photos. You can also try the samples on the home screen.',
      );
      return;
    }
    try {
      // Without a key (web only), a smaller photo goes to Glimpse's own endpoint for a real scan.
      const img = apiKey ? await prepare(uri, width) : await prepare(uri, width, 1024, 0.7);
      const result = apiKey
        ? await analyse(apiKey, mode, img.base64, img.mediaType)
        : (await analyseHosted(mode, img.base64, img.mediaType, session?.token)).result;
      const id = 's' + Date.now().toString(36);
      addScan(
        { id, mode, imageUri: img.thumb, createdAt: Date.now(), result, followUps: [] },
        { base64: img.base64, mediaType: img.mediaType },
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.replace(`/result/${id}`);
    } catch (e) {
      if (e instanceof HostedError) {
        setError(e.message);
        setFallback(e.kind !== 'failed' || e.message.includes('sample'));
      } else setError(friendlyError(e));
    }
  };

  const openSample = () => {
    const sample = samples.find((x) => x.mode === mode) ?? samples[0];
    const scan: Scan = {
      id: `${sample.id}-${Date.now().toString(36)}`,
      mode: sample.mode,
      imageUri: '',
      sample: sample.id,
      createdAt: Date.now(),
      result: sampleResults[sample.id],
      followUps: [],
    };
    addScan(scan);
    router.replace(`/result/${scan.id}`);
  };

  const shoot = async () => {
    if (!cam.current || !ready) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.8, skipProcessing: Platform.OS === 'android' });
      if (pic?.uri) run(pic.uri, pic.width);
    } catch {
      setError('Could not take the photo. Try again or pick one from your library.');
    }
  };

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (!res.canceled && res.assets?.[0]) run(res.assets[0].uri, res.assets[0].width);
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const camAllowed = perm?.granted;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {photo ? (
        <Image
          source={{ uri: photo }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          alt="Your photo"
          accessibilityLabel="Your photo"
        />
      ) : camAllowed ? (
        <CameraView
          ref={cam}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          onCameraReady={() => setReady(true)}
          onMountError={() => setError('The camera is not available here. Pick a photo instead.')}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <Ionicons name="camera-outline" size={56} color={colors.textDim} />
          <Text style={styles.permTitle}>Camera access</Text>
          <Text style={styles.permText}>
            Glimpse needs the camera to scan your {meta.title.toLowerCase()}. Photos are only sent to Claude when you
            take one.
          </Text>
          {perm?.canAskAgain !== false && (
            <Pressable onPress={requestPerm} style={styles.permBtn}>
              <Text style={styles.permBtnText}>Allow camera</Text>
            </Pressable>
          )}
          <Pressable onPress={pick} style={[styles.permBtn, { backgroundColor: colors.surface2 }]}>
            <Text style={[styles.permBtnText, { color: colors.text }]}>Choose a photo instead</Text>
          </Pressable>
        </View>
      )}

      {/* frame guide */}
      {!photo && camAllowed && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
          <View
            style={[
              styles.frame,
              mode === 'receipt'
                ? { width: '62%', aspectRatio: 0.55 }
                : mode === 'menu'
                  ? { width: '78%', aspectRatio: 0.75 }
                  : { width: '78%', aspectRatio: 1 },
            ]}
          >
            {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
              <View key={c} style={[styles.corner, styles[c], { borderColor: meta.colors[0] }]} />
            ))}
          </View>
          <Text style={styles.hint}>{HINTS[mode]}</Text>
        </View>
      )}

      {/* analysing overlay */}
      {photo && !error && (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
          <Animated.View
            style={[
              styles.sweep,
              { transform: [{ translateY: sweep.interpolate({ inputRange: [0, 1], outputRange: [-220, 220] }) }] },
            ]}
          >
            <LinearGradient
              colors={['transparent', meta.colors[0], 'transparent']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={{ flex: 1 }}
            />
          </Animated.View>
          <View style={styles.thinking}>
            <ActivityIndicator accessibilityLabel="Loading" color={colors.text} />
            <Text style={styles.thinkingText}>Claude is reading your {meta.title.toLowerCase()}…</Text>
          </View>
        </View>
      )}

      <View style={[styles.top, { top: insets.top + 8 }]}>
        <Pressable onPress={close} style={styles.round} accessibilityLabel="Close">
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>
        <View style={styles.pill}>
          <Ionicons name={meta.icon} size={14} color="#fff" />
          <Text style={styles.pillText}>{meta.title}</Text>
        </View>
        {!photo && camAllowed && Platform.OS !== 'web' ? (
          <Pressable
            onPress={() => setTorch((t) => !t)}
            style={styles.round}
            accessibilityLabel={torch ? 'Torch off' : 'Torch on'}
          >
            <Ionicons name={torch ? 'flash' : 'flash-off'} size={22} color="#fff" />
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      {error ? (
        <View style={[styles.errorCard, { bottom: insets.bottom + 24 }]}>
          <Text style={styles.errorText}>{error}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Pressable
              onPress={() => {
                setPhoto(null);
                setError('');
              }}
              style={[styles.smallBtn, { flex: 1 }]}
            >
              <Text style={styles.smallBtnText}>Try again</Text>
            </Pressable>
            {fallback ? (
              <Pressable
                onPress={openSample}
                accessibilityRole="button"
                style={[styles.smallBtn, { flex: 1, backgroundColor: colors.accent }]}
              >
                <Text style={[styles.smallBtnText, { color: '#0B0B10' }]}>See a sample</Text>
              </Pressable>
            ) : !apiKey && !hostedAvailable ? (
              <Pressable
                onPress={() => router.replace('/settings')}
                accessibilityRole="button"
                style={[styles.smallBtn, { flex: 1, backgroundColor: colors.accent }]}
              >
                <Text style={[styles.smallBtnText, { color: '#0B0B10' }]}>Add API key</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : !photo && camAllowed ? (
        <View style={[styles.controls, { bottom: insets.bottom + 28 }]}>
          <Pressable onPress={pick} style={styles.round} accessibilityLabel="Choose from library">
            <Ionicons name="images" size={22} color="#fff" />
          </Pressable>
          <Pressable onPress={shoot} accessibilityLabel="Take photo" style={styles.shutterRing}>
            <LinearGradient colors={brand} style={styles.shutter} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
          </Pressable>
          <View style={{ width: 44 }} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  permTitle: { color: colors.text, fontSize: 22, fontWeight: '800', marginTop: 14 },
  permText: { color: colors.textDim, textAlign: 'center', marginTop: 8, lineHeight: 20, maxWidth: 340 },
  permBtn: {
    backgroundColor: colors.accent,
    borderRadius: 19,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginTop: 14,
    minWidth: 240,
    alignItems: 'center',
  },
  permBtnText: { color: '#0B0B10', fontWeight: '800', fontSize: 16 },
  frame: { maxHeight: '62%' },
  corner: { position: 'absolute', width: 36, height: 36, borderWidth: 4 },
  tl: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 22 },
  tr: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 22 },
  bl: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 22 },
  br: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 22 },
  hint: {
    color: '#fff',
    marginTop: 18,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    overflow: 'hidden',
  },
  top: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 22,
  },
  pillText: { color: '#fff', fontWeight: '700' },
  controls: {
    position: 'absolute',
    left: 40,
    right: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shutterRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutter: { width: 66, height: 66, borderRadius: 33 },
  sweep: { position: 'absolute', left: 0, right: 0, height: 120, opacity: 0.55 },
  thinking: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(20,20,29,0.92)',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
  },
  thinkingText: { color: colors.text, fontWeight: '700' },
  errorCard: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: colors.surface,
    borderRadius: 26,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 520,
    alignSelf: 'center',
  },
  errorText: { color: colors.text, lineHeight: 21 },
  smallBtn: {
    backgroundColor: colors.surface2,
    borderRadius: 17,
    paddingVertical: 12,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  smallBtnText: { color: colors.text, fontWeight: '800' },
});
