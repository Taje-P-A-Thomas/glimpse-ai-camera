import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MODEL, friendlyError, testKey } from '../lib/claude';
import { useGlimpse } from '../lib/store';
import { colors } from '../lib/theme';

export default function Settings() {
  const router = useRouter();
  const { apiKey, saveApiKey } = useGlimpse();
  const [value, setValue] = useState(apiKey);
  const [show, setShow] = useState(false);
  const [state, setState] = useState<{ busy?: boolean; ok?: string; err?: string }>({});

  const save = async () => {
    const v = value.trim();
    if (!v) {
      await saveApiKey('');
      setState({ ok: 'Key removed from this device.' });
      return;
    }
    setState({ busy: true });
    try {
      await testKey(v);
      await saveApiKey(v);
      setState({ ok: 'Key works and is saved on this device.' });
    } catch (e) {
      setState({ err: friendlyError(e) });
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.head}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <View style={{ width: 26 }} />
      </View>
      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={styles.section}>Claude API key</Text>
        <View style={styles.card}>
          <Text style={styles.body}>
            Glimpse sends your photos to Claude with your own API key. Create one in the Claude Console, then paste it
            here.
          </Text>
          <View style={styles.inputRow}>
            <TextInput
              accessibilityLabel="Claude API key"
              value={value}
              onChangeText={setValue}
              placeholder="sk-ant-..."
              placeholderTextColor={colors.textMuted}
              secureTextEntry={!show}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            <Pressable
              style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
              onPress={() => setShow((s) => !s)}
              hitSlop={10}
              accessibilityLabel={show ? 'Hide key' : 'Show key'}
            >
              <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textDim} />
            </Pressable>
          </View>
          <Pressable
            onPress={save}
            style={[styles.btn, !value.trim() && !apiKey && { opacity: 0.4 }]}
            disabled={state.busy || (!value.trim() && !apiKey)}
          >
            {state.busy ? (
              <ActivityIndicator accessibilityLabel="Loading" color="#0B0B10" />
            ) : (
              <Text style={styles.btnText}>{value.trim() || !apiKey ? 'Check & save' : 'Remove key'}</Text>
            )}
          </Pressable>
          {state.ok ? <Text style={[styles.msg, { color: colors.success }]}>{state.ok}</Text> : null}
          {state.err ? <Text style={[styles.msg, { color: colors.danger }]}>{state.err}</Text> : null}
        </View>

        <Text style={styles.section}>How it works</Text>
        <View style={styles.card}>
          <Item
            icon="hardware-chip-outline"
            text={`Model: ${MODEL}, asked for structured JSON so results always render cleanly.`}
          />
          <Item
            icon="lock-closed-outline"
            text={
              Platform.OS === 'web'
                ? 'On the web preview the key is kept in this browser only.'
                : 'Your key is stored in the iOS Keychain or Android Keystore, never in the app code.'
            }
          />
          <Item icon="image-outline" text="Photos are resized to 1280px before upload and only sent when you scan." />
          <Item
            icon="shield-checkmark-outline"
            text="For a public app, the key would live on a small server instead of the phone."
          />
        </View>
        <Text style={styles.foot}>Glimpse is a concept app. Designed and Developed by Tajé Pierre André Thomas.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Item({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 8 }}>
      <Ionicons name={icon} size={20} color={colors.accent2} />
      <Text style={[styles.body, { flex: 1 }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  title: { color: colors.text, fontWeight: '800', fontSize: 17 },
  wrap: { padding: 20, maxWidth: 560, width: '100%', alignSelf: 'center' },
  section: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 10,
    marginTop: 8,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 26,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 18,
  },
  body: { color: colors.textDim, fontSize: 14, lineHeight: 20 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface2,
    borderRadius: 17,
    paddingHorizontal: 14,
    marginTop: 14,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    height: 48,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  btn: { backgroundColor: colors.accent, borderRadius: 17, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  btnText: { color: '#0B0B10', fontWeight: '800', fontSize: 15 },
  msg: { marginTop: 10, fontWeight: '600' },
  foot: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
});
