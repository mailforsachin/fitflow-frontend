// /var/www/fitflow/frontend/js/auth.js
// SINGLE SOURCE OF AUTH TRUTH (LOCALSTORAGE + MEMORY)

const TOKEN_KEY = "fitflow_token";
const USER_KEY = "fitflow_user";

let AUTH_TOKEN = localStorage.getItem(TOKEN_KEY);
let CURRENT_USER = null;

/* =========================
   AUTH HELPERS
========================= */

function setAuth(token, user) {
    AUTH_TOKEN = token;
    CURRENT_USER = user;
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearAuth() {
    AUTH_TOKEN = null;
    CURRENT_USER = null;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}

function getToken() {
    return AUTH_TOKEN;
}

function getCurrentUser() {
    if (CURRENT_USER) return CURRENT_USER;
    const stored = localStorage.getItem(USER_KEY);
    if (!stored) return null;
    CURRENT_USER = JSON.parse(stored);
    return CURRENT_USER;
}

/* =========================
   GLOBAL apiFetch (ONLY ONE)
========================= */

window.apiFetch = async function (url, options = {}) {
    const headers = options.headers || {};

    if (AUTH_TOKEN) {
        headers["Authorization"] = `Bearer ${AUTH_TOKEN}`;
    }

    return fetch(url, {
        ...options,
        headers,
    });
};

/* =========================
   AUTH ACTIONS
========================= */

async function login(username, password) {
    const body = new URLSearchParams();
    body.append("username", username);
    body.append("password", password);

    const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
    });

    if (!res.ok) {
        throw new Error("Login failed");
    }

    const data = await res.json();
    setAuth(data.access_token, data.user);
    return data.user;
}

async function logout() {
    clearAuth();
    window.location.hash = "auth";
    window.location.reload();
}

/* =========================
   BOOTSTRAP AUTH (ON LOAD)
========================= */

(async function bootstrapAuth() {
    if (!AUTH_TOKEN) return;

    try {
        const res = await fetch("/api/auth/me", {
            headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
        });

        if (!res.ok) {
            clearAuth();
            return;
        }

        CURRENT_USER = await res.json();
        //console.log("✅ Auth restored:", CURRENT_USER.username);
window.dispatchEvent(new Event("fitflow:auth-ready"));
    } catch (err) {
        console.error("Auth bootstrap failed", err);
        clearAuth();
    }
})();

/* =========================
   EXPOSE GLOBALS
========================= */

window.login = login;
window.logout = logout;
window.getToken = getToken;
window.getCurrentUser = getCurrentUser;
