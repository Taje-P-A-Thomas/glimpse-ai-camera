import type { MenuResult, PlantResult, ReceiptResult, Scan } from './types';

export function scanTitle(s: Scan) {
  if (s.mode === 'receipt') {
    const r = s.result as ReceiptResult;
    return `${r.merchant || 'Receipt'} · ${r.currency}${r.total.toFixed(2)}`;
  }
  if (s.mode === 'menu') {
    const r = s.result as MenuResult;
    return `${r.restaurant || r.cuisine || 'Menu'} · ${r.dishes.length} dishes`;
  }
  const r = s.result as PlantResult;
  return r.common_name;
}
