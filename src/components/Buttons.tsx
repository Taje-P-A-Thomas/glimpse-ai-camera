import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors, roles } from '../lib/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Props = {
  label: string;
  onPress: () => void;
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  /** primary: the one main action (brand pink). quiet: secondary (neutral). danger: deleting (red). */
  tone?: 'primary' | 'quiet' | 'danger';
  hint?: string;
};

/** A 48-point button that follows the app's colour roles. */
export function Button({ label, onPress, icon, busy, disabled, tone = 'primary', hint }: Props) {
  const fg = tone === 'primary' ? roles.onPrimary : tone === 'danger' ? roles.error : colors.text;
  const off = disabled || busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={({ pressed }) => [
        styles.base,
        tone === 'primary' && styles.primary,
        tone === 'quiet' && styles.quiet,
        tone === 'danger' && styles.danger,
        off && { opacity: 0.5 },
        pressed && { transform: [{ scale: 0.98 }] },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={[styles.text, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: 17,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primary: { backgroundColor: roles.primary },
  quiet: { backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  danger: { borderWidth: 1, borderColor: '#F2453D80' },
  text: { fontWeight: '800', fontSize: 15 },
});
