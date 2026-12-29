import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Buttons';
import { exportFileName, scanToText } from '../../lib/export';
import { useGlimpse } from '../../lib/store';
import { colors, roles } from '../../lib/theme';

/** A scan as plain text, made on the device: copy it or download it, nothing is shared or sent. */
export default function ExportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { findScan } = useGlimpse();
  const scan = findScan(id);
  const [done, setDone] = useState('');
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!scan) {
    return (
      <SafeAreaView style={[styles.center, { flex: 1, backgroundColor: colors.bg }]}>
        <Text style={styles.muted}>This scan is no longer saved.</Text>
        <View style={{ marginTop: 12 }}>
          <Button label="Back home" tone="quiet" onPress={() => router.replace('/')} />
        </View>
      </SafeAreaView>
    );
  }
  const text = scanToText(scan);
  const web = Platform.OS === 'web' && typeof document !== 'undefined';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone('Copied. Paste it anywhere.');
    } catch {
      setDone('Copying is blocked here. Select the text below and copy it.');
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFileName(scan);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDone(`Saved as ${exportFileName(scan)}.`);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.head}>
        <Pressable onPress={close} style={styles.back} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Export as text</Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={styles.muted}>
          Made on this {web ? 'device' : 'phone'} from the saved result. Nothing is shared or sent.
          {web ? '' : ' Press and hold the text to select and copy it.'}
        </Text>
        {web ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button label="Copy text" icon="copy-outline" onPress={copy} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Download .txt" icon="download-outline" tone="quiet" onPress={download} />
            </View>
          </View>
        ) : null}
        {done ? (
          <Text style={[styles.muted, { color: roles.success }]} accessibilityLiveRegion="polite">
            {done}
          </Text>
        ) : null}
        <View style={styles.box}>
          <Text selectable style={styles.mono} accessibilityLabel="Scan as text">
            {text}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  wrap: { padding: 18, paddingBottom: 40, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  muted: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  box: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 16 },
  mono: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 20,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
});
