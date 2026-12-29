import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../lib/theme';
import type { MenuResult, PlantResult, ReceiptResult } from '../lib/types';

const money = (cur: string, n: number) => `${cur.length <= 2 ? cur : cur + ' '}${n.toFixed(2)}`;

export function ReceiptView({ r }: { r: ReceiptResult }) {
  const [people, setPeople] = useState(2);
  const each = r.total / people;
  const step = (d: number) => {
    Haptics.selectionAsync().catch(() => {});
    setPeople((p) => Math.min(12, Math.max(1, p + d)));
  };
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.kicker}>{r.category}</Text>
        <Text style={styles.title}>{r.merchant || 'Receipt'}</Text>
        {r.date ? <Text style={styles.dim}>{r.date}</Text> : null}
        <Text style={styles.big}>{money(r.currency, r.total)}</Text>
        <Text style={styles.body}>{r.summary}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Items</Text>
        {r.items.map((it, i) => (
          <View key={i} style={styles.line}>
            <Text style={styles.qty}>{it.quantity}×</Text>
            <Text style={styles.lineName}>{it.name}</Text>
            <Text style={styles.linePrice}>{money(r.currency, it.price)}</Text>
          </View>
        ))}
        <View style={styles.sep} />
        <Row k="Subtotal" v={money(r.currency, r.subtotal)} />
        <Row k="Tax" v={money(r.currency, r.tax)} />
        {r.tip ? <Row k="Tip" v={money(r.currency, r.tip)} /> : null}
        <Row k="Total" v={money(r.currency, r.total)} bold />
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Split the bill</Text>
        <View style={styles.splitRow}>
          <Pressable onPress={() => step(-1)} style={styles.stepBtn} accessibilityLabel="Fewer people">
            <Ionicons name="remove" size={22} color={colors.text} />
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <Text style={styles.splitPeople}>{people}</Text>
            <Text style={styles.dim}>{people === 1 ? 'person' : 'people'}</Text>
          </View>
          <Pressable onPress={() => step(1)} style={styles.stepBtn} accessibilityLabel="More people">
            <Ionicons name="add" size={22} color={colors.text} />
          </Pressable>
        </View>
        <Text style={styles.each}>
          {money(r.currency, each)} <Text style={styles.dim}>each</Text>
        </Text>
      </View>
    </>
  );
}

const TAG_COLORS: Record<string, string> = {
  vegetarian: '#34D399',
  vegan: '#22C55E',
  'gluten-free': '#FBBF24',
  'contains nuts': '#F87171',
  seafood: '#38BDF8',
  dairy: '#E5E7EB',
  pork: '#FB7185',
  'chef pick': '#FFB547',
};

