import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../components/Buttons';
import { useAccount } from '../lib/account';
import { describeError } from '../lib/api';
import { history, type Overview } from '../lib/history';
import { colors, roles } from '../lib/theme';

/** The owner view: hosted scans per day, daily-limit hits, saved scans and accounts. */
export default function AdminScreen() {
  const router = useRouter();
  const { session } = useAccount();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!session) return;
    let live = true;
    history
      .overview(session.token)
      .then((d) => {
        if (!live) return;
        setData(d);
        setError('');
      })
      .catch((err: unknown) => {
        if (live) setError(describeError(err, 'Offline: the owner view needs a connection.'));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [session, attempt]);

  const retry = () => {
    setLoading(true);
    setAttempt((a) => a + 1);
  };
  const top = Math.max(1, ...(data?.daily.map((d) => d.scans + d.limitHits) ?? [1]));
  const hitsToday = data
    ? data.today.limitHits.visitor + data.today.limitHits.account + data.today.limitHits.everyone
    : 0;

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
        <Text style={styles.title}>Owner view</Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={styles.wrap}>
        {!session ? (
          <Text style={styles.muted}>Sign in as the owner to see this view.</Text>
        ) : loading && !data ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} accessibilityLabel="Loading" />
        ) : error && !data ? (
          <View style={{ gap: 12 }}>
            <Text style={styles.muted}>{error}</Text>
            <Button label="Try again" icon="refresh" tone="quiet" onPress={retry} />
          </View>
        ) : data ? (
          <>
            {data.viewer === 'demo' ? (
              <View style={styles.note}>
                <Ionicons name="eye-outline" size={16} color={roles.neutral} />
                <Text style={[styles.muted, { flex: 1 }]}>Read-only demo of the owner view, with the real totals.</Text>
              </View>
            ) : null}

            <View style={styles.grid}>
              <Tile label="Free scans today" value={`${data.today.used}/${data.today.ceiling}`} sub="hosted AI calls" />
              <Tile
                label="Limit hits today"
                value={`${hitsToday}`}
                sub={`${data.today.limitHits.visitor} visitor · ${data.today.limitHits.account} account · ${data.today.limitHits.everyone} all`}
                tone={hitsToday ? 'pending' : undefined}
              />
              <Tile label="Saved scans" value={`${data.saved.total}`} sub={`${data.saved.with_photo} with a photo`} />
              <Tile
                label="Accounts"
                value={`${data.accounts.members}`}
                sub={`${data.accounts.newThisWeek} new this week · ${data.accounts.demoSandboxes} demos`}
              />
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Scans per day (14 days)</Text>
              <View style={styles.legend}>
                <Dot color={roles.success} label="Scanned" />
                <Dot color={roles.pending} label="Limit hit" />
              </View>
              <View style={styles.bars}>
                {data.daily.map((d) => (
                  <View
                    key={d.day}
                    style={styles.barCol}
                    accessible
                    accessibilityLabel={`${d.day}: ${d.scans} scans, ${d.limitHits} limit hits, ${d.failed} failed`}
                  >
                    <View style={styles.barTrack}>
                      <View style={{ height: `${(d.limitHits / top) * 100}%`, backgroundColor: roles.pending }} />
                      <View style={{ height: `${(d.scans / top) * 100}%`, backgroundColor: roles.success }} />
                    </View>
                    <Text style={styles.barDay}>{d.day.slice(8)}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.muted}>
                By type: {data.saved.receipt} receipts, {data.saved.menu} menus, {data.saved.plant} plants saved.
              </Text>
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: 'pending' }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${value}. ${sub}`}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, tone === 'pending' && { color: roles.pending }]}>{value}</Text>
      <Text style={styles.small}>{sub}</Text>
    </View>
  );
}

const Dot = ({ color, label }: { color: string; label: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
    <Text style={styles.small}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  wrap: { padding: 18, paddingBottom: 40, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  muted: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  small: { color: colors.textDim, fontSize: 12 },
  note: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 2,
  },
  label: { color: colors.textDim, fontSize: 12, fontWeight: '700' },
  value: { color: colors.text, fontSize: 26, fontWeight: '900' },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
  },
  panelTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  legend: { flexDirection: 'row', gap: 16 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 130, gap: 4 },
  barCol: { flex: 1, alignItems: 'center', gap: 4, height: '100%' },
  barTrack: {
    flex: 1,
    width: '100%',
    maxWidth: 18,
    backgroundColor: colors.surface2,
    borderRadius: 6,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  barDay: { color: colors.textMuted, fontSize: 11 },
});
