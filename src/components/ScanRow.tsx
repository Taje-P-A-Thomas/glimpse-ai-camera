import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { samples } from '../lib/demo';
import { listLabel } from '../lib/format';
import { colors, modes } from '../lib/theme';
import { scanTitle } from '../lib/titles';
import type { Scan } from '../lib/types';

/** One scan in a list: thumbnail (or the type's icon), title, type and time, with an optional delete. */
export function ScanRow({ scan, onOpen, onDelete }: { scan: Scan; onOpen: () => void; onDelete?: () => void }) {
  const sample = scan.sample ? samples.find((x) => x.id === scan.sample) : undefined;
  const meta = modes[scan.mode];
  const title = scanTitle(scan);
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onOpen}
        style={({ pressed }) => [styles.main, pressed && { backgroundColor: colors.surface2 }]}
        accessibilityRole="button"
        accessibilityLabel={`Open ${title}`}
      >
        {sample || scan.imageUri ? (
          <Image
            source={sample ? sample.image : { uri: scan.imageUri }}
            style={styles.thumb}
            contentFit="cover"
            alt=""
            accessibilityLabel={title}
          />
        ) : (
          <View style={[styles.thumb, styles.iconThumb]}>
            <Ionicons name={meta.icon} size={22} color={meta.colors[0]} />
          </View>
        )}
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.sub}>
            {meta.title}
            {scan.sample ? ' · sample' : ''} · {listLabel(scan.createdAt)}
          </Text>
        </View>
      </Pressable>
      {onDelete ? (
        <Pressable
          onPress={onDelete}
          style={styles.delete}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${title}`}
        >
          <Ionicons name="trash-outline" size={19} color={colors.danger} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: 19, minHeight: 60 },
  thumb: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.surface2 },
  iconThumb: { alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontWeight: '700', fontSize: 15 },
  sub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  delete: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
