// =============================================================================
// ABBYLUXEHAVEN — SECURE ADMIN AUTHENTICATION & PROTECTED DASHBOARD SHELL
// =============================================================================

(function () {
  const Store = window.AbbyStore;
  const Supabase = window.AbbySupabase;
  if (!Store || !Supabase) return;

  const checkingSection = document.getElementById("admin-auth-checking");
  const loginSection = document.getElementById("admin-login-section");
  const dashboardShell = document.getElementById("admin-dashboard-shell");

  const loginForm = document.getElementById("admin-login-form");
  const emailInput = document.getElementById("admin-email");
  const passwordInput = document.getElementById("admin-password");
  const togglePasswordBtn = document.getElementById("toggle-admin-password");
  const loginSubmitBtn = document.getElementById("admin-login-submit");
  const loginStatusBox = document.getElementById("admin-login-status");

  const userEmailEl = document.getElementById("admin-user-email");
  const signOutBtn = document.getElementById("admin-sign-out");
  const headerSignOutBtn = document.getElementById("header-sign-out");

  const refreshOverviewBtn = document.getElementById("refresh-overview-btn");
  const retryOverviewBtn = document.getElementById("retry-overview-btn");
  const overviewLoadingEl = document.getElementById("overview-loading");
  const overviewErrorEl = document.getElementById("overview-error");
  const overviewErrorMessageEl = document.getElementById("overview-error-message");
  const overviewContentEl = document.getElementById("overview-content");

  const statTotalProductsEl = document.getElementById("stat-total-products");
  const statProductsNoteEl = document.getElementById("stat-products-note");
  const statTotalCategoriesEl = document.getElementById("stat-total-categories");
  const statTotalOrdersEl = document.getElementById("stat-total-orders");
  const statPendingOrdersEl = document.getElementById("stat-pending-orders");
  const statCompletedOrdersEl = document.getElementById("stat-completed-orders");
  const statTotalSalesEl = document.getElementById("stat-total-sales");
  const statTotalSalesNoteEl = document.getElementById("stat-total-sales-note");
  const recentOrdersMetaEl = document.getElementById("recent-orders-meta");
  const recentOrdersContainer = document.getElementById("recent-orders-container");
  const productSummaryContainer = document.getElementById("product-summary-container");

  const tabButtons = document.querySelectorAll("[data-admin-tab]");
  const tabPanels = {
    overview: document.getElementById("admin-panel-overview"),
    products: document.getElementById("admin-panel-products"),
    categories: document.getElementById("admin-panel-categories"),
    orders: document.getElementById("admin-panel-orders")
  };

  // Products management DOM references
  const refreshProductsBtn = document.getElementById("refresh-products-btn");
  const openAddProductBtn = document.getElementById("open-add-product-btn");
  const adminProductSearchInput = document.getElementById("admin-product-search");
  const clearAdminSearchBtn = document.getElementById("clear-admin-search");
  const adminCategoryFilterSelect = document.getElementById("admin-product-category-filter");
  const adminStockFilterSelect = document.getElementById("admin-product-stock-filter");
  const adminProductsCountEl = document.getElementById("admin-products-count");
  const productsLoadingEl = document.getElementById("products-loading");
  const productsErrorEl = document.getElementById("products-error");
  const productsErrorMessageEl = document.getElementById("products-error-message");
  const retryProductsBtn = document.getElementById("retry-products-btn");
  const productsListContainer = document.getElementById("products-list-container");

  // Add / Edit Product Modal DOM references
  const productModal = document.getElementById("admin-product-modal");
  const closeProductModalBtn = document.getElementById("close-admin-product-modal");
  const cancelProductModalBtn = document.getElementById("cancel-admin-product-btn");
  const productModalEyebrow = document.getElementById("admin-product-modal-eyebrow");
  const productModalTitle = document.getElementById("admin-product-modal-title");
  const productForm = document.getElementById("admin-product-form");
  const productNameInput = document.getElementById("product-form-name");
  const productCategorySelect = document.getElementById("product-form-category");
  const productPriceInput = document.getElementById("product-form-price");
  const productColoursInput = document.getElementById("product-form-colours");
  const productSizesInput = document.getElementById("product-form-sizes");
  const productTagInput = document.getElementById("product-form-tag");
  const productSymbolInput = document.getElementById("product-form-symbol");
  const productDescInput = document.getElementById("product-form-description");
  const productInStockInput = document.getElementById("product-form-instock");
  const productImageFileInput = document.getElementById("product-form-image-file");
  const productImagePreviewEl = document.getElementById("product-image-preview");
  const clearProductImageBtn = document.getElementById("clear-product-image-btn");
  const productFormStatusBox = document.getElementById("admin-product-form-status");
  const saveProductBtn = document.getElementById("save-admin-product-btn");

  // Delete Confirmation Modal DOM references
  const deleteModal = document.getElementById("admin-delete-modal");
  const closeDeleteModalBtn = document.getElementById("close-admin-delete-modal");
  const cancelDeleteBtn = document.getElementById("cancel-delete-product-btn");
  const confirmDeleteBtn = document.getElementById("confirm-delete-product-btn");
  const deleteProductNameEl = document.getElementById("delete-product-name");
  const deleteStatusBox = document.getElementById("admin-delete-status");

  let isAuthenticating = false;
  let isSigningOut = false;
  let isLoadingOverview = false;

  let adminProducts = [];
  let adminCategories = [];
  let productsState = "idle"; // "idle" | "loading" | "ready" | "error"
  let isLoadingProducts = false;
  let productSearchQuery = "";
  let productCategoryFilter = "All";
  let productStockFilter = "All";
  let isSavingProduct = false;
  let isDeletingProduct = false;
  const togglingStockIds = new Set();

  let editingProductId = null;
  let formExistingImageUrl = "";
  let formRemoveExistingImage = false;
  let formSelectedFile = null;
  let formPreviewObjectUrl = null;
  let deletingProductTarget = null;
  let lastProductFocusEl = null;

  // Categories management DOM references
  const refreshCategoriesBtn = document.getElementById("refresh-categories-btn");
  const openAddCategoryBtn = document.getElementById("open-add-category-btn");
  const adminCategorySearchInput = document.getElementById("admin-category-search");
  const clearAdminCategorySearchBtn = document.getElementById("clear-admin-category-search");
  const adminCategoriesCountEl = document.getElementById("admin-categories-count");
  const categoriesLoadingEl = document.getElementById("categories-loading");
  const categoriesErrorEl = document.getElementById("categories-error");
  const categoriesErrorMessageEl = document.getElementById("categories-error-message");
  const retryCategoriesBtn = document.getElementById("retry-categories-btn");
  const categoriesListContainer = document.getElementById("categories-list-container");

  // Category Add / Edit Modal DOM references
  const categoryModal = document.getElementById("admin-category-modal");
  const closeCategoryModalBtn = document.getElementById("close-admin-category-modal");
  const cancelCategoryModalBtn = document.getElementById("cancel-admin-category-btn");
  const categoryModalEyebrow = document.getElementById("admin-category-modal-eyebrow");
  const categoryModalTitle = document.getElementById("admin-category-modal-title");
  const categoryForm = document.getElementById("admin-category-form");
  const categoryNameInput = document.getElementById("category-form-name");
  const categorySortInput = document.getElementById("category-form-sort");
  const categoryRenameNoteEl = document.getElementById("category-rename-note");
  const categoryFormStatusBox = document.getElementById("admin-category-form-status");
  const saveCategoryBtn = document.getElementById("save-admin-category-btn");

  // Category Delete Modal DOM references
  const deleteCategoryModal = document.getElementById("admin-delete-category-modal");
  const closeDeleteCategoryModalBtn = document.getElementById("close-admin-delete-category-modal");
  const cancelDeleteCategoryBtn = document.getElementById("cancel-delete-category-btn");
  const confirmDeleteCategoryBtn = document.getElementById("confirm-delete-category-btn");
  const deleteCategoryNameEl = document.getElementById("delete-category-name");
  const deleteCategoryConfirmCopyEl = document.getElementById("delete-category-confirm-copy");
  const deleteCategoryBlockedBox = document.getElementById("delete-category-blocked");
  const deleteCategoryBlockedMsgEl = document.getElementById("delete-category-blocked-message");
  const deleteCategoryStatusBox = document.getElementById("admin-delete-category-status");

  let categoriesState = "idle"; // "idle" | "loading" | "ready" | "error"
  let isLoadingCategories = false;
  let categorySearchQuery = "";
  let isSavingCategory = false;
  let isDeletingCategory = false;
  let editingCategoryTarget = null;
  let deletingCategoryTarget = null;
  let lastCategoryFocusEl = null;

  function setFieldError(inputEl, errorId, message) {
    const errorEl = document.getElementById(errorId);
    if (errorEl) {
      errorEl.textContent = message || "";
    }
    if (inputEl) {
      inputEl.classList.toggle("input-invalid", Boolean(message));
      inputEl.setAttribute("aria-invalid", message ? "true" : "false");
    }
  }

  function setLoginStatus(type, message) {
    if (!loginStatusBox) return;
    if (!message) {
      loginStatusBox.hidden = true;
      loginStatusBox.textContent = "";
      loginStatusBox.classList.remove("is-error", "is-success");
      return;
    }
    loginStatusBox.textContent = message;
    loginStatusBox.classList.remove("is-error", "is-success");
    loginStatusBox.classList.add(type === "success" ? "is-success" : "is-error");
    loginStatusBox.hidden = false;
  }

  function resetPasswordVisibility() {
    if (!passwordInput || !togglePasswordBtn) return;
    passwordInput.type = "password";
    togglePasswordBtn.textContent = "Show";
    togglePasswordBtn.setAttribute("aria-label", "Show password");
    togglePasswordBtn.setAttribute("aria-pressed", "false");
  }

  function activateTab(tabName) {
    const target = Object.prototype.hasOwnProperty.call(tabPanels, tabName) ? tabName : "overview";
    tabButtons.forEach(function (btn) {
      const active = btn.dataset.adminTab === target;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    Object.keys(tabPanels).forEach(function (key) {
      const panel = tabPanels[key];
      if (panel) {
        panel.hidden = key !== target;
      }
    });

    if (
      target === "products" &&
      dashboardShell &&
      !dashboardShell.hidden &&
      (productsState === "idle" || productsState === "error")
    ) {
      loadProductsData({ verifySession: false });
    }

    if (
      target === "categories" &&
      dashboardShell &&
      !dashboardShell.hidden &&
      (categoriesState === "idle" || categoriesState === "error")
    ) {
      loadCategoriesData({ verifySession: false });
    }
  }

  function setOverviewState(stateName, errorMessage) {
    if (overviewLoadingEl) overviewLoadingEl.hidden = stateName !== "loading";
    if (overviewErrorEl) overviewErrorEl.hidden = stateName !== "error";
    if (overviewContentEl) overviewContentEl.hidden = stateName !== "ready";
    if (overviewErrorMessageEl && stateName === "error") {
      overviewErrorMessageEl.textContent =
        errorMessage || "Unable to fetch store overview data from Supabase. Please try again.";
    }
  }

  function resetOverviewUI() {
    if (statTotalProductsEl) statTotalProductsEl.textContent = "0";
    if (statProductsNoteEl) statProductsNoteEl.textContent = "All catalogue items";
    if (statTotalCategoriesEl) statTotalCategoriesEl.textContent = "0";
    if (statTotalOrdersEl) statTotalOrdersEl.textContent = "0";
    if (statPendingOrdersEl) statPendingOrdersEl.textContent = "0";
    if (statCompletedOrdersEl) statCompletedOrdersEl.textContent = "0";
    if (statTotalSalesEl) {
      statTotalSalesEl.textContent = "Not tracked";
      statTotalSalesEl.classList.add("admin-stat-value-sm");
    }
    if (statTotalSalesNoteEl) {
      statTotalSalesNoteEl.textContent = "Requires verified paid order records";
    }
    if (recentOrdersMetaEl) recentOrdersMetaEl.textContent = "";
    if (recentOrdersContainer) recentOrdersContainer.innerHTML = "";
    if (productSummaryContainer) productSummaryContainer.innerHTML = "";
    setOverviewState("loading");
  }

  function formatOrderDate(isoValue) {
    if (!isoValue) return "Date unavailable";
    const date = new Date(isoValue);
    if (Number.isNaN(date.getTime())) return "Date unavailable";
    try {
      return new Intl.DateTimeFormat("en-NG", {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
    } catch {
      return date.toLocaleString();
    }
  }

  function getSafeOrderStatus(rawStatus) {
    const allowed = ["pending", "confirmed", "processing", "dispatched", "delivered", "cancelled"];
    const normalized = String(rawStatus || "pending").trim().toLowerCase();
    const safeSlug = allowed.indexOf(normalized) !== -1 ? normalized : "unknown";
    const label = safeSlug === "unknown"
      ? String(rawStatus || "Unknown").trim()
      : safeSlug.charAt(0).toUpperCase() + safeSlug.slice(1);
    return { slug: safeSlug, label: label };
  }

  function renderRecentOrders(orders) {
    if (!recentOrdersContainer) return;
    const esc = Store.escapeHtml;
    const recent = orders.slice(0, 5);

    if (recentOrdersMetaEl) {
      recentOrdersMetaEl.textContent = orders.length
        ? "Showing latest " + recent.length + " of " + orders.length
        : "0 orders";
    }

    if (!recent.length) {
      recentOrdersContainer.innerHTML =
        '<div class="admin-empty-block">' +
        "<p><strong>No customer orders yet.</strong></p>" +
        "<p>Orders placed through checkout will appear here automatically.</p>" +
        "</div>";
      return;
    }

    const rowsHtml = recent.map(function (order) {
      const status = getSafeOrderStatus(order && order.order_status);
      const ref = esc((order && order.order_ref) || "—");
      const customer = esc((order && order.customer_name) || "Customer");
      const dateStr = esc(formatOrderDate(order && order.created_at));
      const totalStr = esc(Store.formatMoney(order && order.total));

      return (
        "<tr>" +
        '<td data-label="Order Ref"><span class="admin-order-ref">' + ref + "</span></td>" +
        '<td data-label="Customer">' + customer + "</td>" +
        '<td data-label="Date">' + dateStr + "</td>" +
        '<td data-label="Total"><strong>' + totalStr + "</strong></td>" +
        '<td data-label="Status"><span class="admin-status-badge status-' + esc(status.slug) + '">' + esc(status.label) + "</span></td>" +
        "</tr>"
      );
    }).join("");

    recentOrdersContainer.innerHTML =
      '<div class="admin-table-wrap">' +
      '<table class="admin-orders-table">' +
      "<thead><tr>" +
      "<th>Order Ref</th>" +
      "<th>Customer</th>" +
      "<th>Date</th>" +
      "<th>Total</th>" +
      "<th>Status</th>" +
      "</tr></thead>" +
      "<tbody>" + rowsHtml + "</tbody>" +
      "</table>" +
      "</div>";
  }

  function renderProductSummary(products) {
    if (!productSummaryContainer) return;
    const esc = Store.escapeHtml;
    const inStock = products.filter(function (p) { return p && p.in_stock === true; });
    const outOfStock = products.filter(function (p) { return p && p.in_stock !== true; });

    const statsBar =
      '<div class="admin-summary-metrics">' +
      '<div class="admin-summary-metric">' +
      "<span>Available (In stock)</span>" +
      "<strong>" + esc(String(inStock.length)) + "</strong>" +
      "</div>" +
      '<div class="admin-summary-metric">' +
      "<span>Out of stock</span>" +
      "<strong>" + esc(String(outOfStock.length)) + "</strong>" +
      "</div>" +
      "</div>";

    if (!products.length) {
      productSummaryContainer.innerHTML =
        statsBar +
        '<div class="admin-empty-block">' +
        "<p><strong>No products listed yet.</strong></p>" +
        "<p>Products added to Supabase will be summarised here.</p>" +
        "</div>";
      return;
    }

    if (!outOfStock.length) {
      productSummaryContainer.innerHTML =
        statsBar +
        '<p class="admin-summary-ok">All ' + esc(String(inStock.length)) + " listed products are currently in stock.</p>";
      return;
    }

    const previewItems = outOfStock.slice(0, 6).map(function (product) {
      return (
        "<li>" +
        "<div>" +
        "<strong>" + esc(product.name || "Unnamed product") + "</strong>" +
        "<small>" + esc(product.category || "Uncategorised") + "</small>" +
        "</div>" +
        "<span>" + esc(Store.formatMoney(product.price)) + "</span>" +
        "</li>"
      );
    }).join("");

    const extraNote = outOfStock.length > 6
      ? '<p class="admin-summary-extra">+ ' + esc(String(outOfStock.length - 6)) + " more out-of-stock items</p>"
      : "";

    productSummaryContainer.innerHTML =
      statsBar +
      '<p class="admin-summary-subhead">Out-of-stock items</p>' +
      '<ul class="admin-stock-list">' + previewItems + "</ul>" +
      extraNote;
  }

  function renderOverviewData(products, categories, orders) {
    const inStockCount = products.filter(function (p) { return p && p.in_stock === true; }).length;
    const outOfStockCount = products.length - inStockCount;
    const pendingCount = orders.filter(function (o) { return o && o.order_status === "pending"; }).length;
    const completedCount = orders.filter(function (o) { return o && o.order_status === "delivered"; }).length;

    const paidOrders = orders.filter(function (o) {
      return o && o.payment_status === "paid" && o.order_status !== "cancelled";
    });

    if (statTotalProductsEl) statTotalProductsEl.textContent = String(products.length);
    if (statProductsNoteEl) {
      statProductsNoteEl.textContent = inStockCount + " in stock · " + outOfStockCount + " out of stock";
    }
    if (statTotalCategoriesEl) statTotalCategoriesEl.textContent = String(categories.length);
    if (statTotalOrdersEl) statTotalOrdersEl.textContent = String(orders.length);
    if (statPendingOrdersEl) statPendingOrdersEl.textContent = String(pendingCount);
    if (statCompletedOrdersEl) statCompletedOrdersEl.textContent = String(completedCount);

    if (statTotalSalesEl && statTotalSalesNoteEl) {
      if (paidOrders.length > 0) {
        const verifiedSales = paidOrders.reduce(function (sum, order) {
          const val = Number(order.total);
          return sum + (Number.isFinite(val) && val >= 0 ? val : 0);
        }, 0);
        statTotalSalesEl.textContent = Store.formatMoney(verifiedSales);
        statTotalSalesEl.classList.remove("admin-stat-value-sm");
        statTotalSalesNoteEl.textContent = paidOrders.length === orders.length
          ? "Verified paid orders (" + paidOrders.length + ")"
          : "Verified paid orders only (" + paidOrders.length + " of " + orders.length + ")";
      } else {
        statTotalSalesEl.textContent = "Not tracked";
        statTotalSalesEl.classList.add("admin-stat-value-sm");
        statTotalSalesNoteEl.textContent = orders.length
          ? "WhatsApp orders remain unpaid until payment verification is enabled"
          : "Requires verified paid order records";
      }
    }

    renderRecentOrders(orders);
    renderProductSummary(products);
    setOverviewState("ready");
  }

  async function loadOverviewData(options) {
    if (isLoadingOverview) return;
    if (!dashboardShell || dashboardShell.hidden) return;

    const shouldVerifySession = Boolean(options && options.verifySession);
    isLoadingOverview = true;
    setOverviewState("loading");

    if (refreshOverviewBtn) {
      refreshOverviewBtn.disabled = true;
      refreshOverviewBtn.textContent = "Refreshing...";
    }

    try {
      if (shouldVerifySession) {
        const verification = await Supabase.verifyAdminSession();
        if (!verification || !verification.authenticated || !verification.isAdmin || !verification.user) {
          showView("login");
          setLoginStatus("error", "Your administrator session has expired. Please sign in again.");
          return;
        }
      }

      const results = await Promise.all([
        Supabase.fetchProducts(true),
        Supabase.fetchCategories(),
        Supabase.fetchOrders()
      ]);

      const products = results[0];
      const categories = results[1];
      const orders = results[2];

      if (!Array.isArray(products) || !Array.isArray(categories) || !Array.isArray(orders)) {
        throw new Error("Unexpected response format from Supabase.");
      }

      renderOverviewData(products, categories, orders);
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        await Supabase.signOut().catch(function () {});
        showView("login");
        setLoginStatus("error", "Your administrator session is no longer valid. Please sign in again.");
        return;
      }
      setOverviewState(
        "error",
        "Unable to fetch overview data from Supabase right now. Please check your connection and try again."
      );
    } finally {
      isLoadingOverview = false;
      if (refreshOverviewBtn) {
        refreshOverviewBtn.disabled = false;
        refreshOverviewBtn.textContent = "Refresh data";
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Stage 3: Product Management
  // ---------------------------------------------------------------------------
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

  function setStatusBox(box, type, message) {
    if (!box) return;
    if (!message) {
      box.hidden = true;
      box.textContent = "";
      box.classList.remove("is-error", "is-success");
      return;
    }
    box.textContent = message;
    box.classList.remove("is-error", "is-success");
    box.classList.add(type === "success" ? "is-success" : "is-error");
    box.hidden = false;
  }

  function revokePreviewObjectUrl() {
    if (formPreviewObjectUrl) {
      URL.revokeObjectURL(formPreviewObjectUrl);
      formPreviewObjectUrl = null;
    }
  }

  function setProductsState(stateName, errorMessage) {
    productsState = stateName;
    if (productsLoadingEl) productsLoadingEl.hidden = stateName !== "loading";
    if (productsErrorEl) productsErrorEl.hidden = stateName !== "error";
    if (productsListContainer) productsListContainer.hidden = stateName !== "ready";
    if (openAddProductBtn) openAddProductBtn.disabled = stateName !== "ready";
    if (productsErrorMessageEl && stateName === "error") {
      productsErrorMessageEl.textContent =
        errorMessage || "Unable to fetch products from Supabase right now. Please try again.";
    }
    if (stateName === "loading" && adminProductsCountEl) {
      adminProductsCountEl.textContent = "Loading products...";
    } else if (stateName === "error" && adminProductsCountEl) {
      adminProductsCountEl.textContent = "Unable to load products";
    }
  }

  function populateCategorySelects() {
    const names = adminCategories
      .map(function (c) { return c && c.name ? String(c.name).trim() : ""; })
      .filter(Boolean);

    if (adminCategoryFilterSelect) {
      const previous = productCategoryFilter;
      adminCategoryFilterSelect.innerHTML = "";
      const allOpt = document.createElement("option");
      allOpt.value = "All";
      allOpt.textContent = "All categories";
      adminCategoryFilterSelect.appendChild(allOpt);

      names.forEach(function (name) {
        const opt = document.createElement("option");
        opt.value = name;
        opt.textContent = name;
        adminCategoryFilterSelect.appendChild(opt);
      });

      if (previous !== "All" && names.indexOf(previous) !== -1) {
        adminCategoryFilterSelect.value = previous;
      } else {
        productCategoryFilter = "All";
        adminCategoryFilterSelect.value = "All";
      }
    }

    if (productCategorySelect) {
      const currentVal = productCategorySelect.value;
      productCategorySelect.innerHTML = "";
      const placeholderOpt = document.createElement("option");
      placeholderOpt.value = "";
      placeholderOpt.textContent = names.length ? "Select category" : "No categories available";
      productCategorySelect.appendChild(placeholderOpt);

      names.forEach(function (name) {
        const opt = document.createElement("option");
        opt.value = name;
        opt.textContent = name;
        productCategorySelect.appendChild(opt);
      });

      if (currentVal && names.indexOf(currentVal) !== -1) {
        productCategorySelect.value = currentVal;
      }
    }
  }

  function getFilteredAdminProducts() {
    const query = productSearchQuery.trim().toLowerCase();
    return adminProducts.filter(function (product) {
      if (!product) return false;
      if (productCategoryFilter !== "All" && product.category !== productCategoryFilter) {
        return false;
      }
      if (productStockFilter === "in_stock" && product.in_stock !== true) {
        return false;
      }
      if (productStockFilter === "out_of_stock" && product.in_stock === true) {
        return false;
      }
      if (!query) return true;

      const haystack = (
        (product.name || "") + " " +
        (product.category || "") + " " +
        (product.colours || "") + " " +
        (product.sizes || "") + " " +
        (product.description || "") + " " +
        (product.tag || "")
      ).toLowerCase();
      return haystack.indexOf(query) !== -1;
    });
  }

  function resetAdminProductFilters() {
    productSearchQuery = "";
    productCategoryFilter = "All";
    productStockFilter = "All";
    if (adminProductSearchInput) adminProductSearchInput.value = "";
    if (clearAdminSearchBtn) clearAdminSearchBtn.hidden = true;
    if (adminCategoryFilterSelect) adminCategoryFilterSelect.value = "All";
    if (adminStockFilterSelect) adminStockFilterSelect.value = "All";
    renderProductsList();
  }

  function renderProductsList() {
    if (!productsListContainer || productsState !== "ready") return;
    const esc = Store.escapeHtml;
    const visible = getFilteredAdminProducts();

    if (adminProductsCountEl) {
      if (!adminProducts.length) {
        adminProductsCountEl.textContent = "0 products in catalogue";
      } else {
        adminProductsCountEl.textContent =
          "Showing " + visible.length + " of " + adminProducts.length +
          (adminProducts.length === 1 ? " product" : " products");
      }
    }

    if (!adminProducts.length) {
      productsListContainer.innerHTML =
        '<div class="admin-card admin-empty-block">' +
        "<p><strong>No products in the catalogue yet.</strong></p>" +
        "<p>Add your first product to make it available to the storefront.</p>" +
        '<button type="button" class="button button-gold admin-empty-cta" id="empty-add-product-btn">+ Add product</button>' +
        "</div>";
      return;
    }

    if (!visible.length) {
      productsListContainer.innerHTML =
        '<div class="admin-card admin-empty-block">' +
        "<p><strong>No products matched your current filters.</strong></p>" +
        "<p>Try another search term, category, or stock status filter.</p>" +
        '<button type="button" class="button button-outline admin-empty-cta" id="reset-admin-product-filters-btn">Reset filters</button>' +
        "</div>";
      return;
    }

    const rowsHtml = visible.map(function (product) {
      const id = String(product.id || "");
      const safeImage = sanitizeImageUrl(product.image_url);
      const thumbHtml = Store.renderThumbHtml({
        image: safeImage,
        name: product.name || "Product",
        symbol: product.symbol || "AL"
      });
      const inStock = product.in_stock === true;
      const isToggling = togglingStockIds.has(id);
      const metaParts = [];
      if (product.colours) metaParts.push("Colours: " + product.colours);
      if (product.sizes) metaParts.push("Sizes: " + product.sizes);
      if (product.tag) metaParts.push("Tag: " + product.tag);

      return (
        "<tr>" +
        '<td data-label="Product">' +
        '<div class="admin-product-cell">' +
        '<div class="cart-thumb admin-product-thumb">' + thumbHtml + "</div>" +
        '<div class="admin-product-meta">' +
        "<strong>" + esc(product.name || "Unnamed product") + "</strong>" +
        (metaParts.length ? "<small>" + esc(metaParts.join(" · ")) + "</small>" : "") +
        "</div>" +
        "</div>" +
        "</td>" +
        '<td data-label="Category">' + esc(product.category || "—") + "</td>" +
        '<td data-label="Price"><strong>' + esc(Store.formatMoney(product.price)) + "</strong></td>" +
        '<td data-label="Stock">' +
        '<span class="admin-status-badge ' + (inStock ? "status-in-stock" : "status-out-of-stock") + '">' +
        (inStock ? "In stock" : "Out of stock") +
        "</span>" +
        "</td>" +
        '<td data-label="Actions">' +
        '<div class="admin-row-actions">' +
        '<button type="button" class="details-button admin-stock-toggle-btn" data-toggle-stock="' + esc(id) + '"' +
        (isToggling ? " disabled" : "") + ">" +
        (isToggling ? "Updating..." : (inStock ? "Mark out of stock" : "Mark in stock")) +
        "</button>" +
        '<button type="button" class="details-button" data-edit-product="' + esc(id) + '">Edit</button>' +
        '<button type="button" class="details-button admin-btn-danger-outline" data-delete-product="' + esc(id) + '">Delete</button>' +
        "</div>" +
        "</td>" +
        "</tr>"
      );
    }).join("");

    productsListContainer.innerHTML =
      '<div class="admin-card admin-section-card">' +
      '<div class="admin-table-wrap">' +
      '<table class="admin-orders-table admin-products-table">' +
      "<thead><tr>" +
      "<th>Product</th>" +
      "<th>Category</th>" +
      "<th>Price</th>" +
      "<th>Stock</th>" +
      "<th>Actions</th>" +
      "</tr></thead>" +
      "<tbody>" + rowsHtml + "</tbody>" +
      "</table>" +
      "</div>" +
      "</div>";

    Store.bindImageFallbacks(productsListContainer);
  }

  async function loadProductsData(options) {
    if (isLoadingProducts) return;
    if (!dashboardShell || dashboardShell.hidden) return;

    const shouldVerifySession = Boolean(options && options.verifySession);
    isLoadingProducts = true;
    setProductsState("loading");

    if (refreshProductsBtn) {
      refreshProductsBtn.disabled = true;
      refreshProductsBtn.textContent = "Refreshing...";
    }

    try {
      if (shouldVerifySession) {
        const verification = await Supabase.verifyAdminSession();
        if (!verification || !verification.authenticated || !verification.isAdmin || !verification.user) {
          showView("login");
          setLoginStatus("error", "Your administrator session has expired. Please sign in again.");
          return;
        }
      }

      const results = await Promise.all([
        Supabase.fetchProducts(true),
        Supabase.fetchCategories()
      ]);

      const products = results[0];
      const categories = results[1];

      if (!Array.isArray(products) || !Array.isArray(categories)) {
        throw new Error("Unexpected response format from Supabase.");
      }

      adminProducts = products;
      adminCategories = categories;
      populateCategorySelects();
      setProductsState("ready");
      renderProductsList();
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        await Supabase.signOut().catch(function () {});
        showView("login");
        setLoginStatus("error", "Your administrator session is no longer valid. Please sign in again.");
        return;
      }
      setProductsState(
        "error",
        "Unable to fetch products from Supabase right now. Please check your connection and try again."
      );
    } finally {
      isLoadingProducts = false;
      if (refreshProductsBtn) {
        refreshProductsBtn.disabled = false;
        refreshProductsBtn.textContent = "Refresh";
      }
    }
  }

  function renderProductImagePreview() {
    if (!productImagePreviewEl) return;
    const esc = Store.escapeHtml;

    if (formPreviewObjectUrl) {
      productImagePreviewEl.innerHTML = '<img src="' + esc(formPreviewObjectUrl) + '" alt="Selected product preview">';
      if (clearProductImageBtn) {
        clearProductImageBtn.hidden = false;
        clearProductImageBtn.textContent = "Clear selected file";
      }
      return;
    }

    const safeExisting = !formRemoveExistingImage ? sanitizeImageUrl(formExistingImageUrl) : "";
    if (safeExisting) {
      productImagePreviewEl.innerHTML = '<img src="' + esc(safeExisting) + '" alt="Current product image">';
      Store.bindImageFallbacks(productImagePreviewEl);
      if (clearProductImageBtn) {
        clearProductImageBtn.hidden = false;
        clearProductImageBtn.textContent = "Remove image";
      }
      return;
    }

    productImagePreviewEl.innerHTML = "<span>No image selected</span>";
    if (clearProductImageBtn) {
      clearProductImageBtn.hidden = true;
    }
  }

  function validateSelectedImageFile(file) {
    if (!file) {
      setFieldError(productImageFileInput, "error-product-image", "");
      return true;
    }
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"];
    if (!file.type || allowedTypes.indexOf(file.type.toLowerCase()) === -1) {
      setFieldError(
        productImageFileInput,
        "error-product-image",
        "Please select a JPG, PNG, WebP, GIF, or SVG image."
      );
      return false;
    }
    const maxBytes = 5 * 1024 * 1024;
    if (!Number.isFinite(file.size) || file.size <= 0 || file.size > maxBytes) {
      setFieldError(
        productImageFileInput,
        "error-product-image",
        "Image must be non-empty and 5 MB or smaller."
      );
      return false;
    }
    setFieldError(productImageFileInput, "error-product-image", "");
    return true;
  }

  function validateProductFormField(fieldKey) {
    if (fieldKey === "name" && productNameInput) {
      const val = productNameInput.value.trim();
      if (!val) {
        setFieldError(productNameInput, "error-product-name", "Please enter a product name.");
        return false;
      }
      if (val.length > 160) {
        setFieldError(productNameInput, "error-product-name", "Product name must be 160 characters or fewer.");
        return false;
      }
      setFieldError(productNameInput, "error-product-name", "");
      return true;
    }

    if (fieldKey === "category" && productCategorySelect) {
      const val = productCategorySelect.value.trim();
      const validNames = adminCategories.map(function (c) { return c && c.name ? String(c.name).trim() : ""; });
      if (!val || validNames.indexOf(val) === -1) {
        setFieldError(productCategorySelect, "error-product-category", "Please select a valid category.");
        return false;
      }
      setFieldError(productCategorySelect, "error-product-category", "");
      return true;
    }

    if (fieldKey === "price" && productPriceInput) {
      const raw = productPriceInput.value.trim();
      if (!/^\d+$/.test(raw)) {
        setFieldError(productPriceInput, "error-product-price", "Enter a whole price in Nigerian Naira (0 or greater).");
        return false;
      }
      const num = Number(raw);
      if (!Number.isSafeInteger(num) || num < 0 || num > 2147483647) {
        setFieldError(productPriceInput, "error-product-price", "Price must be between 0 and 2,147,483,647.");
        return false;
      }
      setFieldError(productPriceInput, "error-product-price", "");
      return true;
    }

    if (fieldKey === "image") {
      return validateSelectedImageFile(formSelectedFile);
    }

    return true;
  }

  function validateProductForm() {
    const checks = [
      { key: "name", el: productNameInput },
      { key: "category", el: productCategorySelect },
      { key: "price", el: productPriceInput },
      { key: "image", el: productImageFileInput }
    ];
    let firstInvalid = null;
    let allValid = true;
    checks.forEach(function (item) {
      const ok = validateProductFormField(item.key);
      if (!ok) {
        allValid = false;
        if (!firstInvalid) firstInvalid = item.el;
      }
    });
    if (firstInvalid && typeof firstInvalid.focus === "function") {
      firstInvalid.focus();
    }
    return allValid;
  }

  function openProductModal(product) {
    if (!productModal || !productForm) return;
    lastProductFocusEl = document.activeElement;
    populateCategorySelects();

    revokePreviewObjectUrl();
    formSelectedFile = null;
    formRemoveExistingImage = false;
    if (productImageFileInput) productImageFileInput.value = "";
    setStatusBox(productFormStatusBox, "", "");
    setFieldError(productNameInput, "error-product-name", "");
    setFieldError(productCategorySelect, "error-product-category", "");
    setFieldError(productPriceInput, "error-product-price", "");
    setFieldError(productImageFileInput, "error-product-image", "");

    if (product && product.id) {
      editingProductId = String(product.id);
      formExistingImageUrl = String(product.image_url || "").trim();
      if (productModalEyebrow) productModalEyebrow.textContent = "EDIT PRODUCT";
      if (productModalTitle) productModalTitle.textContent = "Update product";
      if (saveProductBtn) saveProductBtn.textContent = "Save changes";

      if (productNameInput) productNameInput.value = product.name || "";
      if (productCategorySelect) productCategorySelect.value = product.category || "";
      if (productPriceInput) productPriceInput.value = product.price != null ? String(product.price) : "";
      if (productColoursInput) productColoursInput.value = product.colours || "";
      if (productSizesInput) productSizesInput.value = product.sizes || "";
      if (productTagInput) productTagInput.value = product.tag || "";
      if (productSymbolInput) productSymbolInput.value = product.symbol || "AL";
      if (productDescInput) productDescInput.value = product.description || "";
      if (productInStockInput) productInStockInput.checked = product.in_stock === true;
    } else {
      editingProductId = null;
      formExistingImageUrl = "";
      if (productModalEyebrow) productModalEyebrow.textContent = "NEW PRODUCT";
      if (productModalTitle) productModalTitle.textContent = "Add product";
      if (saveProductBtn) saveProductBtn.textContent = "Create product";

      productForm.reset();
      if (productSymbolInput) productSymbolInput.value = "AL";
      if (productInStockInput) productInStockInput.checked = true;
    }

    renderProductImagePreview();
    productModal.classList.add("open");
    productModal.setAttribute("aria-hidden", "false");
    if (productNameInput) productNameInput.focus();
  }

  function closeProductModal(force) {
    if (!productModal || !productModal.classList.contains("open")) return;
    if (isSavingProduct && !force) return;

    productModal.classList.remove("open");
    productModal.setAttribute("aria-hidden", "true");
    editingProductId = null;
    formExistingImageUrl = "";
    formRemoveExistingImage = false;
    formSelectedFile = null;
    revokePreviewObjectUrl();
    if (productImageFileInput) productImageFileInput.value = "";
    setStatusBox(productFormStatusBox, "", "");

    if (!force && lastProductFocusEl && typeof lastProductFocusEl.focus === "function") {
      lastProductFocusEl.focus();
    }
    lastProductFocusEl = null;
  }

  function openDeleteModal(product) {
    if (!deleteModal || !product || !product.id) return;
    lastProductFocusEl = document.activeElement;
    deletingProductTarget = product;
    if (deleteProductNameEl) {
      deleteProductNameEl.textContent = product.name || product.id;
    }
    setStatusBox(deleteStatusBox, "", "");
    deleteModal.classList.add("open");
    deleteModal.setAttribute("aria-hidden", "false");
    if (cancelDeleteBtn) cancelDeleteBtn.focus();
  }

  function closeDeleteModal(force) {
    if (!deleteModal || !deleteModal.classList.contains("open")) return;
    if (isDeletingProduct && !force) return;

    deleteModal.classList.remove("open");
    deleteModal.setAttribute("aria-hidden", "true");
    deletingProductTarget = null;
    setStatusBox(deleteStatusBox, "", "");

    if (!force && lastProductFocusEl && typeof lastProductFocusEl.focus === "function") {
      lastProductFocusEl.focus();
    }
    lastProductFocusEl = null;
  }

  async function cleanupStorageImageIfUnused(imageUrl, excludeProductId) {
    if (!imageUrl || !Supabase.extractStorageObjectPath(imageUrl)) return true;
    try {
      const inUse = await Supabase.isImageUrlInUse(imageUrl, excludeProductId);
      if (inUse) return true;
      await Supabase.deleteProductImage(imageUrl);
      return true;
    } catch {
      return false;
    }
  }

  function formatProductWriteError(err, fallbackMsg) {
    if (!err) return fallbackMsg;
    if (err.status === 401 || err.status === 403) {
      return "Your administrator session is no longer authorised. Please sign in again.";
    }
    const raw = String(err.message || "");
    if (raw.toLowerCase().indexOf("products_category_fkey") !== -1) {
      return "Selected category does not exist in Supabase.";
    }
    if (raw.toLowerCase().indexOf("failed to fetch") !== -1) {
      return "Network error while contacting Supabase. Please check your connection.";
    }
    return raw || fallbackMsg;
  }

  async function handleToggleProductStock(productId) {
    if (!productId || togglingStockIds.has(productId)) return;
    const product = adminProducts.find(function (p) { return p && p.id === productId; });
    if (!product) return;

    const nextStock = product.in_stock !== true;
    togglingStockIds.add(productId);
    renderProductsList();

    try {
      const updatedRows = await Supabase.updateProduct(productId, { in_stock: nextStock });
      if (!Array.isArray(updatedRows) || !updatedRows.length) {
        throw new Error("Product record could not be updated.");
      }
      const updatedProduct = updatedRows[0];
      adminProducts = adminProducts.map(function (p) {
        return p && p.id === productId ? updatedProduct : p;
      });
      Store.showToast(nextStock ? "Marked as in stock" : "Marked as out of stock");
      loadOverviewData({ verifySession: false });
      if (categoriesState === "ready") {
        renderCategoriesList();
      }
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        await Supabase.signOut().catch(function () {});
        showView("login");
        setLoginStatus("error", "Your administrator session expired. Please sign in again.");
        return;
      }
      Store.showToast(formatProductWriteError(err, "Could not update stock status."));
    } finally {
      togglingStockIds.delete(productId);
      renderProductsList();
    }
  }

  async function handleProductFormSubmit(event) {
    event.preventDefault();
    if (isSavingProduct) return;

    setStatusBox(productFormStatusBox, "", "");
    if (!validateProductForm()) {
      setStatusBox(productFormStatusBox, "error", "Please complete all required product fields.");
      return;
    }

    isSavingProduct = true;
    const isEdit = Boolean(editingProductId);
    const targetId = editingProductId;
    const previousImageUrl = formExistingImageUrl;
    if (saveProductBtn) {
      saveProductBtn.disabled = true;
      saveProductBtn.textContent = formSelectedFile ? "Uploading & saving..." : "Saving...";
    }

    let newlyUploadedUrl = "";

    try {
      const verification = await Supabase.verifyAdminSession();
      if (!verification || !verification.authenticated || !verification.isAdmin || !verification.user) {
        closeProductModal(true);
        showView("login");
        setLoginStatus("error", "Your administrator session expired. Please sign in again.");
        return;
      }

      let finalImageUrl = formRemoveExistingImage ? "" : previousImageUrl;
      if (formSelectedFile) {
        newlyUploadedUrl = await Supabase.uploadProductImage(formSelectedFile);
        finalImageUrl = newlyUploadedUrl;
      }

      const cleanSymbol = (productSymbolInput ? productSymbolInput.value.trim() : "").slice(0, 6) || "AL";
      const payload = {
        name: productNameInput.value.trim(),
        category: productCategorySelect.value.trim(),
        price: Number(productPriceInput.value.trim()),
        colours: productColoursInput ? productColoursInput.value.trim() : "",
        sizes: productSizesInput ? productSizesInput.value.trim() : "",
        tag: productTagInput ? productTagInput.value.trim() : "",
        symbol: cleanSymbol,
        description: productDescInput ? productDescInput.value.trim() : "",
        in_stock: productInStockInput ? Boolean(productInStockInput.checked) : true,
        image_url: finalImageUrl
      };

      const savedRows = isEdit
        ? await Supabase.updateProduct(targetId, payload)
        : await Supabase.createProduct(payload);

      if (!Array.isArray(savedRows) || !savedRows.length) {
        throw new Error(isEdit ? "Product could not be updated." : "Product could not be created.");
      }

      let cleanupWarning = false;
      if (isEdit && previousImageUrl && previousImageUrl !== finalImageUrl) {
        const cleaned = await cleanupStorageImageIfUnused(previousImageUrl, targetId);
        if (!cleaned) cleanupWarning = true;
      }

      isSavingProduct = false;
      closeProductModal(true);
      await loadProductsData({ verifySession: false });
      loadOverviewData({ verifySession: false });
      if (categoriesState === "ready") {
        loadCategoriesData({ verifySession: false });
      }

      Store.showToast(
        cleanupWarning
          ? (isEdit ? "Product updated (old storage image cleanup skipped)" : "Product created")
          : (isEdit ? "Product updated" : "Product added to catalogue")
      );
    } catch (err) {
      if (newlyUploadedUrl) {
        await Supabase.deleteProductImage(newlyUploadedUrl).catch(function () {});
      }
      if (err && (err.status === 401 || err.status === 403)) {
        isSavingProduct = false;
        closeProductModal(true);
        await Supabase.signOut().catch(function () {});
        showView("login");
        setLoginStatus("error", "Your administrator session is no longer valid. Please sign in again.");
        return;
      }
      setStatusBox(
        productFormStatusBox,
        "error",
        formatProductWriteError(err, "Could not save product right now. Please try again.")
      );
    } finally {
      isSavingProduct = false;
      if (saveProductBtn) {
        saveProductBtn.disabled = false;
        saveProductBtn.textContent = editingProductId ? "Save changes" : "Create product";
      }
    }
  }

  async function handleConfirmDeleteProduct() {
    if (isDeletingProduct || !deletingProductTarget) return;

    const target = deletingProductTarget;
    const targetId = String(target.id || "");
    const targetImageUrl = String(target.image_url || "").trim();

    isDeletingProduct = true;
    setStatusBox(deleteStatusBox, "", "");
    if (confirmDeleteBtn) {
      confirmDeleteBtn.disabled = true;
      confirmDeleteBtn.textContent = "Deleting...";
    }

    try {
      const verification = await Supabase.verifyAdminSession();
      if (!verification || !verification.authenticated || !verification.isAdmin || !verification.user) {
        closeDeleteModal(true);
        showView("login");
        setLoginStatus("error", "Your administrator session expired. Please sign in again.");
        return;
      }

      const deletedRows = await Supabase.deleteProduct(targetId);
      if (!Array.isArray(deletedRows) || !deletedRows.length) {
        throw new Error("Product could not be deleted or was already removed.");
      }

      const imageCleaned = await cleanupStorageImageIfUnused(targetImageUrl, targetId);

      isDeletingProduct = false;
      closeDeleteModal(true);
      await loadProductsData({ verifySession: false });
      loadOverviewData({ verifySession: false });
      if (categoriesState === "ready") {
        loadCategoriesData({ verifySession: false });
      }

      Store.showToast(
        imageCleaned
          ? "Product deleted"
          : "Product deleted (storage image cleanup skipped)"
      );
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        isDeletingProduct = false;
        closeDeleteModal(true);
        await Supabase.signOut().catch(function () {});
        showView("login");
        setLoginStatus("error", "Your administrator session is no longer valid. Please sign in again.");
        return;
      }
      setStatusBox(
        deleteStatusBox,
        "error",
        formatProductWriteError(err, "Unable to delete this product right now.")
      );
    } finally {
      isDeletingProduct = false;
      if (confirmDeleteBtn) {
        confirmDeleteBtn.disabled = false;
        confirmDeleteBtn.textContent = "Delete product";
      }
    }
  }

  function resetProductsUI() {
    closeProductModal(true);
    closeDeleteModal(true);
    adminProducts = [];
    adminCategories = [];
    productsState = "idle";
    isLoadingProducts = false;
    togglingStockIds.clear();
    productSearchQuery = "";
    productCategoryFilter = "All";
    productStockFilter = "All";
    if (adminProductSearchInput) adminProductSearchInput.value = "";
    if (clearAdminSearchBtn) clearAdminSearchBtn.hidden = true;
    if (adminCategoryFilterSelect) adminCategoryFilterSelect.value = "All";
    if (adminStockFilterSelect) adminStockFilterSelect.value = "All";
    if (adminProductsCountEl) adminProductsCountEl.textContent = "";
    if (productsListContainer) productsListContainer.innerHTML = "";
    setProductsState("idle");
  }

  // ---------------------------------------------------------------------------
  // Stage 4: Category Management
  // ---------------------------------------------------------------------------
  function setCategoriesState(stateName, errorMessage) {
    categoriesState = stateName;
    if (categoriesLoadingEl) categoriesLoadingEl.hidden = stateName !== "loading";
    if (categoriesErrorEl) categoriesErrorEl.hidden = stateName !== "error";
    if (categoriesListContainer) categoriesListContainer.hidden = stateName !== "ready";
    if (openAddCategoryBtn) openAddCategoryBtn.disabled = stateName !== "ready";
    if (categoriesErrorMessageEl && stateName === "error") {
      categoriesErrorMessageEl.textContent =
        errorMessage || "Unable to fetch categories from Supabase right now. Please try again.";
    }
    if (stateName === "loading" && adminCategoriesCountEl) {
      adminCategoriesCountEl.textContent = "Loading categories...";
    } else if (stateName === "error" && adminCategoriesCountEl) {
      adminCategoriesCountEl.textContent = "Unable to load categories";
    }
  }

  function buildCategorySlug(name) {
    const slug = String(name || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    return slug;
  }

  function getCategoryProductCounts(productsList) {
    const counts = new Map();
    (productsList || []).forEach(function (product) {
      if (!product || !product.category) return;
      const key = String(product.category);
      const entry = counts.get(key) || { total: 0, inStock: 0 };
      entry.total += 1;
      if (product.in_stock === true) {
        entry.inStock += 1;
      }
      counts.set(key, entry);
    });
    return counts;
  }

  function getFilteredAdminCategories() {
    const query = categorySearchQuery.trim().toLowerCase();
    return adminCategories.filter(function (category) {
      if (!category) return false;
      if (!query) return true;
      const haystack = (
        (category.name || "") + " " +
        (category.slug || "")
      ).toLowerCase();
      return haystack.indexOf(query) !== -1;
    });
  }

  function resetAdminCategoryFilters() {
    categorySearchQuery = "";
    if (adminCategorySearchInput) adminCategorySearchInput.value = "";
    if (clearAdminCategorySearchBtn) clearAdminCategorySearchBtn.hidden = true;
    renderCategoriesList();
  }

  function renderCategoriesList() {
    if (!categoriesListContainer || categoriesState !== "ready") return;
    const esc = Store.escapeHtml;
    const countsMap = getCategoryProductCounts(adminProducts);
    const visible = getFilteredAdminCategories();

    if (adminCategoriesCountEl) {
      if (!adminCategories.length) {
        adminCategoriesCountEl.textContent = "0 categories";
      } else {
        adminCategoriesCountEl.textContent =
          "Showing " + visible.length + " of " + adminCategories.length +
          (adminCategories.length === 1 ? " category" : " categories");
      }
    }

    if (!adminCategories.length) {
      categoriesListContainer.innerHTML =
        '<div class="admin-card admin-empty-block">' +
        "<p><strong>No categories configured yet.</strong></p>" +
        "<p>Create your first store category before assigning products.</p>" +
        '<button type="button" class="button button-gold admin-empty-cta" id="empty-add-category-btn">+ Add category</button>' +
        "</div>";
      return;
    }

    if (!visible.length) {
      categoriesListContainer.innerHTML =
        '<div class="admin-card admin-empty-block">' +
        "<p><strong>No categories matched your search.</strong></p>" +
        "<p>Try another keyword or clear your search filter.</p>" +
        '<button type="button" class="button button-outline admin-empty-cta" id="reset-admin-category-filters-btn">Reset search</button>' +
        "</div>";
      return;
    }

    const rowsHtml = visible.map(function (cat) {
      const id = String(cat.id || "");
      const name = String(cat.name || "");
      const slug = String(cat.slug || "");
      const sortOrder = Number.isFinite(Number(cat.sort_order)) ? Number(cat.sort_order) : 10;
      const countInfo = countsMap.get(name) || { total: 0, inStock: 0 };
      const countLabel = countInfo.total === 1 ? "1 product" : countInfo.total + " products";
      const stockSub = countInfo.total > 0 ? " (" + countInfo.inStock + " in stock)" : "";

      return (
        "<tr>" +
        '<td data-label="Category">' +
        '<div class="admin-category-cell">' +
        "<strong>" + esc(name) + "</strong>" +
        (slug ? '<small class="admin-category-slug">/' + esc(slug) + "</small>" : "") +
        "</div>" +
        "</td>" +
        '<td data-label="Products">' +
        '<span class="admin-status-badge ' + (countInfo.total > 0 ? "status-in-stock" : "") + '">' +
        esc(countLabel) +
        "</span>" +
        (stockSub ? '<small class="admin-category-stock-note">' + esc(stockSub) + "</small>" : "") +
        "</td>" +
        '<td data-label="Sort order">' + esc(String(sortOrder)) + "</td>" +
        '<td data-label="Actions">' +
        '<div class="admin-row-actions">' +
        '<button type="button" class="details-button" data-edit-category="' + esc(id) + '">Edit</button>' +
        '<button type="button" class="details-button admin-btn-danger-outline" data-delete-category="' + esc(id) + '">Delete</button>' +
        "</div>" +
        "</td>" +
        "</tr>"
      );
    }).join("");

    categoriesListContainer.innerHTML =
      '<div class="admin-card admin-section-card">' +
      '<div class="admin-table-wrap">' +
      '<table class="admin-orders-table admin-categories-table">' +
      "<thead><tr>" +
      "<th>Category</th>" +
      "<th>Products</th>" +
      "<th>Sort order</th>" +
      "<th>Actions</th>" +
      "</tr></thead>" +
      "<tbody>" + rowsHtml + "</tbody>" +
      "</table>" +
      "</div>" +
      "</div>";
  }

  async function loadCategoriesData(options) {
    if (isLoadingCategories) return;
    if (!dashboardShell || dashboardShell.hidden) return;

    const shouldVerifySession = Boolean(options && options.verifySession);
    isLoadingCategories = true;
    setCategoriesState("loading");

    if (refreshCategoriesBtn) {
      refreshCategoriesBtn.disabled = true;
      refreshCategoriesBtn.textContent = "Refreshing...";
    }

    try {
      if (shouldVerifySession) {
        const verification = await Supabase.verifyAdminSession();
        if (!verification || !verification.authenticated || !verification.isAdmin || !verification.user) {
          showView("login");
          setLoginStatus("error", "Your administrator session has expired. Please sign in again.");
          return;
        }
      }

      const results = await Promise.all([
        Supabase.fetchCategories(),
        Supabase.fetchProducts(true)
      ]);

      const categories = results[0];
      const products = results[1];

      if (!Array.isArray(categories) || !Array.isArray(products)) {
        throw new Error("Unexpected response format from Supabase.");
      }

      adminCategories = categories;
      adminProducts = products;
      populateCategorySelects();
      setCategoriesState("ready");
      renderCategoriesList();

      if (productsState === "ready") {
        renderProductsList();
      }
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        await Supabase.signOut().catch(function () {});
        showView("login");
        setLoginStatus("error", "Your administrator session is no longer valid. Please sign in again.");
        return;
      }
      setCategoriesState(
        "error",
        "Unable to fetch categories from Supabase right now. Please check your connection and try again."
      );
    } finally {
      isLoadingCategories = false;
      if (refreshCategoriesBtn) {
        refreshCategoriesBtn.disabled = false;
        refreshCategoriesBtn.textContent = "Refresh";
      }
    }
  }

  function validateCategoryFormField(fieldKey) {
    if (fieldKey === "name" && categoryNameInput) {
      const val = categoryNameInput.value.trim();
      if (!val) {
        setFieldError(categoryNameInput, "error-category-name", "Please enter a category name.");
        return false;
      }
      if (val.length > 80) {
        setFieldError(categoryNameInput, "error-category-name", "Category name must be 80 characters or fewer.");
        return false;
      }
      const editId = editingCategoryTarget ? String(editingCategoryTarget.id) : "";
      const duplicateName = adminCategories.some(function (cat) {
        return cat &&
          String(cat.id) !== editId &&
          String(cat.name || "").trim().toLowerCase() === val.toLowerCase();
      });
      if (duplicateName) {
        setFieldError(categoryNameInput, "error-category-name", "A category with this name already exists.");
        return false;
      }
      const candidateSlug = buildCategorySlug(val);
      if (candidateSlug) {
        const duplicateSlug = adminCategories.some(function (cat) {
          return cat &&
            String(cat.id) !== editId &&
            String(cat.slug || "").trim().toLowerCase() === candidateSlug;
        });
        if (duplicateSlug) {
          setFieldError(
            categoryNameInput,
            "error-category-name",
            "This name produces the same URL slug as an existing category. Choose a slightly different name."
          );
          return false;
        }
      }
      setFieldError(categoryNameInput, "error-category-name", "");
      return true;
    }

    if (fieldKey === "sort" && categorySortInput) {
      const raw = categorySortInput.value.trim();
      if (!raw) {
        setFieldError(categorySortInput, "error-category-sort", "");
        return true;
      }
      if (!/^\d+$/.test(raw)) {
        setFieldError(categorySortInput, "error-category-sort", "Enter a whole number (0 or greater).");
        return false;
      }
      const num = Number(raw);
      if (!Number.isSafeInteger(num) || num < 0 || num > 9999) {
        setFieldError(categorySortInput, "error-category-sort", "Sort order must be between 0 and 9999.");
        return false;
      }
      setFieldError(categorySortInput, "error-category-sort", "");
      return true;
    }

    return true;
  }

  function validateCategoryForm() {
    const nameOk = validateCategoryFormField("name");
    const sortOk = validateCategoryFormField("sort");
    if (!nameOk && categoryNameInput) {
      categoryNameInput.focus();
    } else if (!sortOk && categorySortInput) {
      categorySortInput.focus();
    }
    return nameOk && sortOk;
  }

  function openCategoryModal(category) {
    if (!categoryModal || !categoryForm) return;
    lastCategoryFocusEl = document.activeElement;
    setStatusBox(categoryFormStatusBox, "", "");
    setFieldError(categoryNameInput, "error-category-name", "");
    setFieldError(categorySortInput, "error-category-sort", "");

    if (category && category.id) {
      editingCategoryTarget = category;
      if (categoryModalEyebrow) categoryModalEyebrow.textContent = "EDIT CATEGORY";
      if (categoryModalTitle) categoryModalTitle.textContent = "Rename or update category";
      if (saveCategoryBtn) saveCategoryBtn.textContent = "Save changes";
      if (categoryNameInput) categoryNameInput.value = category.name || "";
      if (categorySortInput) {
        categorySortInput.value = category.sort_order != null ? String(category.sort_order) : "10";
      }
      if (categoryRenameNoteEl) categoryRenameNoteEl.hidden = false;
    } else {
      editingCategoryTarget = null;
      if (categoryModalEyebrow) categoryModalEyebrow.textContent = "NEW CATEGORY";
      if (categoryModalTitle) categoryModalTitle.textContent = "Add category";
      if (saveCategoryBtn) saveCategoryBtn.textContent = "Create category";
      categoryForm.reset();
      if (categorySortInput) categorySortInput.value = "10";
      if (categoryRenameNoteEl) categoryRenameNoteEl.hidden = true;
    }

    categoryModal.classList.add("open");
    categoryModal.setAttribute("aria-hidden", "false");
    if (categoryNameInput) categoryNameInput.focus();
  }

  function closeCategoryModal(force) {
    if (!categoryModal || !categoryModal.classList.contains("open")) return;
    if (isSavingCategory && !force) return;

    categoryModal.classList.remove("open");
    categoryModal.setAttribute("aria-hidden", "true");
    editingCategoryTarget = null;
    setStatusBox(categoryFormStatusBox, "", "");

    if (!force && lastCategoryFocusEl && typeof lastCategoryFocusEl.focus === "function") {
      lastCategoryFocusEl.focus();
    }
    lastCategoryFocusEl = null;
  }

  function openDeleteCategoryModal(category) {
    if (!deleteCategoryModal || !category || !category.id) return;
    lastCategoryFocusEl = document.activeElement;
    deletingCategoryTarget = category;
    setStatusBox(deleteCategoryStatusBox, "", "");

    const countsMap = getCategoryProductCounts(adminProducts);
    const countInfo = countsMap.get(String(category.name || "")) || { total: 0, inStock: 0 };
    const productCount = countInfo.total;

    if (deleteCategoryNameEl) {
      deleteCategoryNameEl.textContent = category.name || "this category";
    }

    if (productCount > 0) {
      if (deleteCategoryConfirmCopyEl) deleteCategoryConfirmCopyEl.hidden = true;
      if (deleteCategoryBlockedBox) deleteCategoryBlockedBox.hidden = false;
      if (deleteCategoryBlockedMsgEl) {
        deleteCategoryBlockedMsgEl.textContent =
          productCount + (productCount === 1 ? " product currently uses " : " products currently use ") +
          "\"" + String(category.name || "") + "\". Reassign those products to another category in the Products tab before deleting this category.";
      }
      if (confirmDeleteCategoryBtn) {
        confirmDeleteCategoryBtn.hidden = true;
        confirmDeleteCategoryBtn.disabled = true;
      }
    } else {
      if (deleteCategoryConfirmCopyEl) deleteCategoryConfirmCopyEl.hidden = false;
      if (deleteCategoryBlockedBox) deleteCategoryBlockedBox.hidden = true;
      if (deleteCategoryBlockedMsgEl) deleteCategoryBlockedMsgEl.textContent = "";
      if (confirmDeleteCategoryBtn) {
        confirmDeleteCategoryBtn.hidden = false;
        confirmDeleteCategoryBtn.disabled = false;
        confirmDeleteCategoryBtn.textContent = "Delete category";
      }
    }

    deleteCategoryModal.classList.add("open");
    deleteCategoryModal.setAttribute("aria-hidden", "false");
    if (cancelDeleteCategoryBtn) cancelDeleteCategoryBtn.focus();
  }

  function closeDeleteCategoryModal(force) {
    if (!deleteCategoryModal || !deleteCategoryModal.classList.contains("open")) return;
    if (isDeletingCategory && !force) return;

    deleteCategoryModal.classList.remove("open");
    deleteCategoryModal.setAttribute("aria-hidden", "true");
    deletingCategoryTarget = null;
    setStatusBox(deleteCategoryStatusBox, "", "");

    if (!force && lastCategoryFocusEl && typeof lastCategoryFocusEl.focus === "function") {
      lastCategoryFocusEl.focus();
    }
    lastCategoryFocusEl = null;
  }

  function formatCategoryWriteError(err, fallbackMsg) {
    if (!err) return fallbackMsg;
    if (err.status === 401 || err.status === 403) {
      return "Your administrator session is no longer authorised. Please sign in again.";
    }
    const raw = String(err.message || "");
    const lower = raw.toLowerCase();
    if (lower.indexOf("categories_name_key") !== -1) {
      return "A category with this name already exists.";
    }
    if (lower.indexOf("categories_slug_key") !== -1) {
      return "A category with a matching slug already exists. Choose a different name.";
    }
    if (lower.indexOf("duplicate key") !== -1 || err.status === 409) {
      if (lower.indexOf("foreign key") !== -1 || lower.indexOf("products_category_fkey") !== -1) {
        return "This category still has products assigned to it. Reassign those products to another category first.";
      }
      return "A category with this name already exists.";
    }
    if (lower.indexOf("foreign key") !== -1 || lower.indexOf("products_category_fkey") !== -1) {
      return "This category still has products assigned to it. Reassign those products to another category first.";
    }
    if (lower.indexOf("failed to fetch") !== -1) {
      return "Network error while contacting Supabase. Please check your connection.";
    }
    return raw || fallbackMsg;
  }

  async function handleCategoryFormSubmit(event) {
    event.preventDefault();
    if (isSavingCategory) return;

    setStatusBox(categoryFormStatusBox, "", "");
    if (!validateCategoryForm()) {
      setStatusBox(categoryFormStatusBox, "error", "Please fix the highlighted category fields.");
      return;
    }

    const cleanName = categoryNameInput.value.trim();
    const rawSort = categorySortInput ? categorySortInput.value.trim() : "";
    const sortOrder = rawSort ? Number(rawSort) : 10;
    const isEdit = Boolean(editingCategoryTarget && editingCategoryTarget.id);
    const targetId = isEdit ? String(editingCategoryTarget.id) : "";
    const existingSlug = isEdit ? String(editingCategoryTarget.slug || "") : "";

    isSavingCategory = true;
    if (saveCategoryBtn) {
      saveCategoryBtn.disabled = true;
      saveCategoryBtn.textContent = "Saving...";
    }

    try {
      const verification = await Supabase.verifyAdminSession();
      if (!verification || !verification.authenticated || !verification.isAdmin || !verification.user) {
        closeCategoryModal(true);
        showView("login");
        setLoginStatus("error", "Your administrator session expired. Please sign in again.");
        return;
      }

      const computedSlug = buildCategorySlug(cleanName) || existingSlug || ("category-" + Date.now());
      const savedRows = isEdit
        ? await Supabase.updateCategory(targetId, {
            name: cleanName,
            slug: computedSlug,
            sort_order: sortOrder
          })
        : await Supabase.createCategory(cleanName, sortOrder);

      if (!Array.isArray(savedRows) || !savedRows.length) {
        throw new Error(isEdit ? "Category could not be updated." : "Category could not be created.");
      }

      isSavingCategory = false;
      closeCategoryModal(true);
      await loadCategoriesData({ verifySession: false });
      if (productsState === "ready") {
        loadProductsData({ verifySession: false });
      }
      loadOverviewData({ verifySession: false });

      Store.showToast(isEdit ? "Category updated" : "Category added");
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        isSavingCategory = false;
        closeCategoryModal(true);
        await Supabase.signOut().catch(function () {});
        showView("login");
        setLoginStatus("error", "Your administrator session is no longer valid. Please sign in again.");
        return;
      }
      setStatusBox(
        categoryFormStatusBox,
        "error",
        formatCategoryWriteError(err, "Could not save category right now. Please try again.")
      );
    } finally {
      isSavingCategory = false;
      if (saveCategoryBtn) {
        saveCategoryBtn.disabled = false;
        saveCategoryBtn.textContent = editingCategoryTarget ? "Save changes" : "Create category";
      }
    }
  }

  async function handleConfirmDeleteCategory() {
    if (isDeletingCategory || !deletingCategoryTarget) return;

    const target = deletingCategoryTarget;
    const targetId = String(target.id || "");
    const targetName = String(target.name || "");

    isDeletingCategory = true;
    setStatusBox(deleteCategoryStatusBox, "", "");
    if (confirmDeleteCategoryBtn) {
      confirmDeleteCategoryBtn.disabled = true;
      confirmDeleteCategoryBtn.textContent = "Deleting...";
    }

    try {
      const verification = await Supabase.verifyAdminSession();
      if (!verification || !verification.authenticated || !verification.isAdmin || !verification.user) {
        closeDeleteCategoryModal(true);
        showView("login");
        setLoginStatus("error", "Your administrator session expired. Please sign in again.");
        return;
      }

      // Live re-check of referencing products right before deletion
      const freshProducts = await Supabase.fetchProducts(true);
      if (Array.isArray(freshProducts)) {
        adminProducts = freshProducts;
        const freshCount = freshProducts.filter(function (p) {
          return p && p.category === targetName;
        }).length;
        if (freshCount > 0) {
          isDeletingCategory = false;
          openDeleteCategoryModal(target);
          return;
        }
      }

      const deletedRows = await Supabase.deleteCategory(targetId);
      if (!Array.isArray(deletedRows) || !deletedRows.length) {
        throw new Error("Category could not be deleted or was already removed.");
      }

      isDeletingCategory = false;
      closeDeleteCategoryModal(true);
      await loadCategoriesData({ verifySession: false });
      if (productsState === "ready") {
        loadProductsData({ verifySession: false });
      }
      loadOverviewData({ verifySession: false });

      Store.showToast("Category deleted");
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        isDeletingCategory = false;
        closeDeleteCategoryModal(true);
        await Supabase.signOut().catch(function () {});
        showView("login");
        setLoginStatus("error", "Your administrator session is no longer valid. Please sign in again.");
        return;
      }
      setStatusBox(
        deleteCategoryStatusBox,
        "error",
        formatCategoryWriteError(err, "Unable to delete this category right now.")
      );
    } finally {
      isDeletingCategory = false;
      if (confirmDeleteCategoryBtn) {
        confirmDeleteCategoryBtn.disabled = false;
        confirmDeleteCategoryBtn.textContent = "Delete category";
      }
    }
  }

  function resetCategoriesUI() {
    closeCategoryModal(true);
    closeDeleteCategoryModal(true);
    categoriesState = "idle";
    isLoadingCategories = false;
    categorySearchQuery = "";
    if (adminCategorySearchInput) adminCategorySearchInput.value = "";
    if (clearAdminCategorySearchBtn) clearAdminCategorySearchBtn.hidden = true;
    if (adminCategoriesCountEl) adminCategoriesCountEl.textContent = "";
    if (categoriesListContainer) categoriesListContainer.innerHTML = "";
    setCategoriesState("idle");
  }

  function showView(viewName, user) {
    if (checkingSection) checkingSection.hidden = viewName !== "checking";
    if (loginSection) loginSection.hidden = viewName !== "login";
    if (dashboardShell) dashboardShell.hidden = viewName !== "dashboard";
    if (headerSignOutBtn) headerSignOutBtn.hidden = viewName !== "dashboard";

    if (viewName === "dashboard" && user) {
      if (userEmailEl) {
        userEmailEl.textContent = user.email || "Authorised administrator";
      }
      if (passwordInput) passwordInput.value = "";
      resetPasswordVisibility();
      setLoginStatus("", "");
      activateTab("overview");
      loadOverviewData({ verifySession: false });
      return;
    }

    resetOverviewUI();
    resetProductsUI();
    resetCategoriesUI();
    if (userEmailEl) {
      userEmailEl.textContent = "";
    }
    if (viewName === "login") {
      resetPasswordVisibility();
      activateTab("overview");
    }
  }

  function validateField(fieldKey) {
    if (fieldKey === "email" && emailInput) {
      const val = emailInput.value.trim();
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
      if (!emailPattern.test(val)) {
        setFieldError(emailInput, "admin-error-email", "Please enter a valid administrator email.");
        return false;
      }
      setFieldError(emailInput, "admin-error-email", "");
      return true;
    }

    if (fieldKey === "password" && passwordInput) {
      if (!passwordInput.value) {
        setFieldError(passwordInput, "admin-error-password", "Please enter your password.");
        return false;
      }
      setFieldError(passwordInput, "admin-error-password", "");
      return true;
    }

    return true;
  }

  function validateLoginForm() {
    const emailOk = validateField("email");
    const passwordOk = validateField("password");
    if (!emailOk && emailInput) {
      emailInput.focus();
    } else if (!passwordOk && passwordInput) {
      passwordInput.focus();
    }
    return emailOk && passwordOk;
  }

  function formatAuthError(err) {
    if (!err) return "Sign-in failed. Please try again.";
    if (err.isNotAdmin || err.status === 403) {
      return "This account is not authorised for admin access.";
    }
    const raw = String(err.message || "").toLowerCase();
    if (raw.indexOf("invalid login credentials") !== -1 || raw.indexOf("invalid_credentials") !== -1) {
      return "Incorrect email or password.";
    }
    if (raw.indexOf("email not confirmed") !== -1) {
      return "This administrator email is not confirmed yet.";
    }
    if (raw.indexOf("too many requests") !== -1 || err.status === 429) {
      return "Too many sign-in attempts. Please wait a moment and try again.";
    }
    if (raw.indexOf("not configured") !== -1) {
      return "Supabase connection is not configured.";
    }
    if (raw.indexOf("failed to fetch") !== -1 || raw.indexOf("network") !== -1) {
      return "Unable to reach the authentication server. Please check your connection.";
    }
    return "Unable to sign in right now. Please check your credentials and try again.";
  }

  async function handleSignOut() {
    if (isSigningOut) return;
    isSigningOut = true;

    if (signOutBtn) {
      signOutBtn.disabled = true;
      signOutBtn.textContent = "Signing out...";
    }
    if (headerSignOutBtn) {
      headerSignOutBtn.disabled = true;
    }

    try {
      await Supabase.signOut();
    } catch {
      // signOut() clears local session in finally even if remote revoke fails
    } finally {
      isSigningOut = false;
      if (signOutBtn) {
        signOutBtn.disabled = false;
        signOutBtn.textContent = "Sign out";
      }
      if (headerSignOutBtn) {
        headerSignOutBtn.disabled = false;
      }
      if (passwordInput) {
        passwordInput.value = "";
      }
      showView("login");
      setLoginStatus("success", "You have been signed out.");
      Store.showToast("Signed out");
      if (emailInput) {
        emailInput.focus();
      }
    }
  }

  async function initializeAuth() {
    showView("checking");
    setLoginStatus("", "");

    if (!Supabase.isConfigured()) {
      showView("login");
      setLoginStatus("error", "Supabase connection is not configured.");
      return;
    }

    try {
      const verification = await Supabase.verifyAdminSession();
      if (verification && verification.authenticated && verification.isAdmin && verification.user) {
        showView("dashboard", verification.user);
        return;
      }

      showView("login");
      if (verification && verification.error) {
        setLoginStatus("error", verification.error);
      }
    } catch {
      showView("login");
      setLoginStatus("error", "Unable to verify your session right now. Please sign in again.");
    }
  }

  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener("click", function () {
      const showing = passwordInput.type === "text";
      passwordInput.type = showing ? "password" : "text";
      togglePasswordBtn.textContent = showing ? "Show" : "Hide";
      togglePasswordBtn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
      togglePasswordBtn.setAttribute("aria-pressed", showing ? "false" : "true");
    });
  }

  if (emailInput) {
    emailInput.addEventListener("input", function () {
      if (emailInput.getAttribute("aria-invalid") === "true") {
        validateField("email");
      }
    });
  }

  if (passwordInput) {
    passwordInput.addEventListener("input", function () {
      if (passwordInput.getAttribute("aria-invalid") === "true") {
        validateField("password");
      }
    });
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (isAuthenticating) return;

      setLoginStatus("", "");
      if (!validateLoginForm()) {
        setLoginStatus("error", "Please enter your administrator email and password.");
        return;
      }

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      isAuthenticating = true;
      if (loginSubmitBtn) {
        loginSubmitBtn.disabled = true;
        loginSubmitBtn.textContent = "Signing in...";
      }

      try {
        const result = await Supabase.signInAdmin(email, password);
        if (!result || !result.user || !result.user.id) {
          throw new Error("Invalid authentication response.");
        }
        showView("dashboard", result.user);
        Store.showToast("Signed in to admin dashboard");
      } catch (err) {
        if (passwordInput) {
          passwordInput.value = "";
        }
        showView("login");
        setLoginStatus("error", formatAuthError(err));
      } finally {
        isAuthenticating = false;
        if (loginSubmitBtn) {
          loginSubmitBtn.disabled = false;
          loginSubmitBtn.textContent = "Sign in to Dashboard ↗";
        }
      }
    });
  }

  if (signOutBtn) {
    signOutBtn.addEventListener("click", handleSignOut);
  }
  if (headerSignOutBtn) {
    headerSignOutBtn.addEventListener("click", handleSignOut);
  }
  if (refreshOverviewBtn) {
    refreshOverviewBtn.addEventListener("click", function () {
      loadOverviewData({ verifySession: true });
    });
  }
  if (retryOverviewBtn) {
    retryOverviewBtn.addEventListener("click", function () {
      loadOverviewData({ verifySession: true });
    });
  }

  if (refreshProductsBtn) {
    refreshProductsBtn.addEventListener("click", function () {
      loadProductsData({ verifySession: true });
    });
  }
  if (retryProductsBtn) {
    retryProductsBtn.addEventListener("click", function () {
      loadProductsData({ verifySession: true });
    });
  }
  if (openAddProductBtn) {
    openAddProductBtn.addEventListener("click", function () {
      openProductModal(null);
    });
  }

  if (adminProductSearchInput) {
    adminProductSearchInput.addEventListener("input", function () {
      productSearchQuery = adminProductSearchInput.value;
      if (clearAdminSearchBtn) {
        clearAdminSearchBtn.hidden = productSearchQuery.trim().length === 0;
      }
      renderProductsList();
    });
  }
  if (clearAdminSearchBtn) {
    clearAdminSearchBtn.addEventListener("click", function () {
      productSearchQuery = "";
      if (adminProductSearchInput) {
        adminProductSearchInput.value = "";
        adminProductSearchInput.focus();
      }
      clearAdminSearchBtn.hidden = true;
      renderProductsList();
    });
  }
  if (adminCategoryFilterSelect) {
    adminCategoryFilterSelect.addEventListener("change", function () {
      productCategoryFilter = adminCategoryFilterSelect.value;
      renderProductsList();
    });
  }
  if (adminStockFilterSelect) {
    adminStockFilterSelect.addEventListener("change", function () {
      productStockFilter = adminStockFilterSelect.value;
      renderProductsList();
    });
  }

  if (productsListContainer) {
    productsListContainer.addEventListener("click", function (event) {
      if (event.target.closest("#empty-add-product-btn")) {
        openProductModal(null);
        return;
      }
      if (event.target.closest("#reset-admin-product-filters-btn")) {
        resetAdminProductFilters();
        return;
      }

      const toggleBtn = event.target.closest("[data-toggle-stock]");
      if (toggleBtn) {
        handleToggleProductStock(toggleBtn.dataset.toggleStock);
        return;
      }

      const editBtn = event.target.closest("[data-edit-product]");
      if (editBtn) {
        const editTarget = adminProducts.find(function (p) { return p && p.id === editBtn.dataset.editProduct; });
        if (editTarget) openProductModal(editTarget);
        return;
      }

      const deleteBtn = event.target.closest("[data-delete-product]");
      if (deleteBtn) {
        const deleteTarget = adminProducts.find(function (p) { return p && p.id === deleteBtn.dataset.deleteProduct; });
        if (deleteTarget) openDeleteModal(deleteTarget);
      }
    });
  }

  if (productImageFileInput) {
    productImageFileInput.addEventListener("change", function () {
      const file = productImageFileInput.files && productImageFileInput.files[0]
        ? productImageFileInput.files[0]
        : null;
      revokePreviewObjectUrl();
      if (!file) {
        formSelectedFile = null;
        setFieldError(productImageFileInput, "error-product-image", "");
        renderProductImagePreview();
        return;
      }
      if (!validateSelectedImageFile(file)) {
        formSelectedFile = null;
        productImageFileInput.value = "";
        renderProductImagePreview();
        return;
      }
      formSelectedFile = file;
      formRemoveExistingImage = false;
      formPreviewObjectUrl = URL.createObjectURL(file);
      renderProductImagePreview();
    });
  }

  if (clearProductImageBtn) {
    clearProductImageBtn.addEventListener("click", function () {
      if (formSelectedFile) {
        formSelectedFile = null;
        revokePreviewObjectUrl();
        if (productImageFileInput) productImageFileInput.value = "";
        setFieldError(productImageFileInput, "error-product-image", "");
      } else {
        formRemoveExistingImage = true;
      }
      renderProductImagePreview();
    });
  }

  [
    ["name", productNameInput, "input"],
    ["category", productCategorySelect, "change"],
    ["price", productPriceInput, "input"]
  ].forEach(function (entry) {
    const key = entry[0];
    const el = entry[1];
    const evt = entry[2];
    if (!el) return;
    el.addEventListener(evt, function () {
      if (el.getAttribute("aria-invalid") === "true" || key === "category") {
        validateProductFormField(key);
      }
    });
  });

  if (productForm) {
    productForm.addEventListener("submit", handleProductFormSubmit);
  }
  if (closeProductModalBtn) {
    closeProductModalBtn.addEventListener("click", function () { closeProductModal(false); });
  }
  if (cancelProductModalBtn) {
    cancelProductModalBtn.addEventListener("click", function () { closeProductModal(false); });
  }
  if (productModal) {
    productModal.addEventListener("click", function (event) {
      if (event.target === productModal) closeProductModal(false);
    });
  }

  if (confirmDeleteBtn) {
    confirmDeleteBtn.addEventListener("click", handleConfirmDeleteProduct);
  }
  if (closeDeleteModalBtn) {
    closeDeleteModalBtn.addEventListener("click", function () { closeDeleteModal(false); });
  }
  if (cancelDeleteBtn) {
    cancelDeleteBtn.addEventListener("click", function () { closeDeleteModal(false); });
  }
  if (deleteModal) {
    deleteModal.addEventListener("click", function (event) {
      if (event.target === deleteModal) closeDeleteModal(false);
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (deleteCategoryModal && deleteCategoryModal.classList.contains("open")) {
      closeDeleteCategoryModal(false);
      return;
    }
    if (categoryModal && categoryModal.classList.contains("open")) {
      closeCategoryModal(false);
      return;
    }
    if (deleteModal && deleteModal.classList.contains("open")) {
      closeDeleteModal(false);
      return;
    }
    if (productModal && productModal.classList.contains("open")) {
      closeProductModal(false);
    }
  });

  // Categories management event listeners
  if (refreshCategoriesBtn) {
    refreshCategoriesBtn.addEventListener("click", function () {
      loadCategoriesData({ verifySession: true });
    });
  }
  if (retryCategoriesBtn) {
    retryCategoriesBtn.addEventListener("click", function () {
      loadCategoriesData({ verifySession: true });
    });
  }
  if (openAddCategoryBtn) {
    openAddCategoryBtn.addEventListener("click", function () {
      openCategoryModal(null);
    });
  }

  if (adminCategorySearchInput) {
    adminCategorySearchInput.addEventListener("input", function () {
      categorySearchQuery = adminCategorySearchInput.value;
      if (clearAdminCategorySearchBtn) {
        clearAdminCategorySearchBtn.hidden = categorySearchQuery.trim().length === 0;
      }
      renderCategoriesList();
    });
  }
  if (clearAdminCategorySearchBtn) {
    clearAdminCategorySearchBtn.addEventListener("click", function () {
      categorySearchQuery = "";
      if (adminCategorySearchInput) {
        adminCategorySearchInput.value = "";
        adminCategorySearchInput.focus();
      }
      clearAdminCategorySearchBtn.hidden = true;
      renderCategoriesList();
    });
  }

  if (categoriesListContainer) {
    categoriesListContainer.addEventListener("click", function (event) {
      if (event.target.closest("#empty-add-category-btn")) {
        openCategoryModal(null);
        return;
      }
      if (event.target.closest("#reset-admin-category-filters-btn")) {
        resetAdminCategoryFilters();
        return;
      }

      const editBtn = event.target.closest("[data-edit-category]");
      if (editBtn) {
        const target = adminCategories.find(function (c) {
          return c && String(c.id) === editBtn.dataset.editCategory;
        });
        if (target) openCategoryModal(target);
        return;
      }

      const deleteBtn = event.target.closest("[data-delete-category]");
      if (deleteBtn) {
        const target = adminCategories.find(function (c) {
          return c && String(c.id) === deleteBtn.dataset.deleteCategory;
        });
        if (target) openDeleteCategoryModal(target);
      }
    });
  }

  [
    ["name", categoryNameInput, "input"],
    ["sort", categorySortInput, "input"]
  ].forEach(function (entry) {
    const key = entry[0];
    const el = entry[1];
    const evt = entry[2];
    if (!el) return;
    el.addEventListener(evt, function () {
      if (el.getAttribute("aria-invalid") === "true") {
        validateCategoryFormField(key);
      }
    });
  });

  if (categoryForm) {
    categoryForm.addEventListener("submit", handleCategoryFormSubmit);
  }
  if (closeCategoryModalBtn) {
    closeCategoryModalBtn.addEventListener("click", function () { closeCategoryModal(false); });
  }
  if (cancelCategoryModalBtn) {
    cancelCategoryModalBtn.addEventListener("click", function () { closeCategoryModal(false); });
  }
  if (categoryModal) {
    categoryModal.addEventListener("click", function (event) {
      if (event.target === categoryModal) closeCategoryModal(false);
    });
  }

  if (confirmDeleteCategoryBtn) {
    confirmDeleteCategoryBtn.addEventListener("click", handleConfirmDeleteCategory);
  }
  if (closeDeleteCategoryModalBtn) {
    closeDeleteCategoryModalBtn.addEventListener("click", function () { closeDeleteCategoryModal(false); });
  }
  if (cancelDeleteCategoryBtn) {
    cancelDeleteCategoryBtn.addEventListener("click", function () { closeDeleteCategoryModal(false); });
  }
  if (deleteCategoryModal) {
    deleteCategoryModal.addEventListener("click", function (event) {
      if (event.target === deleteCategoryModal) closeDeleteCategoryModal(false);
    });
  }

  tabButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (dashboardShell && dashboardShell.hidden) return;
      activateTab(btn.dataset.adminTab);
    });
  });

  window.addEventListener("storage", function (event) {
    if (event.key === "abbyluxehaven-admin-session") {
      initializeAuth();
    }
  });

  Store.initSharedChrome();
  initializeAuth();
})();
