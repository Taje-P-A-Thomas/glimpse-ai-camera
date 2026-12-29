import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthForm } from '../components/AuthForm';
import { Button } from '../components/Buttons';
import { SyncBadge } from '../components/SyncBadge';
import { useAccount } from '../lib/account';
import { HOSTED_PER_DAY } from '../lib/hosted';
import { useGlimpse } from '../lib/store';
import { colors, roles } from '../lib/theme';

const ROLE_LABEL = { member: 'Member', admin: 'Owner', demo: 'Demo' } as const;

function confirm(title: string, body: string, go: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${body}`)) go();
    return;
  }
  Alert.alert(title, body, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: go },
  ]);
}

export default function AccountScreen() {
  const router = useRouter();
  const { session } = useAccount();
  const { sync, signOut } = useGlimpse();
  const [busy, setBusy] = useState(false);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const out = () => {
    const go = async () => {
      setBusy(true);
      await signOut();
      setBusy(false);
    };
    if (sync.pending)
      confirm(
        'Sign out?',
        `${sync.pending} change${sync.pending === 1 ? ' has' : 's have'} not been saved to your account yet and will be lost.`,
        go,
      );
    else go();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.head}>
        <Pressable onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Account</Text>
        <View style={{ width: 44 }} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
          {!session ? (
            <>
              <View style={styles.intro}>
                <Ionicons name="albums-outline" size={36} color={roles.primary} />
                <Text style={styles.introTitle}>Keep every scan</Text>
                <Text style={styles.muted}>
                  Sign in and your scans are saved to your account: search them, open them on the web or another phone,
                  and export any of them as text. Signed out, Glimpse keeps your last 20 scans on this phone.
                </Text>
              </View>
              <AuthForm />
            </>
          ) : (
            <>
              <View style={styles.card}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{(session.user.name || session.user.email)[0].toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {session.user.name || session.user.email}
                  </Text>
                  <Text style={styles.muted} numberOfLines={1}>
                    {session.user.email}
                  </Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{ROLE_LABEL[session.user.role]}</Text>
                </View>
              </View>
              <SyncBadge />
              <Button label="Saved history" icon="albums" onPress={() => router.push('/history')} />
              {session.user.role !== 'member' ? (
                <Button
                  label={session.user.role === 'admin' ? 'Owner view' : 'Owner view (read-only demo)'}
                  icon="speedometer-outline"
                  tone="quiet"
                  onPress={() => router.push('/admin')}
                />
              ) : null}
              <Text style={styles.muted}>
                Free web scans: {HOSTED_PER_DAY} a day for each visitor and each account, whichever runs out first.
                {session.user.role === 'demo' ? ' This demo account is private to you and is removed after a day.' : ''}
              </Text>
              <Button label="Sign out" icon="log-out-outline" tone="quiet" onPress={out} busy={busy} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  wrap: { padding: 20, paddingBottom: 40, gap: 16, maxWidth: 640, width: '100%', alignSelf: 'center' },
  intro: { alignItems: 'center', gap: 8 },
  introTitle: { color: colors.text, fontSize: 22, fontWeight: '900' },
  muted: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.accent, fontWeight: '900', fontSize: 18 },
  name: { color: colors.text, fontSize: 16, fontWeight: '800' },
  badge: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: colors.textDim, fontSize: 12, fontWeight: '700' },
});
