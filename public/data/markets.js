// markets.js - SAMPLE bargaining data.
//
// This is illustrative sample data, not live market research. Prices are in
// rupees and every range is the "fair" low-to-high a buyer could realistically
// land on with calm bargaining at that market. The UI states this clearly.

export const SAMPLE_NOTICE =
  'Sample data: ranges are illustrative, not live market research.';

export const MARKETS = [
  {
    id: 'lajpat-nagar',
    name: 'Lajpat Nagar',
    city: 'Delhi',
    aliases: ['lajpat nagar', 'lajpat', 'lajpatnagar', 'lajpat market']
  },
  {
    id: 'sarojini-nagar',
    name: 'Sarojini Nagar',
    city: 'Delhi',
    aliases: ['sarojini nagar', 'sarojini', 'sarojni', 'sarojini market']
  },
  {
    id: 'commercial-street',
    name: 'Commercial Street',
    city: 'Bengaluru',
    aliases: ['commercial street', 'commercial st', 'commercial', 'mg road', 'bangalore', 'bengaluru', 'blru']
  }
];

// prices: [low, high] per market id
export const ITEMS = [
  {
    key: 'cotton-kurti',
    name: 'cotton kurti',
    aliases: ['kurti', 'cotton kurti', 'kurtis', 'kurti top'],
    unit: 'piece',
    prices: { 'lajpat-nagar': [450, 600], 'sarojini-nagar': [350, 500], 'commercial-street': [500, 700] }
  },
  {
    key: 'kurta',
    name: 'kurta',
    aliases: ['kurta', 'kurtas', 'men kurta', 'cotton kurta'],
    unit: 'piece',
    prices: { 'lajpat-nagar': [400, 650], 'sarojini-nagar': [300, 500], 'commercial-street': [450, 700] }
  },
  {
    key: 'jeans',
    name: 'jeans',
    aliases: ['jeans', 'jean', 'denim', 'denim jeans'],
    unit: 'piece',
    prices: { 'lajpat-nagar': [600, 900], 'sarojini-nagar': [450, 750], 'commercial-street': [700, 1100] }
  },
  {
    key: 't-shirt',
    name: 't-shirt',
    aliases: ['t shirt', 'tshirt', 'tee', 't-shirts'],
    unit: 'piece',
    prices: { 'lajpat-nagar': [250, 400], 'sarojini-nagar': [180, 300], 'commercial-street': [300, 500] }
  },
  {
    key: 'dupatta',
    name: 'dupatta',
    aliases: ['dupatta', 'duppata', 'chunni', 'stole'],
    unit: 'piece',
    prices: { 'lajpat-nagar': [150, 300], 'sarojini-nagar': [100, 250], 'commercial-street': [200, 350] }
  },
  {
    key: 'salwar-suit',
    name: 'salwar suit',
    aliases: ['salwar suit', 'salwar', 'suit', 'salwar kameez', 'unstitched suit'],
    unit: 'set',
    prices: { 'lajpat-nagar': [700, 1200], 'sarojini-nagar': [600, 1000], 'commercial-street': [800, 1400] }
  },
  {
    key: 'cotton-saree',
    name: 'cotton saree',
    aliases: ['saree', 'sari', 'cotton saree', 'cotton sari'],
    unit: 'piece',
    prices: { 'lajpat-nagar': [800, 1500], 'sarojini-nagar': [700, 1300], 'commercial-street': [1000, 2000] }
  },
  {
    key: 'sandals',
    name: 'sandals',
    aliases: ['sandals', 'sandal', 'chappal', 'chappals', 'floaters', 'hawai chappal'],
    unit: 'pair',
    prices: { 'lajpat-nagar': [350, 550], 'sarojini-nagar': [250, 450], 'commercial-street': [400, 700] }
  },
  {
    key: 'shoes',
    name: 'shoes',
    aliases: ['shoes', 'shoe', 'sneakers', 'sneaker', 'jutta', 'jute'],
    unit: 'pair',
    prices: { 'lajpat-nagar': [700, 1200], 'sarojini-nagar': [550, 900], 'commercial-street': [800, 1500] }
  },
  {
    key: 'leather-bag',
    name: 'leather bag',
    aliases: ['leather bag', 'bag', 'handbag', 'purse', 'ladies bag'],
    unit: 'piece',
    prices: { 'lajpat-nagar': [900, 1500], 'sarojini-nagar': [700, 1200], 'commercial-street': [1100, 1800] }
  },
  {
    key: 'phone-cover',
    name: 'phone cover',
    aliases: ['phone cover', 'mobile cover', 'back cover', 'cover'],
    unit: 'piece',
    prices: { 'lajpat-nagar': [100, 250], 'sarojini-nagar': [80, 200], 'commercial-street': [150, 300] }
  },
  {
    key: 'phone-screen-repair',
    name: 'phone screen repair',
    aliases: ['phone screen', 'screen repair', 'screen', 'display', 'phone display', 'mobile screen'],
    unit: 'job',
    prices: { 'lajpat-nagar': [900, 1500], 'sarojini-nagar': [800, 1300], 'commercial-street': [1000, 1800] }
  },
  {
    key: 'earbuds',
    name: 'earbuds',
    aliases: ['earbuds', 'earphone', 'earphones', 'headphone', 'headphones', 'twS'],
    unit: 'piece',
    prices: { 'lajpat-nagar': [400, 800], 'sarojini-nagar': [300, 650], 'commercial-street': [500, 900] }
  },
  {
    key: 'double-bedsheet',
    name: 'double bedsheet',
    aliases: ['bedsheet', 'bed sheet', 'double bedsheet', 'chadar'],
    unit: 'piece',
    prices: { 'lajpat-nagar': [400, 700], 'sarojini-nagar': [350, 600], 'commercial-street': [500, 850] }
  },
  {
    key: 'auto-short-trip',
    name: 'auto short trip',
    aliases: ['auto', 'auto fare', 'rickshaw', 'auto wala', 'tuk tuk'],
    unit: 'ride',
    prices: { 'lajpat-nagar': [60, 100], 'sarojini-nagar': [70, 110], 'commercial-street': [80, 130] }
  }
];

export function getItem(key) {
  return ITEMS.find((i) => i.key === key) || null;
}

export function getMarket(id) {
  return MARKETS.find((m) => m.id === id) || null;
}

/** Market-wide typical band, used when an item is not in the sample data. */
export function marketWideBand(marketId) {
  const rows = ITEMS
    .map((item) => item.prices[marketId])
    .filter(Boolean)
    .filter(([low]) => low >= 200); // drop auto fare / phone cover noise
  if (!rows.length) return { low: 200, high: 1500 };
  const lows = rows.map((r) => r[0]).sort((a, b) => a - b);
  const highs = rows.map((r) => r[1]).sort((a, b) => a - b);
  const pick = (arr, p) => arr[Math.min(arr.length - 1, Math.floor(arr.length * p))];
  return { low: round10(pick(lows, 0.25)), high: round10(pick(highs, 0.8)) };
}

export function round10(n) {
  return Math.round(Number(n) / 10) * 10;
}

export function round50(n) {
  return Math.round(Number(n) / 50) * 50;
}
