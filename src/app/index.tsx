import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sampleResults, samples } from '../lib/demo';
import { HOSTED_PER_DAY, hostedAvailable } from '../lib/hosted';
import { listLabel } from '../lib/format';
import { useAccount } from '../lib/account';
import { useGlimpse } from '../lib/store';
import { brand, colors, modes } from '../lib/theme';
import type { Mode, Scan } from '../lib/types';
import { scanTitle } from '../lib/titles';
import { FadeIn } from '../components/Motion';
import { Image as RNImage } from 'react-native';

export default function Home() {
  const router = useRouter();
  const { apiKey, scans, addScan } = useGlimpse();
  const { session } = useAccount();

  const openSample = (id: string) => {
    const sample = samples.find((x) => x.id === id)!;
    const scan: Scan = {
      id: `${id}-${Date.now().toString(36)}`,
      mode: sample.mode,
      imageUri: '',
      sample: id,
      createdAt: Date.now(),
      result: sampleResults[id],
      followUps: [],
    };
    addScan(scan);
    router.push(`/result/${scan.id}`);
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.wrap}>
        <View style={styles.top}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <RNImage source={require('../../assets/logo.png')} style={styles.logo} accessibilityLabel="Glimpse logo" />
            <Text style={styles.brand}>Glimpse</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              onPress={() => router.push('/account')}
              style={styles.iconBtn}
              accessibilityRole="button"
              accessibilityLabel={session ? 'Your account' : 'Sign in'}
            >
              <Ionicons name={session ? 'person-circle-outline' : 'log-in-outline'} size={21} color={colors.text} />
            </Pressable>
            <Pressable onPress={() => router.push('/settings')} style={styles.iconBtn} accessibilityLabel="Settings">
              <Ionicons name="settings-outline" size={20} color={colors.text} />
            </Pressable>
          </View>
        </View>
        <Text style={styles.h1}>Point your camera.{'\n'}Claude explains it.</Text>

        {!apiKey && (
          <Pressable onPress={() => router.push('/settings')} style={styles.keyBanner}>
            <Ionicons name="key-outline" size={20} color={colors.accent2} />
            <Text style={styles.keyText}>
              {hostedAvailable
                ? `Scan your own photos here: ${HOSTED_PER_DAY} free scans a day, no key needed. Add your Claude API key for unlimited scans.`
                : 'Add your Claude API key to scan your own photos. The samples below work without one.'}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        )}

        {(Object.keys(modes) as Mode[]).map((m, i) => {
          const meta = modes[m];
          return (
            <FadeIn key={m} index={i + 1}>
              <Pressable
                onPress={() => router.push(`/scan/${m}`)}
                style={({ pressed }) => [styles.mode, pressed && { transform: [{ scale: 0.985 }] }]}
              >
                <LinearGradient
                  colors={meta.colors}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.modeIcon}
                >
                  <Ionicons name={meta.icon} size={28} color="#0B0B10" />
                </LinearGradient>
                <View style={{ flex: 1, marginLeft: 14 }}>
                  <Text style={styles.modeTitle}>{meta.verb}</Text>
                  <Text style={styles.modeBlurb}>{meta.blurb}</Text>
                </View>
                <Ionicons name="camera" size={22} color={colors.textDim} />
              </Pressable>
            </FadeIn>
          );
        })}

        <Text style={styles.section}>Try a sample</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {samples.map((s, i) => (
            <FadeIn key={s.id} index={i + 4} distance={0}>
              <Pressable onPress={() => openSample(s.id)} style={styles.sample}>
                <Image
                  source={s.image}
                  style={styles.sampleImg}
                  contentFit="cover"
                  alt={`Sample photo: ${s.title}`}
                  accessibilityLabel={`Sample photo: ${s.title}`}
                />
                <LinearGradient colors={['transparent', 'rgba(0,0,0,0.85)']} style={styles.sampleShade} />
                <View style={styles.sampleLabel}>
                  <Ionicons name={modes[s.mode].icon} size={14} color="#fff" />
                  <Text style={styles.sampleText}>{s.title}</Text>
                </View>
              </Pressable>
            </FadeIn>
          ))}
        </ScrollView>

        {scans.length > 0 && (
          <View style={styles.sectionRow}>
            <Text style={[styles.section, { marginBottom: 0 }]}>Recent</Text>
            <Pressable
              onPress={() => router.push('/history')}
              style={styles.seeAll}
              accessibilityRole="button"
              accessibilityLabel="Search all your scans"
            >
              <Ionicons name="search" size={14} color={colors.accent} />
              <Text style={styles.seeAllText}>{session ? 'All scans' : 'Search'}</Text>
            </Pressable>
          </View>
        )}
        {scans.map((s) => {
          const sample = s.sample ? samples.find((x) => x.id === s.sample) : undefined;
          return (
            <Pressable
              key={s.id}
              onPress={() => router.push(`/result/${s.id}`)}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface2 }]}
            >
              <Image
                source={sample ? sample.image : { uri: s.imageUri }}
                style={styles.thumb}
                contentFit="cover"
                alt=""
                accessibilityLabel={scanTitle(s)}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {scanTitle(s)}
                </Text>
                <Text style={styles.rowSub}>
                  {modes[s.mode].title}
                  {s.sample ? ' · sample' : ''} · {listLabel(s.createdAt)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          );
        })}
        <Text style={styles.foot}>
          Concept app · Designed and Developed by Tajé Pierre André Thomas · powered by Claude
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { width: 40, height: 40, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  brand: { color: colors.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  h1: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.8,
    marginTop: 22,
    marginBottom: 18,
    lineHeight: 38,
  },
  keyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,181,71,0.08)',
    borderColor: 'rgba(255,181,71,0.3)',
    borderWidth: 1,
    borderRadius: 22,
    padding: 14,
    marginBottom: 14,
  },
  keyText: { color: colors.textDim, flex: 1, fontSize: 13, lineHeight: 18 },
  mode: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 29,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeIcon: { width: 56, height: 56, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  modeTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  modeBlurb: { color: colors.textDim, fontSize: 13, marginTop: 3, lineHeight: 18 },
  section: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 22,
    marginBottom: 12,
  },
  sample: { width: 150, height: 190, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.surface },
  sampleImg: { width: '100%', height: '100%' },
  sampleShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 },
  sampleLabel: { position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  sampleText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: 19 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 8,
  },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 8 },
  seeAllText: { color: colors.accent, fontWeight: '800', fontSize: 13 },
  thumb: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.surface2 },
  rowTitle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  rowSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  foot: { color: colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 28 },
});
