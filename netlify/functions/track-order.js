// =============================================================================
// ABBYLUXEHAVEN — NETLIFY FUNCTION: CUSTOMER ORDER TRACKING (READ-ONLY)
// Verifies order reference + phone number server-side via Supabase service_role,
// enforces strict rate limits, prevents enumeration, and returns minimal status
// metadata without exposing private customer, address, or payment fields.
// =============================================================================

const crypto = require("crypto");

const MAX_BODY_BYTES = 8 * 1024;
const ORDER_REF_REGEX = /^[A-Z0-9_-]{6,48}$/;
const PHONE_REGEX = /^\+?[\d\s()-]+$/;
const VALID_ORDER_STATUSES = new Set([
  "pending",
  "confirmed",
  "processing",
  "dispatched",
  "delivered",
  "cancelled"
]);

// Warm-instance sliding-window rate limits (bounded Maps to prevent memory growth)
const IP_RATE_WINDOW_MS = 5 * 60 * 1000;
const IP_RATE_MAX_REQUESTS = 12;
const IP_TRACKER_MAX_KEYS = 2000;
const ipHits = new Map();

const REF_RATE_WINDOW_MS = 10 * 60 * 1000;
const REF_RATE_MAX_REQUESTS = 8;
const REF_TRACKER_MAX_KEYS = 2000;
const refHits = new Map();

const GENERIC_NOT_FOUND_MESSAGE =
  "No matching order was found for that order reference and phone number. Please check your details and try again.";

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

function checkBoundedRateLimit(storeMap, key, windowMs, maxHits, maxKeys) {
  if (!key) return true;
  const now = Date.now();
  const cutoff = now - windowMs;

  if (storeMap.has(key)) {
    const recent = storeMap.get(key).filter((t) => t > cutoff);
    if (recent.length >= maxHits) {
      storeMap.delete(key);
      storeMap.set(key, recent);
      return false;
    }
    recent.push(now);
    storeMap.delete(key);
    storeMap.set(key, recent);
    return true;
  }

  if (storeMap.size >= maxKeys) {
    for (const [k, timestamps] of storeMap.entries()) {
      const active = timestamps.filter((t) => t > cutoff);
      if (active.length === 0) {
        storeMap.delete(k);
      } else {
        storeMap.set(k, active);
      }
    }
    while (storeMap.size >= maxKeys) {
      const oldestKey = storeMap.keys().next().value;
      if (oldestKey === undefined) break;
      storeMap.delete(oldestKey);
    }
  }

  storeMap.set(key, [now]);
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

function cleanString(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, maxLength);
}

// Normalizes Nigerian local/international formats (e.g. 0803..., 803..., +234803...)
// to canonical digits for consistent comparison without altering DB data.
function canonicalPhoneDigits(rawPhone) {
  const raw = cleanString(rawPhone, 30);
  if (!raw) return "";
  const hasPlus = raw.indexOf("+") === 0;
  let digits = raw.replace(/\D/g, "");
  if (!digits || digits.length < 7 || digits.length > 15) return "";

  if (digits.indexOf("00") === 0 && digits.length > 9) {
    digits = digits.slice(2);
  } else if (!hasPlus && digits.length === 11 && digits.charAt(0) === "0") {
    digits = "234" + digits.slice(1);
  } else if (!hasPlus && digits.length === 10 && /^[789]/.test(digits)) {
    digits = "234" + digits;
  }

  return digits;
}

function phonesMatchConstantTime(storedPhone, submittedPhone) {
  const a = canonicalPhoneDigits(storedPhone);
  const b = canonicalPhoneDigits(submittedPhone);
  if (!a || !b) return false;
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  if (hashA.length !== hashB.length) return false;
  return crypto.timingSafeEqual(hashA, hashB);
}

function isJwtToken(token) {
  const val = String(token || "").trim();
  return Boolean(val) && val.indexOf("sb_") !== 0 && val.split(".").length === 3;
}

function supabaseHeaders(serviceKey, extra) {
  const headers = {
    apikey: serviceKey
  };
  if (isJwtToken(serviceKey)) {
    headers.Authorization = "Bearer " + serviceKey;
  }
  return Object.assign(headers, extra || {});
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
    console.error("[track-order] Missing server Supabase environment variables.");
    return json(503, { error: "Order tracking service is temporarily unavailable." });
  }

  const clientIp = getClientIp(event);
  if (!checkBoundedRateLimit(ipHits, clientIp, IP_RATE_WINDOW_MS, IP_RATE_MAX_REQUESTS, IP_TRACKER_MAX_KEYS)) {
    return json(
      429,
      { error: "Too many tracking attempts. Please wait a few minutes and try again." },
      { "Retry-After": "300" }
    );
  }

  const rawBody = decodeRequestBody(event);
  if (rawBody === null) {
    return json(413, { error: "Request payload too large." });
  }
  if (!rawBody.trim()) {
    return json(400, { error: "Order reference and phone number are required." });
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json(400, { error: "Invalid request format." });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json(400, { error: "Invalid request format." });
  }

  // Honeypot trap check
  if (
    (typeof body.website === "string" && body.website.trim() !== "") ||
    (typeof body.hp === "string" && body.hp.trim() !== "")
  ) {
    return json(400, { error: "Invalid tracking request." });
  }

  const orderRef = cleanString(body.orderRef, 48).toUpperCase();
  const phone = cleanString(body.phone, 30);
  const phoneDigits = phone.replace(/\D/g, "");

  if (!ORDER_REF_REGEX.test(orderRef) || phoneDigits.length < 7 || phoneDigits.length > 15 || !PHONE_REGEX.test(phone)) {
    return json(400, { error: "Please enter a valid order reference and phone number." });
  }

  const refRateKey = (clientIp || "unknown") + ":" + orderRef;
  if (!checkBoundedRateLimit(refHits, refRateKey, REF_RATE_WINDOW_MS, REF_RATE_MAX_REQUESTS, REF_TRACKER_MAX_KEYS)) {
    return json(
      429,
      { error: "Too many tracking attempts for this order. Please wait a few minutes and try again." },
      { "Retry-After": "600" }
    );
  }

  try {
    // Select strictly the minimum fields needed for phone verification and status display.
    // Private customer PII, addresses, totals, payment references, and order_items are never fetched.
    const res = await fetch(
      supabaseUrl +
        "/rest/v1/orders?select=order_ref,customer_phone,order_status,created_at,updated_at&order_ref=eq." +
        encodeURIComponent(orderRef) +
        "&limit=1",
      {
        method: "GET",
        headers: supabaseHeaders(serviceKey)
      }
    );

    if (!res.ok) {
      console.error("[track-order] Supabase lookup failed.", { status: res.status });
      return json(502, { error: "Unable to check order status right now. Please try again shortly." });
    }

    const rows = await res.json();
    const order = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;

    // Identical generic 404 response whether order_ref is missing or phone does not match
    if (!order || !phonesMatchConstantTime(order.customer_phone, phone)) {
      return json(404, { error: GENERIC_NOT_FOUND_MESSAGE });
    }

    const rawStatus = String(order.order_status || "pending").trim().toLowerCase();
    const safeStatus = VALID_ORDER_STATUSES.has(rawStatus) ? rawStatus : "pending";

    return json(200, {
      order_ref: String(order.order_ref || orderRef),
      order_status: safeStatus,
      created_at: order.created_at || null,
      updated_at: order.updated_at || null
    });
  } catch (err) {
    console.error("[track-order] Unexpected lookup error.", {
      name: err && err.name ? String(err.name) : "Error"
    });
    return json(500, { error: "Unable to check order status right now. Please try again shortly." });
  }
};
