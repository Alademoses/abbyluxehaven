// =============================================================================
// ABBYLUXEHAVEN — CUSTOMER ORDER TRACKING CLIENT
// Calls POST /.netlify/functions/track-order and renders minimal status view.
// =============================================================================

(function () {
  const Store = window.AbbyStore;
  if (!Store) return;

  const PROGRESS_STAGES = [
    "pending",
    "confirmed",
    "processing",
    "dispatched",
    "delivered"
  ];

  const form = document.getElementById("track-order-form");
  const refInput = document.getElementById("track-order-ref");
  const phoneInput = document.getElementById("track-phone");
  const formStatusBox = document.getElementById("track-form-status");
  const submitBtn = document.getElementById("track-submit-btn");
  const refreshBtn = document.getElementById("track-refresh-btn");

  const emptyStateEl = document.getElementById("track-empty-state");
  const loadingStateEl = document.getElementById("track-loading-state");
  const errorStateEl = document.getElementById("track-error-state");
  const errorMessageEl = document.getElementById("track-error-message");
  const resultStateEl = document.getElementById("track-result-state");

  const resultRefEl = document.getElementById("result-order-ref");
  const resultDateEl = document.getElementById("result-order-date");
  const resultUpdatedWrapEl = document.getElementById("result-updated-wrap");
  const resultUpdatedEl = document.getElementById("result-order-updated");
  const resultStatusBadgeEl = document.getElementById("result-status-badge");
  const progressSectionEl = document.getElementById("track-progress-section");
  const progressStepEls = document.querySelectorAll("#track-progress-steps .track-step");
  const cancelledBoxEl = document.getElementById("track-cancelled-box");

  let isChecking = false;
  let lastVerifiedQuery = null;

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

  function setFormStatus(type, message) {
    if (!formStatusBox) return;
    if (!message) {
      formStatusBox.hidden = true;
      formStatusBox.textContent = "";
      formStatusBox.classList.remove("is-error", "is-success");
      return;
    }
    formStatusBox.textContent = message;
    formStatusBox.classList.remove("is-error", "is-success");
    formStatusBox.classList.add(type === "success" ? "is-success" : "is-error");
    formStatusBox.hidden = false;
  }

  function setPanelState(stateName, errorText) {
    if (emptyStateEl) emptyStateEl.hidden = stateName !== "empty";
    if (loadingStateEl) loadingStateEl.hidden = stateName !== "loading";
    if (errorStateEl) errorStateEl.hidden = stateName !== "error";
    if (resultStateEl) resultStateEl.hidden = stateName !== "result";

    if (stateName === "error" && errorMessageEl) {
      errorMessageEl.textContent =
        errorText ||
        "No matching order was found for that order reference and phone number. Please check your details and try again.";
    }
  }

  function formatDateText(isoValue) {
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

  function formatStatusLabel(status) {
    const clean = String(status || "pending").trim().toLowerCase();
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  function validateField(key) {
    if (key === "ref" && refInput) {
      const val = refInput.value.trim().toUpperCase();
      if (!/^[A-Z0-9_-]{6,48}$/.test(val)) {
        setFieldError(refInput, "error-track-ref", "Please enter a valid order reference (e.g. ALH-20261211-A1B2C3).");
        return false;
      }
      setFieldError(refInput, "error-track-ref", "");
      return true;
    }

    if (key === "phone" && phoneInput) {
      const val = phoneInput.value.trim();
      const digits = val.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 15 || !/^\+?[\d\s()-]+$/.test(val)) {
        setFieldError(phoneInput, "error-track-phone", "Please enter the phone number used when placing the order.");
        return false;
      }
      setFieldError(phoneInput, "error-track-phone", "");
      return true;
    }

    return true;
  }

  function validateForm() {
    const refOk = validateField("ref");
    const phoneOk = validateField("phone");
    if (!refOk && refInput) {
      refInput.focus();
    } else if (!phoneOk && phoneInput) {
      phoneInput.focus();
    }
    return refOk && phoneOk;
  }

  function renderOrderResult(data) {
    const status = String(data.order_status || "pending").trim().toLowerCase();
    const safeSlug = PROGRESS_STAGES.indexOf(status) !== -1 || status === "cancelled" ? status : "pending";

    if (resultRefEl) resultRefEl.textContent = data.order_ref || "";
    if (resultDateEl) resultDateEl.textContent = formatDateText(data.created_at);

    if (resultUpdatedWrapEl && resultUpdatedEl) {
      if (data.updated_at && data.updated_at !== data.created_at) {
        resultUpdatedEl.textContent = formatDateText(data.updated_at);
        resultUpdatedWrapEl.hidden = false;
      } else {
        resultUpdatedWrapEl.hidden = true;
      }
    }

    if (resultStatusBadgeEl) {
      resultStatusBadgeEl.textContent = formatStatusLabel(safeSlug);
      resultStatusBadgeEl.className = "admin-status-badge track-status-pill status-" + safeSlug;
    }

    if (safeSlug === "cancelled") {
      if (progressSectionEl) progressSectionEl.hidden = true;
      if (cancelledBoxEl) cancelledBoxEl.hidden = false;
    } else {
      if (progressSectionEl) progressSectionEl.hidden = false;
      if (cancelledBoxEl) cancelledBoxEl.hidden = true;

      const activeIndex = PROGRESS_STAGES.indexOf(safeSlug);
      progressStepEls.forEach(function (stepEl) {
        const stepSlug = stepEl.getAttribute("data-step");
        const stepIndex = PROGRESS_STAGES.indexOf(stepSlug);
        stepEl.classList.remove("is-done", "is-current", "is-upcoming");
        if (stepIndex < activeIndex) {
          stepEl.classList.add("is-done");
        } else if (stepIndex === activeIndex) {
          stepEl.classList.add("is-current");
        } else {
          stepEl.classList.add("is-upcoming");
        }
      });
    }

    setPanelState("result");
  }

  async function lookupOrder(orderRef, phone) {
    if (isChecking) return;

    isChecking = true;
    setFormStatus("", "");
    setPanelState("loading");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Checking status...";
    }
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = "Refreshing...";
    }

    try {
      let response;
      try {
        response = await fetch("/.netlify/functions/track-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderRef: orderRef,
            phone: phone,
            website: ""
          })
        });
      } catch {
        throw new Error("Unable to reach the tracking service. Please check your internet connection and try again.");
      }

      const payload = await response.json().catch(function () {
        return null;
      });

      if (!response.ok || !payload || typeof payload.order_ref !== "string" || typeof payload.order_status !== "string") {
        const msg = (payload && payload.error) || "Unable to verify your order right now. Please try again.";
        const err = new Error(msg);
        err.status = response.status;
        throw err;
      }

      lastVerifiedQuery = { orderRef: orderRef, phone: phone };
      renderOrderResult(payload);
    } catch (err) {
      const msg = (err && err.message) || "Unable to check order status right now.";
      setPanelState("error", msg);
      setFormStatus("error", msg);
    } finally {
      isChecking = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Check Order Status ↗";
      }
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.textContent = "Refresh Status";
      }
    }
  }

  if (refInput) {
    refInput.addEventListener("input", function () {
      if (refInput.getAttribute("aria-invalid") === "true") {
        validateField("ref");
      }
    });
  }

  if (phoneInput) {
    phoneInput.addEventListener("input", function () {
      if (phoneInput.getAttribute("aria-invalid") === "true") {
        validateField("phone");
      }
    });
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (isChecking) return;

      if (!validateForm()) {
        setFormStatus("error", "Please enter a valid order reference and phone number.");
        return;
      }

      const orderRef = refInput.value.trim().toUpperCase();
      const phone = phoneInput.value.trim();
      refInput.value = orderRef;
      lookupOrder(orderRef, phone);
    });
  }

  if (refreshBtn) {
    refreshBtn.addEventListener("click", function () {
      if (isChecking || !lastVerifiedQuery) return;
      lookupOrder(lastVerifiedQuery.orderRef, lastVerifiedQuery.phone);
    });
  }

  function prefillOrderRefFromUrl() {
    if (!refInput || typeof URLSearchParams !== "function") return;
    const params = new URLSearchParams(window.location.search);
    const refParam = (params.get("ref") || "").trim().toUpperCase();
    if (/^[A-Z0-9_-]{6,48}$/.test(refParam)) {
      refInput.value = refParam;
    }
  }

  Store.initSharedChrome();
  Store.updateAllCartCounters(Store.readRawCart());
  prefillOrderRefFromUrl();
  setPanelState("empty");
})();
