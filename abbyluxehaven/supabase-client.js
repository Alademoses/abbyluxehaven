// Lightweight Supabase REST, Auth & Storage client (zero external dependencies, works on file:// and https://).
(function () {
  const SESSION_KEY = "abbyluxehaven-admin-session";

  function getConfig() {
    const cfg = window.ABBY_CONFIG || {};
    return {
      url: String(cfg.SUPABASE_URL || "").replace(/\/+$/, ""),
      anonKey: String(cfg.SUPABASE_ANON_KEY || "").trim(),
      bucket: String(cfg.SUPABASE_STORAGE_BUCKET || "product-images").trim()
    };
  }

  function isConfigured() {
    const { url, anonKey } = getConfig();
    return Boolean(url && anonKey);
  }

  function getStoredSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSession(session) {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
      return;
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  function isJwtToken(token) {
    const val = String(token || "").trim();
    return Boolean(val) && val.indexOf("sb_") !== 0 && val.split(".").length === 3;
  }

  function buildHeaders(useAuth, extra) {
    const { anonKey } = getConfig();
    const session = getStoredSession();
    const userToken = useAuth && session && session.access_token ? String(session.access_token).trim() : "";
    const headers = {
      apikey: anonKey
    };

    // Send Authorization only for an authenticated user JWT or a legacy anon JWT.
    // Modern sb_publishable_... keys must only be sent in the apikey header.
    if (userToken) {
      headers.Authorization = "Bearer " + userToken;
    } else if (isJwtToken(anonKey)) {
      headers.Authorization = "Bearer " + anonKey;
    }

    return Object.assign(headers, extra || {});
  }

  async function request(path, options) {
    const { url } = getConfig();
    if (!isConfigured()) {
      throw new Error("Supabase is not configured in config.js.");
    }
    const opts = options || {};
    const res = await fetch(url + path, {
      method: opts.method || "GET",
      headers: opts.headers || buildHeaders(Boolean(opts.useAuth)),
      body: opts.body
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const message =
        (data && (data.msg || data.message || data.error_description || data.error)) ||
        "Request failed with status " + res.status;
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function signIn(email, password) {
    const cleanEmail = String(email || "").trim();
    const rawPassword = String(password == null ? "" : password);
    if (!cleanEmail || !rawPassword) {
      throw new Error("Email and password are required.");
    }
    const data = await request("/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: buildHeaders(false, { "Content-Type": "application/json" }),
      body: JSON.stringify({ email: cleanEmail, password: rawPassword })
    });
    if (
      !data ||
      typeof data.access_token !== "string" ||
      !data.access_token.trim() ||
      !data.user ||
      !data.user.id
    ) {
      saveSession(null);
      throw new Error("Invalid authentication response from server.");
    }
    saveSession(data);
    return data;
  }

  async function signOut() {
    try {
      const session = getStoredSession();
      if (isConfigured() && session && session.access_token) {
        await request("/auth/v1/logout", {
          method: "POST",
          headers: buildHeaders(true)
        });
      }
    } finally {
      saveSession(null);
    }
  }

  async function refreshSession() {
    const session = getStoredSession();
    if (!session || !session.refresh_token || !isConfigured()) return null;
    try {
      const refreshed = await request("/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        headers: buildHeaders(false, { "Content-Type": "application/json" }),
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      saveSession(refreshed);
      return refreshed;
    } catch {
      saveSession(null);
      return null;
    }
  }

  async function getCurrentUser() {
    const session = getStoredSession();
    if (!session || !session.access_token || !isConfigured()) return null;
    try {
      return await request("/auth/v1/user", {
        headers: buildHeaders(true)
      });
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        const refreshed = await refreshSession();
        if (refreshed && refreshed.access_token) {
          try {
            return await request("/auth/v1/user", {
              headers: buildHeaders(true)
            });
          } catch {
            saveSession(null);
          }
        }
      }
      return null;
    }
  }

  async function isAdminUser(userId) {
    if (!userId) return false;
    const rows = await request(
      "/rest/v1/admin_users?select=user_id&user_id=eq." + encodeURIComponent(userId),
      { headers: buildHeaders(true) }
    );
    return Array.isArray(rows) && rows.length > 0;
  }

  async function signInAdmin(email, password) {
    const authData = await signIn(email, password);
    const userId = authData.user.id;
    let allowed = false;

    try {
      allowed = await isAdminUser(userId);
    } catch (err) {
      await signOut().catch(function () {});
      throw err;
    }

    if (!allowed) {
      await signOut().catch(function () {});
      const err = new Error("This account is not authorised for admin access.");
      err.status = 403;
      err.isNotAdmin = true;
      throw err;
    }

    return {
      session: authData,
      user: authData.user
    };
  }

  async function verifyAdminSession() {
    if (!isConfigured()) {
      return {
        authenticated: false,
        isAdmin: false,
        user: null,
        error: "Supabase is not configured in config.js."
      };
    }

    const session = getStoredSession();
    if (!session || !session.access_token) {
      return { authenticated: false, isAdmin: false, user: null };
    }

    const user = await getCurrentUser();
    if (!user || !user.id) {
      saveSession(null);
      return { authenticated: false, isAdmin: false, user: null };
    }

    try {
      const allowed = await isAdminUser(user.id);
      if (!allowed) {
        await signOut().catch(function () {});
        return {
          authenticated: false,
          isAdmin: false,
          user: null,
          error: "This account is not authorised for admin access."
        };
      }
      return { authenticated: true, isAdmin: true, user: user };
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        await signOut().catch(function () {});
        return { authenticated: false, isAdmin: false, user: null };
      }
      throw err;
    }
  }

  async function fetchCategories() {
    return request("/rest/v1/categories?select=*&order=sort_order.asc,name.asc");
  }

  function buildCategorySlug(name) {
    const slug = String(name || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    return slug || "category-" + Date.now();
  }

  async function createCategory(name, sortOrder) {
    const cleanSort = Number(sortOrder);
    const safeSortOrder = Number.isInteger(cleanSort) && cleanSort >= 0 ? cleanSort : 10;
    return request("/rest/v1/categories", {
      method: "POST",
      headers: buildHeaders(true, {
        "Content-Type": "application/json",
        Prefer: "return=representation"
      }),
      body: JSON.stringify({
        name: String(name).trim(),
        slug: buildCategorySlug(name),
        sort_order: safeSortOrder
      })
    });
  }

  async function updateCategory(id, payload) {
    return request("/rest/v1/categories?id=eq." + encodeURIComponent(id), {
      method: "PATCH",
      headers: buildHeaders(true, {
        "Content-Type": "application/json",
        Prefer: "return=representation"
      }),
      body: JSON.stringify(payload)
    });
  }

  async function deleteCategory(id) {
    return request("/rest/v1/categories?id=eq." + encodeURIComponent(id), {
      method: "DELETE",
      headers: buildHeaders(true, {
        Prefer: "return=representation"
      })
    });
  }

  async function fetchProducts(includeOutOfStock) {
    const filter = includeOutOfStock ? "" : "&in_stock=eq.true";
    return request("/rest/v1/products?select=*&order=created_at.desc,name.asc" + filter);
  }

  async function createProduct(payload) {
    return request("/rest/v1/products", {
      method: "POST",
      headers: buildHeaders(true, {
        "Content-Type": "application/json",
        Prefer: "return=representation"
      }),
      body: JSON.stringify(payload)
    });
  }

  async function updateProduct(id, payload) {
    return request("/rest/v1/products?id=eq." + encodeURIComponent(id), {
      method: "PATCH",
      headers: buildHeaders(true, {
        "Content-Type": "application/json",
        Prefer: "return=representation"
      }),
      body: JSON.stringify(payload)
    });
  }

  async function deleteProduct(id) {
    return request("/rest/v1/products?id=eq." + encodeURIComponent(id), {
      method: "DELETE",
      headers: buildHeaders(true, {
        Prefer: "return=representation"
      })
    });
  }

  function extractStorageObjectPath(publicUrl) {
    const { url, bucket } = getConfig();
    const raw = String(publicUrl || "").trim();
    if (!url || !bucket || !raw) return null;
    const prefix = url + "/storage/v1/object/public/" + bucket + "/";
    if (raw.indexOf(prefix) !== 0) return null;
    const pathPart = raw.slice(prefix.length).split("?")[0].split("#")[0];
    if (!pathPart) return null;
    try {
      return decodeURIComponent(pathPart);
    } catch {
      return pathPart;
    }
  }

  function encodeObjectPath(objectPath) {
    return String(objectPath || "")
      .split("/")
      .filter(Boolean)
      .map(function (segment) { return encodeURIComponent(segment); })
      .join("/");
  }

  async function isImageUrlInUse(imageUrl, excludeProductId) {
    const rawUrl = String(imageUrl || "").trim();
    if (!rawUrl) return false;
    let query = "/rest/v1/products?select=id&image_url=eq." + encodeURIComponent(rawUrl) + "&limit=1";
    if (excludeProductId) {
      query += "&id=neq." + encodeURIComponent(excludeProductId);
    }
    const rows = await request(query, {
      headers: buildHeaders(true)
    });
    return Array.isArray(rows) && rows.length > 0;
  }

  async function uploadProductImage(file) {
    const { url, bucket } = getConfig();
    if (!isConfigured()) throw new Error("Supabase is not configured.");
    const allowedMimeTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/svg+xml"
    ];
    if (!file || !file.type || allowedMimeTypes.indexOf(file.type.toLowerCase()) === -1) {
      throw new Error("Please select a valid image file (JPG, PNG, WebP, GIF, or SVG).");
    }
    const maxBytes = 5 * 1024 * 1024;
    if (!Number.isFinite(file.size) || file.size <= 0 || file.size > maxBytes) {
      throw new Error("Image must be non-empty and 5 MB or smaller.");
    }
    const rawExt = (String(file.name || "").split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const allowedExts = ["jpg", "jpeg", "png", "webp", "gif", "svg"];
    const mimeExtMap = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/svg+xml": "svg"
    };
    const ext = allowedExts.indexOf(rawExt) !== -1
      ? rawExt
      : (mimeExtMap[file.type.toLowerCase()] || "jpg");
    const safeName = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
    const objectPath = "products/" + safeName;
    const res = await fetch(url + "/storage/v1/object/" + encodeURIComponent(bucket) + "/" + encodeObjectPath(objectPath), {
      method: "POST",
      headers: buildHeaders(true, {
        "Content-Type": file.type || "application/octet-stream",
        "x-upsert": "false"
      }),
      body: file
    });
    if (!res.ok) {
      const errText = await res.text().catch(function () { return ""; });
      let errMsg = "Image upload failed.";
      try {
        const parsed = errText ? JSON.parse(errText) : null;
        if (parsed && (parsed.message || parsed.error)) {
          errMsg = "Image upload failed: " + (parsed.message || parsed.error);
        }
      } catch {
        if (errText) errMsg = "Image upload failed.";
      }
      const err = new Error(errMsg);
      err.status = res.status;
      throw err;
    }
    return url + "/storage/v1/object/public/" + encodeURIComponent(bucket) + "/" + encodeObjectPath(objectPath);
  }

  async function deleteProductImage(publicUrl) {
    const { url, bucket } = getConfig();
    if (!isConfigured()) return { deleted: false, skipped: true };
    const objectPath = extractStorageObjectPath(publicUrl);
    if (!objectPath) {
      return { deleted: false, skipped: true };
    }
    const res = await fetch(
      url + "/storage/v1/object/" + encodeURIComponent(bucket) + "/" + encodeObjectPath(objectPath),
      {
        method: "DELETE",
        headers: buildHeaders(true)
      }
    );
    if (!res.ok && res.status !== 404) {
      const err = new Error("Unable to remove unused product image from storage.");
      err.status = res.status;
      throw err;
    }
    return { deleted: true, skipped: false };
  }

  async function createOrder(orderPayload) {
    return request("/rest/v1/orders", {
      method: "POST",
      headers: buildHeaders(false, {
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      }),
      body: JSON.stringify(orderPayload)
    });
  }

  async function fetchOrders() {
    return request("/rest/v1/orders?select=*&order=created_at.desc", {
      headers: buildHeaders(true)
    });
  }

  async function fetchOrderItems(orderId) {
    if (!orderId) return [];
    return request(
      "/rest/v1/order_items?select=*&order_id=eq." + encodeURIComponent(orderId) + "&order=created_at.asc",
      { headers: buildHeaders(true) }
    );
  }

  async function updateOrderStatus(id, orderStatus) {
    return request("/rest/v1/orders?id=eq." + encodeURIComponent(id), {
      method: "PATCH",
      headers: buildHeaders(true, {
        "Content-Type": "application/json",
        Prefer: "return=representation"
      }),
      body: JSON.stringify({
        order_status: orderStatus,
        updated_at: new Date().toISOString()
      })
    });
  }

  window.AbbySupabase = {
    isConfigured,
    getStoredSession,
    signIn,
    signInAdmin,
    signOut,
    getCurrentUser,
    isAdminUser,
    verifyAdminSession,
    fetchCategories,
    createCategory,
    updateCategory,
    deleteCategory,
    fetchProducts,
    createProduct,
    updateProduct,
    deleteProduct,
    uploadProductImage,
    deleteProductImage,
    extractStorageObjectPath,
    isImageUrlInUse,
    createOrder,
    fetchOrders,
    fetchOrderItems,
    updateOrderStatus
  };
})();

