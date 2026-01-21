// frontend/js/calendar.js
// Reusable FitFlow calendar renderer
// Expects backend: GET /api/workouts/calendar/{year}/{month}

async function loadCalendar(year, month) {
  const container = document.getElementById("calendar");
  if (!container) return;

  container.innerHTML = `<p class="empty-state">Loading calendar…</p>`;

  try {
    const res = await apiFetch(
      `/api/workouts/calendar/${year}/${month}`
    );
    if (!res.ok) throw new Error("Calendar fetch failed");

    const days = await res.json();

    if (!Array.isArray(days) || days.length === 0) {
      container.innerHTML = `<p class="empty-state">No workouts this month</p>`;
      return;
    }

    renderCalendar(container, days);
  } catch (err) {
    console.error("Calendar error:", err);
    container.innerHTML = `<p class="empty-state">Unable to load calendar</p>`;
  }
}

function renderCalendar(container, days) {
  container.innerHTML = "";

  days.forEach(day => {
    const badge = getStateBadge(day.state);

    container.innerHTML += `
      <div class="calendar-day">
        <div class="calendar-date">
          ${day.date}
        </div>

        <div class="calendar-info">
          <strong>${day.split?.toUpperCase() || "—"}</strong>
          <span class="calendar-badge ${badge.class}">
            ${badge.label}
          </span>
        </div>

        <div class="calendar-meta">
          ${day.exercise_count} exercises
        </div>
      </div>
    `;
  });
}

function getStateBadge(state) {
  switch (state) {
    case "completed":
      return { label: "Completed", class: "badge-completed" };
    case "rest_day":
      return { label: "Rest", class: "badge-rest" };
    default:
      return { label: "Training", class: "badge-training" };
  }
}

// Optional helper
window.loadCalendar = loadCalendar;
