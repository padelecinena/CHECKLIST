import { initializeApp } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp, getDocs, query, orderBy, deleteDoc, doc, getDoc, setDoc, onSnapshot, where } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAm64KiQ4kF5z0TcM-npVFUja6umeoDyxU",
  authDomain: "checklistb10.firebaseapp.com",
  projectId: "checklistb10",
  storageBucket: "checklistb10.firebasestorage.app",
  messagingSenderId: "322956120324",
  appId: "1:322956120324:web:bb4f6f439aa09f66ea8051"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const modelConfigs = {
  B10: {
    label: "B10",
    storageKey: "carroceria_controles_v3_b10",
    controlsDocId: "__config_controles",
    controls: [
      { id: "vin", title: "LLEVA EL VIN BIEN GRABADO" },
      { id: "laserTecho", title: "TIENE EL LÁSER DEL TECHO OK", options: ["IZQ", "DCHO"] },
      { id: "paresCriticos", title: "HAS REVISADO TODOS LOS PARES CRÍTICOS", options: ["PDI", "PDD", "PTI", "PTD", "SUELO", "PORTÓN", "CAPO CARROCERÍA", "CAPO A BISAGRA"] },
      { id: "chapaTerminada", title: "ESTA EL COCHE TERMINADO DE CHAPA", options: ["PUERTAS", "CAPO", "LATERAL IZQ", "LATERAL DCHO", "PORTÓN"] },
      { id: "aletas", title: "LAS ALETAS ESTÁN BIEN COLOCADAS", options: ["IZQ", "DCHA"] },
      { id: "bollhoff", title: "LOS BOLLHOFF ESTÁN EN LAS PUERTAS" },
      { id: "pastaVisible", title: "ESTA EL COCHE LIMPIO DE PASTA EN ZONAS VISIBLES" },
      { id: "ajuste", title: "AJUSTE", options: [
        "CAPO CON ALETA IZQ", "CAPO CON ALETA DERECHA", "CAPO", "ALETA IZQ",
        "ALETA DCHA", "PORTÓN", "PUERTAS IZQ", "PUERTAS DCHAS"
      ] }
    ]
  },
  B05: {
    label: "B05",
    storageKey: "carroceria_controles_v3_b05",
    controlsDocId: "__config_controles_b05",
    controls: [
      { id: "vin_b05", title: "VIN", options: ["REGRABADO"] },
      { id: "cordonLaser_b05", title: "CORDÓN LÁSER", options: ["IZQ", "DCHO"] },
      { id: "pasacables_b05", title: "PASACABLES", options: ["PDI", "PDD", "PTI", "PTD"] },
      { id: "engatilladoPuertas_b05", title: "ENGATILLADO PUERTAS", options: ["PDI", "PDD", "PTI", "PTD"] },
      { id: "pestanasContorno_b05", title: "PESTAÑAS CONTORNO", options: ["PDI", "PDD", "PTI", "PTD", "PORTÓN"] },
      { id: "rebosePasta_b05", title: "REVISAR REBOSE PASTA", options: ["PDI", "PDD", "PTI", "PTD"] },
      { id: "orificioFrenoPuertas_b05", title: "ORIFICIO FRENO PUERTAS", options: ["PDI", "PDD", "PTI", "PTD"] },
      { id: "agarramanos_b05", title: "AGARRAMANOS", options: ["IZQ", "DCHO"] },
      { id: "orificiosSuelo_b05", title: "REVISAR ORIFICIOS SUELO", options: ["CENTRAL", "IZQ", "DCHO"] },
      { id: "orificiosPuertasDeformados_b05", title: "ORIFICIOS PUERTAS DEFORMADOS", options: ["PDI", "PDD", "PTI", "PTD", "CAPO"] },
      { id: "pegatinasPastaTecho_b05", title: "PEGATINAS / PASTA EN TECHO" },
      { id: "parAprieteCriticos_b05", title: "PAR DE APRIETE CRÍTICOS", options: ["PDI", "PDD", "PTI", "PTD", "BISAGRA CAPO A CARROCERÍA", "BISAGRA CAPO A CAPO", "TORNILLOS SUELO"] }
    ]
  }
};

const CONTROL_PASSWORD = "0109";
let currentModel = "B10";
let controlsSyncReady = false;
let controlsSyncUnsubscribe = null;

function getModelConfig(model = currentModel) {
  return modelConfigs[model] || modelConfigs.B10;
}

function getControlsDoc(model = currentModel) {
  return doc(db, "inspecciones", getModelConfig(model).controlsDocId);
}

function getCurrentHomeScreen() {
  return currentModel === "B05" ? b05HomeScreen : b10HomeScreen;
}

const modelSelectionScreen = document.getElementById("modelSelectionScreen");
const b10HomeScreen = document.getElementById("b10HomeScreen");
const b05HomeScreen = document.getElementById("b05HomeScreen");
const inspectionScreen = document.getElementById("inspectionScreen");
const historyScreen = document.getElementById("historyScreen");
const analysisScreen = document.getElementById("analysisScreen");
const checklist = document.getElementById("checklist");
const vehicleNumber = document.getElementById("vehicleNumber");
const vehicleError = document.getElementById("vehicleError");
const saveBtn = document.getElementById("saveBtn");
const overallStatusText = document.getElementById("overallStatusText");
const progressText = document.getElementById("progressText");
const progressBar = document.getElementById("progressBar");
const inspectionSummary = document.querySelector(".inspection-summary");
const headerStatus = document.getElementById("headerStatus");
const toast = document.getElementById("toast");
const dashboardDateFilter = document.getElementById("dashboardDateFilter");

const initialControls = modelConfigs.B10.controls.map(item => ({ ...item, options: Array.isArray(item.options) ? [...item.options] : undefined }));
let checklistItems = loadControls(currentModel);

const state = {
  answers: {},
  reasons: {},
  paresMotivos: {},
  paresLados: {},
  paresQualif: {}
};

function normalizeControl(item) {
  if (!item || typeof item.id !== "string" || typeof item.title !== "string") return null;

  const title = item.title.trim();
  if (!title) return null;

  const options = Array.isArray(item.options)
    ? item.options.map(option => String(option).trim()).filter(Boolean)
    : [];

  return {
    id: item.id,
    title,
    ...(options.length ? { options } : {})
  };
}

function loadControls(model = currentModel) {
  const config = getModelConfig(model);
  const storageKey = config.storageKey;
  const defaults = config.controls.map(item => ({
    ...item,
    options: Array.isArray(item.options) ? [...item.options] : undefined
  }));

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (Array.isArray(saved)) {
      return saved.map(normalizeControl).filter(Boolean);
    }

    // Compatibilidad: los controles B10 de versiones anteriores se mantienen.
    if (model === "B10") {
      const oldV3 = JSON.parse(localStorage.getItem("carroceria_controles_v3") || "null");
      const oldV2 = JSON.parse(localStorage.getItem("carroceria_controles_v2") || "null");
      const oldCustom = JSON.parse(localStorage.getItem("carroceria_custom_controls_v1") || "[]");
      const candidates = [oldV3, oldV2, oldCustom].flatMap(value => Array.isArray(value) ? value : []);
      const merged = [...defaults, ...candidates].map(normalizeControl).filter(Boolean);
      const seen = new Set();
      const unique = merged.filter(item => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
      localStorage.setItem(storageKey, JSON.stringify(unique));
      return unique;
    }

    const fallback = defaults.map(normalizeControl).filter(Boolean);
    localStorage.setItem(storageKey, JSON.stringify(fallback));
    return fallback;
  } catch (error) {
    console.warn(`No se pudieron cargar los controles ${model}:`, error);
    return defaults.map(normalizeControl).filter(Boolean);
  }
}

function saveControlsLocal(model = currentModel) {
  localStorage.setItem(getModelConfig(model).storageKey, JSON.stringify(checklistItems));
}

async function saveControlsRemote(model = currentModel) {
  try {
    await setDoc(getControlsDoc(model), {
      modelo: model,
      controls: checklistItems,
      updatedAt: serverTimestamp()
    }, { merge: true });
    controlsSyncReady = true;
    return true;
  } catch (error) {
    console.error(`No se pudieron sincronizar los controles ${model} con Firebase:`, error);
    showToast("No se pudo sincronizar el cambio con Firebase.");
    return false;
  }
}

async function initializeControlsSync(model = currentModel) {
  const config = getModelConfig(model);
  try {
    if (controlsSyncUnsubscribe) {
      controlsSyncUnsubscribe();
      controlsSyncUnsubscribe = null;
    }

    currentModel = model;
    checklistItems = loadControls(model);
    renderChecklist();
    updateSummary();

    const controlsDoc = getControlsDoc(model);
    const snapshot = await getDoc(controlsDoc);
    if (currentModel !== model) return;

    if (snapshot.exists() && Array.isArray(snapshot.data().controls)) {
      let remoteControls = snapshot.data().controls.map(normalizeControl).filter(Boolean);
      if (remoteControls.length) {
        const ajusteDefaults = model === "B10" ? config.controls.find(item => item.id === "ajuste") : null;
        let remoteChanged = false;
        remoteControls = remoteControls.map(item => {
          if (item.id === "ajuste" && (!item.options || !item.options.length) && ajusteDefaults?.options?.length) {
            remoteChanged = true;
            return { ...item, options: [...ajusteDefaults.options] };
          }
          return item;
        });
        checklistItems = remoteControls;
        saveControlsLocal(model);
        renderChecklist();
        updateSummary();
        if (remoteChanged) await saveControlsRemote(model);
      }
    } else {
      await saveControlsRemote(model);
    }

    if (currentModel !== model) return;
    controlsSyncUnsubscribe = onSnapshot(controlsDoc, (snap) => {
      if (currentModel !== model || !snap.exists()) return;
      const remoteControls = snap.data().controls;
      if (!Array.isArray(remoteControls)) return;
      checklistItems = remoteControls.map(normalizeControl).filter(Boolean);
      saveControlsLocal(model);
      renderChecklist();
      updateSummary();
      if (dashboardRecords.length) {
        populateDashboardDateFilter();
        renderDashboard();
      }
    }, (error) => {
      console.error(`Error escuchando los controles de ${model}:`, error);
      showToast("No se pudo actualizar la lista de controles en tiempo real.");
    });

    controlsSyncReady = true;
  } catch (error) {
    console.error(`No se pudo iniciar la sincronización de controles ${model}:`, error);
    showToast("No se pudo cargar la lista compartida de controles.");
  }
}

function saveControls() {
  saveControlsLocal(currentModel);
  if (controlsSyncReady) saveControlsRemote(currentModel);
}

function getAllActiveControls() {
  return checklistItems;
}

function askForControlPassword(actionLabel) {
  const password = window.prompt(`Introduce la contraseña para ${actionLabel}:`);
  if (password === null) return false;

  if (password !== CONTROL_PASSWORD) {
    showToast("Contraseña incorrecta.");
    return false;
  }

  return true;
}

function openAddControlModal() {
  const modal = document.getElementById("addControlModal");
  const titleInput = document.getElementById("newControlTitle");
  const optionInputs = [...document.querySelectorAll(".new-control-option")];
  titleInput.value = "";
  optionInputs.forEach(input => { input.value = ""; });
  modal.classList.add("visible");
  titleInput.focus();
}

function closeAddControlModal() {
  document.getElementById("addControlModal").classList.remove("visible");
}

