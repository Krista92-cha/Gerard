const STORAGE_KEY = "performance-journal-entries";

const form = document.querySelector("#entry-form");
const entriesContainer = document.querySelector("#entries");
const entryTemplate = document.querySelector("#entry-template");
const clearAllButton = document.querySelector("#clearAll");
const autoPopulateButton = document.querySelector("#autoPopulate");
const whoopImageInput = document.querySelector("#whoopImage");
const mfpImageInput = document.querySelector("#mfpImage");
const importStatus = document.querySelector("#importStatus");

const fields = [
  "date",
  "dayType",
  "sessionSummary",
  "sessionFeel",
  "postSession",
  "calories",
  "nutrition",
  "sleepHours",
  "recoveryScore",
  "wellness",
  "integrations",
];

function getEntries() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
}

function saveEntries(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function formatLabel(value) {
  return value || "—";
}

function renderEntries() {
  const entries = getEntries();
  entriesContainer.innerHTML = "";

  if (!entries.length) {
    entriesContainer.innerHTML =
      '<div class="empty">No entries yet. Add your first day above.</div>';
    return;
  }

  entries
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .forEach((entry) => {
      const card = entryTemplate.content.cloneNode(true);
      card.querySelector(".entry-date").textContent = entry.date;
      card.querySelector(".tag").textContent = entry.dayType;

      const list = card.querySelector(".entry-list");
      const details = [
        ["Training", entry.sessionSummary],
        ["Energy / Performance", entry.sessionFeel],
        ["Post Session", entry.postSession],
        ["Calories", entry.calories],
        ["Nutrition", entry.nutrition],
        ["Sleep Hours", entry.sleepHours],
        ["Recovery Score", entry.recoveryScore],
        ["Wellness", entry.wellness],
        ["Imported App Data", entry.integrations],
      ];

      details.forEach(([title, value]) => {
        const li = document.createElement("li");
        li.innerHTML = `<strong>${title}:</strong> ${formatLabel(value)}`;
        list.appendChild(li);
      });

      entriesContainer.appendChild(card);
    });
}

function extractNumber(text, expression) {
  const match = text.match(expression);
  return match ? match[1] : "";
}

function parseWhoopText(rawText) {
  const text = rawText.toLowerCase();
  return {
    recoveryScore: extractNumber(text, /recovery[^\d]{0,20}(\d{1,3})\s*%?/i),
    sleepHours: extractNumber(
      text,
      /sleep[^\d]{0,20}(\d{1,2}(?:[\.,]\d)?)\s*(?:h|hr|hrs|hours)?/i
    ).replace(",", "."),
    raw: rawText,
  };
}

function parseMfpText(rawText) {
  const text = rawText.toLowerCase();
  const calories =
    extractNumber(text, /calories[^\d]{0,20}(\d{3,5})/i) ||
    extractNumber(text, /(\d{3,5})\s*calories/i);

  const protein = extractNumber(text, /protein[^\d]{0,20}(\d{1,3})\s*g/i);
  const carbs = extractNumber(text, /carb(?:s)?[^\d]{0,20}(\d{1,3})\s*g/i);
  const fat = extractNumber(text, /fat[^\d]{0,20}(\d{1,3})\s*g/i);

  const macroSummary = [
    protein ? `Protein ${protein}g` : "",
    carbs ? `Carbs ${carbs}g` : "",
    fat ? `Fat ${fat}g` : "",
  ]
    .filter(Boolean)
    .join(" • ");

  return { calories, macroSummary, raw: rawText };
}

async function runOcr(file) {
  const result = await Tesseract.recognize(file, "eng");
  return result.data.text || "";
}

function updateStatus(message) {
  importStatus.textContent = message;
}

function appendIntegrationLine(line) {
  const integrationField = document.getElementById("integrations");
  const existing = integrationField.value.trim();
  integrationField.value = existing ? `${existing}\n${line}` : line;
}

async function autoPopulateFromImages() {
  const whoopFile = whoopImageInput.files[0];
  const mfpFile = mfpImageInput.files[0];

  if (!whoopFile && !mfpFile) {
    updateStatus("Upload at least one screenshot before running auto populate.");
    return;
  }

  if (!window.Tesseract) {
    updateStatus("OCR engine unavailable. Check your internet connection and reload.");
    return;
  }

  autoPopulateButton.disabled = true;
  updateStatus("Reading screenshot text... this can take a few seconds.");

  try {
    if (whoopFile) {
      const whoopText = await runOcr(whoopFile);
      const whoop = parseWhoopText(whoopText);

      if (whoop.recoveryScore) {
        document.getElementById("recoveryScore").value = whoop.recoveryScore;
      }

      if (whoop.sleepHours) {
        document.getElementById("sleepHours").value = whoop.sleepHours;
      }

      appendIntegrationLine(
        `WHOOP OCR: recovery ${whoop.recoveryScore || "?"}, sleep ${whoop.sleepHours || "?"}h`
      );
    }

    if (mfpFile) {
      const mfpText = await runOcr(mfpFile);
      const mfp = parseMfpText(mfpText);

      if (mfp.calories) {
        document.getElementById("calories").value = mfp.calories;
      }

      if (mfp.macroSummary) {
        const nutritionField = document.getElementById("nutrition");
        nutritionField.value = nutritionField.value.trim()
          ? `${nutritionField.value.trim()}\n${mfp.macroSummary}`
          : mfp.macroSummary;
      }

      appendIntegrationLine(
        `MyFitnessPal OCR: calories ${mfp.calories || "?"}${
          mfp.macroSummary ? `, ${mfp.macroSummary}` : ""
        }`
      );
    }

    updateStatus("Auto-populate complete. Review values before saving your entry.");
  } catch (error) {
    updateStatus("Could not extract data from screenshot. Try a clearer image.");
    console.error(error);
  } finally {
    autoPopulateButton.disabled = false;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const data = Object.fromEntries(
    fields.map((field) => [field, document.getElementById(field).value.trim()])
  );

  const entries = getEntries();
  const updated = entries.filter((entry) => entry.date !== data.date);
  updated.push(data);
  saveEntries(updated);

  form.reset();
  document.getElementById("dayType").value = "Training";
  updateStatus("Tip: clear, high-contrast screenshots improve accuracy.");
  renderEntries();
});

clearAllButton.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  renderEntries();
});

autoPopulateButton.addEventListener("click", autoPopulateFromImages);

renderEntries();
