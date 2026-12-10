// =============================================================================
// ABBYLUXEHAVEN — CENTRALIZED STOREFRONT CONFIGURATION
// =============================================================================
// Update business contact details, delivery fees, and future backend settings here.

window.ABBY_CONFIG = {
  STORE_NAME: "ABBYLUXEHAVEN",
  TAGLINE: "WHERE STYLE MEETS ELEGANCE",

  // BUSINESS WHATSAPP NUMBER (Centralized single source of truth)
  // Format: International digits only (no "+", spaces, or dashes).
  // IMPORTANT: Currently set from the starter flyer. Business owner must confirm
  // this WhatsApp order number before public launch.
  WHATSAPP_NUMBER: "2349076620804",
  WHATSAPP_NEEDS_CONFIRMATION: true,

  CURRENCY: "NGN",
  LOCALE: "en-NG",

  // STOREFRONT CATEGORIES
  CATEGORIES: [
    "Clothing",
    "Sneakers",
    "Shoes",
    "Bags",
    "Jewellery",
    "Watches",
    "Sunglasses",
    "Fragrances"
  ],

  // DELIVERY CONFIGURATION
  // Leave DEFAULT_DELIVERY_FEE at 0 if delivery fees are confirmed manually with
  // the customer before dispatch. You can also set per-state fees in STATE_DELIVERY_FEES.
  DEFAULT_DELIVERY_FEE: 0,
  STATE_DELIVERY_FEES: {},
  DELIVERY_FEE_NOTE: "Delivery fee is confirmed with you before dispatch unless pre-configured.",

  // NIGERIAN STATES FOR CHECKOUT SELECTION
  NIGERIAN_STATES: [
    "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
    "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu",
    "FCT - Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina",
    "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo",
    "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara"
  ],

  // STAGE 3 & 4 CONFIGURATION (Safe public keys only — never add secret keys here)
  SUPABASE_URL: "https://ilxskhnqewyjyqtumdwh.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_TdIvmrV7CjILW1C-t1b1tw_cZHmK1zI",
  SUPABASE_STORAGE_BUCKET: "product-images",
  ONLINE_PAYMENT_ENABLED: false,
  PAYMENT_PROVIDER: "paystack" // "paystack" or "flutterwave"
};