function addCustomControl() {
  if (!askForControlPassword("poner controles")) return;
  openAddControlModal();
}

async function saveNewControlFromModal() {
  const title = document.getElementById("newControlTitle").value.trim();
  const options = [...document.querySelectorAll(".new-control-option")]
    .map(input => input.value.trim())
    .filter(Boolean);

  if (!title) {
    showToast("El nombre del control no puede estar vacío.");
    return;
  }

  const id = `control_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  checklistItems.push({
    id,
    title,
    ...(options.length ? { options } : {})
  });
  saveControlsLocal();
  const synced = await saveControlsRemote();
  renderChecklist();
  updateSummary();
  closeAddControlModal();
  showToast(synced
    ? (options.length ? `Control añadido y compartido con todos los dispositivos (${options.length} opciones).` : "Control añadido y compartido con todos los dispositivos.")
    : "Control añadido en este dispositivo, pero no se pudo sincronizar.");
}

function openRemoveControlModal() {
  if (!askForControlPassword("quitar controles")) return;

  const activeControls = getAllActiveControls();
  if (!activeControls.length) {
    showToast("No hay controles activos para quitar.");
    return;
  }

  const select = document.getElementById("removeControlSelect");
  select.innerHTML = activeControls.map((item, index) =>
    `<option value="${item.id}">PUNTO ${index + 1} — ${item.title}</option>`
  ).join("");
  document.getElementById("removeControlModal").classList.add("visible");
}

function closeRemoveControlModal() {
  document.getElementById("removeControlModal").classList.remove("visible");
}

async function removeSelectedControl() {
  const id = document.getElementById("removeControlSelect").value;
  const selected = checklistItems.find(item => item.id === id);

  if (!selected) {
    showToast("No se ha encontrado ese control.");
    return;
  }

  const confirmed = window.confirm(`¿Quieres quitar el control "${selected.title}"?`);
  if (!confirmed) return;

  checklistItems = checklistItems.filter(item => item.id !== selected.id);
  saveControlsLocal();
  const synced = await saveControlsRemote();

  delete state.answers[selected.id];
  delete state.reasons[selected.id];

  renderChecklist();
  updateSummary();
  closeRemoveControlModal();
  showToast(synced
    ? `Control eliminado y actualizado en todos los dispositivos: ${selected.title}`
    : `Control eliminado en este dispositivo, pero no se pudo sincronizar: ${selected.title}`);
}

function renderChecklist() {
  checklist.innerHTML = checklistItems.map((item, index) => `
    <article class="check-item" data-item="${item.id}">
      <div class="check-top">
        <div>
          <div class="check-number">PUNTO ${index + 1}</div>
          <h3 class="check-title">${item.title}</h3>
        </div>
        <div class="check-options">
          <button type="button" class="check-btn ok" data-action="ok" data-id="${item.id}">OK</button>
          <button type="button" class="check-btn nok" data-action="nok" data-id="${item.id}">NOK</button>
        </div>
      </div>

      <div class="nok-details" id="details-${item.id}">
        ${item.options ? `
          <div class="nok-detail-title">¿Qué elemento está NOK?</div>
          <div class="nok-option-list">
            ${item.options.map((option, optionIndex) => `
              <label class="nok-option">
                <input
                  type="checkbox"
                  data-nok-option="${item.id}"
                  data-option="${option}"
                  id="nok-${item.id}-${optionIndex}"
                >
                <span class="custom-checkbox"></span>
                <span>${option}</span>
              </label>
            `).join("")}
          </div>
          ${item.id === "paresCriticos" ? `
            <div class="pares-motivos-wrap" id="paresMotivos-${item.id}"></div>
          ` : ""}
        ` : `
          <label class="reason-label" for="reasonInput-${item.id}">Motivo del NOK *</label>
          <textarea
            id="reasonInput-${item.id}"
            data-reason="${item.id}"
            placeholder="Explica por qué este punto estaba NOK..."
          ></textarea>
        `}
      </div>
    </article>
  `).join("");

  document.querySelectorAll(".check-btn").forEach(button => {
    button.addEventListener("click", () => setAnswer(button.dataset.id, button.dataset.action));
  });

  document.querySelectorAll("textarea[data-reason]").forEach(textarea => {
    textarea.addEventListener("input", () => {
      state.reasons[textarea.dataset.reason] = textarea.value.trim();
      updateSummary();
    });
  });

  document.querySelectorAll("input[data-nok-option]").forEach(checkbox => {
    checkbox.addEventListener("change", () => {
      const id = checkbox.dataset.nokOption;
      if (!state.reasons[id]) state.reasons[id] = [];
      const values = Array.isArray(state.reasons[id]) ? state.reasons[id] : [];

      if (checkbox.checked && !values.includes(checkbox.dataset.option)) {
        values.push(checkbox.dataset.option);
      }

      if (!checkbox.checked) {
        state.reasons[id] = values.filter(value => value !== checkbox.dataset.option);
      } else {
        state.reasons[id] = values;
      }

      if (id === "paresCriticos") {
        state.paresMotivos = state.paresMotivos || {};
        if (!checkbox.checked) { delete state.paresMotivos[checkbox.dataset.option]; if (state.paresLados) delete state.paresLados[checkbox.dataset.option]; if (state.paresQualif) delete state.paresQualif[checkbox.dataset.option]; }
        renderParesMotivos();
      }
      updateSummary();
    });
  });

  renderParesMotivos();
}

function renderParesMotivos() {
  const container = document.getElementById("paresMotivos-paresCriticos");
  if (!container) return;
  const selected = Array.isArray(state.reasons.paresCriticos) ? state.reasons.paresCriticos : [];
  const motivos = ["FALTANTE", "GRIPADO", "PAR NOK", "EQUIVOCADO"];
  const referenciasConLado = ["PTD", "PTI", "PDD", "PDI"];
  container.innerHTML = selected.map((referencia, index) => `
    <section class="pares-motivo-card">
      <div class="nok-detail-title">PARES CRÍTICOS NOK — ${escapeHtml(referencia)}</div>
      ${referenciasConLado.includes(referencia) ? `
        <div class="pares-subtitle">Zona</div>
        <div class="pares-motivo-options pares-lado-options">
          ${["INTERIOR", "EXTERIOR"].map(lado => `
            <label class="pares-motivo-option">
              <input type="radio" name="pares-lado-${index}" data-pares-lado-ref="${escapeHtml(referencia)}" value="${lado}" ${state.paresLados?.[referencia] === lado ? "checked" : ""}>
              <span>${lado}</span>
            </label>
          `).join("")}
        </div>
      ` : ""}
      <div class="pares-subtitle">Motivo del NOK</div>
      <div class="pares-motivo-options">
        ${motivos.map(motivo => `
          <label class="pares-motivo-option">
            <input type="radio" name="pares-motivo-${index}" data-pares-ref="${escapeHtml(referencia)}" value="${motivo}" ${state.paresMotivos?.[referencia] === motivo ? "checked" : ""}>
            <span>${motivo}</span>
          </label>
        `).join("")}
      </div>
      <div class="pares-subtitle">¿ESTÁ METIDO EN EL QUALIF?</div>
      <div class="pares-motivo-options">
        ${["SI", "NO"].map(value => `
          <label class="pares-motivo-option">
            <input type="radio" name="pares-qualif-${index}" data-pares-qualif-ref="${escapeHtml(referencia)}" value="${value}" ${state.paresQualif?.[referencia] === value ? "checked" : ""}>
            <span>${value === "SI" ? "SÍ" : value}</span>
          </label>
        `).join("")}
      </div>
    </section>
  `).join("");

  container.querySelectorAll("input[data-pares-ref]").forEach(input => {
    input.addEventListener("change", () => {
      state.paresMotivos = state.paresMotivos || {};
      state.paresMotivos[input.dataset.paresRef] = input.value;
      updateSummary();
    });
  });
  container.querySelectorAll("input[data-pares-qualif-ref]").forEach(input => {
    input.addEventListener("change", () => {
      state.paresQualif = state.paresQualif || {};
      state.paresQualif[input.dataset.paresQualifRef] = input.value;
      updateSummary();
    });
  });
  container.querySelectorAll("input[data-pares-lado-ref]").forEach(input => {
    input.addEventListener("change", () => {
      state.paresLados = state.paresLados || {};
      state.paresLados[input.dataset.paresLadoRef] = input.value;
      updateSummary();
    });
  });
}

function setAnswer(id, answer) {
  state.answers[id] = answer;

  const item = document.querySelector(`[data-item="${id}"]`);
  const okButton = item.querySelector('[data-action="ok"]');
  const nokButton = item.querySelector('[data-action="nok"]');
  const details = item.querySelector(".nok-details");

  okButton.classList.toggle("active", answer === "ok");
  nokButton.classList.toggle("active", answer === "nok");
  details.classList.toggle("visible", answer === "nok");

  if (answer !== "nok") {
    state.reasons[id] = item.querySelectorAll('input[data-nok-option]').length ? [] : "";
    if (id === "paresCriticos") { state.paresMotivos = {}; state.paresLados = {}; state.paresQualif = {}; }
    item.querySelectorAll('input[data-nok-option]').forEach(input => {
      input.checked = false;
    });
    renderParesMotivos();
    const textarea = item.querySelector("textarea");
    if (textarea) textarea.value = "";
  }

  updateSummary();
}

function hasNokReason(item) {
  if (state.answers[item.id] !== "nok") return true;

  if (item.id === "paresCriticos") {
    const refs = Array.isArray(state.reasons[item.id]) ? state.reasons[item.id] : [];
    return refs.length > 0 && refs.every(ref => Boolean(state.paresMotivos?.[ref]) && Boolean(state.paresQualif?.[ref]) && (!["PTD", "PTI", "PDD", "PDI"].includes(ref) || Boolean(state.paresLados?.[ref])));
  }

  if (item.options) {
    return Array.isArray(state.reasons[item.id]) && state.reasons[item.id].length > 0;
  }

  return typeof state.reasons[item.id] === "string" && state.reasons[item.id].length > 0;
}

function updateSummary() {
  const total = checklistItems.length;
  const answered = checklistItems.filter(item => state.answers[item.id]).length;
  const hasNok = checklistItems.some(item => state.answers[item.id] === "nok");
  const allNokHaveReason = checklistItems.every(hasNokReason);
  const vehicleOk = /^\d{6}$/.test(vehicleNumber.value);
  const complete = answered === total && allNokHaveReason && vehicleOk;
  const finalOk = complete && !hasNok;

  progressText.textContent = `${answered} / ${total}`;
  progressBar.style.width = `${(answered / total) * 100}%`;

  if (finalOk) {
    overallStatusText.textContent = "OK";
    inspectionSummary.classList.add("good");
    headerStatus.textContent = "INSPECCIÓN OK";
    headerStatus.className = "status-pill green";
  } else {
    overallStatusText.textContent = hasNok ? "NOK" : "PENDIENTE";
    inspectionSummary.classList.remove("good");
    headerStatus.textContent = hasNok ? "NOK" : "PENDIENTE";
    headerStatus.className = "status-pill red";
  }

  saveBtn.disabled = !complete;
}

function validateVehicle() {
  const value = vehicleNumber.value.trim();

  if (!value) {
    vehicleError.textContent = "El número de vehículo es obligatorio.";
    return false;
  }

  if (!/^\d{6}$/.test(value)) {
    vehicleError.textContent = "Debe contener exactamente 6 dígitos.";
    return false;
  }

  vehicleError.textContent = "";
  return true;
}

vehicleNumber.addEventListener("input", () => {
  vehicleNumber.value = vehicleNumber.value.replace(/\D/g, "").slice(0, 6);
  validateVehicle();
  updateSummary();
});

document.getElementById("inspectionForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!validateVehicle()) return;

  // Evita reutilizar un BDG que ya exista en cualquier modelo (B10 o B05).
  try {
    saveBtn.disabled = true;
    const duplicateSnapshot = await getDocs(query(
      collection(db, "inspecciones"),
      where("vehiculo", "==", vehicleNumber.value.trim())
    ));
    if (!duplicateSnapshot.empty) {
      vehicleError.textContent = "Este BDG ya existe. No se puede guardar otra carrocería con el mismo número.";
      showToast(`El BDG ${vehicleNumber.value.trim()} ya está registrado. No se ha guardado la inspección.`);
      saveBtn.disabled = false;
      vehicleNumber.focus();
      return;
    }
    vehicleError.textContent = "";
    saveBtn.disabled = false;
  } catch (error) {
    console.error("Error comprobando BDG duplicado:", error);
    showToast("No se pudo comprobar si el BDG existe. No se ha guardado la inspección.");
    updateSummary();
    return;
  }

  const incomplete = checklistItems.find(item => !state.answers[item.id]);
  if (incomplete) {
    showToast(`Falta cerrar el punto ${checklistItems.indexOf(incomplete) + 1}.`);
    return;
  }

  const missingReason = checklistItems.find(item =>
    state.answers[item.id] === "nok" && !hasNokReason(item)
  );

  if (missingReason) {
    showToast(`Indica el motivo del NOK del punto ${checklistItems.indexOf(missingReason) + 1}.`);
    return;
  }

  const result = {
    vehicleNumber: vehicleNumber.value,
    timestamp: new Date().toISOString(),
    finalStatus: checklistItems.some(item => state.answers[item.id] === "nok") ? "NOK" : "OK",
    points: Object.fromEntries(checklistItems.map(item => [
      item.id,
      {
        status: state.answers[item.id].toUpperCase(),
        reason: Array.isArray(state.reasons[item.id])
          ? state.reasons[item.id].join(", ")
          : (state.reasons[item.id] || "")
      }
    ]))
  };

  try {
    saveBtn.disabled = true;
    await addDoc(collection(db, "inspecciones"), {
      modelo: currentModel,
      vehiculo: result.vehicleNumber,
      fecha: serverTimestamp(),
      estadoFinal: result.finalStatus,
      puntos: Object.fromEntries(checklistItems.map(item => [item.id, {
        titulo: item.title,
        esPersonalizado: false,
        estado: state.answers[item.id].toUpperCase(),
        opcionesNok: Array.isArray(state.reasons[item.id]) ? state.reasons[item.id] : [],
        motivo: Array.isArray(state.reasons[item.id]) ? "" : (state.reasons[item.id] || ""),
        ...(item.id === "paresCriticos" ? { motivosPorOpcion: Object.fromEntries((state.reasons[item.id] || []).map(ref => [ref, state.paresMotivos?.[ref] || ""])), ladosPorOpcion: Object.fromEntries((state.reasons[item.id] || []).filter(ref => state.paresLados?.[ref]).map(ref => [ref, state.paresLados[ref]])), qualifPorOpcion: Object.fromEntries((state.reasons[item.id] || []).map(ref => [ref, state.paresQualif?.[ref] || ""])) } : {})
      }]))
    });
    showToast("Inspección guardada correctamente en Firebase.");
    await loadDashboard();
    setTimeout(() => { resetInspection(); showScreen(getCurrentHomeScreen()); }, 1200);
  } catch (error) {
    console.error("Error guardando en Firebase:", error);
    showToast("No se pudo guardar en Firebase. Revisa las reglas de Firestore.");
    updateSummary();
  }
});

function resetInspection() {
  state.answers = {};
  state.reasons = {};
  state.paresMotivos = {};
  state.paresLados = {};
  state.paresQualif = {};
  vehicleNumber.value = "";
  vehicleError.textContent = "";
  renderChecklist();
  updateSummary();
}

function updateModelUi() {
  const label = getModelConfig().label;
  const title = document.getElementById("inspectionModelTitle");
  const eyebrow = document.getElementById("inspectionModelEyebrow");
  const analysisTitle = document.getElementById("analysisModelTitle");
  const analysisEyebrow = document.getElementById("analysisModelEyebrow");
  const historyTitle = document.getElementById("historyModelTitle");
  const historyEyebrow = document.getElementById("historyModelEyebrow");
  const topbarTitle = document.getElementById("topbarModelTitle");
  if (title) title.textContent = `Control de carrocería · ${label}`;
  if (eyebrow) eyebrow.textContent = `NUEVA INSPECCIÓN · ${label}`;
  if (analysisTitle) analysisTitle.textContent = `Análisis de defectos · ${label}`;
  if (analysisEyebrow) analysisEyebrow.textContent = `ANÁLISIS · ${label}`;
  if (historyTitle) historyTitle.textContent = `Historial · ${label}`;
  if (historyEyebrow) historyEyebrow.textContent = `CONSULTA · ${label}`;
  if (topbarTitle) topbarTitle.textContent = `Carrocería · ${label}`;
}

async function selectModel(model) {
  if (!modelConfigs[model]) return;
  currentModel = model;
  resetInspection();
  checklistItems = loadControls(model);
  renderChecklist();
  updateModelUi();
  await initializeControlsSync(model);
  showScreen(getCurrentHomeScreen());
}

function showScreen(screen) {
  [modelSelectionScreen, b10HomeScreen, b05HomeScreen, inspectionScreen, historyScreen, analysisScreen]
    .forEach(item => item?.classList.remove("active"));
  screen?.classList.add("active");

  if (screen === modelSelectionScreen) {
    headerStatus.textContent = "SIN MODELO";
    headerStatus.className = "status-pill neutral";
  } else if (screen === b10HomeScreen || screen === b05HomeScreen) {
    headerStatus.textContent = `MODELO ${currentModel}`;
    headerStatus.className = "status-pill neutral";
  }
}

async function openModelSelection() {
  if (controlsSyncUnsubscribe) {
    controlsSyncUnsubscribe();
    controlsSyncUnsubscribe = null;
  }
  resetInspection();
  showScreen(modelSelectionScreen);
}

document.getElementById("selectB10Btn")?.addEventListener("click", () => selectModel("B10"));
document.getElementById("selectB05Btn")?.addEventListener("click", () => selectModel("B05"));
document.getElementById("backModelsFromB10Btn")?.addEventListener("click", openModelSelection);
document.getElementById("backModelsFromB05Btn")?.addEventListener("click", openModelSelection);

document.getElementById("newInspectionBtn")?.addEventListener("click", () => {
  resetInspection();
  showScreen(inspectionScreen);
  vehicleNumber.focus();
});
document.getElementById("newInspectionB05Btn")?.addEventListener("click", () => {
  resetInspection();
  showScreen(inspectionScreen);
  vehicleNumber.focus();
});

if (dashboardDateFilter) {
  dashboardDateFilter.addEventListener("change", renderDashboard);
}

document.getElementById("generatePdfBtn")?.addEventListener("click", generateAnalysisPdf);
document.getElementById("printChecklistBtn")?.addEventListener("click", printBlankChecklist);

function printBlankChecklist() {
  const existing = document.getElementById("printChecklistSheet");
  if (existing) existing.remove();

  const sheet = document.createElement("section");
  sheet.id = "printChecklistSheet";
  sheet.className = "print-checklist-sheet";
  const config = getModelConfig();
  const esc = value => escapeHtml(String(value ?? ""));
  const itemsHtml = checklistItems.map((item, index) => {
    const options = Array.isArray(item.options) ? item.options : [];
    const optionsHtml = options.length ? `
      <div class="print-nok-options">
        <strong>OPCIONES NOK:</strong>
        <div class="print-option-grid">${options.map(option => `<span class="print-option"><i></i>${esc(option)}</span>`).join("")}</div>
      </div>` : `
      <div class="print-free-reason"><strong>MOTIVO DEL NOK:</strong> __________________________________________________</div>`;
    const pairReasons = item.id === "paresCriticos" ? `
      <div class="print-pares-reasons"><strong>MOTIVO PARA CADA REFERENCIA:</strong>
        ${options.map(option => `<div class="print-pair-reason"><span class="print-option"><i></i>${esc(option)}</span>${["PTD", "PTI", "PDD", "PDI"].includes(option) ? `<span>INTERIOR ☐ &nbsp; EXTERIOR ☐ &nbsp; | &nbsp; </span>` : ""}<span>FALTANTE ☐ &nbsp; GRIPADO ☐ &nbsp; PAR NOK ☐ &nbsp; EQUIVOCADO ☐</span><span>¿ESTÁ METIDO EN EL QUALIF? SÍ ☐ NO ☐</span></div>`).join("")}
      </div>` : "";
    const b05Vin = item.id === "vin_b05" ? `<span class="print-option"><i></i>OK</span><span class="print-option"><i></i>NOK</span>` : "";
    return `<article class="print-check-item">
      <div class="print-check-head"><span class="print-point-number">PUNTO ${index + 1}</span><strong>${esc(item.title)}</strong><span class="print-status-box">OK ☐</span><span class="print-status-box">NOK ☐</span>${b05Vin}</div>
      ${optionsHtml}${pairReasons}
    </article>`;
  }).join("");

  sheet.innerHTML = `<header class="print-check-header"><div><h1>CHECKLIST DE CARROCERÍA ${esc(config.label)}</h1><p>Documento en blanco · opciones NOK desplegadas</p></div><div class="print-vehicle-field">N.º CARROCERÍA: <span>____________</span><br>FECHA: <span>____________</span></div></header><div class="print-legend">Marque OK o NOK en cada punto. Si marca NOK, indique la zona/opción afectada y su motivo.</div>${itemsHtml}<footer class="print-check-footer">Control Carrocería ${esc(config.label)} · Checklist sin rellenar</footer>`;
  document.body.appendChild(sheet);

  const cleanup = () => {
    sheet.remove();
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup, { once: true });
  window.print();
  setTimeout(() => { if (sheet.isConnected) cleanup(); }, 60000);
}

async function openHistoryForCurrentModel() {
  showScreen(historyScreen);
  updateModelUi();
  await loadHistory();
}

async function openAnalysisForCurrentModel() {
  showScreen(analysisScreen);
  updateModelUi();
  await loadDashboard();
}

document.getElementById("historyBtn")?.addEventListener("click", openHistoryForCurrentModel);
document.getElementById("historyB05Btn")?.addEventListener("click", openHistoryForCurrentModel);
document.getElementById("defectsAnalysisBtn")?.addEventListener("click", openAnalysisForCurrentModel);
document.getElementById("defectsAnalysisB05Btn")?.addEventListener("click", openAnalysisForCurrentModel);

document.getElementById("backHomeBtn")?.addEventListener("click", () => {
  resetInspection();
  showScreen(getCurrentHomeScreen());
});
document.getElementById("backHistoryBtn")?.addEventListener("click", () => showScreen(getCurrentHomeScreen()));
document.getElementById("backAnalysisBtn")?.addEventListener("click", () => showScreen(getCurrentHomeScreen()));
document.getElementById("cancelBtn")?.addEventListener("click", () => {
  resetInspection();
  showScreen(getCurrentHomeScreen());
});

let historyRecords = [];
const selectedHistoryRecordIds = new Set();

async function loadHistory() {
  const container = document.getElementById("historyList");
  const dateFilter = document.getElementById("historyDateFilter");
  const vehicleSearch = document.getElementById("historyVehicleSearch");
  const clearFilters = document.getElementById("clearHistoryFilters");

  if (!container) return;

  container.innerHTML = '<div class="history-empty"><div class="empty-icon">▤</div><h3>Cargando historial...</h3></div>';

  try {
    const snapshot = await getDocs(
      query(
        collection(db, "inspecciones"),
        orderBy("fecha", "desc")
      )
    );

    historyRecords = snapshot.docs
      .map(doc => ({ id: doc.id, data: doc.data() }))
      .filter(record => getRecordModel(record) === currentModel);

    populateHistoryDateFilter();
    renderFilteredHistory();
    bindHistoryPdfControls();

    if (dateFilter && !dateFilter.dataset.bound) {
      dateFilter.addEventListener("change", renderFilteredHistory);
      dateFilter.dataset.bound = "true";
    }

    if (vehicleSearch && !vehicleSearch.dataset.bound) {
      vehicleSearch.addEventListener("input", renderFilteredHistory);
      vehicleSearch.dataset.bound = "true";
    }

    if (clearFilters && !clearFilters.dataset.bound) {
      clearFilters.addEventListener("click", () => {
        dateFilter.value = "";
        vehicleSearch.value = "";
        renderFilteredHistory();
      });
      clearFilters.dataset.bound = "true";
    }
  } catch (error) {
    console.error("Error cargando historial:", error);
    container.innerHTML = '<div class="history-empty"><div class="empty-icon">⚠</div><h3>No se pudo cargar el historial</h3><p>Revisa Firebase y las reglas de Firestore.</p></div>';
  }
}

function getHistoryDateKey(timestamp) {
  if (!timestamp) return "";

  const date = timestamp.toDate
    ? timestamp.toDate()
    : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatHistoryDate(timestamp) {
  if (!timestamp) return "Fecha pendiente";

  const date = timestamp.toDate
    ? timestamp.toDate()
    : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "Fecha pendiente";

  return date.toLocaleString("es-ES");
}

function formatHistoryDay(dateKey) {
  const [year, month, day] = dateKey.split("-");
  const date = new Date(Number(year), Number(month) - 1, Number(day));

  return date.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function populateHistoryDateFilter() {
  const dateFilter = document.getElementById("historyDateFilter");
  if (!dateFilter) return;

  const currentValue = dateFilter.value;

  const dates = [...new Set(
    historyRecords
      .map(record => getHistoryDateKey(record.data.fecha))
      .filter(Boolean)
  )].sort((a, b) => b.localeCompare(a));

  dateFilter.innerHTML = '<option value="">Todos los días</option>' +
    dates.map(dateKey => `
      <option value="${dateKey}">${formatHistoryDay(dateKey)}</option>
    `).join("");

  if (dates.includes(currentValue)) {
    dateFilter.value = currentValue;
  }
}

async function deleteHistoryRecord(recordId, vehicleNumber) {
  if (!askForControlPassword("borrar carrocería")) return;
  const confirmed = window.confirm(`¿Quieres borrar la inspección del vehículo ${vehicleNumber || "—"}?\n\nEsta acción eliminará el registro de Firebase y también lo quitará del gráfico.`);
  if (!confirmed) return;

  try {
    await deleteDoc(doc(db, "inspecciones", recordId));

    historyRecords = historyRecords.filter(record => record.id !== recordId);
    selectedHistoryRecordIds.delete(recordId);
    dashboardRecords = dashboardRecords.filter(record => record.id !== recordId);

    populateHistoryDateFilter();
    renderFilteredHistory();
    populateDashboardDateFilter();
    renderDashboard();

    showToast(`Inspección del vehículo ${vehicleNumber || "—"} eliminada.`);
  } catch (error) {
    console.error("Error eliminando inspección:", error);
    showToast("No se pudo borrar la inspección. Revisa los permisos de Firebase.");
  }
}

function updateHistoryVehicleCount(selectedDate = "") {
  const counter = document.getElementById("historyVehicleCount");
  if (!counter) return;

  const count = historyRecords.filter(record => {
    const recordDate = getHistoryDateKey(record.data.fecha);
    return !selectedDate || recordDate === selectedDate;
  }).length;

  const label = selectedDate
    ? `Carrocerías enviadas el ${formatHistoryDay(selectedDate)}`
    : "Carrocerías enviadas";

  counter.innerHTML = `
    <span class="history-vehicle-count-label">${label}</span>
    <strong>${count}</strong>
  `;
}

function renderFilteredHistory() {
  const container = document.getElementById("historyList");
  const dateFilter = document.getElementById("historyDateFilter");
  const vehicleSearch = document.getElementById("historyVehicleSearch");

  if (!container) return;

  const selectedDate = dateFilter?.value || "";
  const search = (vehicleSearch?.value || "").trim().toLowerCase();

  updateHistoryVehicleCount(selectedDate);

  const filtered = historyRecords.filter(record => {
    const data = record.data;
    const vehicle = String(data.vehiculo || "").toLowerCase();
    const recordDate = getHistoryDateKey(data.fecha);

    const matchesDate = !selectedDate || recordDate === selectedDate;
    const matchesVehicle = !search || vehicle.includes(search);

    return matchesDate && matchesVehicle;
  });

  if (!filtered.length) {
    container.innerHTML = `
      <div class="history-empty">
        <div class="empty-icon">⌕</div>
        <h3>No hay resultados</h3>
        <p>No se encontraron inspecciones con los filtros seleccionados.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(record => {
    const data = record.data;
    const date = formatHistoryDate(data.fecha);
    const status = data.estadoFinal || "NOK";

    const nokDetails = Object.entries(data.puntos || {})
      .filter(([, p]) => p.estado === "NOK")
      .map(([id, p]) => {
        const item = checklistItems.find(x => x.id === id);
        const title = p.titulo || item?.title || id;
        const detail = p.opcionesNok?.length
          ? p.opcionesNok.map(option => {
              const reason = p.motivosPorOpcion?.[option];
              const lado = p.ladosPorOpcion?.[option];
              const qualif = p.qualifPorOpcion?.[option];
              return [option, lado, reason, qualif ? `QUALIF: ${qualif}` : ""].filter(Boolean).join(" — ");
            }).join(", ")
          : (p.motivo || "Sin motivo");

        return `<div><strong>${title}:</strong> ${detail}</div>`;
      })
      .join("");

    return `
      <article class="history-card ${selectedHistoryRecordIds.has(record.id) ? "history-card-selected" : ""}">
        <div class="history-card-top">
          <div class="history-card-vehicle-line">
            <label class="history-select-label" title="Seleccionar para el PDF">
              <input type="checkbox" class="history-record-checkbox" data-select-history="${record.id}" ${selectedHistoryRecordIds.has(record.id) ? "checked" : ""}>
              <span>PDF</span>
            </label>
            <div>
            <strong>Vehículo ${escapeHtml(data.vehiculo || "—")}</strong>
            <div class="history-date">${date} · ${escapeHtml(data.modelo || "B10")}</div>
            </div>
          </div>
          <div class="history-card-actions">
            <span class="status-pill ${status === "OK" ? "green" : "red"}">${status}</span>
            <button
              type="button"
              class="history-delete-btn"
              title="Borrar inspección"
              aria-label="Borrar inspección del vehículo ${escapeHtml(data.vehiculo || "—")}"
              data-delete-history="${record.id}"
            >🗑️</button>
          </div>
        </div>

        ${nokDetails ? `
          <div class="history-details">
            ${nokDetails}
          </div>
        ` : ""}
      </article>
    `;
  }).join("");

  container.querySelectorAll("[data-select-history]").forEach(input => {
    input.addEventListener("change", () => {
      if (input.checked) selectedHistoryRecordIds.add(input.dataset.selectHistory);
      else selectedHistoryRecordIds.delete(input.dataset.selectHistory);
      input.closest(".history-card")?.classList.toggle("history-card-selected", input.checked);
      updateHistoryPdfSelectionCount();
    });
  });

  container.querySelectorAll("[data-delete-history]").forEach(button => {
    button.addEventListener("click", () => {
      const record = historyRecords.find(item => item.id === button.dataset.deleteHistory);
      if (!record) return;
      deleteHistoryRecord(record.id, record.data.vehiculo);
    });
  });
}
let selectedHistoryPdfMode = "normal";

