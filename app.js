const STORAGE_KEY = "signal-capture-entries-v1";

const entryDateEl = document.getElementById("entryDate");
const entryTagsEl = document.getElementById("entryTags");
const entryStrengthEl = document.getElementById("entryStrength");
const rawInputEl = document.getElementById("rawInput");

const evaluateBtn = document.getElementById("evaluateBtn");
const clearBtn = document.getElementById("clearBtn");
const saveBtn = document.getElementById("saveBtn");
const discardPreviewBtn = document.getElementById("discardPreviewBtn");
const exportJsonBtn = document.getElementById("exportJsonBtn");
const importJsonInput = document.getElementById("importJsonInput");

const previewEmptyEl = document.getElementById("previewEmpty");
const previewOutputEl = document.getElementById("previewOutput");
const previewTimelineEl = document.getElementById("previewTimeline");
const previewSignalEl = document.getElementById("previewSignal");
const previewInsightEl = document.getElementById("previewInsight");
const previewNextEl = document.getElementById("previewNext");

const entriesEmptyEl = document.getElementById("entriesEmpty");
const entriesListEl = document.getElementById("entriesList");
const entryCardTemplate = document.getElementById("entryCardTemplate");
const toastEl = document.getElementById("toast");

let entries = loadEntries();
let previewEntry = null;
let editingId = null;

initialize();

function initialize() {
  entryDateEl.value = getTodayLocalDate();
  renderEntries();

  evaluateBtn.addEventListener("click", handleEvaluate);
  saveBtn.addEventListener("click", handleSave);
  clearBtn.addEventListener("click", clearForm);
  discardPreviewBtn.addEventListener("click", discardPreview);
  exportJsonBtn.addEventListener("click", exportJson);
  importJsonInput.addEventListener("change", importJson);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("service-worker.js").catch(() => {});
    });
  }
}

function handleEvaluate() {
  const raw = rawInputEl.value.trim();
  if (!raw) {
    showToast("Add raw input first.");
    rawInputEl.focus();
    return;
  }

  const generated = evaluateRawInput(raw);

  previewEntry = {
    id: editingId || generateId(),
    date: entryDateEl.value || getTodayLocalDate(),
    raw_input: raw,
    timeline: generated.timeline,
    signal: generated.signal,
    insight: generated.insight,
    next: generated.next,
    tags: parseTags(entryTagsEl.value),
    signal_strength: entryStrengthEl.value || ""
  };

  renderPreview(previewEntry);
  showToast(editingId ? "Entry re-evaluated." : "Entry evaluated.");
}

function handleSave() {
  if (!previewEntry) {
    showToast("Evaluate an entry before saving.");
    return;
  }

  const existingIndex = entries.findIndex((item) => item.id === previewEntry.id);

  if (existingIndex >= 0) {
    entries[existingIndex] = previewEntry;
    showToast("Entry updated.");
  } else {
    entries.unshift(previewEntry);
    showToast("Entry saved.");
  }

  persistEntries();
  renderEntries();
  discardPreview();
  clearForm();
}

function discardPreview() {
  previewEntry = null;
  previewEmptyEl.classList.remove("hidden");
  previewOutputEl.classList.add("hidden");
}

function clearForm() {
  editingId = null;
  entryDateEl.value = getTodayLocalDate();
  entryTagsEl.value = "";
  entryStrengthEl.value = "";
  rawInputEl.value = "";
  discardPreview();
}

function renderPreview(entry) {
  previewTimelineEl.textContent = entry.timeline;
  previewSignalEl.textContent = entry.signal;
  previewInsightEl.textContent = entry.insight;
  previewNextEl.textContent = entry.next;

  previewEmptyEl.classList.add("hidden");
  previewOutputEl.classList.remove("hidden");
}

