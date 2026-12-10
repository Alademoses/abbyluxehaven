// =============================================================================
// ABBYLUXEHAVEN — SHARED CATALOGUE, CART, FORMATTING & WHATSAPP UTILITIES
// =============================================================================

(function () {
  const CART_STORAGE_KEY = "abbyluxehaven-cart";
  let toastTimer = null;
  let memoryCart = [];
  let storageAvailable = true;

  // Confirmed ABBYLUXEHAVEN product catalogue.
  // Missing specifications are kept empty/pending rather than invented.
  const CATALOG_PRODUCTS = [
    {
      id: "mirava-50ml",
      name: "MIRAVA",
      category: "Fragrances",
      price: 5000,
      colours: "Black, purple, orange, pink, blue",
      sizes: "50ml",
      description: "",
      tag: "",
      symbol: "M",
      image: "assets/products/mirava.jpeg"
    },
    {
      id: "araman-amber-oud-60ml",
      name: "ARAMAN AMBER OUD",
      category: "Fragrances",
      price: 12000,
      colours: "Wine, purple, green, gold",
      sizes: "60ml",
      description: "",
      tag: "",
      symbol: "AO",
      image: "assets/products/amber-oud.jpeg"
    },
    {
      id: "vvs-moissanite-earrings",
      name: "VVS Moissanite Diamonds Rosegold Unisex Earrings",
      category: "Jewellery",
      price: 110000,
      colours: "Silver and gold",
      sizes: "",
      description: "Pure 925 Sterling Silver & VVS1 Moissanite Diamond Stone.",
      tag: "",
      symbol: "VVS",
      image: "assets/products/vvs-moissanite.jpeg"
    },
    {
      id: "party-jewellery-set",
      name: "Party Jewellery Set",
      category: "Jewellery",
      price: 12000,
      colours: "Silver and gold",
      sizes: "",
      description: "",
      tag: "",
      symbol: "PJ",
      image: "assets/products/party-jewellery.jpeg"
    },
    {
      id: "poedagar-leather",
      name: "POEDAGAR LEATHER",
      category: "Watches",
      price: 55000,
      colours: "Brown and black",
      sizes: "",
      description: "Automatic. Waterproof with sapphire glass. Comes with branded box, warranty card and carrier bag.",
      tag: "",
      symbol: "PL",
      image: "assets/products/poedagar-leather.jpeg"
    },
    {
      id: "reebok-sneakers",
      name: "Reebok",
      category: "Sneakers",
      price: 30000,
      colours: "Black, blue and green",
      sizes: "42–46",
      description: "",
      tag: "",
      symbol: "RB",
      image: "assets/products/reebok.jpeg"
    },
    {
      id: "hermes-bag",
      name: "Hermes",
      category: "Bags",
      price: 18000,
      colours: "Black, brown, green, grey, red, yellow and coffee brown",
      sizes: "",
      description: "",
      tag: "",
      symbol: "H",
      image: "assets/products/hermes.jpeg"
    },
    {
      id: "coach-bag",
      name: "Coach Bag",
      category: "Bags",
      price: 20000,
      colours: "Black, blue, deep pink, wine, pink, white, red and yellow",
      sizes: "",
      description: "",
      tag: "",
      symbol: "CB",
      image: "assets/products/coach-bag.jpeg"
    },
    {
      id: "timberland-shoes",
      name: "TIMBERLAND",
      category: "Shoes",
      price: 30000,
      colours: "",
      sizes: "38–40",
      description: "",
      tag: "",
      symbol: "TB",
      image: "assets/products/timberland.jpeg"
    },
    {
      id: "palazzo-two-piece-set",
      name: "Palazzo Two Piece Set",
      category: "Clothing",
      price: 18000,
      colours: "Chocolate brown, mustard yellow, wine, olive green, black and pink",
      sizes: "",
      description: "",
      tag: "",
      symbol: "PZ",
      image: "assets/products/palazzo-two-piece.jpeg"
    },
    {
      id: "high-quality-two-piece",
      name: "High Quality Two Piece",
      category: "Clothing",
      price: 16000,
      colours: "",
      sizes: "S, M, L, XL",
      description: "",
      tag: "",
      symbol: "HQ",
      image: "assets/products/high-quality-two-piece.jpeg"
    },
    {
      id: "luxury-shirts",
      name: "Luxury Shirts",
      category: "Clothing",
      price: 30000,
      colours: "Blue, black and white",
      sizes: "",
      description: "",
      tag: "",
      symbol: "LS",
      image: "assets/products/luxury-shirts.jpeg"
    }
  ];

  function getConfig() {
    return window.ABBY_CONFIG || {};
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
    const cfg = getConfig();
    if (Array.isArray(cfg.CATEGORIES) && cfg.CATEGORIES.length) {
      return cfg.CATEGORIES.slice();
    }
    return ["Clothing", "Sneakers", "Shoes", "Bags", "Jewellery", "Watches", "Sunglasses", "Fragrances"];
  }

  function getProducts() {
    return CATALOG_PRODUCTS.slice();
  }

  function getProductById(id) {
    if (typeof id !== "string" || !id) return null;
    return CATALOG_PRODUCTS.find(function (p) { return p.id === id; }) || null;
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

  function sanitizeCart(rawItems) {
    if (!Array.isArray(rawItems)) return { items: [], removedStale: false };
    const merged = new Map();
    let removedStale = false;

    for (let i = 0; i < rawItems.length; i++) {
      const entry = rawItems[i];
      if (!entry || typeof entry !== "object") {
        removedStale = true;
        continue;
      }
      const id = typeof entry.id === "string" ? entry.id.trim() : "";
      const qty = Math.floor(Number(entry.qty));
      const product = getProductById(id);
      if (!product || !Number.isFinite(qty) || qty < 1) {
        removedStale = true;
        continue;
      }
      const cappedQty = Math.min(qty, 99);
      merged.set(id, Math.min((merged.get(id) || 0) + cappedQty, 99));
    }

    const items = [];
    merged.forEach(function (qty, id) {
      items.push({ id: id, qty: qty });
    });

    return { items: items, removedStale: removedStale };
  }

  function loadCart() {
    let parsed = [];
    let hadCorruptJson = false;

    if (!storageAvailable) {
      return { items: sanitizeCart(memoryCart).items, cleaned: false };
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
    if (hadCorruptJson || result.removedStale) {
      saveCart(result.items);
    }
    return {
      items: result.items,
      cleaned: hadCorruptJson || result.removedStale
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
    getCategories: getCategories,
    getProducts: getProducts,
    getProductById: getProductById,
    getWhatsAppNumber: getWhatsAppNumber,
    getWhatsAppUrl: getWhatsAppUrl,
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

