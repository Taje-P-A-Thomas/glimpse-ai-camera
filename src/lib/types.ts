export type Mode = 'receipt' | 'menu' | 'plant';

export type ReceiptResult = {
  merchant: string;
  date: string;
  currency: string;
  category: string;
  items: { name: string; quantity: number; price: number }[];
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
  summary: string;
};

export type MenuResult = {
  restaurant: string;
  language: string;
  cuisine: string;
  dishes: { original: string; english: string; description: string; price: string; spice: number; tags: string[] }[];
  recommendation: string;
};

export type PlantResult = {
  common_name: string;
  scientific_name: string;
  confidence: number;
  summary: string;
  health: { status: 'healthy' | 'needs attention' | 'unwell'; notes: string };
  care: { light: string; water: string; soil: string; temperature: string; humidity: string };
  toxic_to_pets: boolean;
  fun_fact: string;
};

export type Scan = {
  id: string;
  mode: Mode;
  imageUri: string; // what the app shows
  createdAt: number;
  sample?: string; // id of a bundled sample, if any
  result: ReceiptResult | MenuResult | PlantResult;
  followUps: { q: string; a: string }[];
};