function updateHistoryPdfSelectionCount() {
  const count = document.getElementById("historyPdfSelectionCount");
  if (count) count.textContent = `${selectedHistoryRecordIds.size} coche${selectedHistoryRecordIds.size === 1 ? "" : "s"} seleccionado${selectedHistoryRecordIds.size === 1 ? "" : "s"}`;
  const btn = document.getElementById("generateHistoryControlsPdfBtn");
  if (btn) btn.disabled = selectedHistoryRecordIds.size === 0;
}

function bindHistoryPdfControls() {
  const selectVisible = document.getElementById("selectVisibleHistoryBtn");
  const generate = document.getElementById("generateHistoryControlsPdfBtn");
  if (selectVisible && !selectVisible.dataset.bound) {
    selectVisible.addEventListener("click", () => {
      const date = document.getElementById("historyDateFilter")?.value || "";
      const search = (document.getElementById("historyVehicleSearch")?.value || "").trim().toLowerCase();
      const visible = historyRecords.filter(record => {
        const vehicle = String(record.data.vehiculo || "").toLowerCase();
        return (!date || getHistoryDateKey(record.data.fecha) === date) && (!search || vehicle.includes(search));
      });
      const allSelected = visible.length > 0 && visible.every(record => selectedHistoryRecordIds.has(record.id));
      visible.forEach(record => allSelected ? selectedHistoryRecordIds.delete(record.id) : selectedHistoryRecordIds.add(record.id));
      renderFilteredHistory();
      updateHistoryPdfSelectionCount();
      selectVisible.textContent = allSelected ? "Seleccionar coches visibles" : "Quitar selección visible";
    });
    selectVisible.dataset.bound = "true";
  }
  if (generate && !generate.dataset.bound) {
    generate.addEventListener("click", openHistoryPdfControlsModal);
    generate.dataset.bound = "true";
  }
  const bindOnce = (id, eventName, handler) => {
    const element = document.getElementById(id);
    if (element && !element.dataset.bound) {
      element.addEventListener(eventName, handler);
      element.dataset.bound = "true";
    }
  };
  bindOnce("historyPdfSelectAll", "click", () => setHistoryPdfControlsChecked(true));
  bindOnce("historyPdfSelectNone", "click", () => setHistoryPdfControlsChecked(false));
  bindOnce("historyPdfIncludeOldControls", "change", renderHistoryPdfControlOptions);
  bindOnce("cancelHistoryPdfControlsBtn", "click", closeHistoryPdfControlsModal);
  bindOnce("confirmHistoryPdfControlsBtn", "click", () => {
    const selectedIds = [...document.querySelectorAll("#historyPdfControlsList input[type=checkbox]:checked")].map(input => input.value);
    if (!selectedIds.length) { showToast("Selecciona al menos un control para el PDF."); return; }
    closeHistoryPdfControlsModal();
    const qualifFilter = document.getElementById("historyPdfQualifFilter")?.value || "exclude-si";
    if (selectedHistoryPdfMode === "grafica") generateSelectedCarsGraphPdf(selectedIds, qualifFilter);
    else generateSelectedCarsPdf(selectedIds, qualifFilter);
  });
  updateHistoryPdfSelectionCount();
}