function renderEntries() {
  entriesListEl.innerHTML = "";

  if (!entries.length) {
    entriesEmptyEl.classList.remove("hidden");
    return;
  }

  entriesEmptyEl.classList.add("hidden");

  entries.forEach((entry) => {
    const fragment = entryCardTemplate.content.cloneNode(true);
    const card = fragment.querySelector(".entry-card");
    const mainButton = fragment.querySelector(".entry-card-main");
    const expanded = fragment.querySelector(".entry-expanded");

    const dateEl = fragment.querySelector(".entry-date");
    const strengthChip = fragment.querySelector(".entry-strength-chip");
    const signalEl = fragment.querySelector(".entry-signal");
    const insightEl = fragment.querySelector(".entry-insight");
    const tagsEl = fragment.querySelector(".entry-tags");

    const rawText = fragment.querySelector(".raw-text");
    const timelineText = fragment.querySelector(".timeline-text");
    const signalText = fragment.querySelector(".signal-text");
    const insightText = fragment.querySelector(".insight-text");
    const nextText = fragment.querySelector(".next-text");

    const editBtn = fragment.querySelector(".edit-btn");
    const deleteBtn = fragment.querySelector(".delete-btn");

    dateEl.textContent = formatDisplayDate(entry.date);
    strengthChip.textContent = entry.signal_strength ? `Strength: ${capitalize(entry.signal_strength)}` : "";
    signalEl.textContent = entry.signal;
    insightEl.textContent = entry.insight;

    tagsEl.innerHTML = "";
    (entry.tags || []).forEach((tag) => {
      const span = document.createElement("span");
      span.className = "tag-chip";
      span.textContent = tag;
      tagsEl.appendChild(span);
    });

    rawText.textContent = entry.raw_input;
    timelineText.textContent = entry.timeline;
    signalText.textContent = entry.signal;
    insightText.textContent = entry.insight;
    nextText.textContent = entry.next;

    mainButton.addEventListener("click", () => {
      expanded.classList.toggle("hidden");
    });

    editBtn.addEventListener("click", () => {
      editingId = entry.id;
      entryDateEl.value = entry.date || getTodayLocalDate();
      entryTagsEl.value = (entry.tags || []).join(", ");
      entryStrengthEl.value = entry.signal_strength || "";
      rawInputEl.value = entry.raw_input || "";

      previewEntry = { ...entry };
      renderPreview(previewEntry);
      window.scrollTo({ top: 0, behavior: "smooth" });
      showToast("Entry loaded for editing.");
    });

    deleteBtn.addEventListener("click", () => {
      const confirmed = window.confirm("Delete this entry?");
      if (!confirmed) return;

      entries = entries.filter((item) => item.id !== entry.id);
      persistEntries();
      renderEntries();

      if (editingId === entry.id) {
        clearForm();
      }

      showToast("Entry deleted.");
    });

    entriesListEl.appendChild(card);
  });
}

function evaluateRawInput(raw) {
  const normalized = normalizeInput(raw);
  const segments = splitIntoSegments(normalized);
  const timeline = buildTimeline(segments);

  const analysis = analyzeSegments(segments, raw);

  return {
    timeline,
    signal: analysis.signal,
    insight: analysis.insight,
    next: analysis.next
  };
}

function normalizeInput(text) {
  return text
    .replace(/\n+/g, ". ")
    .replace(/\s+/g, " ")
    .replace(/…/g, ". ")
    .trim();
}

