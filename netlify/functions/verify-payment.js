// =============================================================================
// ABBYLUXEHAVEN — NETLIFY FUNCTION: VERIFY ONLINE PAYMENT
// Verifies Paystack or Flutterwave transaction server-side before marking paid.
// =============================================================================

function json(statusCode, payload) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  };
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST" && event.httpMethod !== "GET") {
    return json(405, { error: "Method not allowed" });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const paystackSecret = process.env.PAYSTACK_SECRET_KEY || "";
  const flutterwaveSecret = process.env.FLUTTERWAVE_SECRET_KEY || "";

  if (!supabaseUrl || !serviceKey) {
    return json(503, { error: "Supabase backend environment variables are not configured." });
  }

  let params = event.queryStringParameters || {};
  if (event.httpMethod === "POST" && event.body) {
    try {
      params = Object.assign({}, params, JSON.parse(event.body));
    } catch {
      return json(400, { error: "Invalid JSON body." });
    }
  }

  const provider = String(params.provider || process.env.PAYMENT_PROVIDER || "paystack").toLowerCase();
  const reference = String(params.reference || params.trxref || params.tx_ref || "").trim();
  const transactionId = String(params.transaction_id || "").trim();

  if (!reference && !transactionId) {
    return json(400, { error: "Missing payment reference or transaction_id." });
  }

  try {
    let verified = false;
    let verifiedAmountNgn = 0;
    let verifiedCurrency = "";
    let orderRef = reference;
    let gatewayRef = reference || transactionId;

    if (provider === "paystack") {
      if (!paystackSecret) {
        return json(503, { error: "Paystack secret key is not configured." });
      }
      const verifyRes = await fetch(
        "https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference),
        {
          headers: { Authorization: "Bearer " + paystackSecret }
        }
      );
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || !verifyData.status || !verifyData.data) {
        return json(400, { verified: false, error: verifyData.message || "Paystack verification failed." });
      }
      const tx = verifyData.data;
      verified = tx.status === "success";
      verifiedAmountNgn = Number(tx.amount || 0) / 100;
      verifiedCurrency = String(tx.currency || "").toUpperCase();
      orderRef = String((tx.metadata && tx.metadata.order_ref) || tx.reference || reference);
      gatewayRef = String(tx.reference || reference);
    } else if (provider === "flutterwave") {
      if (!flutterwaveSecret) {
        return json(503, { error: "Flutterwave secret key is not configured." });
      }
      if (!transactionId) {
        return json(400, { verified: false, error: "Flutterwave verification requires transaction_id." });
      }
      const verifyRes = await fetch(
        "https://api.flutterwave.com/v3/transactions/" + encodeURIComponent(transactionId) + "/verify",
        {
          headers: { Authorization: "Bearer " + flutterwaveSecret }
        }
      );
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || verifyData.status !== "success" || !verifyData.data) {
        return json(400, { verified: false, error: verifyData.message || "Flutterwave verification failed." });
      }
      const tx = verifyData.data;
      verified = tx.status === "successful";
      verifiedAmountNgn = Number(tx.amount || 0);
      verifiedCurrency = String(tx.currency || "").toUpperCase();
      orderRef = String(tx.tx_ref || reference);
      gatewayRef = String(tx.id || transactionId);
    } else {
      return json(400, { error: "Unsupported payment provider." });
    }

    // Load expected order from Supabase
    const orderRes = await fetch(
      supabaseUrl + "/rest/v1/orders?select=*&order_ref=eq." + encodeURIComponent(orderRef) + "&limit=1",
      {
        headers: {
          apikey: serviceKey,
          Authorization: "Bearer " + serviceKey
        }
      }
    );

    if (!orderRes.ok) {
      return json(502, { error: "Unable to load order record for verification." });
    }

    const orders = await orderRes.json();
    const order = Array.isArray(orders) ? orders[0] : null;
    if (!order) {
      return json(404, { verified: false, error: "Matching order not found." });
    }

    const expectedTotal = Number(order.total || 0);
    const amountMatches = verifiedAmountNgn >= expectedTotal && verifiedCurrency === "NGN";

    if (!verified || !amountMatches) {
      await fetch(supabaseUrl + "/rest/v1/orders?id=eq." + encodeURIComponent(order.id), {
        method: "PATCH",
        headers: {
          apikey: serviceKey,
          Authorization: "Bearer " + serviceKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          payment_status: "failed",
          updated_at: new Date().toISOString()
        })
      });

      return json(400, {
        verified: false,
        order_ref: order.order_ref,
        error: "Transaction could not be verified for the expected order total."
      });
    }

    // Mark order paid and confirmed only after server-side verification succeeds
    const updateRes = await fetch(supabaseUrl + "/rest/v1/orders?id=eq." + encodeURIComponent(order.id), {
      method: "PATCH",
      headers: {
        apikey: serviceKey,
        Authorization: "Bearer " + serviceKey,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        payment_status: "paid",
        payment_reference: gatewayRef,
        order_status: order.order_status === "pending" ? "confirmed" : order.order_status,
        updated_at: new Date().toISOString()
      })
    });

    if (!updateRes.ok) {
      return json(502, { error: "Verified payment, but failed to update order record." });
    }

    return json(200, {
      verified: true,
      provider,
      order_ref: order.order_ref,
      payment_status: "paid",
      total: expectedTotal,
      reference: gatewayRef
    });
  } catch (err) {
    return json(500, { error: err.message || "Unexpected error verifying payment." });
  }
};