export function MenuView({ r }: { r: MenuResult }) {
  const [filter, setFilter] = useState<string | null>(null);
  const tags = [...new Set(r.dishes.flatMap((d) => d.tags))];
  const dishes = filter ? r.dishes.filter((d) => d.tags.includes(filter)) : r.dishes;
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.kicker}>
          {r.cuisine} · translated from {r.language}
        </Text>
        <Text style={styles.title}>{r.restaurant || 'Menu'}</Text>
        <View style={styles.tip}>
          <Ionicons name="sparkles" size={16} color={colors.accent2} />
          <Text style={[styles.body, { flex: 1, marginTop: 0 }]}>{r.recommendation}</Text>
        </View>
      </View>
      {tags.length > 0 && (
        <View style={styles.chips}>
          {tags.map((t) => (
            <Pressable
              key={t}
              onPress={() => setFilter(filter === t ? null : t)}
              style={[
                styles.chip,
                filter === t && { backgroundColor: TAG_COLORS[t] || colors.accent, borderColor: 'transparent' },
              ]}
            >
              <Text style={[styles.chipText, filter === t && { color: '#0B0B10' }]}>{t}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {dishes.map((d, i) => (
        <View key={i} style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.dish}>{d.english}</Text>
              <Text style={styles.original}>{d.original}</Text>
            </View>
            <Text style={styles.price}>{d.price}</Text>
          </View>
          <Text style={styles.body}>{d.description}</Text>
          <View style={[styles.chips, { marginTop: 10 }]}>
            {d.spice > 0 && <Text style={styles.spice}>{'🌶'.repeat(Math.min(3, d.spice))}</Text>}
            {d.tags.map((t) => (
              <View key={t} style={[styles.tag, { borderColor: (TAG_COLORS[t] || colors.textDim) + '66' }]}>
                <Text style={[styles.tagText, { color: TAG_COLORS[t] || colors.textDim }]}>{t}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

export function PlantView({ r }: { r: PlantResult }) {
  const status = r.health.status;
  const statusColor =
    status === 'healthy' ? colors.success : status === 'needs attention' ? colors.warning : colors.danger;
  const care: [keyof PlantResult['care'], keyof typeof Ionicons.glyphMap, string][] = [
    ['light', 'sunny', 'Light'],
    ['water', 'water', 'Water'],
    ['soil', 'layers', 'Soil'],
    ['temperature', 'thermometer', 'Temperature'],
    ['humidity', 'cloud', 'Humidity'],
  ];
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.kicker}>{Math.round(r.confidence * 100)}% match</Text>
        <Text style={styles.title}>{r.common_name}</Text>
        <Text style={[styles.dim, { fontStyle: 'italic' }]}>{r.scientific_name}</Text>
        <View style={styles.conf}>
          <View style={[styles.confFill, { width: `${Math.round(r.confidence * 100)}%` }]} />
        </View>
        <Text style={styles.body}>{r.summary}</Text>
      </View>
      <View style={[styles.card, { borderColor: statusColor + '55' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name={status === 'healthy' ? 'heart' : 'medkit'} size={18} color={statusColor} />
          <Text style={[styles.cardTitle, { color: statusColor, marginBottom: 0, textTransform: 'capitalize' }]}>
            {status}
          </Text>
        </View>
        <Text style={styles.body}>{r.health.notes}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Care guide</Text>
        {care.map(([k, icon, label]) => (
          <View key={k} style={styles.careRow}>
            <View style={styles.careIcon}>
              <Ionicons name={icon} size={18} color="#A3E635" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.careLabel}>{label}</Text>
              <Text style={styles.careText}>{r.care[k]}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={[styles.card, { flexDirection: 'row', gap: 10, alignItems: 'center' }]}>
        <Ionicons name="paw" size={20} color={r.toxic_to_pets ? colors.warning : colors.success} />
        <Text style={[styles.body, { marginTop: 0, flex: 1 }]}>
          {r.toxic_to_pets
            ? 'Toxic to cats and dogs if chewed. Keep it out of reach.'
            : 'Generally considered safe around cats and dogs.'}
        </Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Did you know?</Text>
        <Text style={[styles.body, { marginTop: 0 }]}>{r.fun_fact}</Text>
      </View>
    </>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
      <Text style={[styles.dim, bold && { color: colors.text, fontWeight: '800', fontSize: 16 }]}>{k}</Text>
      <Text style={[{ color: colors.text, fontWeight: '600' }, bold && { fontWeight: '900', fontSize: 16 }]}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 26,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  kicker: { color: colors.accent2, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8 },
  title: { color: colors.text, fontSize: 26, fontWeight: '900', marginTop: 4, letterSpacing: -0.5 },
  big: { color: colors.text, fontSize: 40, fontWeight: '900', marginTop: 10, letterSpacing: -1 },
  dim: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  body: { color: colors.textDim, fontSize: 15, lineHeight: 22, marginTop: 10 },
  cardTitle: { color: colors.text, fontWeight: '800', fontSize: 16, marginBottom: 8 },
  line: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  qty: { color: colors.textMuted, width: 30, fontWeight: '700' },
  lineName: { color: colors.text, flex: 1, fontSize: 15 },
  linePrice: { color: colors.text, fontWeight: '700' },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 8 },
  splitRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  stepBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitPeople: { color: colors.text, fontSize: 34, fontWeight: '900' },
  each: { color: colors.success, fontSize: 26, fontWeight: '900', textAlign: 'center', marginTop: 12 },
  tip: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    backgroundColor: 'rgba(255,181,71,0.08)',
    padding: 12,
    borderRadius: 17,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipText: { color: colors.textDim, fontWeight: '700', fontSize: 13, textTransform: 'capitalize' },
  dish: { color: colors.text, fontSize: 17, fontWeight: '800' },
  original: { color: colors.textMuted, fontStyle: 'italic', marginTop: 2 },
  price: { color: colors.accent2, fontWeight: '900', fontSize: 16, marginLeft: 10 },
  spice: { fontSize: 14, marginRight: 2 },
  tag: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { fontSize: 12, fontWeight: '700', textTransform: 'capitalize' },
  conf: { height: 6, borderRadius: 3, backgroundColor: colors.surface2, marginTop: 12, overflow: 'hidden' },
  confFill: { height: 6, borderRadius: 3, backgroundColor: '#A3E635' },
  careRow: { flexDirection: 'row', gap: 12, paddingVertical: 8 },
  careIcon: {
    width: 36,
    height: 36,
    borderRadius: 14,
    backgroundColor: 'rgba(163,230,53,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  careLabel: { color: colors.text, fontWeight: '700' },
  careText: { color: colors.textDim, fontSize: 14, lineHeight: 20, marginTop: 2 },
});
