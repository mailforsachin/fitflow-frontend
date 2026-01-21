// frontend/js/dashboard.js
// SOURCE OF TRUTH — DASHBOARD ONLY
// STEP 3: Clean, informational dashboard (NO CSS changes)

console.log("✅ DASHBOARD.JS STEP 3 LOADED");

const TRAINING_MODE_KEY = "fitflow_training_mode";

function getTrainingMode() {
  return localStorage.getItem(TRAINING_MODE_KEY) || "home";
}

function setTrainingMode(mode) {
  localStorage.setItem(TRAINING_MODE_KEY, mode);
  loadTodayRecommendation();
}


/*document.addEventListener("DOMContentLoaded", () => {
  loadDashboard();
});*/

/* =========================
   MAIN DASHBOARD LOAD
========================= */

/*async function loadDashboard() {
  try {
    await Promise.all([
      loadStats(),
      loadTodayRecommendation(),
      loadQuickProgressChart(),
    ]);
  } catch (err) {
    console.error("Dashboard load failed:", err);
  }
}*/
async function loadDashboard() {
  const user = getCurrentUser();
  if (!user) {
    console.warn("Dashboard blocked: no user");
    return;
  }

  try {
    await Promise.all([
      loadStats(),
      loadTodayRecommendation(),
      loadQuickProgressChart(),
    ]);
  } catch (err) {
    console.error("Dashboard load failed:", err);
  }
}


/* =========================
   STATS CARDS
========================= */

async function loadStats() {
  try {
    const [streakRes, monthRes, volumeRes, rankRes] = await Promise.all([
      apiFetch("/api/progress/streak"),
      apiFetch("/api/progress/monthly"),
      apiFetch("/api/progress/volume"),
      apiFetch("/api/leaderboard/me"),
    ]);

    if (streakRes.ok) {
      const { streak } = await streakRes.json();
      setText("current-streak", streak ?? 0);
    }

    if (monthRes.ok) {
      const { workouts } = await monthRes.json();
      setText("month-workouts", workouts ?? 0);
    }

    if (volumeRes.ok) {
      const data = await volumeRes.json();
      const total = Array.isArray(data)
        ? data.reduce((s, d) => s + (d.volume || 0), 0)
        : 0;
      setText("total-volume", Math.round(total));
    }

    if (rankRes.ok) {
      const { rank } = await rankRes.json();
      setText("leaderboard-rank", rank ?? "—");
    }
  } catch (err) {
    console.warn("Stats load error:", err);
  }
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

/* =========================
   TODAY'S WORKOUT (INFO ONLY)
========================= */

async function loadTodayRecommendation() {
  const container = document.getElementById("today-workout-content");
  if (!container) return;

  container.innerHTML = `<p class="empty-state">Loading today’s workout…</p>`;

  try {
    // 🔑 FIRST: ask the real workout plan
    const planRes = await apiFetch("/api/workouts/today/plan");

    if (planRes.ok) {
      const plan = await planRes.json();

      if (plan.state === "training" || plan.state === "completed") {
        renderWorkoutSuggestion(container, {
          suggested_focus: [plan.split?.toUpperCase()],
          reason:
            plan.state === "completed"
              ? "Workout completed today"
              : "Today’s planned workout",
        });
        return;
      }

      if (plan.state === "rest_day") {
        renderRestDay(container, {
          reason: "Scheduled recovery day",
        });
        return;
      }
    }

    // 🔁 FALLBACK: recommendation engine
    const mode = getTrainingMode();
    const res = await apiFetch(`/api/recommendations/today?mode=${mode}`);
    if (!res.ok) throw new Error("Recommendation failed");

    const data = await res.json();

    if (data.type === "rest") {
      renderRestDay(container, data);
    } else {
      renderWorkoutSuggestion(container, data);
    }
  } catch (err) {
    console.error("Recommendation error:", err);
    container.innerHTML = `<p class="empty-state">Unable to load today’s plan</p>`;
  }
}

function renderRestDay(container, data) {
  const summary = data.summary
    ? Object.keys(data.summary)
        .map(m => `<span class="pill">${m}</span>`)
        .join(" ")
    : "";

  container.innerHTML = `
    <div class="rest-day">
      <h4>🧠 Recovery Day</h4>
      <p>${data.reason}</p>

      ${summary ? `<div class="focus-list">${summary}</div>` : ""}

      <p class="hint">
        Rest is part of progress. Your streak is safe.
      </p>
    </div>
  `;
}

function renderWorkoutSuggestion(container, data) {
  const focus = (data.suggested_focus || [])
    .map(m => `<span class="pill">${m}</span>`)
    .join(" ");

  container.innerHTML = `
    <div class="workout-suggestion">
      <h4>🔥 Today’s Focus</h4>

      <div class="focus-list">
        ${focus || "General Training"}
      </div>

      <p class="hint">
        ${data.reason || "Based on your recent workouts"}
      </p>

      ${
        data.warning
          ? `<p class="warning">⚠️ ${data.warning}</p>`
          : ""
      }
${data.equipment_hint ? `<p class="hint">🏋️ ${data.equipment_hint}</p>` : ""}
    </div>
  `;
}

/* =========================
   QUICK PROGRESS CHART
========================= */

async function loadQuickProgressChart() {
  if (typeof loadVolumeChart === "function") {
    loadVolumeChart();
  }
}
window.addEventListener("fitflow:auth-ready", () => {
  loadDashboard();
});
