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

export const sampleResults: Record<string, ReceiptResult | MenuResult | PlantResult> = {
  'sample-receipt': {
    merchant: 'Brew Lab Cafe',
    date: '18/12/2026 09:42',
    currency: '$',
    category: 'Dining',
    items: [
      { name: 'Oat milk latte', quantity: 1, price: 5.4 },
      { name: 'Almond croissant', quantity: 1, price: 4.25 },
      { name: 'Avocado toast', quantity: 1, price: 11.5 },
      { name: 'Fresh orange juice', quantity: 1, price: 6.0 },
      { name: 'Banana bread', quantity: 1, price: 3.75 },
    ],
    subtotal: 30.9,
    tax: 4.64,
    tip: 5.0,
    total: 40.54,
    summary: 'A breakfast for two at Brew Lab Cafe, with a $5 tip on top of 15% tax.',
  } satisfies ReceiptResult,
  'sample-menu': {
    restaurant: 'Trattoria Luna',
    language: 'Italian',
    cuisine: 'Roman Italian',
    dishes: [
      {
        original: 'Burrata e pomodorini',
        english: 'Burrata with cherry tomatoes',
        description: 'Creamy fresh mozzarella-style cheese served with sweet cherry tomatoes and olive oil.',
        price: '€11',
        spice: 0,
        tags: ['vegetarian', 'gluten-free', 'dairy'],
      },
      {
        original: 'Tagliatelle al ragù',
        english: 'Tagliatelle with meat sauce',
        description: 'Ribbon pasta in a slow-cooked beef and pork tomato sauce.',
        price: '€16',
        spice: 0,
        tags: ['pork'],
      },
      {
        original: 'Spaghetti alle vongole',
        english: 'Spaghetti with clams',
        description: 'Spaghetti tossed with clams, garlic, white wine and parsley.',
        price: '€19',
        spice: 1,
        tags: ['seafood'],
      },
      {
        original: 'Pizza diavola',
        english: '"Devil\'s" pizza',
        description: 'Tomato and mozzarella pizza topped with spicy salami.',
        price: '€14',
        spice: 2,
        tags: ['pork', 'dairy'],
      },
      {
        original: 'Risotto ai funghi porcini',
        english: 'Porcini mushroom risotto',
        description: 'Creamy arborio rice cooked with earthy porcini mushrooms and parmesan.',
        price: '€18',
        spice: 0,
        tags: ['vegetarian', 'gluten-free', 'dairy', 'chef pick'],
      },
      {
        original: 'Tiramisù della casa',
        english: 'House tiramisu',
        description: 'Coffee-soaked sponge layered with mascarpone cream and cocoa.',
        price: '€8',
        spice: 0,
        tags: ['vegetarian', 'dairy'],
      },
    ],
    recommendation: "Start with the burrata, then the porcini risotto, the chef's pick. Save room for the tiramisù.",
  } satisfies MenuResult,
  'sample-plant': {
    common_name: 'Swiss cheese plant',
    scientific_name: 'Monstera deliciosa',
    confidence: 0.91,
    summary: 'A young Monstera with its first split leaves. It looks well settled in its pot.',
    health: {
      status: 'healthy',
      notes:
        'Leaves are a deep even green with no yellowing or brown edges. The new splits show it is getting enough light.',
    },
    care: {
      light: 'Bright, indirect light. A metre from a sunny window is ideal.',
      water: 'When the top 3–5 cm of soil is dry, about once a week in warm months.',
      soil: 'Chunky, free-draining aroid mix (bark, perlite, coco coir).',
      temperature: '18–29 °C. Keep away from cold drafts and AC vents.',
      humidity: 'Likes 50%+ humidity. Wipe the leaves now and then.',
    },
    toxic_to_pets: true,
    fun_fact: 'In the wild its fruit tastes like a mix of pineapple and banana, but only when fully ripe.',
  } satisfies PlantResult,
};
