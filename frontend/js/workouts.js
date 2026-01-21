// frontend/js/workouts.js
// SOURCE OF TRUTH: BACKEND ONLY
// Frontend ONLY renders what backend sends

console.log("🏋️ workouts.js loaded (CLEAN MODE)");

// global state
window.lastExercises = [];

/* =========================
   MAIN LOAD
========================= */

async function loadWorkoutPage() {
  try {
    const res = await apiFetch("/api/workouts/today/plan");

    if (!res.ok) {
      const text = await res.text();
      console.error("Workout API error:", text);
      throw new Error("Failed to load workout plan");
    }

    const data = await res.json();
    console.log("Workout data:", data);

    if (data.state === "rest") {
      showWorkoutError("😴 Rest day. No workout scheduled.");
      return;
    }

    if (data.state === "completed") {
      showWorkoutError("🎉 Workout completed! Great job.");
      return;
    }

    if (!Array.isArray(data.exercises) || data.exercises.length === 0) {
      showWorkoutError("No exercises found.");
      return;
    }

    window.lastExercises = data.exercises;

    renderWorkoutSummary({
      split: data.split,
    });

    renderExercises(window.lastExercises);

  } catch (err) {
    console.error("Workout load error:", err);
    showWorkoutError("Unable to load workout.");
  }
}

/* =========================
   HEADER
========================= */

function renderWorkoutSummary(data) {
  const title = document.getElementById("workout-title");
  const meta = document.getElementById("workout-meta");

  if (title) title.textContent = "Today's Workout";

  if (meta) {
    meta.innerHTML = `
      <div class="workout-meta-row">
        <span>${data.split ? data.split.toUpperCase() : "GENERAL"}</span>

        <div class="env-toggle">
          <label>Environment:</label>
          <select disabled>
            <option>Backend Decided</option>
          </select>
        </div>
      </div>
    `;
  }
}

/* =========================
   EXERCISES (NO FILTERING)
========================= */

function renderExercises(exercises) {
  const container = document.getElementById("exercise-list");
  if (!container) return;

  container.innerHTML = "";

  exercises.forEach(ex => {
    container.insertAdjacentHTML(
      "beforeend",
      `
      <div class="card exercise-card" data-exercise-id="${ex.id}">
        <div class="exercise-media">
  ${
    ex.youtube_id
      ? `
        <iframe
          width="100%"
          height="215"
          src="https://www.youtube.com/embed/${ex.youtube_id}"
          title="${ex.name}"
          frameborder="0"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen>
        </iframe>
      `
      : ex.gif_url
        ? `
          <img
            src="${ex.gif_url}"
            alt="${ex.name}"
            loading="lazy"
            onerror="this.src='/assets/placeholders/exercise.png'"
          />
        `
        : `
          <img
            src="/assets/placeholders/exercise.png"
            alt="${ex.name}"
            loading="lazy"
          />
        `
  }
</div>


        <div class="exercise-info">
          <h4>${ex.name}</h4>

<p class="subtle-text">
  ${
    ex.sets
      ? `${ex.sets} × ${ex.reps} reps`
      : `${ex.reps} minutes`
  }
</p>

          <div class="exercise-meta">
            <span class="pill pill-env">${ex.environment}</span>

            ${
              ex.substituted
                ? `<span class="pill pill-sub">Auto-substituted</span>`
                : ""
            }
          </div>

          ${
            ex.reason
              ? `<p class="subtle-text">↪ ${ex.reason}</p>`
              : ""
          }

          ${
            ex.progression_note
              ? `<p class="subtle-text">📈 ${ex.progression_note}</p>`
              : ""
          }

          <details class="exercise-instructions">
            <summary>How to do it</summary>
            <p>${ex.instructions || "No instructions available."}</p>
          </details>
        </div>

        <div class="exercise-actions">
          <button class="btn btn-primary" onclick="logSet(${ex.id})">
            Log Set
          </button>
        </div>
      </div>
      `
    );
  });
}

/* =========================
   LOG SET
========================= */

function logSet(exerciseId) {
  const card = document.querySelector(`[data-exercise-id="${exerciseId}"]`);
  if (!card || card.querySelector(".set-form")) return;

  card.insertAdjacentHTML(
    "beforeend",
    `
    <form class="set-form">
      <input type="number" placeholder="Sets" value="3" required />
      <input type="number" placeholder="Reps" value="10" required />
      <input type="number" placeholder="Weight" value="0" />
      <input type="number" placeholder="RPE (1–10)" min="1" max="10" />

      <div class="exercise-actions">
        <button type="submit" class="btn btn-primary">Save</button>
        <button type="button" class="btn btn-secondary cancel-set">Cancel</button>
      </div>
    </form>
    `
  );

  const form = card.querySelector(".set-form");
  form.querySelector(".cancel-set").onclick = () => form.remove();

  form.onsubmit = async (e) => {
    e.preventDefault();
    const inputs = form.querySelectorAll("input");

    const payload = {
      exercise_id: exerciseId,
      sets: Number(inputs[0].value),
      reps: Number(inputs[1].value),
      weight: Number(inputs[2].value || 0),
      rpe: inputs[3].value ? Number(inputs[3].value) : null,
    };

    const res = await apiFetch("/api/workouts/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      alert("Failed to log set");
      return;
    }

    await loadWorkoutPage();
  };
}

/* =========================
   ERROR
========================= */

function showWorkoutError(message) {
  const container = document.getElementById("exercise-list");
  if (container) {
    container.innerHTML = `<p class="empty-state">${message}</p>`;
  }
}

/* =========================
   EXPORT
========================= */

window.loadWorkoutPage = loadWorkoutPage;