function splitIntoSegments(text) {
  return text
    .split(/[.?!;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function buildTimeline(segments) {
  if (!segments.length) return "No timeline generated.";

  const cleaned = segments.map((segment) => {
    const compact = segment.replace(/\s+/g, " ").trim();
    return `• ${capitalizeFirst(compact)}`;
  });

  return cleaned.join("\n");
}

function analyzeSegments(segments, raw) {
  const lowerSegments = segments.map((s) => s.toLowerCase());
  const lowerRaw = raw.toLowerCase();

  const recoveryWords = ["sleep", "rest", "awake", "nap"];
  const bodyWords = ["cardio", "walk", "run", "gym", "exercise", "lift", "stretch", "workout", "swim"];
  const outdoorWords = ["garden", "outside", "outdoor", "sun", "sunshine", "fresh air", "walk"];
  const nutritionWords = ["breakfast", "lunch", "dinner", "meal", "coffee", "water", "hydrate"];
  const workWords = ["work", "project", "package", "bundle", "deck", "analysis", "build", "task", "meeting"];
  const positiveWords = ["life-affirming", "invigorated", "clear", "good", "better", "energized", "productive", "stable"];
  const strainWords = ["tired", "stuck", "resent", "friction", "drained", "overwhelmed", "anxious", "blocked", "extended sitting"];

  const counts = {
    recovery: countMatches(lowerSegments, recoveryWords),
    body: countMatches(lowerSegments, bodyWords),
    outdoor: countMatches(lowerSegments, outdoorWords),
    nutrition: countMatches(lowerSegments, nutritionWords),
    work: countMatches(lowerSegments, workWords),
    positive: countMatches(lowerSegments, positiveWords),
    strain: countMatches(lowerSegments, strainWords)
  };

  const hasTimeMarkers = /\b\d{3,4}\b/.test(lowerRaw) || /\b\d{1,2}:\d{2}\b/.test(lowerRaw);
  const longDay = segments.length >= 5;
  const activeRecoveryPattern =
    (counts.body > 0 || counts.outdoor > 0) &&
    (counts.positive > 0 || lowerRaw.includes("felt")) &&
    (counts.strain > 0 || counts.work > 0 || counts.recovery > 0);

  let signal = "";
  let insight = "";
  let next = "";

  if (activeRecoveryPattern) {
    signal = "Physical movement and outside exposure appear to have shifted the day positively after strain or extended sedentary work.";
    insight = "Your state seems responsive to embodied interruption. When output is heavy, movement may function as a reset rather than a side activity.";
    next = "Protect one intentional movement block after long seated work and treat it as part of the operating system.";
  } else if (counts.work > 0 && counts.strain > 0) {
    signal = "Workload and friction showed up together, suggesting the day carried cognitive pressure rather than clean execution.";
    insight = "The raw entry points to signal degradation when effort accumulates without enough reset or structure.";
    next = "Reduce one source of drag tomorrow by defining the single most important task before deeper work begins.";
  } else if (counts.recovery > 0 && counts.body > 0) {
    signal = "Recovery and activity both appeared, indicating the day was shaped by baseline maintenance more than randomness.";
    insight = "Your functioning may improve when sleep and movement are both visible instead of treated as background details.";
    next = "Keep logging sleep plus one body-based action so you can spot repeatable performance patterns.";
  } else if (counts.outdoor > 0) {
    signal = "Outdoor or environmental exposure stood out as a meaningful variable in the entry.";
    insight = "Environment may be acting as a state lever, affecting clarity, energy, or emotional tone more than expected.";
    next = "Repeat a short outside block tomorrow and compare the before-and-after effect.";
  } else if (counts.work > 0) {
    signal = "The entry centers on execution and work movement, with activity clustered around doing rather than reflection.";
    insight = "This suggests a strong operational signal, but the raw log may need one clearer marker of whether the work was energizing or depleting.";
    next = "Add one short state descriptor to future work entries so signal quality improves without adding much friction.";
  } else if (longDay || hasTimeMarkers) {
    signal = "The entry contains a usable sequence of events, making the day legible as a timeline rather than a blur.";
    insight = "Structure itself is producing value here. Once events are visible in order, patterns become easier to evaluate.";
    next = "Keep capturing in plain text and preserve timing cues whenever possible.";
  } else {
    signal = "A potentially useful signal is present, but the entry is still broad and needs more repeated examples to sharpen.";
    insight = "Even brief capture creates usable structure when repeated over time; consistency will matter more than perfect detail.";
    next = "Continue fast plain-text capture and look for repeated conditions, not isolated moments.";
  }

  return { signal, insight, next };
}

function countMatches(segments, keywords) {
  let count = 0;
  for (const segment of segments) {
    if (keywords.some((keyword) => segment.includes(keyword))) {
      count += 1;
    }
  }
  return count;
}

function parseTags(value) {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

function persistEntries() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function exportJson() {
  const payload = {
    app: "Signal Capture",
    version: 1,
    exported_at: new Date().toISOString(),
    entries
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json"
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `signal-capture-export-${getTodayLocalDate()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  showToast("JSON exported.");
}

function importJson(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const importedEntries = Array.isArray(data) ? data : data.entries;

      if (!Array.isArray(importedEntries)) {
        throw new Error("Invalid format");
      }

      const sanitized = importedEntries
        .map(sanitizeImportedEntry)
        .filter(Boolean);

      entries = sanitized.sort((a, b) => {
        if (a.date === b.date) return b.id.localeCompare(a.id);
        return b.date.localeCompare(a.date);
      });

      persistEntries();
      renderEntries();
      showToast("JSON imported.");
    } catch (error) {
      showToast("Import failed. Check JSON format.");
    } finally {
      importJsonInput.value = "";
    }
  };

  reader.readAsText(file);
}

function sanitizeImportedEntry(item) {
  if (!item || typeof item !== "object") return null;

  return {
    id: item.id || generateId(),
    date: item.date || getTodayLocalDate(),
    raw_input: String(item.raw_input || ""),
    timeline: String(item.timeline || ""),
    signal: String(item.signal || ""),
    insight: String(item.insight || ""),
    next: String(item.next || ""),
    tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
    signal_strength: ["low", "medium", "high"].includes(item.signal_strength)
      ? item.signal_strength
      : ""
  };
}

function getTodayLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDisplayDate(dateString) {
  if (!dateString) return "Unknown date";
  const [year, month, day] = dateString.split("-");
  if (!year || !month || !day) return dateString;
  return `${month}/${day}/${year}`;
}

function generateId() {
  return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function capitalize(value) {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function capitalizeFirst(value) {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

let toastTimer = null;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add("hidden");
  }, 2200);
}