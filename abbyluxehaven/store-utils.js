// =============================================================================
// ABBYLUXEHAVEN — SHARED CATALOGUE, CART, FORMATTING & WHATSAPP UTILITIES
// =============================================================================

(function () {
  const CART_STORAGE_KEY = "abbyluxehaven-cart";
  let toastTimer = null;
  let memoryCart = [];
  let storageAvailable = true;

  let liveProducts = [];
  let liveCategories = [];
  let catalogStatus = "idle"; // "idle" | "loading" | "ready" | "error"
  let catalogError = "";
  let catalogPromise = null;

  function getConfig() {
    return window.ABBY_CONFIG || {};
  }

  function sanitizeImageUrl(rawUrl) {
    const trimmed = String(rawUrl == null ? "" : rawUrl).trim();
    if (!trimmed) return "";
    const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z\d+\-.]*):/);
    if (schemeMatch) {
      const scheme = schemeMatch[1].toLowerCase();
      if (scheme !== "https" && scheme !== "http") {
        return "";
      }
    }
    return trimmed;
  }

  function normalizeProduct(row) {
    if (!row || typeof row !== "object") return null;
    const id = String(row.id || "").trim();
    const name = String(row.name || "").trim();
    const category = String(row.category || "").trim();
    const numericPrice = Number(row.price);
    if (!id || !name || !Number.isFinite(numericPrice) || numericPrice < 0) {
      return null;
    }

    const image = sanitizeImageUrl(row.image_url != null ? row.image_url : row.image);
    return {
      id: id,
      name: name,
      category: category,
      price: Math.round(numericPrice),
      colours: String(row.colours || "").trim(),
      sizes: String(row.sizes || "").trim(),
      description: String(row.description || "").trim(),
      tag: String(row.tag || "").trim(),
      symbol: String(row.symbol || "").trim() || "AL",
      image: image,
      image_url: image,
      in_stock: row.in_stock === true,
      created_at: row.created_at || ""
    };
  }

  function normalizeCategory(row) {
    if (!row || typeof row !== "object") return null;
    const name = String(row.name || "").trim();
    if (!name) return null;
    return {
      id: row.id || "",
      name: name,
      slug: String(row.slug || "").trim(),
      sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0
    };
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatMoney(amount) {
    const cfg = getConfig();
    const numeric = Number(amount);
    const safeAmount = Number.isFinite(numeric) ? numeric : 0;
    return new Intl.NumberFormat(cfg.LOCALE || "en-NG", {
      style: "currency",
      currency: cfg.CURRENCY || "NGN",
      maximumFractionDigits: 0
    }).format(safeAmount);
  }

  function getCategories() {
    return liveCategories.map(function (cat) { return cat.name; });
  }

  function getProducts() {
    return liveProducts.slice();
  }

  function getProductById(id) {
    if (typeof id !== "string" || !id) return null;
    return liveProducts.find(function (p) { return p.id === id; }) || null;
  }

  function getCatalogStatus() {
    return {
      status: catalogStatus,
      error: catalogError
    };
  }

  async function loadCatalog(options) {
    const force = Boolean(options && options.force);
    if (!force && catalogStatus === "ready") {
      return {
        products: liveProducts.slice(),
        categories: liveCategories.slice()
      };
    }
    if (!force && catalogPromise) {
      return catalogPromise;
    }

    const client = window.AbbySupabase;
    if (!client || !client.isConfigured()) {
      catalogStatus = "error";
      catalogError = "Store catalogue service is not configured.";
      liveProducts = [];
      liveCategories = [];
      throw new Error(catalogError);
    }

    catalogStatus = "loading";
    catalogError = "";

    catalogPromise = (async function () {
      try {
        const results = await Promise.all([
          client.fetchProducts(false),
          client.fetchCategories()
        ]);
        const rawProducts = results[0];
        const rawCategories = results[1];

        if (!Array.isArray(rawProducts) || !Array.isArray(rawCategories)) {
          throw new Error("Unexpected catalogue response from Supabase.");
        }

        const normalizedProducts = rawProducts
          .map(normalizeProduct)
          .filter(function (p) { return Boolean(p) && p.in_stock === true; });

        const normalizedCategories = rawCategories
          .map(normalizeCategory)
          .filter(Boolean);

        liveProducts = normalizedProducts;
        liveCategories = normalizedCategories;
        catalogStatus = "ready";
        catalogError = "";

        return {
          products: liveProducts.slice(),
          categories: liveCategories.slice()
        };
      } catch (err) {
        liveProducts = [];
        liveCategories = [];
        catalogStatus = "error";
        catalogError = (err && err.message) || "Unable to load products right now.";
        throw err;
      } finally {
        catalogPromise = null;
      }
    })();

    return catalogPromise;
  }

  function getWhatsAppNumber() {
    const cfg = getConfig();
    return String(cfg.WHATSAPP_NUMBER || "").replace(/\D/g, "");
  }

  function getWhatsAppUrl(message) {
    const num = getWhatsAppNumber();
    if (!num) return "#";
    if (!message) return "https://wa.me/" + num;
    return "https://wa.me/" + num + "?text=" + encodeURIComponent(message);
  }

  function sanitizeCartStructure(rawItems) {
    if (!Array.isArray(rawItems)) return { items: [], removedInvalid: false };
    const merged = new Map();
    let removedInvalid = false;

    for (let i = 0; i < rawItems.length; i++) {
      const entry = rawItems[i];
      if (!entry || typeof entry !== "object") {
        removedInvalid = true;
        continue;
      }
      const id = typeof entry.id === "string" ? entry.id.trim() : "";
      const qty = Math.floor(Number(entry.qty));
      if (!id || !Number.isFinite(qty) || qty < 1) {
        removedInvalid = true;
        continue;
      }
      const cappedQty = Math.min(qty, 99);
      merged.set(id, Math.min((merged.get(id) || 0) + cappedQty, 99));
    }

    const items = [];
    merged.forEach(function (qty, id) {
      items.push({ id: id, qty: qty });
    });

    return { items: items, removedInvalid: removedInvalid };
  }

  function sanitizeCart(rawItems) {
    const structural = sanitizeCartStructure(rawItems);
    if (catalogStatus !== "ready") {
      return {
        items: structural.items,
        removedStale: false
      };
    }

    const validItems = [];
    let removedStale = structural.removedInvalid;

    for (let i = 0; i < structural.items.length; i++) {
      const item = structural.items[i];
      const product = getProductById(item.id);
      if (!product) {
        removedStale = true;
        continue;
      }
      validItems.push(item);
    }

    return { items: validItems, removedStale: removedStale };
  }

  function readRawCart() {
    let parsed = [];
    if (!storageAvailable) {
      return sanitizeCartStructure(memoryCart).items;
    }
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        parsed = JSON.parse(raw);
      }
    } catch {
      parsed = memoryCart.slice();
    }
    return sanitizeCartStructure(parsed).items;
  }

  function loadCart() {
    let parsed = [];
    let hadCorruptJson = false;

    if (!storageAvailable) {
      const memResult = sanitizeCart(memoryCart);
      return { items: memResult.items, cleaned: catalogStatus === "ready" && memResult.removedStale };
    }

    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        parsed = JSON.parse(raw);
      }
    } catch {
      parsed = memoryCart.slice();
      hadCorruptJson = true;
    }

    const result = sanitizeCart(parsed);
    memoryCart = result.items.slice();
    if (catalogStatus === "ready" && (hadCorruptJson || result.removedStale)) {
      saveCart(result.items);
    }
    return {
      items: result.items,
      cleaned: catalogStatus === "ready" && (hadCorruptJson || result.removedStale)
    };
  }

  function saveCart(items) {
    const sanitized = sanitizeCart(items).items;
    memoryCart = sanitized.slice();
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(sanitized));
      storageAvailable = true;
    } catch {
      // Keep working in-memory if storage is blocked (e.g. strict private mode).
      storageAvailable = false;
    }
    return sanitized;
  }

  function addItemToCart(id, qtyToAdd) {
    const product = getProductById(id);
    if (!product) return null;
    const increment = Math.max(1, Math.floor(Number(qtyToAdd) || 1));
    const current = loadCart().items;
    const found = current.find(function (item) { return item.id === id; });
    if (found) {
      found.qty = Math.min(found.qty + increment, 99);
    } else {
      current.push({ id: id, qty: Math.min(increment, 99) });
    }
    return saveCart(current);
  }

  function changeCartItemQty(id, delta) {
    const current = loadCart().items;
    const item = current.find(function (entry) { return entry.id === id; });
    if (!item) return current;
    item.qty += Number(delta) || 0;
    const updated = item.qty <= 0
      ? current.filter(function (entry) { return entry.id !== id; })
      : current;
    return saveCart(updated);
  }

  function removeCartItem(id) {
    const current = loadCart().items;
    return saveCart(current.filter(function (entry) { return entry.id !== id; }));
  }

  function clearCart() {
    return saveCart([]);
  }

  function getCartCount(items) {
    return (items || []).reduce(function (sum, item) {
      return sum + (Number(item.qty) || 0);
    }, 0);
  }

  function getDeliveryFee(stateName) {
    const cfg = getConfig();
    const stateFees = cfg.STATE_DELIVERY_FEES || {};
    if (stateName && Object.prototype.hasOwnProperty.call(stateFees, stateName)) {
      const fee = Number(stateFees[stateName]);
      if (Number.isFinite(fee) && fee >= 0) return fee;
    }
    const defaultFee = Number(cfg.DEFAULT_DELIVERY_FEE);
    return Number.isFinite(defaultFee) && defaultFee >= 0 ? defaultFee : 0;
  }

  function getCartSummary(items, stateName) {
    const detailedItems = [];
    let subtotal = 0;

    (items || []).forEach(function (item) {
      const product = getProductById(item.id);
      if (!product) return;
      const lineTotal = product.price * item.qty;
      subtotal += lineTotal;
      detailedItems.push({
        id: product.id,
        name: product.name,
        category: product.category,
        price: product.price,
        qty: item.qty,
        lineTotal: lineTotal,
        image: product.image,
        symbol: product.symbol,
        isSample: Boolean(product.isSample)
      });
    });

    const deliveryFee = detailedItems.length ? getDeliveryFee(stateName) : 0;
    const total = subtotal + deliveryFee;

    return {
      items: detailedItems,
      subtotal: subtotal,
      deliveryFee: deliveryFee,
      total: total
    };
  }

  function buildWhatsAppOrderMessage(customer, summary, orderRef) {
    if (!summary || !summary.items || !summary.items.length) return null;

    const lines = summary.items.map(function (item) {
      return "• " + item.name + " x" + item.qty + " (" + formatMoney(item.price) + " each) — " + formatMoney(item.lineTotal);
    });

    const deliveryText = summary.deliveryFee > 0
      ? formatMoney(summary.deliveryFee)
      : formatMoney(0) + " (To be confirmed before dispatch)";

    const parts = [
      "Hello " + (getConfig().STORE_NAME || "ABBYLUXEHAVEN") + "! I would like to place an order:"
    ];

    if (orderRef) {
      parts.push("", "*ORDER REFERENCE*: " + orderRef);
    }

    parts.push(
      "",
      "*ORDER ITEMS*",
      lines.join("\n"),
      "",
      "*ORDER SUMMARY*",
      "Subtotal: " + formatMoney(summary.subtotal),
      "Delivery Fee: " + deliveryText,
      "Total Amount: " + formatMoney(summary.total),
      "",
      "*CUSTOMER & DELIVERY DETAILS*",
      "Full Name: " + customer.fullName,
      "Phone Number: " + customer.phone,
      "Email Address: " + customer.email,
      "Delivery Address: " + customer.address,
      "City / State: " + customer.city + ", " + customer.state
    );

    if (customer.instructions) {
      parts.push("Delivery Instructions: " + customer.instructions);
    }

    parts.push("", "Please confirm product availability, delivery fee, and payment details.");
    return parts.join("\n");
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toast.textContent = message;
    toast.classList.add("show");
    toastTimer = setTimeout(function () {
      toast.classList.remove("show");
      toastTimer = null;
    }, 2400);
  }

  function updateAllCartCounters(items) {
    const count = getCartCount(items);
    document.querySelectorAll("[data-cart-count], #cart-count").forEach(function (el) {
      el.textContent = String(count);
    });
  }

  function renderThumbHtml(item) {
    if (item && item.image) {
      return (
        '<img src="' + escapeHtml(item.image) + '" alt="' + escapeHtml(item.name) + '">' +
        '<span class="thumb-fallback" hidden>' + escapeHtml(item.symbol || "AL") + "</span>"
      );
    }
    return "<span>" + escapeHtml((item && item.symbol) || "AL") + "</span>";
  }

  function bindImageFallbacks(container) {
    if (!container) return;
    container.querySelectorAll("img").forEach(function (img) {
      const applyFallback = function () {
        img.hidden = true;
        const parent = img.parentElement;
        if (!parent) return;
        const fallback = parent.querySelector(".product-visual-fallback, .thumb-fallback");
        if (fallback) fallback.hidden = false;
      };
      img.addEventListener("error", applyFallback);
      if (img.complete && img.naturalWidth === 0) {
        applyFallback();
      }
    });
  }

  function initSharedChrome() {
    const yearEl = document.getElementById("year");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }

    const whatsappHref = getWhatsAppUrl();
    document.querySelectorAll("[data-whatsapp-link]").forEach(function (link) {
      link.setAttribute("href", whatsappHref);
    });

    const menuToggle = document.getElementById("menu-toggle");
    const siteNav = document.getElementById("site-nav");
    if (menuToggle && siteNav) {
      const closeMenu = function () {
        siteNav.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      };

      menuToggle.addEventListener("click", function () {
        const isOpen = siteNav.classList.toggle("open");
        menuToggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
      });

      siteNav.querySelectorAll("a").forEach(function (anchor) {
        anchor.addEventListener("click", closeMenu);
      });

      document.addEventListener("click", function (event) {
        if (
          siteNav.classList.contains("open") &&
          !siteNav.contains(event.target) &&
          !menuToggle.contains(event.target)
        ) {
          closeMenu();
        }
      });

      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && siteNav.classList.contains("open")) {
          closeMenu();
          menuToggle.focus();
        }
      });
    }
  }

  window.AbbyStore = {
    escapeHtml: escapeHtml,
    formatMoney: formatMoney,
    loadCatalog: loadCatalog,
    getCatalogStatus: getCatalogStatus,
    getCategories: getCategories,
    getProducts: getProducts,
    getProductById: getProductById,
    getWhatsAppNumber: getWhatsAppNumber,
    getWhatsAppUrl: getWhatsAppUrl,
    readRawCart: readRawCart,
    loadCart: loadCart,
    saveCart: saveCart,
    addItemToCart: addItemToCart,
    changeCartItemQty: changeCartItemQty,
    removeCartItem: removeCartItem,
    clearCart: clearCart,
    getCartCount: getCartCount,
    getDeliveryFee: getDeliveryFee,
    getCartSummary: getCartSummary,
    buildWhatsAppOrderMessage: buildWhatsAppOrderMessage,
    renderThumbHtml: renderThumbHtml,
    bindImageFallbacks: bindImageFallbacks,
    showToast: showToast,
    updateAllCartCounters: updateAllCartCounters,
    initSharedChrome: initSharedChrome
  };
})();

