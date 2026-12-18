const aircraftConfigs = {
  A319: { holds: ["H1", "H4", "H5"], mainHold: "H4", maxReferenceBags: 85 },
  A320: { holds: ["H1", "H3", "H4", "H5"], mainHold: "H1", maxReferenceBags: 85 },
  A321: { holds: ["H1", "H2", "H3", "H4", "H5"], mainHold: "H3", maxReferenceBags: 100 },
};

const includedSillaLimitKg = 32;
const storageKey = "easy-loadsheet-state-v7";
const maxSillas = 6;
let currentAircraft = "A319";
const $ = (selector) => document.querySelector(selector);
const elements = {
  aircraftEyebrow: $("#aircraftEyebrow"),
  variantTabs: [...document.querySelectorAll("[data-aircraft]")],
  totalBags: $("#totalBags"),
  totalWeight: $("#totalWeight"),
  bagAverage: $("#bagAverage"),
  wheelchairMode: $("#wheelchairMode"),
  wheelchairFields: $("#wheelchairFields"),
  sillaMetrics: $("#sillaMetrics"),
  sillaList: $("#sillaList"),
  addSillaButton: $("#addSillaButton"),
  removeSillaButton: $("#removeSillaButton"),
  bagsWithoutWheelchair: $("#bagsWithoutWheelchair"),
  recalculatedAverage: $("#recalculatedAverage"),
  holdGrid: $("#holdGrid"),
  calculatedWeight: $("#calculatedWeight"),
  calculatedCierreWeight: $("#calculatedCierreWeight"),
  generalTotalDiff: $("#generalTotalDiff"),
  totalBreakdown: $("#totalBreakdown"),
  splitMode: $("#splitMode"),
  notice: $("#notice"),
  approvalBox: $("#approvalBox"),
  clearButton: $("#clearButton"),
  lmcList: $("#lmcList"),
  addLmcButton: $("#addLmcButton"),
  removeLmcButton: $("#removeLmcButton"),
  lmcBagResult: $("#lmcBagResult"),
  lmcWeightResult: $("#lmcWeightResult"),
  lmcSummary: $("#lmcSummary"),
};

function getConfig() {
  return aircraftConfigs[currentAircraft];
}

function getHoldIds() {
  return getConfig().holds;
}

