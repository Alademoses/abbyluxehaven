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

  const tabButtons = document.querySelectorAll("[data-admin-tab]");
  const tabPanels = {
    overview: document.getElementById("admin-panel-overview"),
    products: document.getElementById("admin-panel-products"),
    categories: document.getElementById("admin-panel-categories"),
    orders: document.getElementById("admin-panel-orders")
  };

  let isAuthenticating = false;
  let isSigningOut = false;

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
      return;
    }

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
