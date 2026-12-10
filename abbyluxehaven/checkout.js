// =============================================================================
// ABBYLUXEHAVEN — CHECKOUT PAGE, SERVER ORDER SAVE & WHATSAPP HANDOFF
// =============================================================================

(function () {
  const Store = window.AbbyStore;
  const Config = window.ABBY_CONFIG || {};
  if (!Store) return;

  let cart = Store.readRawCart();
  let catalogState = "loading"; // "loading" | "ready" | "error"

  const checkoutEmptyEl = document.getElementById("checkout-empty");
  const checkoutLayoutEl = document.getElementById("checkout-layout");
  const form = document.getElementById("checkout-form");

  const nameInput = document.getElementById("customer-name");
  const phoneInput = document.getElementById("customer-phone");
  const emailInput = document.getElementById("customer-email");
  const addressInput = document.getElementById("delivery-address");
  const stateSelect = document.getElementById("delivery-state");
  const cityInput = document.getElementById("delivery-city");
  const notesInput = document.getElementById("delivery-notes");

  const submitBtn = document.getElementById("place-whatsapp-order");
  const statusBox = document.getElementById("checkout-status");
  const summaryItemsEl = document.getElementById("summary-items");
  const summarySubtotalEl = document.getElementById("summary-subtotal");
  const summaryDeliveryEl = document.getElementById("summary-delivery");
  const summaryDeliveryNoteEl = document.getElementById("summary-delivery-note");
  const summaryTotalEl = document.getElementById("summary-total");

  const onlinePayBtn = document.getElementById("checkout-online-pay");
  const previewBox = document.getElementById("whatsapp-preview-box");
  const previewOrderRefEl = document.getElementById("whatsapp-order-ref");
  const previewPre = document.getElementById("whatsapp-message-preview");
  const directWhatsappLink = document.getElementById("whatsapp-direct-link");
  const copyMessageBtn = document.getElementById("copy-whatsapp-message");

  let lastGeneratedMessage = "";
  let currentIdempotencyKey = "";
  let isSubmitting = false;

  function generateIdempotencyKey() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    const timePart = Date.now().toString(36);
    const randA = Math.random().toString(36).slice(2, 10);
    const randB = Math.random().toString(36).slice(2, 10);
    return ("alh-" + timePart + "-" + randA + randB).slice(0, 64);
  }

  function populateStates() {
    if (!stateSelect) return;
    const states = Array.isArray(Config.NIGERIAN_STATES) ? Config.NIGERIAN_STATES : [];
    states.forEach(function (stateName) {
      const option = document.createElement("option");
      option.value = stateName;
      option.textContent = stateName;
      stateSelect.appendChild(option);
    });
  }

  function setCheckoutStatus(type, message) {
    if (!statusBox) return;
    if (!message) {
      statusBox.hidden = true;
      statusBox.textContent = "";
      statusBox.classList.remove("is-error", "is-success");
      return;
    }
    statusBox.textContent = message;
    statusBox.classList.remove("is-error", "is-success");
    statusBox.classList.add(type === "success" ? "is-success" : "is-error");
    statusBox.hidden = false;
  }

  function hideWhatsAppPreview() {
    lastGeneratedMessage = "";
    if (previewBox) previewBox.hidden = true;
    if (previewOrderRefEl) {
      previewOrderRefEl.hidden = true;
      previewOrderRefEl.textContent = "";
    }
  }

  function resetSubmissionState() {
    currentIdempotencyKey = "";
    hideWhatsAppPreview();
    setCheckoutStatus("", "");
  }

  function applyTotalsToSummary(subtotal, deliveryFee, total) {
    summarySubtotalEl.textContent = Store.formatMoney(subtotal);

    if (deliveryFee > 0) {
      summaryDeliveryEl.textContent = Store.formatMoney(deliveryFee);
      summaryDeliveryNoteEl.textContent = "";
      summaryDeliveryNoteEl.hidden = true;
    } else {
      summaryDeliveryEl.textContent = Store.formatMoney(0) + " (Confirmed at dispatch)";
      summaryDeliveryNoteEl.textContent = Config.DELIVERY_FEE_NOTE || "Delivery fee will be confirmed before dispatch.";
      summaryDeliveryNoteEl.hidden = false;
    }

    summaryTotalEl.textContent = Store.formatMoney(total);
  }

  function renderOrderSummary() {
    const esc = Store.escapeHtml;
    const selectedState = stateSelect ? stateSelect.value : "";
    Store.updateAllCartCounters(cart);

    if (!cart.length) {
      resetSubmissionState();
      if (checkoutEmptyEl) checkoutEmptyEl.hidden = false;
      if (checkoutLayoutEl) checkoutLayoutEl.hidden = true;
      return;
    }

    if (catalogState === "loading") {
      if (checkoutEmptyEl) checkoutEmptyEl.hidden = true;
      if (checkoutLayoutEl) checkoutLayoutEl.hidden = false;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Verifying items...";
      }
      summaryItemsEl.innerHTML =
        '<div class="summary-state" role="status" aria-live="polite">' +
        "<p>Verifying current product prices and availability...</p>" +
        "</div>";
      summarySubtotalEl.textContent = "Checking...";
      summaryDeliveryEl.textContent = "Checking...";
      summaryDeliveryNoteEl.hidden = true;
      summaryTotalEl.textContent = "Checking...";
      return;
    }

    if (catalogState === "error") {
      if (checkoutEmptyEl) checkoutEmptyEl.hidden = true;
      if (checkoutLayoutEl) checkoutLayoutEl.hidden = false;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Send Order via WhatsApp ↗";
      }
      summaryItemsEl.innerHTML =
        '<div class="summary-state summary-state-error" role="alert">' +
        "<p>Unable to verify live product prices right now. Your saved bag is intact.</p>" +
        '<button type="button" class="button button-outline" id="retry-checkout-catalog-btn">Retry</button>' +
        "</div>";
      summarySubtotalEl.textContent = "—";
      summaryDeliveryEl.textContent = "—";
      summaryDeliveryNoteEl.hidden = true;
      summaryTotalEl.textContent = "—";
      return;
    }

    if (submitBtn && !isSubmitting) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Send Order via WhatsApp ↗";
    }

    const summary = Store.getCartSummary(cart, selectedState);

    if (!summary.items.length) {
      resetSubmissionState();
      if (checkoutEmptyEl) checkoutEmptyEl.hidden = false;
      if (checkoutLayoutEl) checkoutLayoutEl.hidden = true;
      return;
    }

    if (checkoutEmptyEl) checkoutEmptyEl.hidden = true;
    if (checkoutLayoutEl) checkoutLayoutEl.hidden = false;

    summaryItemsEl.innerHTML = summary.items.map(function (item) {
      return (
        '<div class="summary-item-row">' +
        '<div class="cart-thumb">' + Store.renderThumbHtml(item) + "</div>" +
        '<div class="summary-item-info">' +
        "<h4>" + esc(item.name) + "</h4>" +
        "<small>" + esc(item.category) + " · " + esc(Store.formatMoney(item.price)) + " each</small>" +
        '<div class="quantity-controls">' +
        '<button type="button" data-qty="' + esc(item.id) + '" data-delta="-1" aria-label="Decrease quantity of ' + esc(item.name) + '">−</button>' +
        "<span>" + esc(item.qty) + "</span>" +
        '<button type="button" data-qty="' + esc(item.id) + '" data-delta="1" aria-label="Increase quantity of ' + esc(item.name) + '">+</button>' +
        '<button type="button" class="remove-item summary-remove" data-remove="' + esc(item.id) + '">Remove</button>' +
        "</div>" +
        "</div>" +
        '<strong class="summary-line-price">' + esc(Store.formatMoney(item.lineTotal)) + "</strong>" +
        "</div>"
      );
    }).join("");

    Store.bindImageFallbacks(summaryItemsEl);
    applyTotalsToSummary(summary.subtotal, summary.deliveryFee, summary.total);
  }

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

  function validateField(fieldKey) {
    if (fieldKey === "name") {
      const val = nameInput.value.trim();
      if (val.length < 2) {
        setFieldError(nameInput, "error-name", "Please enter your full name.");
        return false;
      }
      setFieldError(nameInput, "error-name", "");
      return true;
    }

    if (fieldKey === "phone") {
      const val = phoneInput.value.trim();
      const digits = val.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 15 || !/^\+?[\d\s()-]+$/.test(val)) {
        setFieldError(phoneInput, "error-phone", "Please enter a valid phone number.");
        return false;
      }
      setFieldError(phoneInput, "error-phone", "");
      return true;
    }

    if (fieldKey === "email") {
      const val = emailInput.value.trim();
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
      if (!emailPattern.test(val)) {
        setFieldError(emailInput, "error-email", "Please enter a valid email address.");
        return false;
      }
      setFieldError(emailInput, "error-email", "");
      return true;
    }

    if (fieldKey === "address") {
      const val = addressInput.value.trim();
      if (val.length < 5) {
        setFieldError(addressInput, "error-address", "Please enter your full delivery address.");
        return false;
      }
      setFieldError(addressInput, "error-address", "");
      return true;
    }

    if (fieldKey === "state") {
      if (!stateSelect.value.trim()) {
        setFieldError(stateSelect, "error-state", "Please select your delivery state.");
        return false;
      }
      setFieldError(stateSelect, "error-state", "");
      return true;
    }

    if (fieldKey === "city") {
      const val = cityInput.value.trim();
      if (val.length < 2) {
        setFieldError(cityInput, "error-city", "Please enter your city or area.");
        return false;
      }
      setFieldError(cityInput, "error-city", "");
      return true;
    }

    return true;
  }

  function validateForm() {
    const checks = [
      { key: "name", el: nameInput },
      { key: "phone", el: phoneInput },
      { key: "email", el: emailInput },
      { key: "address", el: addressInput },
      { key: "state", el: stateSelect },
      { key: "city", el: cityInput }
    ];

    let firstInvalid = null;
    let allValid = true;

    checks.forEach(function (item) {
      const ok = validateField(item.key);
      if (!ok) {
        allValid = false;
        if (!firstInvalid) firstInvalid = item.el;
      }
    });

    if (firstInvalid) {
      firstInvalid.focus();
    }
    return allValid;
  }

  async function saveOrderToBackend(customer, requestItems, idempotencyKey) {
    let response;
    try {
      response = await fetch("/.netlify/functions/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey
        },
        body: JSON.stringify({
          customer: customer,
          items: requestItems,
          idempotencyKey: idempotencyKey,
          website: ""
        })
      });
    } catch {
      const netErr = new Error("Unable to reach the order server. Please check your internet connection and try again.");
      netErr.isNetwork = true;
      throw netErr;
    }

    const payload = await response.json().catch(function () {
      return null;
    });

    if (
      !response.ok ||
      !payload ||
      typeof payload.order_ref !== "string" ||
      !payload.order_ref ||
      !Array.isArray(payload.items) ||
      !Number.isFinite(Number(payload.subtotal)) ||
      !Number.isFinite(Number(payload.delivery_fee)) ||
      !Number.isFinite(Number(payload.total))
    ) {
      const err = new Error(
        (payload && payload.error) ||
        "We could not save your order right now. Please try again."
      );
      err.status = response.status;
      throw err;
    }

    return payload;
  }

  // Live validation feedback & idempotency reset when customer/delivery fields change
  [
    ["name", nameInput, "input"],
    ["phone", phoneInput, "input"],
    ["email", emailInput, "input"],
    ["address", addressInput, "input"],
    ["state", stateSelect, "change"],
    ["city", cityInput, "input"]
  ].forEach(function (entry) {
    const key = entry[0];
    const el = entry[1];
    const evt = entry[2];
    if (!el) return;
    el.addEventListener(evt, function () {
      resetSubmissionState();
      if (el.getAttribute("aria-invalid") === "true" || key === "state") {
        validateField(key);
      }
      if (key === "state") {
        renderOrderSummary();
      }
    });
    el.addEventListener("blur", function () {
      if (el.value.trim() !== "") {
        validateField(key);
      }
    });
  });

  if (notesInput) {
    notesInput.addEventListener("input", resetSubmissionState);
  }

  if (summaryItemsEl) {
    summaryItemsEl.addEventListener("click", function (event) {
      if (event.target.closest("#retry-checkout-catalog-btn")) {
        initCheckoutCatalog(true);
        return;
      }
      if (isSubmitting || catalogState !== "ready") return;

      const qtyBtn = event.target.closest("[data-qty]");
      if (qtyBtn) {
        cart = Store.changeCartItemQty(qtyBtn.dataset.qty, Number(qtyBtn.dataset.delta));
        resetSubmissionState();
        renderOrderSummary();
        return;
      }

      const removeBtn = event.target.closest("[data-remove]");
      if (removeBtn) {
        cart = Store.removeCartItem(removeBtn.dataset.remove);
        resetSubmissionState();
        renderOrderSummary();
        Store.showToast("Item removed from bag");
      }
    });
  }

  if (form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (isSubmitting) return;

      if (catalogState !== "ready") {
        setCheckoutStatus("error", "Please verify your bag items from the catalogue before placing your order.");
        Store.showToast("Please verify your bag items first.");
        return;
      }

      const localSummary = Store.getCartSummary(cart, stateSelect ? stateSelect.value : "");
      if (!localSummary.items.length) {
        Store.showToast("Your bag is empty.");
        renderOrderSummary();
        return;
      }

      if (!validateForm()) {
        setCheckoutStatus("error", "Please complete the highlighted delivery details.");
        Store.showToast("Please complete the highlighted delivery details.");
        return;
      }

      const customer = {
        fullName: nameInput.value.trim(),
        phone: phoneInput.value.trim(),
        email: emailInput.value.trim(),
        address: addressInput.value.trim(),
        state: stateSelect.value.trim(),
        city: cityInput.value.trim(),
        instructions: notesInput ? notesInput.value.trim() : ""
      };

      const requestItems = localSummary.items.map(function (item) {
        return { id: item.id, qty: item.qty };
      });

      if (!currentIdempotencyKey) {
        currentIdempotencyKey = generateIdempotencyKey();
      }

      isSubmitting = true;
      setCheckoutStatus("", "");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving order...";
      }

      try {
        const data = await saveOrderToBackend(customer, requestItems, currentIdempotencyKey);

        const verifiedSummary = {
          items: data.items,
          subtotal: Number(data.subtotal),
          deliveryFee: Number(data.delivery_fee),
          total: Number(data.total)
        };

        applyTotalsToSummary(
          verifiedSummary.subtotal,
          verifiedSummary.deliveryFee,
          verifiedSummary.total
        );

        const message = Store.buildWhatsAppOrderMessage(customer, verifiedSummary, data.order_ref);
        if (!message) {
          throw new Error("Could not format WhatsApp order message.");
        }

        const whatsappUrl = Store.getWhatsAppUrl(message);
        lastGeneratedMessage = message;

        if (previewOrderRefEl) {
          previewOrderRefEl.textContent = "Order Reference: " + data.order_ref;
          previewOrderRefEl.hidden = false;
        }
        if (previewBox && previewPre && directWhatsappLink) {
          previewPre.textContent = message;
          directWhatsappLink.setAttribute("href", whatsappUrl);
          previewBox.hidden = false;
        }

        const popup = window.open(whatsappUrl, "_blank", "noopener,noreferrer");
        if (!popup || popup.closed) {
          setCheckoutStatus(
            "success",
            "Order " + data.order_ref + " has been saved. If WhatsApp did not open automatically, click 'Open WhatsApp ↗' in the Order Summary panel."
          );
          Store.showToast("Order " + data.order_ref + " saved. Use Open WhatsApp ↗ if needed.");
          if (directWhatsappLink) {
            directWhatsappLink.focus();
          }
        } else {
          setCheckoutStatus(
            "success",
            "Order " + data.order_ref + " has been saved. Send the pre-filled message in WhatsApp to confirm dispatch."
          );
          Store.showToast("Order " + data.order_ref + " saved.");
        }
      } catch (err) {
        if (err && err.status === 409) {
          currentIdempotencyKey = "";
        }
        hideWhatsAppPreview();
        const message = (err && err.message) || "We could not save your order. Please try again.";
        setCheckoutStatus("error", message);
        Store.showToast(message);
      } finally {
        isSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Send Order via WhatsApp ↗";
        }
      }
    });
  }

  if (copyMessageBtn) {
    copyMessageBtn.addEventListener("click", function () {
      if (!lastGeneratedMessage) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(lastGeneratedMessage).then(function () {
          Store.showToast("Order message copied to clipboard");
        }).catch(function () {
          Store.showToast("Select and copy the message above");
        });
      } else {
        Store.showToast("Select and copy the message above");
      }
    });
  }

  if (onlinePayBtn) {
    onlinePayBtn.addEventListener("click", function () {
      Store.showToast("Online payment integration is currently disabled. Please use WhatsApp ordering.");
    });
  }

  async function initCheckoutCatalog(force) {
    cart = Store.readRawCart();
    if (!cart.length) {
      catalogState = "ready";
      renderOrderSummary();
      return;
    }

    catalogState = "loading";
    setCheckoutStatus("", "");
    renderOrderSummary();

    try {
      await Store.loadCatalog({ force: Boolean(force) });
      catalogState = "ready";
      const cartState = Store.loadCart();
      cart = cartState.items;
      renderOrderSummary();

      if (cartState.cleaned) {
        Store.showToast("Updated your bag to match current items.");
      }
    } catch {
      catalogState = "error";
      renderOrderSummary();
      setCheckoutStatus(
        "error",
        "Unable to verify current product prices from our catalogue. Your saved bag is safe — please retry."
      );
    }
  }

  Store.initSharedChrome();
  populateStates();
  initCheckoutCatalog(false);
})();