function openHistoryPdfControlsModal() {
  if (!window.jspdf?.jsPDF) { showToast("No se pudo cargar el generador PDF. Comprueba la conexión a internet."); return; }
  const selected = historyRecords.filter(record => selectedHistoryRecordIds.has(record.id));
  if (!selected.length) { showToast("Selecciona uno o varios coches del historial."); return; }

  const formatChoice = window.prompt("¿Qué formato de PDF quieres generar?\n\n1 = Gráfica de defectos por control\n2 = PDF normal, una ficha por coche", "1");
  if (formatChoice === null) return;
  if (!["1", "2"].includes(formatChoice.trim())) { showToast("Elige 1 para gráfica o 2 para PDF normal."); return; }
  selectedHistoryPdfMode = formatChoice.trim() === "1" ? "grafica" : "normal";

  const list = document.getElementById("historyPdfControlsList");
  if (!list) return;
  const oldToggle = document.getElementById("historyPdfIncludeOldControls");
  if (oldToggle) oldToggle.checked = false;
  renderHistoryPdfControlOptions();
  const modal = document.getElementById("historyPdfControlsModal");
  modal?.classList.add("visible");
  modal?.setAttribute("aria-hidden", "false");
}

function getHistoryPdfControlCatalog(includeOld = false) {
  const catalog = new Map(checklistItems.map(control => [String(control.id), { id: String(control.id), title: String(control.title || control.id), old: false }]));
  if (includeOld) {
    const selected = historyRecords.filter(record => selectedHistoryRecordIds.has(record.id));
    selected.forEach(record => {
      Object.entries(record.data?.puntos || {}).forEach(([id, point]) => {
        if (!catalog.has(String(id))) {
          catalog.set(String(id), { id: String(id), title: String(point?.titulo || id), old: true });
        }
      });
    });
  }
  return [...catalog.values()];
}

