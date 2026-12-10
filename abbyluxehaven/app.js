// =============================================================================
// ABBYLUXEHAVEN — STOREFRONT CATALOGUE, SEARCH, MODAL & CART DRAWER
// =============================================================================

(function () {
  const Store = window.AbbyStore;
  if (!Store) return;

  let products = [];
  let catalogState = "loading"; // "loading" | "ready" | "error"
  let activeCategory = "All";
  let searchQuery = "";
  let modalProductId = null;
  let modalQuantity = 1;
  let lastFocusedElement = null;

  let cart = Store.readRawCart();

  const grid = document.getElementById("product-grid");
  const filtersEl = document.getElementById("filters");
  const searchInput = document.getElementById("product-search");
  const clearSearchBtn = document.getElementById("clear-search");
  const resultsCountEl = document.getElementById("results-count");

  const drawer = document.getElementById("cart-drawer");
  const overlay = document.getElementById("overlay");
  const openCartBtn = document.getElementById("open-cart");
  const closeCartBtn = document.getElementById("close-cart");
  const cartItemsEl = document.getElementById("cart-items");
  const cartSubtotalEl = document.getElementById("cart-subtotal");
  const proceedCheckoutLink = document.getElementById("proceed-checkout");
  const onlineCheckoutBtn = document.getElementById("online-checkout");

  const modalBackdrop = document.getElementById("product-modal");
  const closeModalBtn = document.getElementById("close-modal");
  const modalMedia = document.getElementById("modal-media");
  const modalCategory = document.getElementById("modal-category");
  const modalTitle = document.getElementById("modal-product-title");
  const modalPrice = document.getElementById("modal-price");
  const modalColours = document.getElementById("modal-colours");
  const modalSizes = document.getElementById("modal-sizes");
  const modalDescription = document.getElementById("modal-description");
  const modalSampleNote = document.getElementById("modal-sample-note");
  const modalQtyMinus = document.getElementById("modal-qty-minus");
  const modalQtyPlus = document.getElementById("modal-qty-plus");
  const modalQtyValue = document.getElementById("modal-qty-value");
  const modalAddBtn = document.getElementById("modal-add-to-cart");

  function getFilteredProducts() {
    const query = searchQuery.trim().toLowerCase();
    return products.filter(function (product) {
      const matchesCategory = activeCategory === "All" || product.category === activeCategory;
      if (!matchesCategory) return false;
      if (!query) return true;
      const haystack = (
        product.name + " " +
        product.category + " " +
        (product.colours || "") + " " +
        (product.sizes || "") + " " +
        (product.description || "") + " " +
        (product.tag || "")
      ).toLowerCase();
      return haystack.indexOf(query) !== -1;
    });
  }

  function buildCardSummary(product) {
    if (product.description) return product.description;
    const parts = [];
    if (product.colours) parts.push("Colours: " + product.colours);
    if (product.sizes) parts.push("Size: " + product.sizes);
    return parts.length ? parts.join(" · ") : "Specifications pending confirmation.";
  }

  function renderProductMedia(product) {
    const esc = Store.escapeHtml;
    if (product.image) {
      return (
        '<img src="' + esc(product.image) + '" alt="' + esc(product.name) + '" loading="lazy">' +
        '<div class="product-visual product-visual-fallback" hidden>' + esc(product.symbol || "AL") + "</div>"
      );
    }
    return '<div class="product-visual">' + esc(product.symbol || "AL") + "</div>";
  }

  function renderCategoryFilters() {
    if (!filtersEl) return;
    const esc = Store.escapeHtml;
    const categories = Store.getCategories();

    if (activeCategory !== "All" && categories.indexOf(activeCategory) === -1) {
      activeCategory = "All";
    }

    const buttons = [
      '<button class="filter' + (activeCategory === "All" ? " active" : "") + '" type="button" data-category="All">All products</button>'
    ];

    categories.forEach(function (categoryName) {
      const isActive = activeCategory === categoryName ? " active" : "";
      buttons.push(
        '<button class="filter' + isActive + '" type="button" data-category="' + esc(categoryName) + '">' + esc(categoryName) + "</button>"
      );
    });

    filtersEl.innerHTML = buttons.join("");
  }

  function renderProducts() {
    const esc = Store.escapeHtml;

    if (catalogState === "loading") {
      if (resultsCountEl) {
        resultsCountEl.textContent = "Loading collection...";
      }
      grid.innerHTML =
        '<div class="empty-products catalog-state" role="status" aria-live="polite">' +
        "<p><strong>Loading collection...</strong></p>" +
        "<p>Fetching the latest pieces from ABBYLUXEHAVEN.</p>" +
        "</div>";
      return;
    }

    if (catalogState === "error") {
      if (resultsCountEl) {
        resultsCountEl.textContent = "Unable to load collection";
      }
      grid.innerHTML =
        '<div class="empty-products catalog-state catalog-error" role="alert">' +
        "<p><strong>Unable to load products right now.</strong></p>" +
        "<p>Please check your internet connection and try again.</p>" +
        '<button type="button" class="button button-gold" id="retry-catalog-btn">Try again</button>' +
        "</div>";
      return;
    }

    if (!products.length) {
      if (resultsCountEl) {
        resultsCountEl.textContent = "0 items currently available";
      }
      const waUrl = esc(Store.getWhatsAppUrl());
      grid.innerHTML =
        '<div class="empty-products catalog-state">' +
        "<p><strong>No products are currently available.</strong></p>" +
        "<p>Our live catalogue currently has no in-stock items listed. Please check back shortly or message us on WhatsApp.</p>" +
        '<a class="button button-outline" href="' + waUrl + '" target="_blank" rel="noopener noreferrer">Chat on WhatsApp ↗</a>' +
        "</div>";
      return;
    }

    const visible = getFilteredProducts();

    if (resultsCountEl) {
      const countText = visible.length === 1 ? "1 item" : visible.length + " items";
      const categoryLabel = activeCategory === "All" ? "all categories" : activeCategory;
      resultsCountEl.textContent = searchQuery.trim()
        ? "Showing " + countText + ' for "' + searchQuery.trim() + '" in ' + categoryLabel
        : "Showing " + countText + " in " + categoryLabel;
    }

    if (!visible.length) {
      grid.innerHTML =
        '<div class="empty-products">' +
        "<p><strong>No products matched your selection.</strong></p>" +
        '<p>Try another keyword or switch back to all categories.</p>' +
        '<button type="button" class="button button-outline" id="reset-filters-btn">Reset filters</button>' +
        "</div>";
      return;
    }

    grid.innerHTML = visible.map(function (p) {
      const tagBadge = p.tag
        ? '<span class="product-tag">' + esc(p.tag) + "</span>"
        : "";
      return (
        '<article class="product-card">' +
        '<div class="product-image" data-open-product="' + esc(p.id) + '" role="button" tabindex="0" aria-label="View details for ' + esc(p.name) + '">' +
        tagBadge +
        renderProductMedia(p) +
        '<span class="product-view-pill" aria-hidden="true">Quick view</span>' +
        "</div>" +
        '<div class="product-info">' +
        '<span class="product-category">' + esc(p.category) + "</span>" +
        '<h3><button type="button" class="product-title-btn" data-open-product="' + esc(p.id) + '">' + esc(p.name) + "</button></h3>" +
        '<p class="product-desc-preview">' + esc(buildCardSummary(p)) + "</p>" +
        '<div class="product-bottom">' +
        '<span class="product-price">' + esc(Store.formatMoney(p.price)) + "</span>" +
        '<div class="product-card-actions">' +
        '<button type="button" class="details-button" data-open-product="' + esc(p.id) + '">Details</button>' +
        '<button type="button" class="add-button" data-add="' + esc(p.id) + '" aria-label="Add ' + esc(p.name) + ' to bag">+</button>' +
        "</div>" +
        "</div>" +
        "</div>" +
        "</article>"
      );
    }).join("");

    Store.bindImageFallbacks(grid);
  }

  function renderCart() {
    const esc = Store.escapeHtml;
    Store.updateAllCartCounters(cart);

    if (catalogState === "loading") {
      if (cartSubtotalEl) {
        cartSubtotalEl.textContent = cart.length ? "Checking..." : Store.formatMoney(0);
      }
      if (proceedCheckoutLink) {
        proceedCheckoutLink.classList.add("is-disabled");
        proceedCheckoutLink.setAttribute("aria-disabled", "true");
      }
      cartItemsEl.innerHTML = !cart.length
        ? '<div class="cart-empty">' +
          "<p>Your bag is waiting for something lovely.</p>" +
          '<a href="#shop" id="continue-shopping" class="continue-link">Explore the collection ↗</a>' +
          "</div>"
        : '<div class="cart-empty">' +
          "<p>Loading your saved bag items...</p>" +
          "</div>";
      return;
    }

    if (catalogState === "error") {
      if (cartSubtotalEl) {
        cartSubtotalEl.textContent = cart.length ? "—" : Store.formatMoney(0);
      }
      if (proceedCheckoutLink) {
        proceedCheckoutLink.classList.add("is-disabled");
        proceedCheckoutLink.setAttribute("aria-disabled", "true");
      }
      cartItemsEl.innerHTML = !cart.length
        ? '<div class="cart-empty">' +
          "<p>Your bag is waiting for something lovely.</p>" +
          '<a href="#shop" id="continue-shopping" class="continue-link">Explore the collection ↗</a>' +
          "</div>"
        : '<div class="cart-empty">' +
          "<p>Your saved items are safe, but we could not verify live prices right now.</p>" +
          '<button type="button" class="button button-outline" id="retry-cart-catalog-btn">Try again</button>' +
          "</div>";
      return;
    }

    const summary = Store.getCartSummary(cart);

    if (cartSubtotalEl) {
      cartSubtotalEl.textContent = Store.formatMoney(summary.subtotal);
    }

    if (proceedCheckoutLink) {
      proceedCheckoutLink.classList.toggle("is-disabled", !summary.items.length);
      proceedCheckoutLink.setAttribute("aria-disabled", summary.items.length ? "false" : "true");
    }

    if (!summary.items.length) {
      cartItemsEl.innerHTML =
        '<div class="cart-empty">' +
        "<p>Your bag is waiting for something lovely.</p>" +
        '<a href="#shop" id="continue-shopping" class="continue-link">Explore the collection ↗</a>' +
        "</div>";
      return;
    }

    cartItemsEl.innerHTML = summary.items.map(function (item) {
      return (
        '<div class="cart-row">' +
        '<div class="cart-thumb">' + Store.renderThumbHtml(item) + "</div>" +
        "<div>" +
        "<h4>" + esc(item.name) + "</h4>" +
        "<small>" + esc(Store.formatMoney(item.price)) + " · " + esc(item.category) + "</small>" +
        '<div class="quantity-controls">' +
        '<button type="button" data-qty="' + esc(item.id) + '" data-delta="-1" aria-label="Decrease quantity of ' + esc(item.name) + '">−</button>' +
        "<span>" + esc(item.qty) + "</span>" +
        '<button type="button" data-qty="' + esc(item.id) + '" data-delta="1" aria-label="Increase quantity of ' + esc(item.name) + '">+</button>' +
        "</div>" +
        "</div>" +
        '<div class="cart-row-right">' +
        '<strong class="cart-line-total">' + esc(Store.formatMoney(item.lineTotal)) + "</strong>" +
        '<button type="button" class="remove-item" data-remove="' + esc(item.id) + '">Remove</button>' +
        "</div>" +
        "</div>"
      );
    }).join("");

    Store.bindImageFallbacks(cartItemsEl);
  }

  function addToCart(id, qty) {
    const updated = Store.addItemToCart(id, qty || 1);
    if (!updated) return;
    cart = updated;
    renderCart();
    Store.showToast("Added to your bag");
  }

  function openCart() {
    const siteNav = document.getElementById("site-nav");
    const menuToggle = document.getElementById("menu-toggle");
    if (siteNav && siteNav.classList.contains("open")) {
      siteNav.classList.remove("open");
      if (menuToggle) menuToggle.setAttribute("aria-expanded", "false");
    }
    lastFocusedElement = document.activeElement;
    drawer.classList.add("open");
    overlay.classList.add("show");
    drawer.setAttribute("aria-hidden", "false");
    if (openCartBtn) openCartBtn.setAttribute("aria-expanded", "true");
    if (closeCartBtn) closeCartBtn.focus();
  }

  function closeCart() {
    if (!drawer.classList.contains("open")) return;
    drawer.classList.remove("open");
    overlay.classList.remove("show");
    drawer.setAttribute("aria-hidden", "true");
    if (openCartBtn) openCartBtn.setAttribute("aria-expanded", "false");
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
    }
  }

  function openProductModal(productId) {
    const product = Store.getProductById(productId);
    if (!product || !modalBackdrop) return;

    lastFocusedElement = document.activeElement;
    modalProductId = product.id;
    modalQuantity = 1;

    modalCategory.textContent = product.category;
    modalTitle.textContent = product.name;
    modalPrice.textContent = Store.formatMoney(product.price);
    if (modalColours) {
      modalColours.textContent = product.colours || "Pending confirmation";
    }
    if (modalSizes) {
      modalSizes.textContent = product.sizes || "Pending confirmation";
    }
    modalDescription.textContent = product.description || "Description pending confirmation.";
    modalQtyValue.textContent = "1";

    if (modalSampleNote) {
      modalSampleNote.textContent = !product.image
        ? "Product photo pending confirmation from store assets."
        : "";
      modalSampleNote.hidden = Boolean(product.image);
    }

    const esc = Store.escapeHtml;
    modalMedia.innerHTML = product.image
      ? '<img src="' + esc(product.image) + '" alt="' + esc(product.name) + '">' +
        '<div class="product-visual product-visual-fallback" hidden>' + esc(product.symbol || "AL") + "</div>"
      : '<div class="product-visual">' + esc(product.symbol || "AL") + "</div>";

    Store.bindImageFallbacks(modalMedia);

    modalBackdrop.classList.add("open");
    modalBackdrop.setAttribute("aria-hidden", "false");
    if (closeModalBtn) closeModalBtn.focus();
  }

  function closeProductModal() {
    if (!modalBackdrop || !modalBackdrop.classList.contains("open")) return;
    modalBackdrop.classList.remove("open");
    modalBackdrop.setAttribute("aria-hidden", "true");
    modalProductId = null;
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
    }
  }

  function resetFilters() {
    activeCategory = "All";
    searchQuery = "";
    if (searchInput) searchInput.value = "";
    if (clearSearchBtn) clearSearchBtn.hidden = true;
    document.querySelectorAll(".filter").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.category === "All");
    });
    renderProducts();
  }

  // Event Listeners: Category Filters & Live Search
  if (filtersEl) {
    filtersEl.addEventListener("click", function (event) {
      const btn = event.target.closest("[data-category]");
      if (!btn) return;
      activeCategory = btn.dataset.category;
      filtersEl.querySelectorAll(".filter").forEach(function (b) {
        b.classList.toggle("active", b === btn);
      });
      renderProducts();
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", function () {
      searchQuery = searchInput.value;
      if (clearSearchBtn) {
        clearSearchBtn.hidden = searchQuery.trim().length === 0;
      }
      renderProducts();
    });
  }

  if (clearSearchBtn) {
    clearSearchBtn.addEventListener("click", function () {
      searchQuery = "";
      if (searchInput) {
        searchInput.value = "";
        searchInput.focus();
      }
      clearSearchBtn.hidden = true;
      renderProducts();
    });
  }

  // Event Listeners: Product Grid (Add to Cart, Open Details Modal, Reset Filters, Retry)
  grid.addEventListener("click", function (event) {
    if (event.target.closest("#retry-catalog-btn")) {
      initCatalog(true);
      return;
    }

    const addBtn = event.target.closest("[data-add]");
    if (addBtn) {
      addToCart(addBtn.dataset.add, 1);
      return;
    }

    const detailTrigger = event.target.closest("[data-open-product]");
    if (detailTrigger) {
      openProductModal(detailTrigger.dataset.openProduct);
      return;
    }

    if (event.target.closest("#reset-filters-btn")) {
      resetFilters();
    }
  });

  grid.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    const imageCard = event.target.closest(".product-image[data-open-product]");
    if (imageCard) {
      event.preventDefault();
      openProductModal(imageCard.dataset.openProduct);
    }
  });

  // Event Listeners: Product Modal
  if (closeModalBtn) closeModalBtn.addEventListener("click", closeProductModal);
  if (modalBackdrop) {
    modalBackdrop.addEventListener("click", function (event) {
      if (event.target === modalBackdrop) closeProductModal();
    });
  }
  if (modalQtyMinus) {
    modalQtyMinus.addEventListener("click", function () {
      modalQuantity = Math.max(1, modalQuantity - 1);
      modalQtyValue.textContent = String(modalQuantity);
    });
  }
  if (modalQtyPlus) {
    modalQtyPlus.addEventListener("click", function () {
      modalQuantity = Math.min(99, modalQuantity + 1);
      modalQtyValue.textContent = String(modalQuantity);
    });
  }
  if (modalAddBtn) {
    modalAddBtn.addEventListener("click", function () {
      if (!modalProductId) return;
      addToCart(modalProductId, modalQuantity);
      closeProductModal();
      openCart();
    });
  }

  // Event Listeners: Cart Drawer
  cartItemsEl.addEventListener("click", function (event) {
    if (event.target.closest("#retry-cart-catalog-btn")) {
      initCatalog(true);
      return;
    }

    const qtyBtn = event.target.closest("[data-qty]");
    if (qtyBtn) {
      cart = Store.changeCartItemQty(qtyBtn.dataset.qty, Number(qtyBtn.dataset.delta));
      renderCart();
      return;
    }

    const removeBtn = event.target.closest("[data-remove]");
    if (removeBtn) {
      cart = Store.removeCartItem(removeBtn.dataset.remove);
      renderCart();
      Store.showToast("Item removed from bag");
      return;
    }

    if (event.target.closest("#continue-shopping")) {
      closeCart();
    }
  });

  if (openCartBtn) openCartBtn.addEventListener("click", openCart);
  if (closeCartBtn) closeCartBtn.addEventListener("click", closeCart);
  if (overlay) overlay.addEventListener("click", closeCart);

  if (proceedCheckoutLink) {
    proceedCheckoutLink.addEventListener("click", function (event) {
      if (catalogState !== "ready") {
        event.preventDefault();
        Store.showToast(
          catalogState === "error"
            ? "Unable to verify items right now. Please try again."
            : "Loading your bag items. Please wait a moment."
        );
        return;
      }
      if (!Store.getCartSummary(cart).items.length) {
        event.preventDefault();
        Store.showToast("Your bag is empty. Add an item first.");
      }
    });
  }

  if (onlineCheckoutBtn) {
    onlineCheckoutBtn.addEventListener("click", function () {
      Store.showToast("Online payment is not connected yet. Proceed to checkout for WhatsApp ordering.");
    });
  }

  // Global Escape key handler for Cart Drawer and Product Modal
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (modalBackdrop && modalBackdrop.classList.contains("open")) {
      closeProductModal();
      return;
    }
    if (drawer && drawer.classList.contains("open")) {
      closeCart();
    }
  });

  async function initCatalog(force) {
    catalogState = "loading";
    renderProducts();
    renderCart();

    try {
      await Store.loadCatalog({ force: Boolean(force) });
      products = Store.getProducts();
      catalogState = "ready";
      renderCategoryFilters();

      const cartState = Store.loadCart();
      cart = cartState.items;
      renderProducts();
      renderCart();

      if (cartState.cleaned) {
        Store.showToast("Updated your bag to match current items.");
      }
    } catch {
      products = [];
      catalogState = "error";
      renderProducts();
      renderCart();
    }
  }

  // Initialize storefront
  Store.initSharedChrome();
  initCatalog(false);
})();
