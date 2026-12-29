import sampleData from './samples.json';
import type { MenuResult, Mode, PlantResult, ReceiptResult } from './types';

/** Bundled sample photos with pre-computed results, so anyone can try the app without an API key. */
export const samples: { id: string; mode: Mode; title: string; image: number }[] = [
  {
    id: 'sample-receipt',
    mode: 'receipt',
    title: 'Café receipt',
    image: require('../../assets/samples/sample-receipt.png'),
  },
  { id: 'sample-menu', mode: 'menu', title: 'Italian menu', image: require('../../assets/samples/sample-menu.png') },
  { id: 'sample-plant', mode: 'plant', title: 'House plant', image: require('../../assets/samples/sample-plant.png') },
];

// The pre-computed results live in samples.json so the server can give demo accounts the same samples.
export const sampleResults = sampleData as Record<string, ReceiptResult | MenuResult | PlantResult>;
