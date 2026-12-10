// =============================================================================
// ABBYLUXEHAVEN — NETLIFY FUNCTION: CREATE SERVER-VERIFIED WHATSAPP ORDER
// Validates input, enforces idempotency & burst limits, looks up authoritative
// product prices in Supabase, computes totals server-side, and executes an
// atomic PostgreSQL RPC transaction creating orders + order_items together.
// =============================================================================

const crypto = require("crypto");

const MAX_BODY_BYTES = 32 * 1024;
const MAX_CART_LINES = 50;
const MAX_QTY_PER_ITEM = 99;
const MAX_PG_INT = 2147483647;
const PRODUCT_ID_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;
const IDEMPOTENCY_KEY_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^\+?[\d\s()-]+$/;

// Warm-instance IP burst protection (per serverless container)
const IP_RATE_WINDOW_MS = 60 * 1000;
const IP_RATE_MAX_REQUESTS = 10;
const IP_TRACKER_MAX_KEYS = 2000;
const ipHits = new Map();

// Database-backed per-email burst protection for distinct non-replayed orders
const EMAIL_BURST_WINDOW_MS = 10 * 60 * 1000;
const EMAIL_BURST_MAX_ORDERS = 5;

// Fallback deduplication bucket when a caller omits Idempotency-Key
const AUTO_IDEMPOTENCY_WINDOW_MS = 5 * 60 * 1000;

const VALID_NIGERIAN_STATES = new Set([
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
  "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu",
  "FCT - Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina",
  "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo",
  "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara"
]);

function json(statusCode, payload, extraHeaders) {
  return {
    statusCode,
    headers: Object.assign(
      {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      },
      extraHeaders || {}
    ),
    body: JSON.stringify(payload)
  };
}

function isValidPgMoney(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_PG_INT;
}

function getHeader(headers, targetName) {
  if (!headers || typeof headers !== "object") return "";
  const lower = targetName.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) {
      return typeof headers[key] === "string" ? headers[key].trim() : "";
    }
  }
  return "";
}

function getClientIp(event) {
  const netlifyIp = getHeader(event.headers, "x-nf-client-connection-ip");
  if (netlifyIp) return netlifyIp;
  const forwarded = getHeader(event.headers, "x-forwarded-for");
  if (!forwarded) return "";
  return forwarded.split(",")[0].trim();
}

function checkWarmIpRateLimit(ip) {
  if (!ip) return true;
  const now = Date.now();
  const cutoff = now - IP_RATE_WINDOW_MS;

  if (ipHits.has(ip)) {
    const recent = ipHits.get(ip).filter((t) => t > cutoff);
    if (recent.length >= IP_RATE_MAX_REQUESTS) {
      ipHits.delete(ip);
      ipHits.set(ip, recent);
      return false;
    }
    recent.push(now);
    ipHits.delete(ip);
    ipHits.set(ip, recent);
    return true;
  }

  if (ipHits.size >= IP_TRACKER_MAX_KEYS) {
    for (const [key, timestamps] of ipHits.entries()) {
      const active = timestamps.filter((t) => t > cutoff);
      if (active.length === 0) {
        ipHits.delete(key);
      } else {
        ipHits.set(key, active);
      }
    }

    // Enforce genuine hard cap by evicting oldest-used entries if still full
    while (ipHits.size >= IP_TRACKER_MAX_KEYS) {
      const oldestKey = ipHits.keys().next().value;
      if (oldestKey === undefined) break;
      ipHits.delete(oldestKey);
    }
  }

  ipHits.set(ip, [now]);
  return true;
}

function decodeRequestBody(event) {
  if (typeof event.body !== "string") return "";
  if (Buffer.byteLength(event.body, "utf8") > MAX_BODY_BYTES * 2) {
    return null;
  }
  const decoded = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
  if (Buffer.byteLength(decoded, "utf8") > MAX_BODY_BYTES) {
    return null;
  }
  return decoded;
}

function generateOrderRef() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return "ALH-" + datePart + "-" + randPart;
}

function cleanString(value, maxLength, allowNewlines) {
  if (typeof value !== "string") return "";
  const sanitized = allowNewlines
    ? value.replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, "")
    : value.replace(/[\u0000-\u001F\u007F]/g, " ");
  return sanitized.trim().slice(0, maxLength);
}

