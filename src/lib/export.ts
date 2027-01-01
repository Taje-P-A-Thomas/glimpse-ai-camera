import { scanTitle } from './titles';
import type { MenuResult, PlantResult, ReceiptResult, Scan } from './types';

/**
 * A scan as plain text, to copy or download. Nothing is sent anywhere: the text is
 * made on the device from the saved result.
 */
const money = (currency: string, n: number) => `${currency}${Number(n || 0).toFixed(2)}`;

function receiptText(r: ReceiptResult) {
  const lines = [`Merchant: ${r.merchant || 'Unknown'}`];
  if (r.date) lines.push(`Date: ${r.date}`);
  if (r.category) lines.push(`Category: ${r.category}`);
  lines.push('', 'Items:');
  for (const it of r.items) lines.push(`  ${it.quantity} × ${it.name}  ${money(r.currency, it.price * it.quantity)}`);
  lines.push(
    '',
    `Subtotal: ${money(r.currency, r.subtotal)}`,
    `Tax: ${money(r.currency, r.tax)}`,
    `Tip: ${money(r.currency, r.tip)}`,
    `Total: ${money(r.currency, r.total)}`,
  );
  if (r.summary) lines.push('', r.summary);
  return lines;
}

function menuText(r: MenuResult) {
  const lines = [`Restaurant: ${r.restaurant || 'Unknown'}`];
  if (r.cuisine) lines.push(`Cuisine: ${r.cuisine}`);
  if (r.language) lines.push(`Menu language: ${r.language}`);
  lines.push('', 'Dishes:');
  for (const d of r.dishes) {
    const name = d.original && d.original !== d.english ? `${d.english} (${d.original})` : d.english;
    const extras = [d.price, d.spice ? `spice ${d.spice}/3` : '', d.tags.length ? d.tags.join(', ') : '']
      .filter(Boolean)
      .join(' · ');
    lines.push(`  • ${name}${extras ? ` — ${extras}` : ''}`);
    if (d.description) lines.push(`    ${d.description}`);
  }
  if (r.recommendation) lines.push('', `Recommended: ${r.recommendation}`);
  return lines;
}

function plantText(r: PlantResult) {
  return [
    `Plant: ${r.common_name}${r.scientific_name ? ` (${r.scientific_name})` : ''}`,
    `Confidence: ${Math.round((r.confidence <= 1 ? r.confidence * 100 : r.confidence) || 0)}%`,
    `Health: ${r.health.status}. ${r.health.notes}`,
    '',
    'Care:',
    `  Light: ${r.care.light}`,
    `  Water: ${r.care.water}`,
    `  Soil: ${r.care.soil}`,
    `  Temperature: ${r.care.temperature}`,
    `  Humidity: ${r.care.humidity}`,
    '',
    `Pets: ${r.toxic_to_pets ? 'toxic to cats and dogs, keep out of reach' : 'safe around pets'}`,
    ...(r.summary ? ['', r.summary] : []),
    ...(r.fun_fact ? ['', `Fun fact: ${r.fun_fact}`] : []),
  ];
}

export function scanToText(scan: Scan) {
  const head = [scanTitle(scan), `Scanned ${new Date(scan.createdAt).toLocaleString()}`, ''];
  const body =
    scan.mode === 'receipt'
      ? receiptText(scan.result as ReceiptResult)
      : scan.mode === 'menu'
        ? menuText(scan.result as MenuResult)
        : plantText(scan.result as PlantResult);
  const qa = scan.followUps.length
    ? ['', 'Questions:', ...scan.followUps.flatMap((f) => [`  Q: ${f.q}`, `  A: ${f.a}`])]
    : [];
  return [
    ...head,
    ...body,
    ...qa,
    '',
    '— Glimpse (concept app · Designed and Developed by Tajé Pierre André Thomas)',
  ].join('\n');
}

/** A safe file name for the text export, like "glimpse-brew-lab-cafe.txt". */
export function exportFileName(scan: Scan) {
  const slug = scanTitle(scan)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
  return `glimpse-${slug || scan.mode}.txt`;
}
