import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useGlimpse } from '../lib/store';
import { colors, roles } from '../lib/theme';

/** Where the scan history lives right now: on the phone, saved, saving, or waiting for a connection. */
export function SyncBadge() {
  const { sync, syncNow } = useGlimpse();
  const map = {
    local: { icon: 'phone-portrait-outline', color: roles.neutral, text: 'History on this phone' },
    synced: { icon: 'cloud-done-outline', color: roles.success, text: 'History saved to your account' },
    syncing: { icon: 'sync', color: roles.neutral, text: 'Saving…' },
    pending: { icon: 'cloud-upload-outline', color: roles.pending, text: `${sync.pending} waiting to save` },
    offline: {
      icon: 'cloud-offline-outline',
      color: roles.pending,
      text: sync.pending ? `Offline · ${sync.pending} saved on this phone` : 'Offline: saved on this phone',
    },
  } as const;
  const m = map[sync.status];
  return (
    <Pressable
      onPress={syncNow}
      disabled={sync.status === 'local'}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={sync.status === 'local' ? m.text : `${m.text}. Save now`}
      style={[styles.pill, { borderColor: m.color + '55' }]}
    >
      <Ionicons name={m.icon} size={14} color={m.color} />
      <Text style={[styles.text, { color: m.color }]} numberOfLines={1}>
        {m.text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
  },
  text: { fontSize: 12, fontWeight: '700' },
});