// Reproduces the exact delivery fee rules from abbyluxehaven/config.js & store-utils.js
// using server-side configuration only (never trusting browser-supplied fees).
function getServerDeliveryFee(stateName) {
  if (process.env.STATE_DELIVERY_FEES) {
    try {
      const parsed = JSON.parse(process.env.STATE_DELIVERY_FEES);
      if (parsed && typeof parsed === "object" && Object.prototype.hasOwnProperty.call(parsed, stateName)) {
        const stateFee = Number(parsed[stateName]);
        if (isValidPgMoney(stateFee)) {
          return stateFee;
        }
        console.error("[create-order] Out-of-range state delivery fee configuration.");
      }
    } catch {
      console.error("[create-order] Invalid STATE_DELIVERY_FEES JSON configuration.");
    }
  }

  const defaultFee = Number(process.env.DEFAULT_DELIVERY_FEE || 0);
  if (isValidPgMoney(defaultFee)) {
    return defaultFee;
  }
  if (process.env.DEFAULT_DELIVERY_FEE) {
    console.error("[create-order] Out-of-range DEFAULT_DELIVERY_FEE configuration.");
  }
  return 0;
}

function validateCustomer(rawCustomer) {
  if (!rawCustomer || typeof rawCustomer !== "object") {
    return { error: "Customer details are required." };
  }

  const fullName = cleanString(rawCustomer.fullName, 120);
  const phone = cleanString(rawCustomer.phone, 30);
  const email = cleanString(rawCustomer.email, 160).toLowerCase();
  const address = cleanString(rawCustomer.address, 300);
  const state = cleanString(rawCustomer.state, 60);
  const city = cleanString(rawCustomer.city, 100);
  const instructions = cleanString(rawCustomer.instructions || "", 500, true);

  if (fullName.length < 2) {
    return { error: "Please provide a valid full name (at least 2 characters)." };
  }

  const phoneDigits = phone.replace(/\D/g, "");
  if (phoneDigits.length < 7 || phoneDigits.length > 15 || !PHONE_REGEX.test(phone)) {
    return { error: "Please provide a valid phone number." };
  }

  if (!EMAIL_REGEX.test(email)) {
    return { error: "Please provide a valid email address." };
  }

  if (address.length < 5) {
    return { error: "Please provide a complete delivery address." };
  }

  if (!VALID_NIGERIAN_STATES.has(state)) {
    return { error: "Please select a valid delivery state." };
  }

  if (city.length < 2) {
    return { error: "Please provide a valid city or area." };
  }

  return {
    customer: {
      fullName,
      phone,
      email,
      address,
      state,
      city,
      instructions
    }
  };
}

function validateAndMergeItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: "Your shopping bag is empty." };
  }

  if (rawItems.length > MAX_CART_LINES) {
    return { error: "Too many line items in a single order." };
  }

  const merged = new Map();

  for (const entry of rawItems) {
    if (!entry || typeof entry !== "object") {
      return { error: "Invalid product entry in bag." };
    }

    const id = typeof entry.id === "string" ? entry.id.trim() : "";
    if (!PRODUCT_ID_REGEX.test(id)) {
      return { error: "Invalid product ID supplied." };
    }

    const qty = Number(entry.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) {
      return { error: "Invalid product quantity supplied." };
    }

    const nextQty = (merged.get(id) || 0) + qty;
    if (nextQty > MAX_QTY_PER_ITEM) {
      return { error: "Quantity exceeds maximum allowed per product." };
    }
    merged.set(id, nextQty);
  }

  const items = [];
  merged.forEach((qty, id) => {
    items.push({ id, qty });
  });
  items.sort((a, b) => a.id.localeCompare(b.id));

  return { items };
}

function resolveIdempotencyKey(event, body, customer, requestedItems) {
  const headerKey = getHeader(event.headers, "idempotency-key");
  const bodyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  const explicitKey = headerKey || bodyKey;

  if (explicitKey) {
    if (!IDEMPOTENCY_KEY_REGEX.test(explicitKey)) {
      return { error: "Invalid Idempotency-Key format. Expected 8-128 alphanumeric, dash, or underscore characters." };
    }
    return { key: explicitKey };
  }

  // Fallback deterministic deduplication window if caller omitted Idempotency-Key
  const bucket = Math.floor(Date.now() / AUTO_IDEMPOTENCY_WINDOW_MS);
  const fingerprint = JSON.stringify({
    fullName: normalizeSingleLine(customer.fullName, 120),
    email: customer.email,
    phone: normalizePhoneDigits(customer.phone),
    address: normalizeSingleLine(customer.address, 300),
    state: customer.state,
    city: normalizeSingleLine(customer.city, 100),
    instructions: customer.instructions.replace(/\r\n/g, "\n"),
    items: requestedItems,
    bucket
  });
  const hash = crypto.createHash("sha256").update(fingerprint).digest("hex").slice(0, 40);
  return { key: "auto-" + hash };
}