function numberFromInput(input) {
  const value = Number(String(input.value).replace(",", "."));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function wholeNumberFromInput(input) {
  return Math.max(0, Math.floor(numberFromInput(input)));
}

function formatKg(value, decimals = Number.isInteger(value) ? 0 : 1) {
  return `${value.toLocaleString("es-ES", { maximumFractionDigits: decimals, minimumFractionDigits: decimals })} kg`;
}

function getBagInput(hold) {
  return elements.holdGrid.querySelector(`[data-bag-input="${hold}"]`);
}

function getWeightOutput(hold) {
  return elements.holdGrid.querySelector(`[data-weight-output="${hold}"]`);
}

function getAutoSillaOutput(hold) {
  return elements.holdGrid.querySelector(`[data-auto-silla="${hold}"]`);
}

function getSillaInputs() {
  return [...elements.sillaList.querySelectorAll("[data-silla-weight]")];
}

function getSillaHolds() {
  return [...elements.sillaList.querySelectorAll("[data-silla-hold-value]")];
}

function getSillas() {
  if (!elements.wheelchairMode.checked) return [];
  const holds = getSillaHolds();
  return getSillaInputs().map((input, index) => {
    const weight = numberFromInput(input);
    const hold = holds[index].value;
    return weight > 0 ? { index: index + 1, weight, hold } : null;
  }).filter(Boolean);
}

function getSillaFormState() {
  const holds = getSillaHolds();
  return getSillaInputs().map((input, index) => ({ weight: input.value, hold: holds[index].value }));
}

function renderSillas(sillas = [{ weight: "", hold: "" }]) {
  const safeSillas = sillas.length ? sillas.slice(0, maxSillas) : [{ weight: "", hold: "" }];
  elements.sillaList.innerHTML = "";
  safeSillas.forEach((silla, index) => {
    const validHold = getHoldIds().includes(silla.hold) ? silla.hold : "";
    const item = document.createElement("article");
    item.className = "silla-card";
    item.innerHTML = `
      <div class="silla-card-title"><strong>Silla ${index + 1}</strong></div>
      <div class="silla-row">
        <label class="field"><span>Peso (kg)</span><input data-silla-weight="${index + 1}" type="number" inputmode="decimal" min="0" step="0.1" placeholder="Ej.: ${index === 0 ? includedSillaLimitKg : "15"}"></label>
        <div class="field">
          <span>Bodega</span>
          <div class="hold-picker" data-silla-picker="${index + 1}">
            ${getHoldIds().map((hold) => `<button type="button" data-hold-option="${hold}">${hold}</button>`).join("")}
          </div>
          <input type="hidden" data-silla-hold-value="${index + 1}">
        </div>
      </div>`;
    item.querySelector("[data-silla-weight]").value = silla.weight || "";
    item.querySelector("[data-silla-hold-value]").value = validHold;
    item.querySelectorAll("[data-hold-option]").forEach((button) => {
      button.classList.toggle("selected", button.dataset.holdOption === validHold);
    });
    elements.sillaList.appendChild(item);
  });
  elements.removeSillaButton.hidden = safeSillas.length <= 1;
  elements.addSillaButton.disabled = safeSillas.length >= maxSillas;
}

function renderHolds(savedBags = {}) {
  const { mainHold } = getConfig();
  elements.holdGrid.innerHTML = "";
  getHoldIds().forEach((hold) => {
    const card = document.createElement("article");
    card.className = `hold-card${hold === mainHold ? " main-hold" : ""}`;
    card.innerHTML = `
      <div><p class="hold-name">${hold}</p><p class="hold-limit"></p></div>
      <label><span>Maletas</span><input data-bag-input="${hold}" type="number" inputmode="numeric" min="0" step="1" placeholder="0"></label>
      <div class="auto-silla"><span>Sillas</span><strong data-auto-silla="${hold}">0</strong></div>
      <output data-weight-output="${hold}" class="hold-weight">0 kg</output>`;
    elements.holdGrid.appendChild(card);
    getBagInput(hold).value = savedBags[hold] || "";
  });
}

function getLmcRows() {
  return [...elements.lmcList.querySelectorAll(".lmc-card")].map((card) => ({
    lrQty: card.querySelector("[data-lmc-lr-qty]").value,
    lrHold: card.querySelector("[data-lmc-lr-hold]").value,
    removedQty: card.querySelector("[data-lmc-removed-qty]").value,
    removedHold: card.querySelector("[data-lmc-removed-hold]").value,
  }));
}

function renderLmcRows(rows = [{ lrQty: "", lrHold: "", removedQty: "", removedHold: "" }]) {
  const safeRows = rows.length ? rows : [{ lrQty: "", lrHold: "", removedQty: "", removedHold: "" }];
  elements.lmcList.innerHTML = "";
  safeRows.forEach((row) => {
    const card = document.createElement("article");
    card.className = "lmc-card";
    card.innerHTML = `
      <div class="lmc-card-main">
        <label class="field"><span>LR cargadas</span><input data-lmc-lr-qty type="number" inputmode="numeric" min="0" step="1" placeholder="0"></label>
        <label class="field"><span>Bodega LR</span><select data-lmc-lr-hold><option value="">-</option>${getHoldIds().map((hold) => `<option value="${hold}">${hold}</option>`).join("")}</select></label>
        <label class="field"><span>Maletas retiradas</span><input data-lmc-removed-qty type="number" inputmode="numeric" min="0" step="1" placeholder="0"></label>
        <label class="field"><span>Bodega retirada</span><select data-lmc-removed-hold><option value="">-</option>${getHoldIds().map((hold) => `<option value="${hold}">${hold}</option>`).join("")}</select></label>
      </div>`;
    card.querySelector("[data-lmc-lr-qty]").value = row.lrQty || "";
    card.querySelector("[data-lmc-lr-hold]").value = getHoldIds().includes(row.lrHold) ? row.lrHold : "";
    card.querySelector("[data-lmc-removed-qty]").value = row.removedQty || "";
    card.querySelector("[data-lmc-removed-hold]").value = getHoldIds().includes(row.removedHold) ? row.removedHold : "";
    elements.lmcList.appendChild(card);
  });
  elements.removeLmcButton.hidden = safeRows.length <= 1;
}

function setNotice(message, type = "") {
  elements.notice.className = `notice ${type}`.trim();
  elements.notice.textContent = message;
  document.body.classList.toggle("loadsheet-approved", type === "ok");
  elements.approvalBox.hidden = type !== "ok";
}

function roundedBagWeight(bags, average) {
  // Multiply in decimal units so an exact half kg never falls below the cutoff.
  const [whole, fraction = ""] = String(average).split(".");
  if (!fraction || whole.includes("e") || fraction.includes("e")) return Math.round(bags * average);
  const scale = 10 ** fraction.length;
  return Math.round(bags * Number(whole + fraction) / scale);
}

function calculate() {
  const cierreItems = wholeNumberFromInput(elements.totalBags);
  const cierreWeight = numberFromInput(elements.totalWeight);
  const sillas = getSillas();
  const { maxReferenceBags } = getConfig();
  // Sum in tenths of a kg to preserve the precision of the weight fields.
  const included = sillas.filter(silla => silla.weight <= includedSillaLimitKg);
  const sumTenths = list => list.reduce((sum, silla) => sum + Math.round(silla.weight * 10), 0);
  const includedTenths = sumTenths(included);
  const cierreTenths = Math.round(cierreWeight * 10);
  const extraTenths = sumTenths(sillas) - includedTenths;
  const targetTenths = cierreTenths + extraTenths;
  const totalBags = Math.max(0, cierreItems - included.length);
  const totalWeight = Math.max(0, cierreTenths - includedTenths) / 10;
  const informedAverage = numberFromInput(elements.bagAverage);
  document.body.classList.toggle("has-silla-load", sillas.length > 0);
  elements.sillaMetrics.hidden = !included.length;
  elements.bagsWithoutWheelchair.textContent = String(totalBags);

  if (totalBags > 75 && !elements.splitMode.checked) {
    elements.splitMode.checked = true;
    updateMode();
    return;
  }

  const distribution = getHoldIds().map((hold) => {
    const bags = wholeNumberFromInput(getBagInput(hold));
    const holdSillas = sillas.filter((silla) => silla.hold === hold);
    return {
      hold,
      bags,
      sillas: holdSillas.length,
      sillaWeight: sumTenths(holdSillas) / 10,
      overReference: bags > maxReferenceBags,
    };
  });

  const distributedBags = distribution.reduce((sum, item) => sum + item.bags, 0);
  const isDividingBags = distribution.filter((item) => item.bags > 0).length > 1;
  const recalculate = included.length > 0 && isDividingBags && totalBags > 0;
  const referenceAverage = totalBags ? Math.round((cierreTenths - includedTenths) * 10 / totalBags) / 100 : 0;
  const averageWeight = recalculate ? referenceAverage : informedAverage;
  elements.recalculatedAverage.parentElement.hidden = !recalculate;
  elements.recalculatedAverage.textContent = recalculate ? `${averageWeight.toFixed(2).replace(".", ",")} kg/maleta` : "";

  const complete = distributedBags === totalBags && totalWeight > 0;
  const singleHold = !isDividingBags && complete;
  distribution.forEach((item) => {
    item.weight = singleHold && item.bags ? totalWeight : roundedBagWeight(item.bags, averageWeight);
  });
  const estimatedTotalWeight = roundedBagWeight(distributedBags, averageWeight);
  // Only reconcile rounding, never missing bags or an inconsistent partial.
  const inconsistentAverage = isDividingBags && Math.abs(estimatedTotalWeight - totalWeight) > 1;
  if (complete && isDividingBags && averageWeight && !inconsistentAverage) {
    let remaining = cierreTenths - includedTenths - distribution.reduce((sum, item) => sum + item.weight * 10, 0);
    const direction = Math.sign(remaining);
    const priority = item => direction * Math.round((item.bags * averageWeight - item.weight) * 1e6);
    const candidates = distribution.filter(item => item.bags && (direction > 0 || item.weight > 0))
      .sort((a, b) => priority(b) - priority(a) || a.bags - b.bags);
    for (const item of candidates) {
      if (!remaining) break;
      const tenths = direction * Math.min(10, Math.abs(remaining));
      item.weight += tenths / 10;
      remaining -= tenths;
    }
  }

  const calculatedWeight = distribution.reduce((sum, item) => sum + item.weight, 0);
  const distributedSillas = distribution.reduce((sum, item) => sum + item.sillas, 0);
  const calculatedSillaWeight = distribution.reduce((sum, item) => sum + item.sillaWeight, 0);
  const calculatedTenths = Math.round((calculatedWeight + calculatedSillaWeight) * 10);
  const calculatedCierreWeight = calculatedTenths / 10;
  elements.calculatedWeight.textContent = formatKg(calculatedWeight);
  elements.calculatedCierreWeight.textContent = formatKg(calculatedCierreWeight);

  const cierreDiff = (calculatedTenths - targetTenths) / 10;
  elements.totalBreakdown.hidden = !extraTenths || !cierreTenths;
  const extraLabel = sillas.length - included.length > 1 ? "sillas" : "silla";
  elements.totalBreakdown.textContent = elements.totalBreakdown.hidden ? "" :
    `Previsto: ${formatKg(cierreTenths / 10)} + ${formatKg(extraTenths / 10)} (${extraLabel}) = ${formatKg(targetTenths / 10)}`;
  elements.generalTotalDiff.textContent = !cierreWeight ? "Sin cierre" : cierreDiff === 0 ? "Cerrado" : `${cierreDiff < 0 ? "Faltan" : "Sobran"} ${formatKg(Math.abs(cierreDiff))}`;

  distribution.forEach((item) => {
    const sillaOutput = getAutoSillaOutput(item.hold);
    const sillaBox = sillaOutput.closest(".auto-silla");
    const holdCard = sillaOutput.closest(".hold-card");
    sillaOutput.textContent = String(item.sillas);
    sillaBox.classList.toggle("has-auto-silla", item.sillas > 0);
    holdCard.classList.toggle("has-silla-card", item.sillas > 0);
    if (item.sillas > 0 && item.bags === 0) {
      getWeightOutput(item.hold).innerHTML = `<span>${formatKg(item.sillaWeight)}</span><small>${item.sillas > 1 ? "sillas" : "silla"}</small>`;
    } else if (item.sillas > 0) {
      const total = item.weight + item.sillaWeight;
      getWeightOutput(item.hold).innerHTML = `<span>${formatKg(total)}</span><small>${formatKg(item.weight)} de maletas + ${formatKg(item.sillaWeight)} ${item.sillas > 1 ? "sillas" : "silla"}</small>`;
    } else {
      getWeightOutput(item.hold).innerHTML = `<span>${formatKg(item.weight)}</span>`;
    }
  });


  if (included.length > cierreItems) setNotice("La cantidad de sillas es mayor que el total del cierre.", "danger");
  else if (includedTenths > cierreTenths) setNotice("El peso de las sillas es mayor que el peso total del cierre.", "danger");
  else if (distributedSillas !== sillas.length) setNotice("Indica la bodega de cada silla.", "danger");
  else if (!totalBags || !totalWeight) setNotice("Introduce la cantidad y el peso del cierre.");
  else if (!averageWeight && isDividingBags) setNotice("Introduce el parcial o los datos de silla para calcular la división.", "warn");
  else if (distributedBags !== totalBags) {
    const difference = Math.abs(distributedBags - totalBags);
    setNotice(`Hay ${difference} ${difference === 1 ? "maleta" : "maletas"} ${distributedBags > totalBags ? "de más" : "de menos"}.`, "danger");
  }
  else if (inconsistentAverage) {
    const reference = `${formatKg(totalWeight)} ÷ ${totalBags} ≈ ${formatKg(referenceAverage, 2)}`;
    const expected = formatKg(targetTenths / 10);
    setNotice(`Revisa el parcial. ${reference} por maleta. Total previsto: ${expected}.`, "danger");
  }
  else if (cierreDiff !== 0) setNotice(elements.generalTotalDiff.textContent, "danger");
  else if (distribution.some((item) => item.overReference)) setNotice("Una bodega supera la referencia de {limit} maletas.".replace("{limit}", maxReferenceBags), "warn");
  else setNotice("Las cantidades y los pesos coinciden con el total previsto.", "ok");

  saveState();
  calculateLmc();
}

function calculateLmc() {
  let bagVariation = 0;
  let weightVariation = 0;
  const holdChanges = {};
  const holdBagChanges = {};
  getLmcRows().forEach((row) => {
    const lrQty = Math.max(0, Math.floor(Number(row.lrQty) || 0));
    const removedQty = Math.max(0, Math.floor(Number(row.removedQty) || 0));
    if (lrQty && row.lrHold) {
      const weight = lrQty * 11;
      bagVariation += lrQty;
      weightVariation += weight;
      holdBagChanges[row.lrHold] = (holdBagChanges[row.lrHold] || 0) + lrQty;
      holdChanges[row.lrHold] = (holdChanges[row.lrHold] || 0) + weight;
    }
    if (removedQty && row.removedHold) {
      const weight = removedQty * -13;
      bagVariation -= removedQty;
      weightVariation += weight;
      holdBagChanges[row.removedHold] = (holdBagChanges[row.removedHold] || 0) - removedQty;
      holdChanges[row.removedHold] = (holdChanges[row.removedHold] || 0) + weight;
    }
  });
  const bagPrefix = bagVariation > 0 ? "+" : "";
  const weightPrefix = weightVariation > 0 ? "+" : weightVariation < 0 ? "-" : "";
  elements.lmcBagResult.textContent = `${bagPrefix}${bagVariation}`;
  elements.lmcWeightResult.textContent = `${weightPrefix}${formatKg(Math.abs(weightVariation))}`;
  const holdLines = Object.entries(holdChanges).map(([hold, weight]) => {
    const bags = holdBagChanges[hold] || 0;
    return `${hold} ${bags > 0 ? "+" : ""}${bags} / ${weight > 0 ? "+" : weight < 0 ? "-" : ""}${formatKg(Math.abs(weight))}`;
  });
  elements.lmcSummary.textContent = holdLines.length ? ["LMC:", ...holdLines].join("\n") : `LMC: ${bagPrefix}${bagVariation} / ${weightPrefix}${formatKg(Math.abs(weightVariation))}`;
}

function getCurrentBagsState() {
  return Object.fromEntries(getHoldIds().map((hold) => [hold, getBagInput(hold)?.value || ""]));
}

function saveState() {
  const old = JSON.parse(localStorage.getItem(storageKey) || "{}");
  localStorage.setItem(storageKey, JSON.stringify({
    aircraft: currentAircraft,
    totalBags: elements.totalBags.value,
    totalWeight: elements.totalWeight.value,
    bagAverage: elements.bagAverage.value,
    wheelchairMode: elements.wheelchairMode.checked,
    splitMode: elements.splitMode.checked,
    sillas: getSillaFormState(),
    lmcRows: getLmcRows(),
    bagsByAircraft: { ...(old.bagsByAircraft || {}), [currentAircraft]: getCurrentBagsState() },
  }));
}

function renderAircraft(savedBags = {}) {
  elements.aircraftEyebrow.textContent = `Airbus ${currentAircraft}`;
  elements.variantTabs.forEach((button) => button.classList.toggle("selected", button.dataset.aircraft === currentAircraft));
  renderHolds(savedBags);
  renderLmcRows(getLmcRows());
}

function updateMode() {
  elements.wheelchairFields.hidden = !elements.wheelchairMode.checked;
  if (!elements.wheelchairMode.checked) renderSillas();
  calculate();
}

function loadState() {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return;
  try {
    const state = JSON.parse(raw);
    currentAircraft = aircraftConfigs[state.aircraft] ? state.aircraft : "A319";
    elements.totalBags.value = state.totalBags || "";
    elements.totalWeight.value = state.totalWeight || "";
    elements.bagAverage.value = state.bagAverage || "";
    elements.wheelchairMode.checked = Boolean(state.wheelchairMode);
    elements.splitMode.checked = Boolean(state.splitMode);
    renderAircraft(state.bagsByAircraft?.[currentAircraft] || {});
    renderSillas(state.sillas || [{ weight: "", hold: "" }]);
    renderLmcRows(state.lmcRows || [{ lrQty: "", lrHold: "", removedQty: "", removedHold: "" }]);
  } catch {
    localStorage.removeItem(storageKey);
  }
}

function clearAll() {
  localStorage.removeItem(storageKey);
  elements.totalBags.value = "";
  elements.totalWeight.value = "";
  elements.bagAverage.value = "";
  elements.wheelchairMode.checked = false;
  elements.splitMode.checked = false;
  renderAircraft();
  renderSillas();
  renderLmcRows();
  updateMode();
}

["input", "change"].forEach((eventName) => {
  [elements.totalBags, elements.totalWeight, elements.bagAverage].forEach((input) => input.addEventListener(eventName, calculate));
  elements.holdGrid.addEventListener(eventName, calculate);
  elements.wheelchairFields.addEventListener(eventName, calculate);
  elements.lmcList.addEventListener(eventName, calculate);
});

elements.splitMode.addEventListener("change", updateMode);
elements.wheelchairMode.addEventListener("change", updateMode);
elements.variantTabs.forEach((button) => button.addEventListener("click", () => {
  if (button.dataset.aircraft === currentAircraft) return;
  currentAircraft = button.dataset.aircraft;
  clearAll();
}));
elements.wheelchairFields.addEventListener("click", (event) => {
  const button = event.target.closest("[data-hold-option]");
  if (!button) return;
  const card = button.closest(".silla-card");
  card.querySelector("[data-silla-hold-value]").value = button.dataset.holdOption;
  card.querySelectorAll("[data-hold-option]").forEach((option) => option.classList.toggle("selected", option === button));
  calculate();
});
elements.addSillaButton.addEventListener("click", () => { renderSillas([...getSillaFormState(), { weight: "", hold: "" }]); calculate(); });
elements.removeSillaButton.addEventListener("click", () => { renderSillas(getSillaFormState().slice(0, -1)); calculate(); });
elements.addLmcButton.addEventListener("click", () => { renderLmcRows([...getLmcRows(), { lrQty: "", lrHold: "", removedQty: "", removedHold: "" }]); calculate(); });
elements.removeLmcButton.addEventListener("click", () => { renderLmcRows(getLmcRows().slice(0, -1)); calculate(); });
elements.clearButton.addEventListener("click", clearAll);

renderAircraft();
renderSillas();
renderLmcRows();
loadState();
updateMode();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

const turn = $("#turnaround");
const tools = document.querySelectorAll(".tools button");
const models = turn.querySelectorAll("[data-model]");
const timings = {
  A319: { duration: 35, normal: 16, crew: 19 },
  A320: { duration: 35, normal: 17, crew: 19 },
  A321: { duration: 45, normal: 20, crew: 22 },
};
let turnModel;

function clockTime(minutes) {
  if (minutes == null) return "--:--";
  const time = (minutes + 1440) % 1440;
  return [Math.floor(time / 60), time % 60].map(n => String(n).padStart(2, "0")).join(":");
}

function updateTurn() {
  const wave = $("#wave").checked;
  const early = $("#early").checked;
  $("#arrival").hidden = wave;
  $("#departure").hidden = !wave;
  $("#preRow").hidden = !wave;
  $("#early").closest("label").hidden = wave;
  $("#crew").closest("label").hidden = wave || early;
  const raw = $(wave ? "#manualStd" : "#ata").value.trim();
  const match = /^([01]\d|2[0-3]):?([0-5]\d)$/.exec(raw);
  $("#timeError").hidden = !!match || raw.replace(":", "").length < 4;
  const schedule = {};
  if (match) {
    const start = Number(match[1]) * 60 + Number(match[2]);
    const rule = timings[turnModel];
    schedule.std = wave ? start : start + rule.duration;
    if (wave) schedule.pre = start - 55;
    schedule.ready = wave || early ? schedule.std - 30 : start + ($("#crew").checked ? rule.crew : rule.normal);
    schedule.doors = schedule.std - (wave ? 8 : 4);
  }
  for (const id of ["std", "pre", "ready", "doors"]) {
    $("#" + id).textContent = clockTime(schedule[id]);
  }
  const status = $("#turnStatus");
  status.hidden = !match;
  status.className = wave ? "notice" : "notice ok";
  status.textContent = wave ? "First Wave" : "OK";
}

function selectTurnModel(model) {
  turnModel = model;
  elements.aircraftEyebrow.textContent = "Airbus " + model;
  models.forEach(button => {
    const selected = button.dataset.model === model;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  updateTurn();
}

tools.forEach(button => button.addEventListener("click", () => {
  tools.forEach(tab => tab.setAttribute("aria-pressed", String(tab === button)));
  turn.hidden = button.getAttribute("aria-controls") !== turn.id;
  $("#loadsheet").hidden = !turn.hidden;
  if (turn.hidden) elements.aircraftEyebrow.textContent = "Airbus " + currentAircraft;
  else selectTurnModel(turnModel || currentAircraft);
}));
models.forEach(button => button.addEventListener("click", () => selectTurnModel(button.dataset.model)));
turn.addEventListener("submit", event => event.preventDefault());
turn.addEventListener("input", updateTurn);
$("#clearTurn").addEventListener("click", () => {
  $("#ata").value = $("#manualStd").value = "";
  $("#wave").checked = $("#early").checked = false;
  updateTurn();
});
