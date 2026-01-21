// /var/www/fitflow/frontend/js/app.js
// MAIN APPLICATION CONTROLLER — NO AUTH LOGIC HERE

/* =========================
   VIEW LOAD HELPERS
========================= */

async function loadHTML(file) {
    const res = await fetch(`/${file}`, { cache: "no-store" });
    if (!res.ok) {
        throw new Error(`Failed to load ${file}`);
    }

    const html = await res.text();

    const container = document.getElementById("workout-view");
    if (!container) {
        throw new Error("workout-view container not found");
    }

    container.innerHTML = html;
}



async function loadScript(src) {
    return new Promise((resolve, reject) => {
        // prevent duplicate loads
        if (document.querySelector(`script[src="${src}"]`)) {
            resolve();
            return;
        }

        const script = document.createElement("script");
        script.src = src;
        script.defer = true;
        script.onload = resolve;
        script.onerror = reject;
        document.body.appendChild(script);
    });
}



class FitFlowApp {
    constructor() {
        this.currentUser = getCurrentUser();
        this.init();
    }

    async init() {
        console.log("🚀 FitFlow App Initialized");

        this.initEventListeners();
        this.loadInitialView();
    }

    /* =========================
       NAVIGATION & VIEW MGMT
    ========================= */

    initEventListeners() {
        document.querySelectorAll(".nav-link, .bottom-nav-link").forEach(link => {
            link.addEventListener("click", e => {
                e.preventDefault();
                const view = link.getAttribute("href").substring(1);
                window.location.hash = view;
                this.showView(view);
            });
        });

        window.addEventListener("hashchange", () => this.loadInitialView());

        const loginForm = document.getElementById("login-form");
        if (loginForm) {
            loginForm.addEventListener("submit", e => this.handleLogin(e));
        }

        const registerForm = document.getElementById("register-form");
        if (registerForm) {
            registerForm.addEventListener("submit", e => this.handleRegister(e));
        }

        const logoutBtn = document.getElementById("logout-btn");
        if (logoutBtn) {
            logoutBtn.addEventListener("click", () => logout());
        }

        const startWorkoutBtn = document.getElementById("start-workout-btn");
        if (startWorkoutBtn) {
            startWorkoutBtn.addEventListener("click", () => {
                window.location.hash = "workout";
                this.showView("workout");
            });
        }
    }

    loadInitialView() {
        const hash = window.location.hash.substring(1);
        const user = getCurrentUser();

        if (!user) {
            this.showView("auth");
            return;
        }

        this.currentUser = user;
        this.showView(hash || "dashboard");
    }

    showView(viewName) {
        document.querySelectorAll(".view").forEach(v =>
            v.classList.remove("active")
        );

        const el = document.getElementById(`${viewName}-view`);
        if (el) el.classList.add("active");

        this.loadViewContent(viewName);
    }

async loadViewContent(view) {
    switch (view) {
        case "dashboard":
            if (typeof loadDashboard === "function") loadDashboard();
            break;

case "workout": {
    const user = getCurrentUser();
    if (!user) {
        console.warn("Workout blocked: no user");
        window.location.hash = "auth";
        return;
    }

    await loadHTML("workout.html");
    await loadScript("/js/workouts.js");

    if (typeof loadWorkoutPage === "function") {
        await loadWorkoutPage();
    }
    break;
}
      

        case "calendar":
            if (typeof loadCalendar === "function") {
                const now = new Date();
                loadCalendar(now.getFullYear(), now.getMonth() + 1);
            }
            break;

        case "leaderboard":
            if (typeof loadLeaderboard === "function") loadLeaderboard();
            break;
    }
}


    /* =========================
       AUTH HANDLERS
    ========================= */

    async handleLogin(e) {
        e.preventDefault();

        const email = document.getElementById("login-email").value;
        const password = document.getElementById("login-password").value;

        try {
            await login(email, password);
            this.currentUser = getCurrentUser();
            window.location.hash = "dashboard";
            this.showView("dashboard");
        } catch (err) {
            alert("Login failed");
        }
    }

    async handleRegister(e) {
        e.preventDefault();

        const email = document.getElementById("register-email").value;
        const username = document.getElementById("register-username").value;
        const password = document.getElementById("register-password").value;

        const res = await fetch("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, username, password }),
        });

        if (!res.ok) {
            alert("Registration failed");
            return;
        }

        alert("Registered successfully. Please login.");
        document.querySelector('[data-tab="login"]').click();
    }
}

/* =========================
   BOOT
========================= */

document.addEventListener("DOMContentLoaded", () => {
    window.fitflowApp = new FitFlowApp();
});