function normalizeSingleLine(value, maxLength) {
  return cleanString(value, maxLength).replace(/\s+/g, " ").toLowerCase();
}

function normalizePhoneDigits(value) {
  return cleanString(value, 30).replace(/\D/g, "");
}

function matchesExistingOrder(existingOrder, customer, requestedItems) {
  if (!existingOrder) return false;

  if (normalizeSingleLine(existingOrder.customer_name, 120) !== normalizeSingleLine(customer.fullName, 120)) {
    return false;
  }
  if (normalizePhoneDigits(existingOrder.customer_phone) !== normalizePhoneDigits(customer.phone)) {
    return false;
  }
  if (cleanString(existingOrder.customer_email, 160).toLowerCase() !== customer.email) {
    return false;
  }
  if (normalizeSingleLine(existingOrder.delivery_address, 300) !== normalizeSingleLine(customer.address, 300)) {
    return false;
  }
  if (cleanString(existingOrder.delivery_state, 60) !== customer.state) {
    return false;
  }
  if (normalizeSingleLine(existingOrder.delivery_city, 100) !== normalizeSingleLine(customer.city, 100)) {
    return false;
  }
  if (
    cleanString(existingOrder.delivery_instructions || "", 500, true).replace(/\r\n/g, "\n") !==
    customer.instructions.replace(/\r\n/g, "\n")
  ) {
    return false;
  }

  const existingItems = Array.isArray(existingOrder.items) ? existingOrder.items : [];
  if (existingItems.length !== requestedItems.length) {
    return false;
  }

  const normalizedExisting = existingItems
    .map((item) => ({ id: String(item.id || ""), qty: Number(item.qty || 0) }))
    .sort((a, b) => a.id.localeCompare(b.id));

  for (let i = 0; i < requestedItems.length; i++) {
    if (
      normalizedExisting[i].id !== requestedItems[i].id ||
      normalizedExisting[i].qty !== requestedItems[i].qty
    ) {
      return false;
    }
  }

  return true;
}

function formatOrderResponse(orderRow, isReplay) {
  const deliveryFee = Number(orderRow.delivery_fee || 0);
  return {
    order_ref: orderRow.order_ref,
    payment_method: orderRow.payment_method || "whatsapp",
    payment_status: orderRow.payment_status || "unpaid",
    order_status: orderRow.order_status || "pending",
    delivery_fee_pending_confirmation: deliveryFee === 0,
    subtotal: Number(orderRow.subtotal || 0),
    delivery_fee: deliveryFee,
    total: Number(orderRow.total || 0),
    items: Array.isArray(orderRow.items) ? orderRow.items : [],
    idempotent_replay: Boolean(isReplay)
  };
}

function isJwtToken(token) {
  const val = String(token || "").trim();
  return Boolean(val) && val.indexOf("sb_") !== 0 && val.split(".").length === 3;
}

function supabaseHeaders(serviceKey, extra) {
  const headers = {
    apikey: serviceKey
  };

  // Legacy service_role keys (eyJ...) require Authorization: Bearer;
  // modern sb_secret_... keys must only be sent in the apikey header.
  if (isJwtToken(serviceKey)) {
    headers.Authorization = "Bearer " + serviceKey;
  }

  return Object.assign(headers, extra || {});
}