function renderHistoryPdfControlOptions() {
  const list = document.getElementById("historyPdfControlsList");
  if (!list) return;
  const includeOld = Boolean(document.getElementById("historyPdfIncludeOldControls")?.checked);
  const previouslyChecked = new Set([...list.querySelectorAll('input[type="checkbox"]:checked')].map(input => input.value));
  const controls = getHistoryPdfControlCatalog(includeOld);
  list.innerHTML = controls.map(control => `
    <label class="history-pdf-control-option">
      <input type="checkbox" value="${escapeHtml(control.id)}" ${previouslyChecked.has(control.id) ? "checked" : ""}>
      <span>${escapeHtml(control.title)}${control.old ? ' <small class="history-pdf-old-label">(ANTIGUO)</small>' : ""}</span>
    </label>
  `).join("");
  list.querySelectorAll('input[type="checkbox"]').forEach(input => input.addEventListener("change", updateHistoryPdfControlsCount));
  updateHistoryPdfControlsCount();
}

function getSelectedHistoryPdfControls(selectedControlIds) {
  const catalog = new Map(getHistoryPdfControlCatalog(true).map(control => [control.id, control]));
  return selectedControlIds.map(id => catalog.get(String(id))).filter(Boolean);
}

function closeHistoryPdfControlsModal() {
  const modal = document.getElementById("historyPdfControlsModal");
  modal?.classList.remove("visible");
  modal?.setAttribute("aria-hidden", "true");
}

function setHistoryPdfControlsChecked(checked) {
  document.querySelectorAll("#historyPdfControlsList input[type=checkbox]").forEach(input => { input.checked = checked; });
  updateHistoryPdfControlsCount();
}

function updateHistoryPdfControlsCount() {
  const inputs = [...document.querySelectorAll("#historyPdfControlsList input[type=checkbox]")];
  const count = inputs.filter(input => input.checked).length;
  const label = document.getElementById("historyPdfControlsCount");
  if (label) label.textContent = `${count} de ${inputs.length} controles seleccionados`;
  const confirm = document.getElementById("confirmHistoryPdfControlsBtn");
  if (confirm) confirm.disabled = count === 0;
}

