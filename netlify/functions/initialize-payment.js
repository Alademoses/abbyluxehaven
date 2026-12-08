// =============================================================================
// ABBYLUXEHAVEN — NETLIFY FUNCTION: INITIALIZE ONLINE PAYMENT
// Supports Paystack and Flutterwave using server-side environment variables only.
// =============================================================================

const crypto = require("crypto");

function json(statusCode, payload) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  };
}

function generateOrderRef() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return "ALH-" + datePart + "-" + randPart;
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Method not allowed" });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const provider = (process.env.PAYMENT_PROVIDER || "paystack").toLowerCase();
  const paystackSecret = process.env.PAYSTACK_SECRET_KEY || "";
  const flutterwaveSecret = process.env.FLUTTERWAVE_SECRET_KEY || "";

  if (!supabaseUrl || !serviceKey) {
    return json(503, { error: "Supabase backend environment variables are not configured." });
  }

  if (provider === "paystack" && !paystackSecret) {
    return json(503, { error: "Paystack secret key is not configured on the server." });
  }

  if (provider === "flutterwave" && !flutterwaveSecret) {
    return json(503, { error: "Flutterwave secret key is not configured on the server." });
  }

  if (provider !== "paystack" && provider !== "flutterwave") {
    return json(400, { error: "Unsupported payment provider configured." });
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { error: "Invalid JSON request body." });
  }

  const customer = body.customer || {};
  const cartItems = Array.isArray(body.items) ? body.items : [];

  if (
    !customer.fullName ||
    !customer.phone ||
    !customer.email ||
    !customer.address ||
    !customer.state ||
    !customer.city
  ) {
    return json(400, { error: "All required customer delivery fields must be provided." });
  }

  if (!cartItems.length) {
    return json(400, { error: "Your bag is empty." });
  }

  try {
    // 1. Fetch authoritative products from Supabase
    const ids = cartItems
      .map((item) => String(item.id || "").trim())
      .filter(Boolean);

    if (!ids.length) {
      return json(400, { error: "No valid product IDs provided." });
    }

    const inFilter = ids.map((id) => '"' + id.replace(/"/g, "") + '"').join(",");
    const productsRes = await fetch(
      supabaseUrl + "/rest/v1/products?select=id,name,category,price,in_stock&id=in.(" + encodeURIComponent(inFilter) + ")",
      {
        headers: {
          apikey: serviceKey,
          Authorization: "Bearer " + serviceKey
        }
      }
    );

    if (!productsRes.ok) {
      return json(502, { error: "Failed to verify product catalogue on server." });
    }

    const dbProducts = await productsRes.json();
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    const verifiedItems = [];
    let subtotal = 0;

    for (const entry of cartItems) {
      const product = productMap.get(String(entry.id || "").trim());
      const qty = Math.floor(Number(entry.qty));
      if (!product || !product.in_stock || !Number.isFinite(qty) || qty < 1 || qty > 99) {
        return json(400, { error: "One or more items in your bag are unavailable or invalid." });
      }
      const lineTotal = Number(product.price) * qty;
      subtotal += lineTotal;
      verifiedItems.push({
        id: product.id,
        name: product.name,
        category: product.category,
        price: Number(product.price),
        qty,
        lineTotal
      });
    }

    const deliveryFee = Math.max(0, Number(process.env.DEFAULT_DELIVERY_FEE || 0) || 0);
    const total = subtotal + deliveryFee;

    if (total <= 0) {
      return json(400, { error: "Order total must be greater than zero." });
    }

    const orderRef = generateOrderRef();
    const siteUrl = (process.env.SITE_URL || process.env.URL || "").replace(/\/+$/, "");
    const callbackUrl = siteUrl
      ? siteUrl + "/checkout.html?payment=verify&provider=" + encodeURIComponent(provider)
      : undefined;

    // 2. Record pending/unpaid order in Supabase before redirecting to gateway
    const orderPayload = {
      order_ref: orderRef,
      customer_name: String(customer.fullName).trim(),
      customer_phone: String(customer.phone).trim(),
      customer_email: String(customer.email).trim(),
      delivery_address: String(customer.address).trim(),
      delivery_state: String(customer.state).trim(),
      delivery_city: String(customer.city).trim(),
      delivery_instructions: String(customer.instructions || "").trim(),
      items: verifiedItems,
      subtotal,
      delivery_fee: deliveryFee,
      total,
      payment_method: provider,
      payment_status: "pending",
      payment_reference: orderRef,
      order_status: "pending"
    };

    const insertOrderRes = await fetch(supabaseUrl + "/rest/v1/orders", {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: "Bearer " + serviceKey,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify(orderPayload)
    });

    if (!insertOrderRes.ok) {
      const errText = await insertOrderRes.text();
      return json(502, { error: "Could not create pending order: " + errText });
    }

    // 3. Initialize payment with chosen gateway
    if (provider === "paystack") {
      const initRes = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + paystackSecret,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: orderPayload.customer_email,
          amount: Math.round(total * 100), // kobo
          currency: "NGN",
          reference: orderRef,
          callback_url: callbackUrl,
          metadata: {
            order_ref: orderRef,
            customer_name: orderPayload.customer_name,
            customer_phone: orderPayload.customer_phone
          }
        })
      });

      const initData = await initRes.json();
      if (!initRes.ok || !initData.status || !initData.data || !initData.data.authorization_url) {
        return json(502, { error: initData.message || "Paystack initialization failed." });
      }

      return json(200, {
        provider: "paystack",
        order_ref: orderRef,
        reference: initData.data.reference,
        authorization_url: initData.data.authorization_url
      });
    }

    // Flutterwave initialization
    const flwRes = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + flutterwaveSecret,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        tx_ref: orderRef,
        amount: total,
        currency: "NGN",
        redirect_url: callbackUrl,
        customer: {
          email: orderPayload.customer_email,
          phonenumber: orderPayload.customer_phone,
          name: orderPayload.customer_name
        },
        customizations: {
          title: "ABBYLUXEHAVEN",
          description: "Order " + orderRef
        }
      })
    });

    const flwData = await flwRes.json();
    if (!flwRes.ok || flwData.status !== "success" || !flwData.data || !flwData.data.link) {
      return json(502, { error: flwData.message || "Flutterwave initialization failed." });
    }

    return json(200, {
      provider: "flutterwave",
      order_ref: orderRef,
      reference: orderRef,
      authorization_url: flwData.data.link
    });
  } catch (err) {
    return json(500, { error: err.message || "Unexpected server error initializing payment." });
  }
};