function sanitizeDiagnosticText(text, secretToRedact) {
  let out = String(text || "");
  if (secretToRedact) {
    out = out.split(secretToRedact).join("[REDACTED]");
  }
  return out.slice(0, 2000);
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Method not allowed. Use POST." }, { Allow: "POST" });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || "")
    .trim()
    .replace(/\/rest\/v1\/?$/i, "")
    .replace(/\/+$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (!supabaseUrl || !serviceKey) {
    console.error("[create-order] Missing server Supabase environment variables.");
    return json(503, { error: "Order service is not configured on the server." });
  }

  const clientIp = getClientIp(event);
  if (!checkWarmIpRateLimit(clientIp)) {
    console.warn("[create-order] Warm IP rate limit triggered.");
    return json(
      429,
      { error: "Too many checkout requests. Please wait a minute and try again." },
      { "Retry-After": "60" }
    );
  }

  const rawBody = decodeRequestBody(event);
  if (rawBody === null) {
    return json(413, { error: "Request payload too large." });
  }

  if (!rawBody.trim()) {
    return json(400, { error: "Request body is required." });
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json(400, { error: "Invalid JSON request body." });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json(400, { error: "Request body must be a JSON object." });
  }

  // Honeypot trap check against automated form bots
  if (
    (typeof body.website === "string" && body.website.trim() !== "") ||
    (typeof body.hp === "string" && body.hp.trim() !== "")
  ) {
    return json(400, { error: "Invalid order submission." });
  }

  const customerResult = validateCustomer(body.customer);
  if (customerResult.error) {
    return json(400, { error: customerResult.error });
  }

  const itemsResult = validateAndMergeItems(body.items);
  if (itemsResult.error) {
    return json(400, { error: itemsResult.error });
  }

  const customer = customerResult.customer;
  const requestedItems = itemsResult.items;

  const idempotencyResult = resolveIdempotencyKey(event, body, customer, requestedItems);
  if (idempotencyResult.error) {
    return json(400, { error: idempotencyResult.error });
  }
  const idempotencyKey = idempotencyResult.key;

  let diagnosticStage = "idempotency-lookup";

  try {
    // 1. Pre-check existing order by idempotency key so retries always succeed
    diagnosticStage = "idempotency-lookup";
    const existingRes = await fetch(
      supabaseUrl +
        "/rest/v1/orders?select=id,order_ref,customer_name,customer_phone,customer_email,delivery_address,delivery_state,delivery_city,delivery_instructions,subtotal,delivery_fee,total,items,payment_method,payment_status,order_status&idempotency_key=eq." +
        encodeURIComponent(idempotencyKey) +
        "&limit=1",
      {
        method: "GET",
        headers: supabaseHeaders(serviceKey)
      }
    );

    if (!existingRes.ok) {
      const errBody = await existingRes.text().catch(() => "");
      console.error("[create-order] Idempotency lookup failed.", {
        status: existingRes.status,
        hasMissingColumn: errBody.indexOf("idempotency_key") !== -1
      });
      return json(503, { error: "Order service database migration has not been completed." });
    }

    const existingOrders = await existingRes.json();
    if (Array.isArray(existingOrders) && existingOrders.length > 0) {
      const existingOrder = existingOrders[0];
      if (!matchesExistingOrder(existingOrder, customer, requestedItems)) {
        return json(409, { error: "Idempotency key has already been used for a different order." });
      }
      return json(200, formatOrderResponse(existingOrder, true));
    }

    // 2. Database-backed per-email burst protection via RPC matching functional index
    //    (lower(customer_email), created_at desc); fails closed with 503 if query fails
    diagnosticStage = "email-burst-limit-query";
    const burstCutoffIso = new Date(Date.now() - EMAIL_BURST_WINDOW_MS).toISOString();
    const burstRes = await fetch(
      supabaseUrl + "/rest/v1/rpc/count_recent_orders_by_email",
      {
        method: "POST",
        headers: supabaseHeaders(serviceKey, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          p_email: customer.email,
          p_since: burstCutoffIso
        })
      }
    );

    if (!burstRes.ok) {
      const burstErrText = await burstRes.text().catch(() => "");
      console.error("[create-order] Burst check RPC failed.", {
        status: burstRes.status,
        missingRpc: burstRes.status === 404 || burstErrText.indexOf("count_recent_orders_by_email") !== -1
      });
      return json(
        503,
        { error: "Order verification is temporarily unavailable. Please wait a moment and try again." },
        { "Retry-After": "60" }
      );
    }

    const recentOrderCount = await burstRes.json();
    if (!Number.isInteger(recentOrderCount) || recentOrderCount < 0) {
      console.error("[create-order] Unexpected burst check RPC response format.");
      return json(
        503,
        { error: "Order verification is temporarily unavailable. Please wait a moment and try again." },
        { "Retry-After": "60" }
      );
    }

    if (recentOrderCount >= EMAIL_BURST_MAX_ORDERS) {
      console.warn("[create-order] Per-email burst limit triggered.");
      return json(
        429,
        { error: "Too many recent orders from this email address. Please wait a few minutes or chat with us on WhatsApp." },
        { "Retry-After": "600" }
      );
    }

    // 3. Fetch authoritative product prices & availability from Supabase
    diagnosticStage = "product-lookup";
    const inFilter = requestedItems.map((item) => '"' + item.id + '"').join(",");
    const productsRes = await fetch(
      supabaseUrl +
        "/rest/v1/products?select=id,name,category,price,in_stock&id=in.(" +
        encodeURIComponent(inFilter) +
        ")",
      {
        method: "GET",
        headers: supabaseHeaders(serviceKey)
      }
    );

    if (!productsRes.ok) {
      console.error("[create-order] Product lookup failed.", { status: productsRes.status });
      return json(502, { error: "Unable to verify products from catalogue." });
    }

    const dbProducts = await productsRes.json();
    if (!Array.isArray(dbProducts)) {
      return json(502, { error: "Unexpected response from product catalogue." });
    }

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    const verifiedItems = [];
    let subtotal = 0;

    for (const reqItem of requestedItems) {
      const product = productMap.get(reqItem.id);
      if (!product) {
        return json(400, { error: "One or more selected products could not be found." });
      }
      if (product.in_stock !== true) {
        return json(400, { error: "Product \"" + product.name + "\" is currently out of stock." });
      }

      const unitPrice = Number(product.price);
      if (!isValidPgMoney(unitPrice)) {
        console.error("[create-order] Invalid or out-of-range product price in DB.", { productId: product.id });
        return json(500, { error: "Product pricing configuration error." });
      }

      const lineTotal = unitPrice * reqItem.qty;
      if (!isValidPgMoney(lineTotal)) {
        console.error("[create-order] Line total exceeded supported integer range.", { productId: product.id });
        return json(400, { error: "Order line total exceeds supported limit." });
      }

      subtotal += lineTotal;
      if (!isValidPgMoney(subtotal)) {
        console.error("[create-order] Subtotal exceeded supported integer range.");
        return json(400, { error: "Order subtotal exceeds supported limit." });
      }

      verifiedItems.push({
        id: product.id,
        name: product.name,
        category: product.category,
        price: unitPrice,
        qty: reqItem.qty,
        lineTotal
      });
    }

    const deliveryFee = getServerDeliveryFee(customer.state);
    if (!isValidPgMoney(deliveryFee)) {
      console.error("[create-order] Invalid server delivery fee.");
      return json(500, { error: "Delivery fee configuration error." });
    }

    const total = subtotal + deliveryFee;
    if (!isValidPgMoney(total)) {
      console.error("[create-order] Total exceeded supported integer range.");
      return json(400, { error: "Order total exceeds supported limit." });
    }

    const orderRef = generateOrderRef();

    // 4. Create parent order + order_items atomically in a single PostgreSQL transaction
    diagnosticStage = "atomic-order-rpc";
    const rpcRes = await fetch(supabaseUrl + "/rest/v1/rpc/create_whatsapp_order", {
      method: "POST",
      headers: supabaseHeaders(serviceKey, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        p_order_ref: orderRef,
        p_idempotency_key: idempotencyKey,
        p_customer_name: customer.fullName,
        p_customer_phone: customer.phone,
        p_customer_email: customer.email,
        p_delivery_address: customer.address,
        p_delivery_state: customer.state,
        p_delivery_city: customer.city,
        p_delivery_instructions: customer.instructions,
        p_items: verifiedItems,
        p_subtotal: subtotal,
        p_delivery_fee: deliveryFee,
        p_total: total
      })
    });

    if (!rpcRes.ok) {
      const rpcErrText = await rpcRes.text().catch(() => "");
      console.error("[create-order] Atomic RPC create_whatsapp_order failed.", {
        orderRef,
        status: rpcRes.status,
        missingRpc: rpcRes.status === 404 || rpcErrText.indexOf("create_whatsapp_order") !== -1
      });
      if (rpcRes.status === 404 || rpcErrText.indexOf("create_whatsapp_order") !== -1) {
        return json(503, { error: "Order service database migration has not been completed." });
      }
      return json(502, { error: "Failed to record order." });
    }

    diagnosticStage = "rpc-response-parsing";
    const rpcRows = await rpcRes.json();
    const orderRow = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
    if (!orderRow || !orderRow.order_ref) {
      console.error("[create-order] RPC returned empty result.", { orderRef });
      return json(502, { error: "Failed to confirm order creation." });
    }

    if (orderRow.already_exists) {
      if (!matchesExistingOrder(orderRow, customer, requestedItems)) {
        return json(409, { error: "Idempotency key has already been used for a different order." });
      }
      return json(200, formatOrderResponse(orderRow, true));
    }

    return json(201, formatOrderResponse(orderRow, false));
  } catch (err) {
    const errorId = "ERR-" + crypto.randomBytes(4).toString("hex").toUpperCase();
    const errName = err && err.name ? String(err.name) : "Error";
    const errMessage = sanitizeDiagnosticText(
      err && err.message ? err.message : String(err || "Unknown error"),
      serviceKey
    );
    const errStack = err && err.stack ? sanitizeDiagnosticText(err.stack, serviceKey) : undefined;

    console.error("[create-order] Unexpected error.", {
      error_id: errorId,
      diagnostic_stage: diagnosticStage,
      name: errName,
      message: errMessage,
      stack: errStack
    });

    return json(500, {
      error: "Unexpected server error while creating order.",
      diagnostic_stage: diagnosticStage,
      error_id: errorId
    });
  }
};
