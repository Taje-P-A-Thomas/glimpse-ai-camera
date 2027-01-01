import { Ionicons } from '@expo/vector-icons';
import { Asset } from 'expo-asset';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MenuView, PlantView, ReceiptView } from '../../components/Results';
import { askAbout, friendlyError } from '../../lib/claude';
import { samples } from '../../lib/demo';
import { prepare } from '../../lib/image';
import { useGlimpse } from '../../lib/store';
import { colors, modes } from '../../lib/theme';
import { scanTitle } from '../../lib/titles';
import type { MenuResult, PlantResult, ReceiptResult } from '../../lib/types';

const SUGGESTIONS = {
  receipt: ['Was the tip included in the total?', 'Which item cost the most?'],
  menu: ['What is the best vegetarian option?', 'Which dishes are mild for kids?'],
  plant: ['How often should I repot it?', 'Why might the leaves turn yellow?'],
};

export default function Result() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { findScan, apiKey, addFollowUp, removeScan, imageFor, rememberImage } = useGlimpse();
  const scan = findScan(id);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (!scan) {
    return (
      <View style={[styles.center, { flex: 1 }]}>
        <Text style={{ color: colors.textDim }}>This scan is no longer saved.</Text>
        <Pressable onPress={() => router.replace('/')}>
          <Text style={{ color: colors.accent, marginTop: 12 }}>Back home</Text>
        </Pressable>
      </View>
    );
  }
  const sample = scan.sample ? samples.find((s) => s.id === scan.sample) : undefined;
  const meta = modes[scan.mode];

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    if (!apiKey) {
      setErr('Add your Claude API key in Settings to ask follow-up questions.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      let img = imageFor(scan.id);
      if (!img) {
        // after a restart (or for a sample) rebuild the image bytes from what we have
        let uri = scan.imageUri;
        if (sample) {
          const a = Asset.fromModule(sample.image);
          await a.downloadAsync();
          uri = a.localUri || a.uri;
        }
        const p = await prepare(uri);
        img = { base64: p.base64, mediaType: p.mediaType };
        rememberImage(scan.id, img);
      }
      const answer = await askAbout(
        apiKey,
        scan.mode,
        img.base64,
        img.mediaType,
        JSON.stringify(scan.result),
        question.trim(),
      );
      addFollowUp(scan.id, question.trim(), answer);
      setQ('');
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const share = () =>
    Share.share({
      message: `${scanTitle(scan)}\n\nScanned with Glimpse (concept app · Designed and Developed by Tajé Pierre André Thomas)`,
    });

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Image
            source={sample ? sample.image : { uri: scan.imageUri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            blurRadius={24}
            alt="Blurred backdrop of the photo"
            accessibilityLabel="Blurred backdrop of the photo"
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(9,9,14,0.45)' }]} />
          <Image
            source={sample ? sample.image : { uri: scan.imageUri }}
            style={styles.heroImg}
            contentFit="contain"
            alt="The photo you scanned"
            accessibilityLabel="The photo you scanned"
          />
          <View style={[styles.top, { top: insets.top + 8 }]}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              style={styles.round}
              accessibilityLabel="Back"
            >
              <Ionicons name="chevron-back" size={24} color="#fff" />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => router.push(`/export/${scan.id}`)}
                style={styles.round}
                accessibilityRole="button"
                accessibilityLabel="Export as text"
              >
                <Ionicons name="document-text-outline" size={21} color="#fff" />
              </Pressable>
              <Pressable onPress={share} style={styles.round} accessibilityLabel="Share">
                <Ionicons name="share-outline" size={22} color="#fff" />
              </Pressable>
              <Pressable
                onPress={() => {
                  removeScan(scan.id);
                  router.replace('/');
                }}
                style={styles.round}
                accessibilityLabel="Delete scan"
              >
                <Ionicons name="trash-outline" size={21} color="#fff" />
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.badges}>
            <View style={[styles.badge, { backgroundColor: meta.colors[0] + '22' }]}>
              <Ionicons name={meta.icon} size={13} color={meta.colors[0]} />
              <Text style={[styles.badgeText, { color: meta.colors[0] }]}>{meta.title}</Text>
            </View>
            {scan.sample && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>Sample result</Text>
              </View>
            )}
          </View>

          {scan.mode === 'receipt' && <ReceiptView r={scan.result as ReceiptResult} />}
          {scan.mode === 'menu' && <MenuView r={scan.result as MenuResult} />}
          {scan.mode === 'plant' && <PlantView r={scan.result as PlantResult} />}

          <Text style={styles.section}>Ask about this photo</Text>
          {scan.followUps.map((f, i) => (
            <View key={i} style={{ marginBottom: 12 }}>
              <View style={styles.qBubble}>
                <Text style={styles.qText}>{f.q}</Text>
              </View>
              <View style={styles.aBubble}>
                <Text style={styles.aText}>{f.a}</Text>
              </View>
            </View>
          ))}
          {scan.followUps.length === 0 && (
            <View style={styles.suggest}>
              {SUGGESTIONS[scan.mode].map((s) => (
                <Pressable key={s} onPress={() => ask(s)} style={styles.suggestChip}>
                  <Text style={styles.suggestText}>{s}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {err ? <Text style={styles.err}>{err}</Text> : null}
          <View style={styles.askRow}>
            <TextInput
              accessibilityLabel="Ask a question about this photo"
              value={q}
              onChangeText={setQ}
              placeholder="Ask a question…"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              onSubmitEditing={() => ask(q)}
              returnKeyType="send"
              editable={!busy}
            />
            <Pressable onPress={() => ask(q)} style={styles.send} disabled={busy} accessibilityLabel="Ask">
              {busy ? (
                <ActivityIndicator accessibilityLabel="Loading" color="#0B0B10" />
              ) : (
                <Ionicons name="arrow-up" size={22} color="#0B0B10" />
              )}
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  hero: { height: 320, backgroundColor: colors.surface, overflow: 'hidden', justifyContent: 'flex-end' },
  heroImg: { position: 'absolute', top: 60, bottom: 16, left: 16, right: 16 },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: 16, maxWidth: 640, width: '100%', alignSelf: 'center' },
  badges: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface2,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  badgeText: { color: colors.textDim, fontWeight: '700', fontSize: 12 },
  section: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 14,
    marginBottom: 12,
  },
  suggest: { gap: 8, marginBottom: 12 },
  suggestChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 17,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: 'flex-start',
  },
  suggestText: { color: colors.textDim, fontWeight: '600' },
  qBubble: {
    alignSelf: 'flex-end',
    backgroundColor: colors.accent,
    borderRadius: 22,
    borderBottomRightRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: '85%',
  },
  qText: { color: '#0B0B10', fontSize: 15, fontWeight: '600' },
  aBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface2,
    borderRadius: 22,
    borderBottomLeftRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 6,
    maxWidth: '90%',
  },
  aText: { color: colors.text, fontSize: 15, lineHeight: 21 },
  err: { color: colors.danger, marginBottom: 10 },
  askRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 26,
    paddingHorizontal: 16,
    height: 46,
    color: colors.text,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.border,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
