import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../components/Buttons';
import { ScanRow } from '../components/ScanRow';
import { useAccount } from '../lib/account';
import { describeError } from '../lib/api';
import { history } from '../lib/history';
import { filterScans } from '../lib/search';
import { useGlimpse } from '../lib/store';
import { colors, roles } from '../lib/theme';
import { scanTitle } from '../lib/titles';
import type { Mode, Scan } from '../lib/types';

const FILTERS: { mode: Mode | ''; label: string }[] = [
  { mode: '', label: 'All' },
  { mode: 'receipt', label: 'Receipts' },
  { mode: 'menu', label: 'Menus' },
  { mode: 'plant', label: 'Plants' },
];

function confirmDelete(title: string, go: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`Delete "${title}"? This can't be undone.`)) go();
    return;
  }
  Alert.alert('Delete this scan?', `"${title}" goes from your history. This can't be undone.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: go },
  ]);
}

/** Every saved scan, with search and a type filter. Signed out or offline, it searches the phone's scans. */
export default function HistoryScreen() {
  const router = useRouter();
  const { session } = useAccount();
  const { scans: local, removeScan, cacheScan } = useGlimpse();
  const [q, setQ] = useState('');
  const [mode, setMode] = useState<Mode | ''>('');
  const [page, setPage] = useState<{ scans: Scan[]; next: string | null } | null>(null);
  const [loading, setLoading] = useState(Boolean(session));
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');

  // Ask the server (signed in), waiting a moment after typing stops.
  useEffect(() => {
    if (!session) return;
    let live = true;
    const t = setTimeout(() => {
      setLoading(true);
      history
        .list(session.token, { q, mode })
        .then((r) => {
          if (!live) return;
          setPage({ scans: r.scans, next: r.nextCursor });
          setError('');
        })
        .catch((err: unknown) => {
          if (live) setError(describeError(err, 'Offline: showing the scans on this phone.'));
        })
        .finally(() => {
          if (live) setLoading(false);
        });
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [session, q, mode]);

  const loadMore = async () => {
    if (!session || !page?.next || more) return;
    setMore(true);
    try {
      const r = await history.list(session.token, { q, mode, cursor: page.next });
      setPage((p) => ({ scans: [...(p?.scans ?? []), ...r.scans], next: r.nextCursor }));
    } catch (err) {
      setError(describeError(err, 'Offline: could not load more right now.'));
    } finally {
      setMore(false);
    }
  };

  const fromServer = Boolean(session && page && !error);
  const list = fromServer ? page!.scans : filterScans(local, q, mode);

  const open = (s: Scan) => {
    cacheScan(s);
    router.push(`/result/${s.id}`);
  };
  const remove = (s: Scan) =>
    confirmDelete(scanTitle(s), () => {
      removeScan(s.id);
      setPage((p) => (p ? { ...p, scans: p.scans.filter((x) => x.id !== s.id) } : p));
    });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.head}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>History</Text>
        <View style={{ width: 44 }} />
      </View>
      <View style={styles.controls}>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search merchants, dishes, plants…"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Search your scans"
            autoCorrect={false}
            style={styles.input}
          />
          {q ? (
            <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.chips} accessibilityRole="tablist">
          {FILTERS.map((f) => (
            <Pressable
              key={f.label}
              onPress={() => setMode(f.mode)}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === f.mode }}
              style={[styles.chip, mode === f.mode && styles.chipOn]}
            >
              <Text style={[styles.chipText, mode === f.mode && { color: roles.onPrimary }]}>{f.label}</Text>
            </Pressable>
          ))}
        </View>
        {!session ? (
          <Pressable onPress={() => router.push('/account')} style={styles.note} accessibilityRole="button">
            <Ionicons name="cloud-upload-outline" size={16} color={roles.pending} />
            <Text style={styles.noteText}>
              On this phone only. Sign in to keep every scan and search them anywhere.
            </Text>
          </Pressable>
        ) : error ? (
          <View style={styles.note}>
            <Ionicons name="cloud-offline-outline" size={16} color={roles.pending} />
            <Text style={styles.noteText}>{error}</Text>
          </View>
        ) : null}
      </View>

      {loading && !page ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} accessibilityLabel="Loading your scans" />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(s) => s.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => <ScanRow scan={item} onOpen={() => open(item)} onDelete={() => remove(item)} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="albums-outline" size={40} color={colors.textMuted} />
              <Text style={styles.emptyText}>
                {q || mode
                  ? 'No scans match. Try other words or another type.'
                  : 'No scans yet. Scan a receipt, a menu or a plant.'}
              </Text>
            </View>
          }
          ListFooterComponent={
            fromServer && page?.next ? (
              <View style={{ paddingTop: 8 }}>
                <Button label="Load more" icon="chevron-down" tone="quiet" onPress={loadMore} busy={more} />
              </View>
            ) : undefined
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  controls: { paddingHorizontal: 16, gap: 10, maxWidth: 640, width: '100%', alignSelf: 'center' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  input: { flex: 1, color: colors.text, fontSize: 16, minHeight: 44 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: roles.primary, borderColor: roles.primary },
  chipText: { color: colors.textDim, fontWeight: '700', fontSize: 14 },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.3)',
    backgroundColor: 'rgba(251,191,36,0.06)',
  },
  noteText: { color: colors.textDim, fontSize: 13, flex: 1, lineHeight: 18 },
  list: { padding: 12, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  empty: { alignItems: 'center', gap: 10, paddingTop: 50, paddingHorizontal: 30 },
  emptyText: { color: colors.textDim, textAlign: 'center', fontSize: 14, lineHeight: 20 },
});
