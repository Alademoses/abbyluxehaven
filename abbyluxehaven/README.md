# ABBYLUXEHAVEN — website starter

Stage 2 storefront: luxury responsive catalogue (6 categories, live search, product details modal), persistent `localStorage` shopping bag, dedicated `checkout.html` with form validation, and formatted WhatsApp ordering.

## Run it locally in VS Code
1. Open the `ABBYLUXEHAVEN_website_starter` (or `abbyluxehaven`) folder in VS Code.
2. Install the **Live Server** extension if you do not already have it.
3. Right-click `abbyluxehaven/index.html` and choose **Open with Live Server**.

You can also open `abbyluxehaven/index.html` directly in a browser for a quick preview.

## Configuration (`abbyluxehaven/config.js`)
- `WHATSAPP_NUMBER`: Centralized WhatsApp order number (`2349076620804` from the starter flyer). **Confirm this number with the business owner before public launch.**
- `DEFAULT_DELIVERY_FEE` / `STATE_DELIVERY_FEES`: Set delivery fees in NGN when ready, or keep at `0` so delivery fees are confirmed before dispatch.

## Important before launch
- All current catalogue items and SVG visuals are clearly marked **SAMPLE** placeholders. Replace them with actual stock, photography, descriptions, and approved prices.
- Online payment (`Paystack` / `Flutterwave`) and backend order storage (`Supabase` + `Netlify Functions`) are reserved for Stages 3–4. Never place secret API keys in frontend JavaScript.

## Netlify compatibility
- `netlify.toml` at the project root sets `publish = "abbyluxehaven"`.
