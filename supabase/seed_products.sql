-- =============================================================================
-- ABBYLUXEHAVEN — SEED CONFIRMED PRODUCTS (IDEMPOTENT)
-- =============================================================================
-- Prerequisites: supabase/schema.sql (and 8 categories) already executed.
-- Safe to run multiple times: ON CONFLICT (id) DO NOTHING preserves any
-- existing product edits, prices, stock flags, or uploaded Storage URLs.
-- =============================================================================

insert into public.products (
  id,
  name,
  category,
  price,
  colours,
  sizes,
  description,
  image_url,
  tag,
  symbol,
  in_stock
)
values
  (
    'mirava-50ml',
    'MIRAVA',
    'Fragrances',
    5000,
    'Black, purple, orange, pink, blue',
    '50ml',
    '',
    'assets/products/mirava.jpeg',
    '',
    'M',
    true
  ),
  (
    'araman-amber-oud-60ml',
    'ARAMAN AMBER OUD',
    'Fragrances',
    12000,
    'Wine, purple, green, gold',
    '60ml',
    '',
    'assets/products/amber-oud.jpeg',
    '',
    'AO',
    true
  ),
  (
    'vvs-moissanite-earrings',
    'VVS Moissanite Diamonds Rosegold Unisex Earrings',
    'Jewellery',
    110000,
    'Silver and gold',
    '',
    'Pure 925 Sterling Silver & VVS1 Moissanite Diamond Stone.',
    'assets/products/vvs-moissanite.jpeg',
    '',
    'VVS',
    true
  ),
  (
    'party-jewellery-set',
    'Party Jewellery Set',
    'Jewellery',
    12000,
    'Silver and gold',
    '',
    '',
    'assets/products/party-jewellery.jpeg',
    '',
    'PJ',
    true
  ),
  (
    'poedagar-leather',
    'POEDAGAR LEATHER',
    'Watches',
    55000,
    'Brown and black',
    '',
    'Automatic. Waterproof with sapphire glass. Comes with branded box, warranty card and carrier bag.',
    'assets/products/poedagar-leather.jpeg',
    '',
    'PL',
    true
  ),
  (
    'reebok-sneakers',
    'Reebok',
    'Sneakers',
    30000,
    'Black, blue and green',
    '42–46',
    '',
    'assets/products/reebok.jpeg',
    '',
    'RB',
    true
  ),
  (
    'hermes-bag',
    'Hermes',
    'Bags',
    18000,
    'Black, brown, green, grey, red, yellow and coffee brown',
    '',
    '',
    'assets/products/hermes.jpeg',
    '',
    'H',
    true
  ),
  (
    'coach-bag',
    'Coach Bag',
    'Bags',
    20000,
    'Black, blue, deep pink, wine, pink, white, red and yellow',
    '',
    '',
    'assets/products/coach-bag.jpeg',
    '',
    'CB',
    true
  ),
  (
    'timberland-shoes',
    'TIMBERLAND',
    'Shoes',
    30000,
    '',
    '38–40',
    '',
    'assets/products/timberland.jpeg',
    '',
    'TB',
    true
  ),
  (
    'palazzo-two-piece-set',
    'Palazzo Two Piece Set',
    'Clothing',
    18000,
    'Chocolate brown, mustard yellow, wine, olive green, black and pink',
    '',
    '',
    'assets/products/palazzo-two-piece.jpeg',
    '',
    'PZ',
    true
  ),
  (
    'high-quality-two-piece',
    'High Quality Two Piece',
    'Clothing',
    16000,
    '',
    'S, M, L, XL',
    '',
    'assets/products/high-quality-two-piece.jpeg',
    '',
    'HQ',
    true
  ),
  (
    'luxury-shirts',
    'Luxury Shirts',
    'Clothing',
    30000,
    'Blue, black and white',
    '',
    '',
    'assets/products/luxury-shirts.jpeg',
    '',
    'LS',
    true
  )
on conflict (id) do nothing;