function generateSelectedCarsGraphPdf(selectedControlIds, qualifFilter = "exclude-si") {
  const selected = historyRecords.filter(record => selectedHistoryRecordIds.has(record.id));
  if (!selected.length) { showToast("Selecciona uno o varios coches del historial."); return; }
  if (!window.jspdf?.jsPDF) { showToast("No se pudo cargar el generador PDF. Comprueba la conexión a internet."); return; }
  const selectedControlSet = new Set(selectedControlIds);
  const chosenControls = getSelectedHistoryPdfControls([...selectedControlSet]);
  if (!chosenControls.length) { showToast("Selecciona al menos un control para la gráfica."); return; }

  // Cuenta el estado de cada control en las inspecciones seleccionadas.
  // Los controles sin estado se muestran en gris para no confundirlos con OK.
  const rows = chosenControls.map(control => {
    let ok = 0, nok = 0, missing = 0;
    const nokDetails = new Map();
    selected.forEach(record => {
      const point = (record.data || {}).puntos?.[control.id];
      if (point?.estado === "OK") ok++;
      else if (point?.estado === "NOK") {
        const rawOptions = Array.isArray(point.opcionesNok) ? point.opcionesNok : [];
        const visiblePairOptions = control.id === "paresCriticos" ? rawOptions.filter(option => {
          const answer = String(point.qualifPorOpcion?.[option] || "").trim().toUpperCase();
          if (qualifFilter === "exclude-si") return answer !== "SI" && answer !== "SÍ";
          if (qualifFilter === "only-si") return answer === "SI" || answer === "SÍ";
          return true;
        }) : rawOptions;
        if (control.id === "paresCriticos" && !visiblePairOptions.length && !point.motivo) { missing++; return; }
        nok++;
        const options = [
          ...visiblePairOptions,
          ...(point.motivo ? [point.motivo] : [])
        ].map(value => String(value).trim()).filter(Boolean);
        // En PARES CRÍTICOS cada zona tiene su propio motivo. Inclúyelo
        // en la etiqueta del resumen para que no se pierda en el PDF gráfico.
        const detailedOptions = control.id === "paresCriticos"
          ? options.map(option => {
              const reason = String(point.motivosPorOpcion?.[option] || "").trim();
              const lado = String(point.ladosPorOpcion?.[option] || "").trim();
              const qualif = String(point.qualifPorOpcion?.[option] || "").trim();
              return [option, lado, reason, qualif ? `QUALIF: ${qualif}` : ""].filter(Boolean).join(" — ");
            })
          : options;
        // Cuenta cada opción/defecto NOK encontrado para este control.
        (detailedOptions.length ? [...new Set(detailedOptions)] : ["NOK sin detalle"]).forEach(option => {
          nokDetails.set(option, (nokDetails.get(option) || 0) + 1);
        });
      } else missing++;
    });
    const details = [...nokDetails.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
      .map(([label, count]) => ({ label, count, pct: selected.length ? Math.round(count / selected.length * 100) : 0 }));
    return { title: control.title, ok, nok, missing, total: selected.length, details };
  });

  const doc = new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  const barX = 119;
  const barW = 111;
  const countX = pageW - margin;
  let y = 47;

  const drawHeader = (continuation = false) => {
    doc.setFillColor(5, 42, 94); doc.rect(0, 0, pageW, 34, "F");
    doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(16);
    doc.text("STELLANTIS", margin, 12);
    doc.setFontSize(11); doc.text(continuation ? "GRÁFICA DE DEFECTOS POR CONTROL · CONTINUACIÓN" : "GRÁFICA DE DEFECTOS POR CONTROL", margin, 21);
    doc.setFont("helvetica","normal"); doc.setFontSize(8);
    doc.text(`Modelo ${currentModel} · ${selected.length} inspección${selected.length === 1 ? "" : "es"} · QUALIF: ${qualifFilter === "exclude-si" ? "excluye SÍ" : qualifFilter === "only-si" ? "solo SÍ" : "todos"}`, margin, 28);
    doc.text(`Generado: ${new Date().toLocaleString("es-ES")}`, countX, 12, { align: "right" });
    doc.setTextColor(28,45,67); doc.setFont("helvetica","bold"); doc.setFontSize(8);
    doc.text("CONTROL", margin, 42);
    doc.text("DISTRIBUCIÓN DE ESTADOS", barX, 42);
    doc.text("RESULTADO", countX, 42, { align: "right" });
    y = 47;
  };
  drawHeader();

  rows.forEach((row, index) => {
    // Diseño industrial: tarjetas anchas en dos columnas para leer mejor
    // la referencia, el número de incidencias y su porcentaje.
    const columns = 2;
    const cardGap = 2.5;
    const cardW = (pageW - margin * 2 - cardGap) / columns;
    const cardRows = Math.max(1, Math.ceil(row.details.length / columns));
    const cardH = 10;
    const detailsH = row.details.length ? cardRows * (cardH + cardGap) : 8;
    const rowH = 17 + detailsH;
    if (y + rowH > pageH - 10) { doc.addPage(); drawHeader(true); }
    if (index % 2 === 0) { doc.setFillColor(246,249,253); doc.roundedRect(margin, y-2, pageW-margin*2, rowH, 1.5, 1.5, "F"); }
    doc.setFont("helvetica","bold"); doc.setFontSize(8.5); doc.setTextColor(29,47,70);
    const titleLines = doc.splitTextToSize(row.title, barX - margin - 7).slice(0, 2);
    doc.text(titleLines, margin+2, y+3.5);

    // Barra proporcional: verde OK, rojo NOK, gris sin dato.
    const usableW = barW;
    doc.setFillColor(225,232,240); doc.roundedRect(barX, y+1, usableW, 5.5, 1.5, 1.5, "F");
    let offset = 0;
    const segments = [
      { value: row.ok, color: [22,153,90] },
      { value: row.nok, color: [204,49,49] },
      { value: row.missing, color: [160,171,185] }
    ];
    segments.forEach(segment => {
      if (!segment.value || !row.total) return;
      const width = usableW * segment.value / row.total;
      doc.setFillColor(...segment.color);
      if (width > 0.8) doc.rect(barX+offset, y+1, width, 5.5, "F");
      offset += width;
    });
    const answered = row.ok + row.nok;
    const okPct = answered ? Math.round(row.ok / answered * 100) : 0;
    const nokPct = answered ? 100 - okPct : 0;
    doc.setFont("helvetica","normal"); doc.setFontSize(7); doc.setTextColor(34,53,76);
    const summary = `${row.ok} OK · ${row.nok} NOK${row.missing ? ` · ${row.missing} sin dato` : ""}`;
    doc.text(summary, countX, y+4, { align: "right" });
    doc.setFont("helvetica","bold"); doc.setFontSize(7.5);
    doc.setTextColor(22,153,90);
    doc.text(`${answered ? okPct : 0}% OK`, countX-23, y+10.5, { align: "right" });
    doc.setTextColor(204,49,49);
    doc.text(`${answered ? nokPct : 0}% NOK`, countX, y+10.5, { align: "right" });

    const cardsY = y + 15;
    if (!row.details.length) {
      doc.setFillColor(239,243,248); doc.roundedRect(margin+2, cardsY-1, pageW-margin*2-4, 7, 1.2, 1.2, "F");
      doc.setFont("helvetica","normal"); doc.setFontSize(7); doc.setTextColor(90,105,125);
      doc.text("Sin defectos NOK registrados", margin+4, cardsY+3.5);
    } else {
      const maxDetailCount = Math.max(1, ...row.details.map(detail => detail.count));
      row.details.forEach((detail, detailIndex) => {
        const col = detailIndex % columns;
        const r = Math.floor(detailIndex / columns);
        const x = margin + col * (cardW + cardGap);
        const cy = cardsY + r * (cardH + cardGap);
        doc.setFillColor(248,250,252); doc.setDrawColor(205,215,226);
        doc.roundedRect(x, cy, cardW, cardH, 1.2, 1.2, "FD");
        // Pequeño marcador rojo de incidencia y referencia destacada.
        doc.setFillColor(204,49,49); doc.roundedRect(x+1.5, cy+1.6, 2, 6.7, 0.5, 0.5, "F");
        doc.setFont("helvetica","bold"); doc.setFontSize(7.2); doc.setTextColor(29,47,70);
        const labelLines = doc.splitTextToSize(detail.label, cardW-34).slice(0, 1);
        doc.text(labelLines, x+5, cy+4.1);
        doc.setFont("helvetica","bold"); doc.setFontSize(7.2); doc.setTextColor(184,39,39);
        doc.text(`${detail.count}  ·  ${detail.pct}%`, x+cardW-2, cy+4.1, { align: "right" });
        const trackX = x+5, trackY = cy+6.5, trackW = cardW-9;
        doc.setFillColor(229,235,242); doc.roundedRect(trackX, trackY, trackW, 1.8, 0.7, 0.7, "F");
        const fillW = trackW * detail.count / maxDetailCount;
        if (fillW > 0.3) { doc.setFillColor(204,49,49); doc.roundedRect(trackX, trackY, fillW, 1.8, 0.7, 0.7, "F"); }
      });
    }
    y += rowH;
  });

  // Leyenda visual al pie de la última página.
  if (y + 10 > pageH - 4) { doc.addPage(); y = 18; }
  y += 2;
  const legend = [
    { label: "OK", color: [22,153,90] },
    { label: "NOK", color: [204,49,49] },
    { label: "Sin dato", color: [160,171,185] }
  ];
  let lx = margin;
  legend.forEach(item => {
    doc.setFillColor(...item.color); doc.roundedRect(lx, y, 4, 4, 1, 1, "F");
    doc.setTextColor(60,75,94); doc.setFont("helvetica","normal"); doc.setFontSize(8); doc.text(item.label, lx+6, y+3.1);
    lx += item.label === "Sin dato" ? 30 : 22;
  });
  doc.setTextColor(95,109,128); doc.setFontSize(7);
  doc.text("Referencias NOK ordenadas por frecuencia · cifra = incidencias · % = coches seleccionados · gris = sin dato.", pageW-margin, pageH-5, { align: "right" });

  const stamp = new Date().toISOString().slice(0,10);
  doc.save(`Grafica_defectos_Carroceria_${selected.length}_coches_${stamp}.pdf`);
  showToast(`Gráfica generada: ${selected.length} inspección${selected.length===1?"":"es"}, ${chosenControls.length} controles seleccionados.`);
}

function generateSelectedCarsPdf(selectedControlIds, qualifFilter = "exclude-si") {
  const selected = historyRecords.filter(record => selectedHistoryRecordIds.has(record.id));
  if (!selected.length) { showToast("Selecciona uno o varios coches del historial."); return; }
  if (!window.jspdf?.jsPDF) { showToast("No se pudo cargar el generador PDF. Comprueba la conexión a internet."); return; }
  const selectedControlSet = new Set(selectedControlIds);
  const chosenControls = getSelectedHistoryPdfControls([...selectedControlSet]);
  if (!chosenControls.length) { showToast("Selecciona al menos un control para el PDF."); return; }

  const doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  selected.forEach((record, recordIndex) => {
    if (recordIndex) doc.addPage();
    const data = record.data || {};
    const model = data.modelo || "B10";
    const points = data.puntos || {};
    const entries = chosenControls
      .filter(control => Object.prototype.hasOwnProperty.call(points, control.id))
      .map(control => [control.id, points[control.id]]);
    const okCount = entries.filter(([, point]) => point?.estado === "OK").length;
    const nokCount = entries.filter(([, point]) => point?.estado === "NOK").length;
    const total = entries.length;
    const status = nokCount ? "NOK" : (total && okCount === total ? "OK" : (data.estadoFinal || "—"));

    // Cabecera gráfica
    doc.setFillColor(5, 42, 94); doc.rect(0, 0, pageW, 39, "F");
    doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(17);
    doc.text("STELLANTIS", 13, 13);
    doc.setFontSize(11); doc.text("INFORME PERSONALIZADO DE CONTROLES", 13, 22);
    doc.setFont("helvetica","normal"); doc.setFontSize(8);
    doc.text(`Generado: ${new Date().toLocaleString("es-ES")}`, pageW - 13, 13, {align:"right"});

    doc.setFillColor(244,248,253); doc.setDrawColor(206,218,233); doc.roundedRect(12,45,pageW-24,31,3,3,"FD");
    doc.setTextColor(25,48,78); doc.setFont("helvetica","bold"); doc.setFontSize(15);
    doc.text(`VEHÍCULO ${String(data.vehiculo || "—")}`, 18, 55);
    doc.setFontSize(9); doc.text(`MODELO ${model}`, 18, 64);
    doc.setFont("helvetica","normal"); doc.setFontSize(8); doc.text(`Fecha: ${formatHistoryDate(data.fecha)}`, 55, 64);
    const pillColor = status === "OK" ? [22,153,90] : status === "NOK" ? [204,49,49] : [95,109,128];
    doc.setFillColor(...pillColor); doc.roundedRect(pageW-42,51,24,12,3,3,"F");
    doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(10); doc.text(status, pageW-30,59, {align:"center"});

    // Resumen basado solo en los controles seleccionados y disponibles en esta inspección.
    const barX=18, barY=70, barW=pageW-60;
    doc.setFillColor(222,230,240); doc.roundedRect(barX,barY,barW,2.5,1,1,"F");
    if (total) { doc.setFillColor(22,153,90); doc.roundedRect(barX,barY,barW*okCount/total,2.5,1,1,"F"); }
    doc.setFont("helvetica","bold"); doc.setFontSize(8); doc.setTextColor(25,48,78);
    doc.text(`${okCount} OK`, pageW-40, 70, {align:"left"});
    doc.setTextColor(204,49,49); doc.text(`${nokCount} NOK`, pageW-18,70,{align:"right"});

    let y=85;
    doc.setFillColor(8,61,130); doc.roundedRect(12,y,pageW-24,8,2,2,"F");
    doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(9); doc.text(`CONTROLES SELECCIONADOS (${entries.length})`,17,y+5.5);
    y+=13;
    if (!entries.length) {
      doc.setTextColor(90,105,125); doc.setFont("helvetica","normal"); doc.setFontSize(9);
      doc.text("Ninguno de los controles seleccionados tiene datos guardados en esta inspección.",15,y+5);
      return;
    }
    entries.forEach(([id, point]) => {
      const title = String(point?.titulo || chosenControls.find(item=>item.id===id)?.title || id);
      const isNok = point?.estado === "NOK";
      const stateLabel = isNok ? "NOK" : (point?.estado === "OK" ? "OK" : String(point?.estado || "SIN DATO"));
      const details = [
        ...(Array.isArray(point?.opcionesNok) ? point.opcionesNok.filter(option => {
          if (id !== "paresCriticos") return true;
          const answer = String(point?.qualifPorOpcion?.[option] || "").trim().toUpperCase();
          if (qualifFilter === "exclude-si") return answer !== "SI" && answer !== "SÍ";
          if (qualifFilter === "only-si") return answer === "SI" || answer === "SÍ";
          return true;
        }).map(option => {
          const reason = point?.motivosPorOpcion?.[option];
          const lado = point?.ladosPorOpcion?.[option];
          const qualif = point?.qualifPorOpcion?.[option];
          return [option, lado, reason, qualif ? `QUALIF: ${qualif}` : ""].filter(Boolean).join(" — ");
        }) : []),
        ...(point?.motivo ? [point.motivo] : [])
      ].map(String).filter(Boolean).join(" · ");
      const textLines = doc.splitTextToSize(title, pageW-80);
      const detailLines = details ? doc.splitTextToSize(details, pageW-80) : [];
      const cardH = Math.max(14, 6 + textLines.length*4 + detailLines.length*3.5);
      if (y + cardH > pageH-12) {
        doc.addPage(); y=16;
        doc.setFillColor(5,42,94); doc.rect(0,0,pageW,9,"F");
        doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(8); doc.text(`VEHÍCULO ${data.vehiculo || "—"} · CONTROLES (CONTINUACIÓN)`,12,6);
      }
      doc.setFillColor(isNok?255:240, isNok?242:250, isNok?241:245);
      doc.setDrawColor(isNok?239:213, isNok?184:224, isNok?181:237);
      doc.roundedRect(12,y,pageW-24,cardH,2,2,"FD");
      const stateColor = isNok ? [204,49,49] : (stateLabel === "OK" ? [22,153,90] : [95,109,128]);
      doc.setFillColor(...stateColor); doc.roundedRect(15,y+3,15,7,2,2,"F");
      doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(7); doc.text(stateLabel,22.5,y+7.7,{align:"center"});
      doc.setTextColor(30,47,69); doc.setFontSize(8); doc.setFont("helvetica","bold"); doc.text(textLines,34,y+5.5);
      if (detailLines.length) { doc.setFont("helvetica","normal"); doc.setFontSize(7.5); doc.setTextColor(isNok?142:75,isNok?35:91,isNok?30:110); doc.text(detailLines,34,y+5.5+textLines.length*4); }
      y += cardH + 2;
    });
  });
  const stamp = new Date().toISOString().slice(0,10);
  doc.save(`Controles_Carroceria_personalizado_${selected.length}_coches_${stamp}.pdf`);
  showToast(`PDF personalizado generado: ${selected.length} inspección${selected.length===1?"":"es"}, ${chosenControls.length} controles seleccionados.`);
}

let dashboardRecords = [];

function getRecordModel(record) {
  return record?.data?.modelo || "B10";
}

function getRecordDateKey(record) {
  return getHistoryDateKey(record?.data?.fecha);
}

function getRecordDate(record) {
  const value = record?.data?.fecha;
  if (!value) return null;
  if (value.toDate) return value.toDate();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Las semanas se calculan como semanas ISO. La regla de trabajo es:
// semana impar: A mañana / B tarde; semana par: B mañana / A tarde.
function getISOWeekInfo(date) {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = local.getDay() || 7;
  local.setDate(local.getDate() + 4 - day);
  const yearStart = new Date(local.getFullYear(), 0, 1);
  const week = Math.ceil((((local - yearStart) / 86400000) + 1) / 7);
  return { week, year: local.getFullYear() };
}

function getWorkShift(record) {
  const date = getRecordDate(record);
  if (!date) return { team: "SIN TURNO", period: "", label: "SIN TURNO", week: null };

  const minutes = date.getHours() * 60 + date.getMinutes();
  const { week } = getISOWeekInfo(date);
  let period = "";
  if (minutes >= 1320 || minutes < 360) return { team: "NOCHE", period: "NOCHE", label: "TURNO NOCHE", week };
  if (minutes >= 360 && minutes < 840) period = "MAÑANA";       // 06:00-13:59
  else if (minutes >= 840 && minutes < 1320) period = "TARDE";  // 14:00-21:59
  else return { team: "FUERA DE TURNO", period: "", label: "FUERA DE TURNO", week };

  const oddWeek = week % 2 === 1;
  const team = period === "MAÑANA"
    ? (oddWeek ? "A" : "B")
    : (oddWeek ? "B" : "A");

  return { team, period, label: `TURNO ${team} · ${period}`, week };
}

function getRecordDefectsDetailed(record) {
  const points = record?.data?.puntos || {};
  const defects = [];
  const activeControls = new Map(checklistItems.map(item => [item.id, item]));

  Object.entries(points).forEach(([id, point]) => {
    if (!activeControls.has(id) || !point || point.estado !== "NOK") return;

    const control = activeControls.get(id);
    const title = point.titulo || control.title || id;
    const options = Array.isArray(point.opcionesNok)
      ? point.opcionesNok.map(value => String(value).trim()).filter(Boolean)
      : [];
    const vehicle = String(record?.data?.vehiculo || "").trim();

    if (options.length) {
      options.forEach(option => {
        const reason = id === "paresCriticos"
          ? String(point.motivosPorOpcion?.[option] || "").trim()
          : "";
        const lado = id === "paresCriticos" ? String(point.ladosPorOpcion?.[option] || "").trim() : "";
        const qualif = id === "paresCriticos" ? String(point.qualifPorOpcion?.[option] || "").trim() : "";
        const defectLabel = [option, lado, reason, qualif ? `QUALIF: ${qualif}` : ""].filter(Boolean).join(" — ");
        defects.push({
          id: `${id}::${option}::${reason || "__sin_motivo__"}`,
          controlId: id,
          controlTitle: title,
          label: `${title} — ${defectLabel}`,
          shortLabel: defectLabel,
          vehicle
        });
      });
      return;
    }

    const reason = String(point.motivo || "").trim();
    const label = reason ? `${title} — ${reason}` : title;
    defects.push({
      id: `${id}::${reason || "__sin_motivo__"}`,
      controlId: id,
      controlTitle: title,
      label,
      shortLabel: reason || "NOK",
      vehicle
    });
  });

  return defects;
}

function getFilteredDashboardRecords() {
  const selectedDate = dashboardDateFilter?.value || "";
  return dashboardRecords.filter(record => !selectedDate || getRecordDateKey(record) === selectedDate);
}

function createDefectAggregate(records) {
  const defectMap = new Map();
  const controlMap = new Map();

  records.forEach(record => {
    getRecordDefectsDetailed(record).forEach(defect => {
      if (!defectMap.has(defect.id)) {
        defectMap.set(defect.id, { ...defect, count: 0, vehicles: new Set() });
      }
      const row = defectMap.get(defect.id);
      row.count += 1;
      if (defect.vehicle) row.vehicles.add(defect.vehicle);

      if (!controlMap.has(defect.controlId)) {
        controlMap.set(defect.controlId, {
          id: defect.controlId,
          title: defect.controlTitle,
          count: 0,
          defects: new Map()
        });
      }
      const group = controlMap.get(defect.controlId);
      group.count += 1;
      const subKey = defect.shortLabel || defect.label;
      if (!group.defects.has(subKey)) group.defects.set(subKey, { label: subKey, count: 0, vehicles: new Set() });
      const sub = group.defects.get(subKey);
      sub.count += 1;
      if (defect.vehicle) sub.vehicles.add(defect.vehicle);
    });
  });

  const rows = [...defectMap.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"));
  const groups = [...controlMap.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, "es"));
  const affectedVehicles = new Set();
  rows.forEach(row => row.vehicles.forEach(vehicle => affectedVehicles.add(vehicle)));
  return { rows, groups, affectedVehicles, totalDefects: rows.reduce((sum, row) => sum + row.count, 0) };
}

function getDashboardData() {
  const filtered = getFilteredDashboardRecords();
  const overall = createDefectAggregate(filtered);
  const shifts = {
    A: { cars: [], defects: 0, aggregate: null },
    B: { cars: [], defects: 0, aggregate: null },
    NOCHE: { cars: [], defects: 0, aggregate: null },
    "FUERA DE TURNO": { cars: [], defects: 0, aggregate: null }
  };

  filtered.forEach(record => {
    const shift = getWorkShift(record);
    if (!shifts[shift.team]) shifts[shift.team] = { cars: [], defects: 0, aggregate: null };
    shifts[shift.team].cars.push(record);
  });

  Object.keys(shifts).forEach(team => {
    const records = shifts[team].cars;
    shifts[team].aggregate = createDefectAggregate(records);
    shifts[team].defects = shifts[team].aggregate.totalDefects;
  });

  return { filtered, ...overall, shifts };
}

function populateDashboardDateFilter() {
  if (!dashboardDateFilter) return;
  const currentValue = dashboardDateFilter.value;
  const dates = [...new Set(dashboardRecords.map(getRecordDateKey).filter(Boolean))].sort((a, b) => b.localeCompare(a));
  dashboardDateFilter.innerHTML = '<option value="">GENERAL</option>' +
    dates.map(dateKey => `<option value="${dateKey}">${formatHistoryDay(dateKey)}</option>`).join("");
  if (dates.includes(currentValue)) dashboardDateFilter.value = currentValue;
}

function renderShiftPie(shifts) {
  const pie = document.getElementById("shiftPieChart");
  const legend = document.getElementById("shiftPieLegend");
  if (!pie || !legend) return;
  const a = shifts.A.cars.length;
  const b = shifts.B.cars.length;
  const night = shifts.NOCHE?.cars.length || 0;
  const outside = shifts["FUERA DE TURNO"]?.cars.length || 0;
  const total = a + b + night + outside;
  if (!total) {
    pie.style.background = "#e9eff7";
    legend.innerHTML = '<span class="shift-legend-empty">Sin carrocerías en el periodo.</span>';
    return;
  }
  const aPct = a / total * 100;
  const bPct = b / total * 100;
  const nPct = night / total * 100;
  const gradient = `conic-gradient(#0b65c9 0 ${aPct}%, #4f9be8 ${aPct}% ${aPct + bPct}%, #7b4bc4 ${aPct + bPct}% ${aPct + bPct + nPct}%, #a9b8c9 ${aPct + bPct + nPct}% 100%)`;
  pie.style.background = gradient;
  const item = (label, count, cls) => `<div class="shift-legend-item"><span class="shift-dot ${cls}"></span><span>${label}</span><strong>${count}</strong><small>${(count / total * 100).toLocaleString("es-ES", {maximumFractionDigits: 1})}%</small></div>`;
  legend.innerHTML = item("TURNO A", a, "shift-a") + item("TURNO B", b, "shift-b") + item("TURNO NOCHE", night, "shift-night") + (outside ? item("FUERA DE TURNO", outside, "shift-out") : "");
}

function renderShiftProduction(shifts) {
  const el = document.getElementById("shiftProductionChart");
  if (!el) return;
  const max = Math.max(shifts.A.cars.length, shifts.B.cars.length, shifts.NOCHE?.cars.length || 0, 1);
  el.innerHTML = ["A", "B", "NOCHE"].map(team => {
    const count = shifts[team].cars.length;
    const sample = shifts[team].cars[0];
    const label = sample ? getWorkShift(sample).period : "sin datos";
    return `<div class="shift-bar-row"><div class="shift-bar-label"><strong>TURNO ${team}</strong><span>${label}</span></div><div class="shift-bar-track"><div class="shift-bar-fill shift-${team.toLowerCase()}" style="width:${Math.max(count ? 5 : 0, count / max * 100)}%"></div></div><strong class="shift-bar-value">${count}</strong></div>`;
  }).join("");
}

function renderShiftDefects(shifts) {
  const el = document.getElementById("shiftDefectsChart");
  if (!el) return;
  const max = Math.max(shifts.A.defects, shifts.B.defects, shifts.NOCHE?.defects || 0, 1);
  el.innerHTML = ["A", "B", "NOCHE"].map(team => {
    const count = shifts[team].defects;
    return `<div class="shift-bar-row"><div class="shift-bar-label"><strong>TURNO ${team}</strong><span>${shifts[team].cars.length} coches</span></div><div class="shift-bar-track"><div class="shift-bar-fill shift-${team.toLowerCase()}" style="width:${Math.max(count ? 5 : 0, count / max * 100)}%"></div></div><strong class="shift-bar-value">${count}</strong></div>`;
  }).join("");
}

function renderShiftTopDefects(shifts) {
  const el = document.getElementById("shiftTopDefects");
  if (!el) return;
  el.innerHTML = ["A", "B", "NOCHE"].map(team => {
    const rows = shifts[team].aggregate.rows.slice(0, 5);
    return `<article class="shift-top-card"><div class="shift-top-head"><strong>TOP TURNO ${team}</strong><span>${shifts[team].cars.length} coches</span></div>${rows.length ? rows.map((row, i) => `<div class="shift-top-row"><span>${i + 1}</span><em>${escapeHtml(row.label)}</em><strong>${row.count}</strong></div>`).join("") : '<div class="shift-top-empty">Sin defectos detectados.</div>'}</article>`;
  }).join("");
}

function renderControlGroups(groupsEl, groups, shifts) {
  if (!groupsEl) return;
  if (!groups.length) {
    groupsEl.innerHTML = '<div class="dashboard-empty"><strong>Sin defectos detectados</strong><span>No hay defectos registrados en el periodo seleccionado.</span></div>';
    return;
  }

  const byControl = new Map();
  const addShiftGroups = (team) => {
    const teamGroups = shifts?.[team]?.aggregate?.groups || [];
    teamGroups.forEach(group => {
      if (!byControl.has(group.id)) {
        byControl.set(group.id, { id: group.id, title: group.title, A: 0, B: 0, NOCHE: 0, total: 0 });
      }
      const row = byControl.get(group.id);
      row[team] += group.count;
      row.total += group.count;
    });
  };

  addShiftGroups('A');
  addShiftGroups('B');
  addShiftGroups('NOCHE');

  // Fallback for compatibility with data where a shift aggregate has no groups.
  if (!byControl.size) {
    groups.forEach(group => byControl.set(group.id, { id: group.id, title: group.title, A: 0, B: 0, NOCHE: 0, total: group.count }));
  }

  const rows = [...byControl.values()].sort((a, b) => b.total - a.total || a.title.localeCompare(b.title, 'es'));
  const maxTotal = Math.max(...rows.map(row => row.total), 1);

  groupsEl.innerHTML = rows.map((row, index) => {
    const aPct = row.total ? (row.A / row.total) * 100 : 0;
    const bPct = row.total ? (row.B / row.total) * 100 : 0;
    const nightPct = row.total ? (row.NOCHE / row.total) * 100 : 0;
    const width = row.total ? Math.max(4, (row.total / maxTotal) * 100) : 0;
    const aWidth = aPct;
    const bWidth = bPct;
    return `<div class="control-stack-row">
      <div class="control-stack-label"><span>${index + 1}. ${escapeHtml(row.title)}</span></div>
      <div class="control-stack-track" style="width:${width}%">
        <div class="control-stack-segment stack-a" style="width:${aWidth}%" title="Turno A: ${row.A}"></div>
        <div class="control-stack-segment stack-b" style="width:${bWidth}%" title="Turno B: ${row.B}"></div>
        <div class="control-stack-segment stack-night" style="width:${nightPct}%" title="Turno Noche: ${row.NOCHE}"></div>
      </div>
      <div class="control-stack-count"><strong>${row.total}</strong><small>A ${row.A} · B ${row.B} · Noche ${row.NOCHE}</small></div>
    </div>`;
  }).join('');
}

function renderDashboard() {
  if (!analysisScreen) return;
  const data = getDashboardData();
  const totalCars = data.filtered.length;
  const selectedDate = dashboardDateFilter?.value || "";
  const periodLabel = document.getElementById("analysisPeriodLabel");
  if (periodLabel) periodLabel.textContent = `Periodo: ${selectedDate ? formatHistoryDay(selectedDate) : "GENERAL"}`;
  const generatedAt = document.getElementById("analysisGeneratedAt");
  if (generatedAt) generatedAt.textContent = new Date().toLocaleString("es-ES");

  renderShiftPie(data.shifts);
  renderShiftProduction(data.shifts);
  renderShiftDefects(data.shifts);
  renderShiftTopDefects(data.shifts);
  renderControlGroups(document.getElementById("controlGroups"), data.groups, data.shifts);

  const note = document.getElementById("analysisNoData");
  if (note) note.hidden = totalCars > 0;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function drawPdfHeader(doc, periodLabel) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(5, 42, 94);
  doc.rect(0, 0, pageWidth, 32, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text("STELLANTIS", 14, 13);
  doc.setFontSize(12);
  doc.text(`ANÁLISIS DE DEFECTOS DETECTADOS POR TURNO · ${currentModel}`, 55, 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`Periodo: ${periodLabel}`, pageWidth - 14, 12, { align: "right" });
  doc.text(new Date().toLocaleString("es-ES"), pageWidth - 14, 18, { align: "right" });
}

function drawPdfSectionTitle(doc, title, y) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(8, 61, 130);
  doc.roundedRect(12, y, pageWidth - 24, 9, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(title, 17, y + 6.2);
  return y + 13;
}

function addPdfPageIfNeeded(doc, currentY, needed = 25) {
  const height = doc.internal.pageSize.getHeight();
  if (currentY + needed > height - 16) {
    doc.addPage();
    drawPdfHeader(doc, dashboardDateFilter?.value ? formatHistoryDay(dashboardDateFilter.value) : "GENERAL");
    return 42;
  }
  return currentY;
}

function generateAnalysisPdf() {
  if (!window.jspdf?.jsPDF) {
    showToast("No se pudo cargar el generador PDF. Comprueba la conexión a internet.");
    return;
  }

  const data = getDashboardData();
  const periodLabel = dashboardDateFilter?.value ? formatHistoryDay(dashboardDateFilter.value) : "GENERAL";
  const doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  drawPdfHeader(doc, periodLabel);
  let y = 42;

  y = drawPdfSectionTitle(doc, "PRODUCCIÓN POR TURNO", y);
  const teams = ["A", "B", "NOCHE"];
  const cardW = (pageWidth - 36) / 2;
  teams.forEach((team, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = 12 + column * (cardW + 6);
    const cardY = y + row * 31;
    const sample = data.shifts[team].cars[0];
    const shiftLabel = sample ? getWorkShift(sample).period : "sin datos";
    doc.setFillColor(245, 249, 255);
    doc.setDrawColor(190, 211, 238);
    doc.roundedRect(x, cardY, cardW, 26, 3, 3, "FD");
    doc.setTextColor(10, 58, 120);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(`TURNO ${team === "NOCHE" ? "NOCHE" : team} · ${shiftLabel}`, x + 6, cardY + 8);
    doc.setFontSize(18);
    doc.text(String(data.shifts[team].cars.length), x + 6, cardY + 20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text("carrocerías", x + 28, cardY + 20);
  });
  y += 65;

  y = drawPdfSectionTitle(doc, "DEFECTOS DETECTADOS POR TURNO", y);
  const maxDefects = Math.max(data.shifts.A.defects, data.shifts.B.defects, data.shifts.NOCHE.defects, 1);
  teams.forEach(team => {
    y = addPdfPageIfNeeded(doc, y, 14);
    const count = data.shifts[team].defects;
    doc.setTextColor(15, 55, 105);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(`TURNO ${team}`, 15, y + 4);
    doc.setFillColor(230, 237, 247);
    doc.roundedRect(48, y, 115, 5, 1.5, 1.5, "F");
    doc.setFillColor(team === "A" ? 11 : 79, team === "A" ? 101 : 155, team === "A" ? 201 : 232);
    doc.roundedRect(48, y, Math.max(count ? 3 : 0, (count / maxDefects) * 115), 5, 1.5, 1.5, "F");
    doc.text(String(count), 171, y + 4);
    y += 10;
  });
  y += 2;

  y = drawPdfSectionTitle(doc, "TOP DE DEFECTOS DETECTADOS POR TURNO", y);
  teams.forEach(team => {
    y = addPdfPageIfNeeded(doc, y, 42);
    doc.setTextColor(8, 55, 112);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(`TURNO ${team}`, 15, y + 4);
    y += 8;
    const rows = data.shifts[team].aggregate.rows.slice(0, 5);
    if (!rows.length) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(90, 105, 125);
      doc.text("Sin defectos detectados.", 18, y + 3);
      y += 9;
    } else {
      rows.forEach((row, index) => {
        y = addPdfPageIfNeeded(doc, y, 8);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(40, 65, 100);
        doc.text(`${index + 1}. ${row.label.slice(0, 70)}`, 18, y + 3.5);
        doc.setFont("helvetica", "bold");
        doc.text(String(row.count), 188, y + 3.5, { align: "right" });
        y += 7;
      });
    }
    y += 3;
  });

  y = addPdfPageIfNeeded(doc, y, 50);
  y = drawPdfSectionTitle(doc, "DEFECTOS AGRUPADOS POR CONTROL", y);
  if (!data.groups.length) {
    doc.setTextColor(90, 105, 125);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("No se han detectado defectos NOK en el periodo seleccionado.", 16, y + 5);
    y += 15;
  } else {
    const controlShiftMap = new Map();
    ["A", "B", "NOCHE"].forEach(team => {
      (data.shifts[team].aggregate.groups || []).forEach(group => {
        if (!controlShiftMap.has(group.id)) controlShiftMap.set(group.id, { id: group.id, title: group.title, A: 0, B: 0, NOCHE: 0, total: 0 });
        const row = controlShiftMap.get(group.id);
        row[team] += group.count;
      });
    });
    // El total se deriva de los tres turnos para evitar descuadres en los contadores.
    controlShiftMap.forEach(row => {
      row.total = row.A + row.B + row.NOCHE;
    });
    const controlRows = [...controlShiftMap.values()].sort((a, b) => b.total - a.total || a.title.localeCompare(b.title, "es"));
    const maxTotal = Math.max(...controlRows.map(row => row.total), 1);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(35, 72, 120);
    doc.text("AZUL = TURNO A", 15, y + 4);
    doc.setTextColor(190, 45, 45);
    doc.text("ROJO = TURNO B", 47, y + 4);
    doc.setTextColor(123, 75, 196);
    doc.text("MORADO = NOCHE", 82, y + 4);
    y += 9;

    controlRows.forEach((row, index) => {
      y = addPdfPageIfNeeded(doc, y, 11);
      const barX = 80;
      const barW = 82;
      const aW = row.total ? (row.A / maxTotal) * barW : 0;
      const bW = row.total ? (row.B / maxTotal) * barW : 0;
      const nW = row.total ? (row.NOCHE / maxTotal) * barW : 0;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(35, 67, 105);
      const title = `${index + 1}. ${row.title}`;
      doc.text(title.slice(0, 43), 15, y + 4);

      doc.setFillColor(232, 238, 247);
      doc.roundedRect(barX, y, barW, 5, 1.2, 1.2, "F");
      if (aW > 0) {
        doc.setFillColor(11, 101, 201);
        doc.roundedRect(barX, y, Math.max(1.2, aW), 5, 1.2, 1.2, "F");
      }
      if (bW > 0) {
        doc.setFillColor(210, 55, 55);
        doc.rect(barX + aW, y, Math.max(1.2, bW), 5, "F");
      }
      if (nW > 0) {
        doc.setFillColor(123, 75, 196);
        doc.rect(barX + aW + bW, y, Math.max(1.2, nW), 5, "F");
      }

      doc.setFont("helvetica", "bold");
      doc.setTextColor(35, 67, 105);
      doc.text(String(row.total), 169, y + 4);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.4);
      doc.text(`A ${row.A} · B ${row.B} · Noche ${row.NOCHE}`, 175, y + 4);
      y += 9;
    });
  }

  const suffix = dashboardDateFilter?.value
    ? dashboardDateFilter.value.replaceAll("-", "")
    : "general";
  doc.save(`informe-turnos-defectos-${suffix}.pdf`);
}

async function loadDashboard() {
  if (!analysisScreen) return;
  const loading = document.getElementById("shiftPieLegend");
  if (loading) loading.innerHTML = '<span class="shift-legend-empty">Cargando datos...</span>';
  try {
    const snapshot = await getDocs(query(collection(db, "inspecciones"), orderBy("fecha", "desc")));
    dashboardRecords = snapshot.docs
      .filter(docSnap => !docSnap.id.startsWith("__config_controles"))
      .map(docSnap => ({ id: docSnap.id, data: docSnap.data() }))
      .filter(record => getRecordModel(record) === currentModel);
    populateDashboardDateFilter();
    renderDashboard();
  } catch (error) {
    console.error("Error cargando dashboard:", error);
    dashboardRecords = [];
    const note = document.getElementById("analysisNoData");
    if (note) { note.hidden = false; note.querySelector("strong").textContent = "No se pudieron cargar los datos"; note.querySelector("span").textContent = "Revisa Firebase y las reglas de Firestore."; }
    const pie = document.getElementById("shiftPieChart");
    if (pie) pie.style.background = "#e9eff7";
    const legend = document.getElementById("shiftPieLegend");
    if (legend) legend.innerHTML = '<span class="shift-legend-empty">No se pudieron cargar los datos.</span>';
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 3200);
}

document.getElementById("addControlBtn")?.addEventListener("click", addCustomControl);
document.getElementById("removeControlBtn")?.addEventListener("click", openRemoveControlModal);
document.getElementById("saveNewControlBtn")?.addEventListener("click", saveNewControlFromModal);
document.getElementById("cancelAddControlBtn")?.addEventListener("click", closeAddControlModal);
document.getElementById("confirmRemoveControlBtn")?.addEventListener("click", removeSelectedControl);
document.getElementById("cancelRemoveControlBtn")?.addEventListener("click", closeRemoveControlModal);

renderChecklist();
updateSummary();
updateModelUi();
