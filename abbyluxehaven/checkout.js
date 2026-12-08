// =============================================================================
// ABBYLUXEHAVEN — CHECKOUT PAGE, VALIDATION & WHATSAPP ORDER GENERATION
// =============================================================================

(function () {
  const Store = window.AbbyStore;
  const Config = window.ABBY_CONFIG || {};
  if (!Store) return;

  const initialCartState = Store.loadCart();
  let cart = initialCartState.items;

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

  const summaryItemsEl = document.getElementById("summary-items");
  const summarySubtotalEl = document.getElementById("summary-subtotal");
  const summaryDeliveryEl = document.getElementById("summary-delivery");
  const summaryDeliveryNoteEl = document.getElementById("summary-delivery-note");
  const summaryTotalEl = document.getElementById("summary-total");

  const onlinePayBtn = document.getElementById("checkout-online-pay");
  const previewBox = document.getElementById("whatsapp-preview-box");
  const previewPre = document.getElementById("whatsapp-message-preview");
  const directWhatsappLink = document.getElementById("whatsapp-direct-link");
  const copyMessageBtn = document.getElementById("copy-whatsapp-message");

  let lastGeneratedMessage = "";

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

  function hideWhatsAppPreview() {
    lastGeneratedMessage = "";
    if (previewBox) previewBox.hidden = true;
  }

  function renderOrderSummary() {
    const esc = Store.escapeHtml;
    const selectedState = stateSelect ? stateSelect.value : "";
    const summary = Store.getCartSummary(cart, selectedState);
    Store.updateAllCartCounters(cart);

    if (!summary.items.length) {
      hideWhatsAppPreview();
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

    summarySubtotalEl.textContent = Store.formatMoney(summary.subtotal);

    if (summary.deliveryFee > 0) {
      summaryDeliveryEl.textContent = Store.formatMoney(summary.deliveryFee);
      summaryDeliveryNoteEl.textContent = "";
      summaryDeliveryNoteEl.hidden = true;
    } else {
      summaryDeliveryEl.textContent = Store.formatMoney(0) + " (Confirmed at dispatch)";
      summaryDeliveryNoteEl.textContent = Config.DELIVERY_FEE_NOTE || "Delivery fee will be confirmed before dispatch.";
      summaryDeliveryNoteEl.hidden = false;
    }

    summaryTotalEl.textContent = Store.formatMoney(summary.total);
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

  // Live validation feedback on input/change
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
      hideWhatsAppPreview();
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
    notesInput.addEventListener("input", hideWhatsAppPreview);
  }

  if (summaryItemsEl) {
    summaryItemsEl.addEventListener("click", function (event) {
      const qtyBtn = event.target.closest("[data-qty]");
      if (qtyBtn) {
        cart = Store.changeCartItemQty(qtyBtn.dataset.qty, Number(qtyBtn.dataset.delta));
        hideWhatsAppPreview();
        renderOrderSummary();
        return;
      }

      const removeBtn = event.target.closest("[data-remove]");
      if (removeBtn) {
        cart = Store.removeCartItem(removeBtn.dataset.remove);
        hideWhatsAppPreview();
        renderOrderSummary();
        Store.showToast("Item removed from bag");
      }
    });
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();

      const summary = Store.getCartSummary(cart, stateSelect ? stateSelect.value : "");
      if (!summary.items.length) {
        Store.showToast("Your bag is empty.");
        renderOrderSummary();
        return;
      }

      if (!validateForm()) {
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

      const message = Store.buildWhatsAppOrderMessage(customer, summary);
      if (!message) return;

      const whatsappUrl = Store.getWhatsAppUrl(message);
      lastGeneratedMessage = message;

      if (previewBox && previewPre && directWhatsappLink) {
        previewPre.textContent = message;
        directWhatsappLink.setAttribute("href", whatsappUrl);
        previewBox.hidden = false;
      }

      window.open(whatsappUrl, "_blank", "noopener,noreferrer");
      Store.showToast("WhatsApp order message prepared.");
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
      Store.showToast("Online payment integration will be enabled in a later stage. Please use WhatsApp ordering.");
    });
  }

  Store.initSharedChrome();
  populateStates();
  renderOrderSummary();

  if (initialCartState.cleaned) {
    Store.showToast("Updated your bag to match current items.");
  }
})();

