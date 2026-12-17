/**
 * Lógica Principal — Evaluador Conceptual Nexus 601 (UAO Ingeniería Biomédica)
 * - Login separado: Evaluadores (Docente/Estudiante) vs. Administrador exclusivo
 * - 4 Pestañas con Render, Boceto a Mano, Simulación Interactiva (Play/Pausa) y Lámina de Uso
 * - Matriz QFD 0 a 5 con explicación semántica por criterio en cada diseño
 * - Reinicio automático a 0 al terminar cada evaluador (registros inmutables e independientes)
 * - Panel Admin con gráficas Chart.js, Motor de Análisis e Hibridación y descarga Excel (.xlsx), CSV y JSON
 */

const STORAGE_KEY = 'nexus601_evaluations_v1';
const WEBHOOK_KEY = 'nexus601_gsheets_webhook_v1';

const AppState = {
  view: 'login', // 'login' | 'evaluate' | 'admin'
  isAdminPreview: false,
  currentEvaluator: null, // { name, role, area }
  activeConceptTab: 'd1',
  activeMediaSubtab: { d1: 'sim', d2: 'sim', d3: 'sim', d4: 'sim' },
  activeRenderIdx: { d1: 0, d2: 0, d3: 0, d4: 0 },
  activeBocetoIdx: { d1: 0, d2: 0, d3: 0, d4: 0 },
  draft: createEmptyDraft(),
  simulators: {},
  adminFilterRole: 'Todos', // 'Todos' | 'Docente' | 'Estudiante'
  charts: { ranking: null, radar: null, roles: null }
};

function createEmptyDraft() {
  const ratings = {};
  const attributes = {};
  const comments = {};
  CONCEPTS.forEach(c => {
    ratings[c.id] = {};
    attributes[c.id] = [];
    comments[c.id] = '';
  });
  return { ratings, attributes, comments };
}

/* ============================================================================
 * PERSISTENCIA LOCAL + OPCIONAL GOOGLE SHEETS
 * ============================================================================ */
function loadRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Normaliza automáticamente registros semilla previos en localStorage (Ana María Docente, Maximiliano Estudiante)
    let migrated = false;
    parsed.forEach(rec => {
      if (!rec || !rec.evaluator) return;
      const nm = (rec.evaluator.name || '').toLowerCase();
      if (rec.id === 'seed_excel_1' || nm.includes('ana maria')) {
        if (rec.evaluator.role !== 'Docente') { rec.evaluator.role = 'Docente'; migrated = true; }
      }
      if (rec.id === 'seed_excel_2' || nm.includes('evaluador 4') || nm === 'maximiliano') {
        if (rec.evaluator.name !== 'Maximiliano Mosquera' || rec.evaluator.role !== 'Estudiante') {
          rec.evaluator.name = 'Maximiliano Mosquera';
          rec.evaluator.role = 'Estudiante';
          migrated = true;
        }
      }
    });
    if (migrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    return parsed;
  } catch (e) {
    console.error('Error leyendo localStorage:', e);
    return [];
  }
}

function saveRecords(records) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  updateHeaderRecordCount();
}

function getWebhookUrl() {
  const saved = (localStorage.getItem(WEBHOOK_KEY) || '').trim();
  if (saved) return saved;
  return (typeof DEFAULT_WEBHOOK_URL !== 'undefined' && DEFAULT_WEBHOOK_URL) ? DEFAULT_WEBHOOK_URL.trim() : '';
}

function setWebhookUrl(url) {
  localStorage.setItem(WEBHOOK_KEY, (url || '').trim());
}

async function syncRecordToWebhook(record) {
  const url = getWebhookUrl();
  if (!url) return { synced: false };
  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(record)
    });
    return { synced: true };
  } catch (err) {
    console.warn('No se pudo sincronizar con Google Sheets:', err);
    return { synced: false, error: err.message };
  }
}

async function syncFromCloud(opts) {
  const silent = !!(opts && opts.silent);
  const url = getWebhookUrl();
  if (!url) {
    if (!silent) showToast('Primero pega tu URL /exec de Google Apps Script en la sección de Sincronización Remota.', 'info');
    return { synced: false, added: 0 };
  }
  try {
    if (!silent) showToast('Sincronizando respuestas desde Google Sheets...', 'info');
    const resp = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const payload = await resp.json();
    const remoteRecords = Array.isArray(payload.records) ? payload.records : [];
    const current = loadRecords();
    const ids = new Set(current.map(r => r.id));
    let added = 0;
    remoteRecords.forEach(item => {
      if (item && item.id && item.evaluator && item.ratings && !ids.has(item.id)) {
        current.push(item);
        ids.add(item.id);
        added++;
      }
    });
    if (added > 0) {
      saveRecords(current);
      if (AppState.view === 'admin') renderAdminDashboard();
    }
    if (!silent) {
      showToast(
        added > 0
          ? `Se descargaron ${added} nuevas evaluaciones desde Google Sheets.`
          : `Todo al día (${remoteRecords.length} registros en Google Sheets).`,
        'success'
      );
    } else if (added > 0) {
      showToast(`☁️ ${added} nuevas evaluaciones sincronizadas desde Google Sheets.`, 'success');
    }
    return { synced: true, added, totalRemote: remoteRecords.length };
  } catch (err) {
    console.warn('Error leyendo Google Sheets:', err);
    if (!silent) showToast('No se pudo leer Google Sheets. Verifica que la Web App tenga acceso "Cualquier persona".', 'error');
    return { synced: false, added: 0, error: err.message };
  }
}

/* ============================================================================
 * CÁLCULOS QFD
 * ============================================================================ */
function calcConceptScore(conceptRatings) {
  let rawSum = 0;
  let weighted = 0;
  let answered = 0;
  QFD_CRITERIA.forEach(cr => {
    const val = conceptRatings ? conceptRatings[cr.id] : undefined;
    if (typeof val === 'number' && !Number.isNaN(val)) {
      rawSum += val;
      weighted += val * cr.weight;
      answered++;
    }
  });
  return { rawSum, weighted: Number(weighted.toFixed(3)), answered };
}

function countTotalAnswered(draft) {
  let total = 0;
  CONCEPTS.forEach(c => {
    total += calcConceptScore(draft.ratings[c.id]).answered;
  });
  return total;
}

/* ============================================================================
 * INICIALIZACIÓN Y NAVEGACIÓN DE VISTAS
 * ============================================================================ */
document.addEventListener('DOMContentLoaded', () => {
  initLoginEvents();
  initLightbox();
  updateHeaderRecordCount();
  showView('login');
});

function updateHeaderRecordCount() {
  const count = loadRecords().length;
  const pill = document.getElementById('header-status-text');
  if (pill) {
    pill.textContent = count === 1 ? '1 registro guardado' : `${count} registros guardados`;
  }
}

function showView(viewName) {
  // Pause all running simulators when switching away
  Object.values(AppState.simulators).forEach(sim => sim && sim.pause());

  AppState.view = viewName;
  ['view-login', 'view-evaluate', 'view-admin'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
  const active = document.getElementById(`view-${viewName}`);
  if (active) active.classList.remove('hidden');

  const userBadge = document.getElementById('header-user-badge');
  const adminQuickBtn = document.getElementById('btn-header-admin');

  if (viewName === 'login') {
    userBadge.classList.add('hidden');
    adminQuickBtn.classList.remove('hidden');
  } else if (viewName === 'evaluate') {
    userBadge.classList.remove('hidden');
    adminQuickBtn.classList.add('hidden');
    document.getElementById('header-user-name').textContent = AppState.isAdminPreview ? 'Admin (Vista Previa)' : AppState.currentEvaluator.name;
    document.getElementById('header-user-role').textContent = AppState.isAdminPreview ? 'Modo Inspección Evaluador' : AppState.currentEvaluator.role;
    document.getElementById('header-user-avatar').textContent = AppState.isAdminPreview ? 'A' : AppState.currentEvaluator.name.charAt(0).toUpperCase();
    const prevBanner = document.getElementById('admin-preview-banner');
    if (prevBanner) prevBanner.classList.toggle('hidden', !AppState.isAdminPreview);
  } else if (viewName === 'admin') {
    userBadge.classList.remove('hidden');
    adminQuickBtn.classList.add('hidden');
    document.getElementById('header-user-name').textContent = 'Administrador Tesis';
    document.getElementById('header-user-role').textContent = 'Panel Exclusivo Nexus 601';
    document.getElementById('header-user-avatar').textContent = 'A';
    syncFromCloud({ silent: true });
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ============================================================================
 * LOGIN (EVALUADOR vs. ADMINISTRADOR)
 * ============================================================================ */
function initLoginEvents() {
  // Switch between Evaluator card and Admin card on login
  const tabEval = document.getElementById('login-tab-evaluator');
  const tabAdmin = document.getElementById('login-tab-admin');
  const panelEval = document.getElementById('login-panel-evaluator');
  const panelAdmin = document.getElementById('login-panel-admin');

  function setLoginTab(mode) {
    if (mode === 'evaluator') {
      tabEval.className = 'flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold bg-white text-sky-700 shadow-sm border border-slate-200 transition cursor-pointer';
      tabAdmin.className = 'flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-700 transition cursor-pointer';
      panelEval.classList.remove('hidden');
      panelAdmin.classList.add('hidden');
    } else {
      tabAdmin.className = 'flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold bg-slate-900 text-white shadow-sm border border-slate-800 transition cursor-pointer';
      tabEval.className = 'flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-700 transition cursor-pointer';
      panelAdmin.classList.remove('hidden');
      panelEval.classList.add('hidden');
    }
  }

  tabEval.addEventListener('click', () => setLoginTab('evaluator'));
  tabAdmin.addEventListener('click', () => setLoginTab('admin'));

  document.getElementById('btn-header-admin').addEventListener('click', () => {
    showView('login');
    setLoginTab('admin');
    document.getElementById('admin-user').focus();
  });

  // Evaluator Login Form -> Always resets draft to 0!
  document.getElementById('form-evaluator-login').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('eval-name').value.trim();
    const roleInput = document.querySelector('input[name="eval-role"]:checked');
    const area = document.getElementById('eval-area').value.trim();

    if (!name || name.length < 3) {
      showToast('Por favor ingresa tu nombre completo para iniciar.', 'error');
      return;
    }
    if (!roleInput) {
      showToast('Selecciona si eres Profesor/Docente o Estudiante.', 'error');
      return;
    }

    // Fresh clean session in 0
    AppState.isAdminPreview = false;
    AppState.currentEvaluator = {
      name,
      role: roleInput.value,
      area: area || (roleInput.value === 'Docente' ? 'Docente Ingeniería Biomédica' : 'Estudiante Ingeniería Biomédica')
    };
    AppState.draft = createEmptyDraft();
    AppState.activeConceptTab = 'd1';
    AppState.activeMediaSubtab = { d1: 'sim', d2: 'sim', d3: 'sim', d4: 'sim' };
    AppState.activeRenderIdx = { d1: 0, d2: 0, d3: 0, d4: 0 };
    AppState.activeBocetoIdx = { d1: 0, d2: 0, d3: 0, d4: 0 };

    buildEvaluationWorkspace();
    showView('evaluate');
    showToast(`Bienvenido(a), ${name}. Tu formulario inició en cero.`, 'success');
  });

  // Admin Login Form
  document.getElementById('form-admin-login').addEventListener('submit', (e) => {
    e.preventDefault();
    const u = document.getElementById('admin-user').value.trim().toLowerCase();
    const p = document.getElementById('admin-pass').value.trim();
    if (u === ADMIN_CREDENTIALS.user && p === ADMIN_CREDENTIALS.pass) {
      document.getElementById('admin-pass').value = '';
      renderAdminDashboard();
      showView('admin');
      showToast('Acceso concedido al Panel Exclusivo de Investigadores.', 'success');
    } else {
      showToast('Credenciales de administrador incorrectas.', 'error');
    }
  });

  // Header Logout
  document.getElementById('btn-header-logout').addEventListener('click', () => {
    if (AppState.view === 'evaluate' && AppState.isAdminPreview) {
      returnToAdminFromPreview();
      return;
    }
    if (AppState.view === 'evaluate') {
      const answered = countTotalAnswered(AppState.draft);
      if (answered > 0 && !confirm('¿Salir sin guardar? Se perderán las calificaciones actuales de esta sesión.')) {
        return;
      }
      resetSessionToLogin();
    } else {
      showView('login');
    }
  });
}

function openAdminPreview() {
  AppState.isAdminPreview = true;
  AppState.currentEvaluator = {
    name: 'Administrador (Vista Previa)',
    role: 'Docente',
    area: 'Inspección del instrumento'
  };
  AppState.draft = createEmptyDraft();
  AppState.activeConceptTab = 'd1';
  AppState.activeMediaSubtab = { d1: 'sim', d2: 'sim', d3: 'sim', d4: 'sim' };
  AppState.activeRenderIdx = { d1: 0, d2: 0, d3: 0, d4: 0 };
  AppState.activeBocetoIdx = { d1: 0, d2: 0, d3: 0, d4: 0 };
  buildEvaluationWorkspace();
  showView('evaluate');
  showToast('Modo Vista Previa activo. Regresa al Panel Admin en cualquier momento.', 'info');
}

function returnToAdminFromPreview() {
  AppState.isAdminPreview = false;
  AppState.currentEvaluator = null;
  AppState.draft = createEmptyDraft();
  renderAdminDashboard();
  showView('admin');
}

function resetSessionToLogin() {
  AppState.currentEvaluator = null;
  AppState.draft = createEmptyDraft();
  document.getElementById('eval-name').value = '';
  document.getElementById('eval-area').value = '';
  document.querySelectorAll('input[name="eval-role"]').forEach(r => r.checked = false);
  showView('login');
}

/* ============================================================================
 * WORKSPACE DE EVALUACIÓN (4 PESTAÑAS)
 * ============================================================================ */
function buildEvaluationWorkspace() {
  renderConceptTabsHeader();
  renderActiveConceptPanel();
  updateGlobalProgressUI();
}

function renderConceptTabsHeader() {
  const nav = document.getElementById('concept-tabs-nav');
  nav.innerHTML = CONCEPTS.map(c => {
    const stats = calcConceptScore(AppState.draft.ratings[c.id]);
    const isActive = AppState.activeConceptTab === c.id;
    const isDone = stats.answered === QFD_CRITERIA.length;

    return `
      <button type="button" onclick="switchConceptTab('${c.id}')"
        class="flex-1 min-w-[155px] text-left p-3 rounded-xl border transition-all cursor-pointer ${
          isActive
            ? 'bg-white border-sky-500 ring-2 ring-sky-500/20 shadow-sm'
            : 'bg-slate-50/90 border-slate-200 hover:bg-white hover:border-slate-300'
        }">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-extrabold ${isActive ? 'text-sky-700' : 'text-slate-700'}">${c.shortName}</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${
            isDone
              ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
              : stats.answered > 0
                ? 'bg-amber-100 text-amber-700 border border-amber-200'
                : 'bg-slate-200/80 text-slate-600'
          }">${isDone ? '✓ 10/10' : `${stats.answered}/10`}</span>
        </div>
        <div class="text-[11px] text-slate-500 truncate mt-0.5">${c.tagline}</div>
        <div class="mt-2 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
          <div class="h-full transition-all duration-300 ${isDone ? 'bg-emerald-500' : 'bg-sky-500'}" style="width:${(stats.answered / QFD_CRITERIA.length) * 100}%"></div>
        </div>
      </button>
    `;
  }).join('');
}

function switchConceptTab(conceptId) {
  Object.values(AppState.simulators).forEach(sim => sim && sim.pause());
  AppState.activeConceptTab = conceptId;
  renderConceptTabsHeader();
  renderActiveConceptPanel();
  window.scrollTo({ top: 110, behavior: 'smooth' });
}

function setMediaSubtab(conceptId, subtab) {
  if (subtab !== 'sim' && AppState.simulators[conceptId]) {
    AppState.simulators[conceptId].pause();
  }
  AppState.activeMediaSubtab[conceptId] = subtab;
  renderMediaStage(conceptId);
}

function setRenderIndex(conceptId, idx) {
  AppState.activeRenderIdx[conceptId] = idx;
  renderMediaStage(conceptId);
}

function setBocetoIndex(conceptId, idx) {
  AppState.activeBocetoIdx[conceptId] = idx;
  renderMediaStage(conceptId);
}

function renderActiveConceptPanel() {
  const c = CONCEPTS.find(x => x.id === AppState.activeConceptTab);
  const host = document.getElementById('concept-panel-host');
  const stats = calcConceptScore(AppState.draft.ratings[c.id]);
  const prevConcept = CONCEPTS[c.index - 2] || null;
  const nextConcept = CONCEPTS[c.index] || null;
  const totalAns = countTotalAnswered(AppState.draft);

  host.innerHTML = `
    <div class="space-y-6">
      <!-- Encabezado del Concepto -->
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">Pestaña ${c.index} de 4 · ${c.shortName}</span>
              <span class="text-xs font-semibold text-slate-400">${c.tagline}</span>
            </div>
            <h2 class="text-xl font-extrabold text-slate-900 tracking-tight">${c.title}</h2>
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-4xl">${c.summary}</p>
          </div>
          <div class="flex sm:flex-row flex-wrap gap-2 shrink-0">
            <div class="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-center min-w-[115px]">
              <div class="text-[10px] font-semibold text-slate-500 uppercase">Calificados</div>
              <div id="tab-answered-kpi" class="text-lg font-extrabold text-slate-900">${stats.answered}<span class="text-xs font-semibold text-slate-400">/10</span></div>
            </div>
            <div class="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 text-center min-w-[130px]">
              <div class="text-[10px] font-semibold text-sky-700 uppercase">Puntaje QFD</div>
              <div id="tab-weighted-kpi" class="text-lg font-extrabold text-sky-700 font-mono">${stats.weighted.toFixed(3)}<span class="text-xs font-semibold text-sky-500">/5</span></div>
            </div>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-slate-100">
          ${c.specs.map(sp => `<span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-medium border border-slate-200/80">${sp}</span>`).join('')}
        </div>
      </div>

      <!-- Bloque Multimedia Completo (Simulación + Render + Boceto a Mano + Uso e Interacción) -->
      <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Material Visual e Interactivo del ${c.shortName}</h3>
            <p class="text-xs text-slate-500">Explora la simulación de uso, el render 3D, el boceto a mano y la lámina de uso e interacción antes de calificar.</p>
          </div>
          <!-- Selector rápido de las 4 piezas visuales -->
          <div class="flex flex-wrap gap-1.5" id="media-subtabs-${c.id}"></div>
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <!-- Visor Principal (8 cols) -->
          <div class="xl:col-span-8" id="media-main-stage-${c.id}"></div>

          <!-- Miniaturas laterales rápidas de las 4 piezas (4 cols) -->
          <div class="xl:col-span-4 grid grid-cols-2 xl:grid-cols-1 gap-2.5" id="media-side-cards-${c.id}"></div>
        </div>
      </div>

      <!-- Matriz de Calificación QFD (0 a 5) con Lenguaje Semántico por Criterio -->
      <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div class="px-5 py-4 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 class="text-sm sm:text-base font-bold flex items-center gap-2">
              <span>Matriz de Calificación QFD — ${c.shortName}</span>
              <span class="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 text-[11px] font-mono">Escala 0 a 5</span>
            </h3>
            <p class="text-xs text-slate-300 mt-0.5">Lee cómo cumple este concepto cada criterio técnico (lenguaje semántico) y asigna tu nota de 0 a 5.</p>
          </div>
          <div class="flex flex-wrap items-center gap-1 text-[10px] font-mono">
            ${RATING_SCALE.map(s => `<span class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200"><b>${s.value}</b> ${s.label}</span>`).join('')}
          </div>
        </div>

        <div class="divide-y divide-slate-200" id="qfd-rows-container">
          ${QFD_CRITERIA.map(cr => renderCriterionRowHTML(c, cr)).join('')}
        </div>

        <!-- Pie de totales de la pestaña -->
        <div class="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div class="text-xs text-slate-600">
            Subtotal ${c.shortName}: <b id="tab-rawsum-foot" class="text-slate-900 font-mono">${stats.rawSum} / 50</b> puntos brutos
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold text-slate-600">Puntaje Ponderado QFD:</span>
            <span id="tab-weighted-foot" class="px-3 py-1 rounded-lg bg-sky-600 text-white font-mono font-bold text-sm shadow-xs">${stats.weighted.toFixed(3)} / 5.000</span>
          </div>
        </div>
      </div>

      <!-- Bloque de Aspectos Destacados para Hibridación -->
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase tracking-wide">Aporte al Boceto Final (Hibridación)</span>
          <h3 class="text-sm sm:text-base font-bold text-slate-900 mt-1">¿Qué aspectos importantes del ${c.shortName} te gustaría conservar en el equipo final?</h3>
          <p class="text-xs text-slate-500">Aunque este concepto no sea tu ganador general, marca los elementos valiosos que convendría integrar al concepto final.</p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          ${c.rescuableAttributes.map(attr => {
            const checked = AppState.draft.attributes[c.id].includes(attr.id);
            return `
              <button type="button" onclick="toggleAttribute('${c.id}', '${attr.id}')"
                id="attr-btn-${attr.id}"
                class="text-left p-3 rounded-xl border text-xs font-medium transition flex items-start gap-2.5 cursor-pointer ${
                  checked
                    ? 'bg-indigo-50 border-indigo-400 text-indigo-900 ring-1 ring-indigo-300 shadow-xs'
                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300'
                }">
                <span class="mt-0.5 h-4 w-4 shrink-0 rounded flex items-center justify-center border text-[10px] font-bold ${
                  checked ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-300 text-transparent'
                }">✓</span>
                <span>${attr.label}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div>
          <label for="comment-${c.id}" class="block text-xs font-semibold text-slate-700 mb-1">Observación o sugerencia de mejora para el ${c.shortName} (opcional):</label>
          <textarea id="comment-${c.id}" rows="2" oninput="updateComment('${c.id}', this.value)"
            placeholder="Ej: Me gustó el panel sinóptico LED para clase, pero preferiría bornes banana en lugar de cables jumper..."
            class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 bg-slate-50/50">${escapeHtml(AppState.draft.comments[c.id] || '')}</textarea>
        </div>
      </div>

      <!-- Barra de Navegación entre Pestañas y Envío Final -->
      <div class="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 pb-6">
        <div>
          ${prevConcept ? `
            <button type="button" onclick="switchConceptTab('${prevConcept.id}')"
              class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs sm:text-sm border border-slate-300 shadow-xs transition cursor-pointer">
              ← Anterior (${prevConcept.shortName})
            </button>
          ` : `<div></div>`}
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2.5">
          ${nextConcept ? `
            <button type="button" onclick="switchConceptTab('${nextConcept.id}')"
              class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer">
              Siguiente (${nextConcept.shortName}) →
            </button>
          ` : ''}
          <button type="button" id="btn-submit-eval" onclick="submitEvaluation()"
            class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer ${
              totalAns === 40
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-500/30'
                : 'bg-slate-800 hover:bg-slate-900 text-white'
            }">
            <span id="btn-submit-eval-text">✓ Finalizar y Guardar Evaluación (${totalAns}/40)</span>
          </button>
        </div>
      </div>
    </div>
  `;

  renderMediaStage(c.id);
}

function renderMediaStage(conceptId) {
  const c = CONCEPTS.find(x => x.id === conceptId);
  const activeSub = AppState.activeMediaSubtab[conceptId] || 'sim';
  const subtabsEl = document.getElementById(`media-subtabs-${conceptId}`);
  const mainEl = document.getElementById(`media-main-stage-${conceptId}`);
  const sideEl = document.getElementById(`media-side-cards-${conceptId}`);

  const items = [
    {
      key: 'sim',
      label: c.hasRealVideo ? '🎬 Video de Uso' : '▶ Simulación de Uso',
      badge: c.hasRealVideo ? 'Video MP4' : 'Interactivo',
      thumb: c.renders[0].src,
      desc: c.hasRealVideo ? 'Video demostrativo real de uso del equipo' : 'Video simulado paso a paso (Play / Pausa)'
    },
    { key: 'render', label: '🧊 Render 3D', badge: c.renders.length > 1 ? `${c.renders.length} vistas` : 'Vista 3D', thumb: c.renders[0].src, desc: 'Modelo fotorrealista del equipo' },
    { key: 'boceto', label: '✏️ Boceto a Mano', badge: c.bocetos.length > 1 ? `${c.bocetos.length} hojas` : 'A mano', thumb: c.bocetos[0].src, desc: 'Boceto original a lápiz con componentes' },
    { key: 'uso', label: '📋 Uso e Interacción', badge: 'Lámina', thumb: c.usoImg.src, desc: 'Secuencia de uso, vistas y ergonomía' }
  ];

  subtabsEl.innerHTML = items.map(it => `
    <button type="button" onclick="setMediaSubtab('${conceptId}', '${it.key}')"
      class="px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
        activeSub === it.key
          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
      }">${it.label}</button>
  `).join('');

  sideEl.innerHTML = items.map(it => `
    <button type="button" onclick="setMediaSubtab('${conceptId}', '${it.key}')"
      class="flex items-center gap-3 p-2.5 rounded-xl border text-left transition cursor-pointer ${
        activeSub === it.key
          ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-300 shadow-xs'
          : 'bg-slate-50/70 border-slate-200 hover:bg-white hover:border-slate-300'
      }">
      <div class="w-16 h-12 rounded-lg overflow-hidden bg-white border border-slate-200 shrink-0 relative">
        <img src="${it.thumb}" alt="${it.label}" class="w-full h-full object-cover" />
        ${it.key === 'sim' ? '<div class="absolute inset-0 bg-slate-900/35 flex items-center justify-center text-white text-xs">▶</div>' : ''}
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-center justify-between gap-1">
          <span class="text-xs font-bold text-slate-900 truncate">${it.label}</span>
          <span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-white border border-slate-200 text-slate-600 shrink-0">${it.badge}</span>
        </div>
        <p class="text-[11px] text-slate-500 truncate mt-0.5">${it.desc}</p>
      </div>
    </button>
  `).join('');

  if (activeSub === 'sim') {
    mainEl.innerHTML = `<div id="sim-mount-${conceptId}"></div>`;
    const sim = new ConceptSimulator(c);
    AppState.simulators[conceptId] = sim;
    sim.mount(document.getElementById(`sim-mount-${conceptId}`));
  } else if (activeSub === 'render') {
    const rIdx = AppState.activeRenderIdx[conceptId] || 0;
    const activeRender = c.renders[rIdx] || c.renders[0];
    mainEl.innerHTML = `
      <div class="rounded-2xl overflow-hidden border border-slate-200 bg-white">
        <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-bold text-slate-800">${activeRender.label}</span>
          <div class="flex items-center gap-1.5">
            ${c.renders.length > 1 ? c.renders.map((r, i) => `
              <button type="button" onclick="setRenderIndex('${conceptId}', ${i})"
                class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                  i === rIdx ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }">Vista ${i + 1}</button>
            `).join('') : ''}
            <button type="button" onclick="openLightbox('${activeRender.src}', '${escapeAttr(activeRender.label)}')"
              class="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-white cursor-pointer transition">🔍 Ampliar</button>
          </div>
        </div>
        <div class="aspect-[16/10] bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center p-4 cursor-zoom-in"
             onclick="openLightbox('${activeRender.src}', '${escapeAttr(activeRender.label)}')">
          <img src="${activeRender.src}" alt="${activeRender.label}" class="max-h-full max-w-full object-contain drop-shadow-md" />
        </div>
      </div>
    `;
  } else if (activeSub === 'boceto') {
    const bIdx = AppState.activeBocetoIdx[conceptId] || 0;
    const activeBoceto = c.bocetos[bIdx] || c.bocetos[0];
    mainEl.innerHTML = `
      <div class="rounded-2xl overflow-hidden border border-slate-200 bg-white">
        <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-bold text-slate-800">${activeBoceto.label}</span>
          <div class="flex items-center gap-1.5">
            ${c.bocetos.length > 1 ? c.bocetos.map((b, i) => `
              <button type="button" onclick="setBocetoIndex('${conceptId}', ${i})"
                class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                  i === bIdx ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }">Hoja ${i + 1}</button>
            `).join('') : ''}
            <button type="button" onclick="openLightbox('${activeBoceto.src}', '${escapeAttr(activeBoceto.label)}')"
              class="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-white cursor-pointer transition">🔍 Ampliar Boceto</button>
          </div>
        </div>
        <div class="aspect-[16/10] bg-white flex items-center justify-center p-2 cursor-zoom-in"
             onclick="openLightbox('${activeBoceto.src}', '${escapeAttr(activeBoceto.label)}')">
          <img src="${activeBoceto.src}" alt="${activeBoceto.label}" class="max-h-full max-w-full object-contain rounded-lg" />
        </div>
      </div>
    `;
  } else if (activeSub === 'uso') {
    mainEl.innerHTML = `
      <div class="rounded-2xl overflow-hidden border border-slate-200 bg-white">
        <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold text-slate-800">${c.usoImg.label}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">Reemplazable en assets/uso_diseno${c.index}.png</span>
          </div>
          <button type="button" onclick="openLightbox('${c.usoImg.src}', '${escapeAttr(c.usoImg.label)}')"
            class="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-white cursor-pointer transition">🔍 Ver Pantalla Completa</button>
        </div>
        <div class="aspect-[16/10] bg-white flex items-center justify-center p-2 cursor-zoom-in"
             onclick="openLightbox('${c.usoImg.src}', '${escapeAttr(c.usoImg.label)}')">
          <img src="${c.usoImg.src}" alt="${c.usoImg.label}" class="max-h-full max-w-full object-contain" />
        </div>
      </div>
    `;
  }
}

function renderCriterionRowHTML(concept, cr) {
  const currentVal = AppState.draft.ratings[concept.id][cr.id];
  const hasVal = typeof currentVal === 'number';
  const weighted = hasVal ? (currentVal * cr.weight).toFixed(3) : '—';
  const semanticText = concept.semanticCriteria[cr.id];

  return `
    <div id="row-${concept.id}-${cr.id}" class="p-4 sm:px-5 hover:bg-slate-50/70 transition ${hasVal ? 'bg-white' : 'bg-white'}">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <!-- Info del criterio + Explicación semántica específica de este diseño -->
        <div class="flex-1 space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <span class="inline-flex items-center justify-center h-6 w-6 rounded-lg bg-slate-900 text-white text-xs font-bold font-mono">${cr.num}</span>
            <h4 class="text-sm font-bold text-slate-900">${cr.name}</h4>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-sky-50 text-sky-700 border border-sky-200">Peso QFD: ${cr.weightPct}</span>
          </div>
          <p class="text-[11px] text-slate-500 leading-snug"><b class="text-slate-600">Qué evalúa:</b> ${cr.guide}</p>
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/90 text-xs text-slate-700 leading-relaxed">
            <span class="font-bold text-sky-800">Cómo lo cumple el ${concept.shortName}:</span> ${semanticText}
          </div>
        </div>

        <!-- Selector 0 a 5 + Puntaje ponderado -->
        <div class="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-2 shrink-0 lg:min-w-[270px]">
          <div class="flex items-center gap-1.5">
            ${RATING_SCALE.map(s => {
              const selected = hasVal && currentVal === s.value;
              const activeCls = {
                0: 'bg-rose-600 text-white border-rose-600 shadow-sm ring-2 ring-rose-500/30',
                1: 'bg-orange-500 text-white border-orange-500 shadow-sm ring-2 ring-orange-500/30',
                2: 'bg-amber-500 text-white border-amber-500 shadow-sm ring-2 ring-amber-500/30',
                3: 'bg-yellow-500 text-slate-950 border-yellow-500 shadow-sm ring-2 ring-yellow-500/30',
                4: 'bg-sky-600 text-white border-sky-600 shadow-sm ring-2 ring-sky-500/30',
                5: 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-500/30'
              }[s.value];
              return `
                <button type="button" onclick="setRating('${concept.id}', '${cr.id}', ${s.value})"
                  title="${s.value} — ${s.label}: ${s.desc}"
                  class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border font-mono font-extrabold text-sm transition transform active:scale-95 cursor-pointer ${
                    selected
                      ? activeCls
                      : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400 hover:bg-sky-50'
                  }">${s.value}</button>
              `;
            }).join('')}
          </div>
          <div class="flex items-center gap-2 text-[11px]">
            <span class="text-slate-500">${hasVal ? RATING_SCALE[currentVal].label : 'Sin calificar'}</span>
            <span class="px-2 py-0.5 rounded-md font-mono font-bold ${hasVal ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-400'}">
              Pond: ${weighted}
            </span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function setRating(conceptId, criterionId, value) {
  AppState.draft.ratings[conceptId][criterionId] = value;

  // Re-render only the updated criterion row cleanly
  const c = CONCEPTS.find(x => x.id === conceptId);
  const cr = QFD_CRITERIA.find(x => x.id === criterionId);
  const rowEl = document.getElementById(`row-${conceptId}-${criterionId}`);
  if (rowEl) {
    const temp = document.createElement('div');
    temp.innerHTML = renderCriterionRowHTML(c, cr);
    rowEl.replaceWith(temp.firstElementChild);
  }

  // Update tab KPIs & header tabs
  const stats = calcConceptScore(AppState.draft.ratings[conceptId]);
  const ansKpi = document.getElementById('tab-answered-kpi');
  const wKpi = document.getElementById('tab-weighted-kpi');
  const rawFoot = document.getElementById('tab-rawsum-foot');
  const wFoot = document.getElementById('tab-weighted-foot');
  if (ansKpi) ansKpi.innerHTML = `${stats.answered}<span class="text-xs font-semibold text-slate-400">/10</span>`;
  if (wKpi) wKpi.innerHTML = `${stats.weighted.toFixed(3)}<span class="text-xs font-semibold text-sky-500">/5</span>`;
  if (rawFoot) rawFoot.textContent = `${stats.rawSum} / 50`;
  if (wFoot) wFoot.textContent = `${stats.weighted.toFixed(3)} / 5.000`;

  renderConceptTabsHeader();
  updateGlobalProgressUI();
}

function toggleAttribute(conceptId, attrId) {
  const list = AppState.draft.attributes[conceptId];
  const idx = list.indexOf(attrId);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(attrId);

  const btn = document.getElementById(`attr-btn-${attrId}`);
  if (btn) {
    const checked = list.includes(attrId);
    btn.className = `text-left p-3 rounded-xl border text-xs font-medium transition flex items-start gap-2.5 cursor-pointer ${
      checked
        ? 'bg-indigo-50 border-indigo-400 text-indigo-900 ring-1 ring-indigo-300 shadow-xs'
        : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300'
    }`;
    const box = btn.querySelector('span');
    box.className = `mt-0.5 h-4 w-4 shrink-0 rounded flex items-center justify-center border text-[10px] font-bold ${
      checked ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-300 text-transparent'
    }`;
  }
}

function updateComment(conceptId, value) {
  AppState.draft.comments[conceptId] = value;
}

function updateGlobalProgressUI() {
  const total = countTotalAnswered(AppState.draft);
  const pct = Math.round((total / 40) * 100);
  const bar = document.getElementById('eval-global-bar');
  const txt = document.getElementById('eval-global-text');
  const submitBtn = document.getElementById('btn-submit-eval');
  const submitTxt = document.getElementById('btn-submit-eval-text');
  if (bar) bar.style.width = `${pct}%`;
  if (txt) txt.textContent = `${total} / 40 criterios calificados (${pct}%)`;
  if (submitTxt) submitTxt.textContent = `✓ Finalizar y Guardar Evaluación (${total}/40)`;
  if (submitBtn) {
    submitBtn.className = `inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer ${
      total === 40
        ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-500/30'
        : 'bg-slate-800 hover:bg-slate-900 text-white'
    }`;
  }
}

/* ============================================================================
 * ENVÍO FINAL + REINICIO AUTOMÁTICO A 0 PARA SIGUIENTE USUARIO
 * ============================================================================ */
async function submitEvaluation() {
  if (AppState.isAdminPreview) {
    showToast('Estás en Modo Vista Previa (Admin): no se guardan datos de prueba para no ensuciar los resultados reales.', 'info');
    return;
  }
  // Check completeness across all 4 concepts
  for (const c of CONCEPTS) {
    for (const cr of QFD_CRITERIA) {
      if (typeof AppState.draft.ratings[c.id][cr.id] !== 'number') {
        showToast(`Falta calificar el criterio #${cr.num} en ${c.shortName}. Te llevamos allí.`, 'error');
        switchConceptTab(c.id);
        setTimeout(() => {
          const row = document.getElementById(`row-${c.id}-${cr.id}`);
          if (row) {
            row.scrollIntoView({ behavior: 'smooth', block: 'center' });
            row.classList.add('ring-2', 'ring-rose-500', 'bg-rose-50/40');
            setTimeout(() => row.classList.remove('ring-2', 'ring-rose-500', 'bg-rose-50/40'), 2600);
          }
        }, 180);
        return;
      }
    }
  }

  const record = {
    id: `eval_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    source: 'Aplicación Evaluador Nexus 601',
    evaluator: { ...AppState.currentEvaluator },
    ratings: JSON.parse(JSON.stringify(AppState.draft.ratings)),
    attributes: JSON.parse(JSON.stringify(AppState.draft.attributes)),
    comments: JSON.parse(JSON.stringify(AppState.draft.comments))
  };

  const records = loadRecords();
  records.push(record);
  saveRecords(records);

  // Optional async push to Google Sheets if configured
  syncRecordToWebhook(record);

  // Show summary scores for this evaluator in confirmation modal
  const scoresSummary = CONCEPTS.map(c => {
    const s = calcConceptScore(record.ratings[c.id]);
    return { name: c.shortName, weighted: s.weighted };
  }).sort((a, b) => b.weighted - a.weighted);

  document.getElementById('thanks-user-name').textContent = record.evaluator.name;
  document.getElementById('thanks-top-choice').textContent = `${scoresSummary[0].name} (${scoresSummary[0].weighted.toFixed(3)} / 5.000)`;
  document.getElementById('thanks-scores-list').innerHTML = scoresSummary.map((s, i) => `
    <div class="flex items-center justify-between px-3 py-1.5 rounded-lg ${i === 0 ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold' : 'bg-slate-50 text-slate-700'} text-xs">
      <span>${i + 1}. ${s.name}</span>
      <span class="font-mono">${s.weighted.toFixed(3)} / 5.000</span>
    </div>
  `).join('');

  document.getElementById('modal-thanks').classList.remove('hidden');
}

function closeThanksAndReset() {
  document.getElementById('modal-thanks').classList.add('hidden');
  resetSessionToLogin();
  showToast('Formulario reiniciado en cero. Listo para el siguiente evaluador.', 'info');
}

/* ============================================================================
 * PANEL EXCLUSIVO ADMINISTRADOR + MOTOR DE ANÁLISIS E HIBRIDACIÓN
 * ============================================================================ */
function setAdminFilterRole(role) {
  AppState.adminFilterRole = role;
  renderAdminDashboard();
}

function computeAnalytics(records) {
  const n = records.length;
  const statsByConcept = {};

  CONCEPTS.forEach(c => {
    const critAvg = {};
    QFD_CRITERIA.forEach(cr => {
      if (n === 0) {
        critAvg[cr.id] = 0;
      } else {
        const sum = records.reduce((acc, r) => acc + (r.ratings[c.id]?.[cr.id] ?? 0), 0);
        critAvg[cr.id] = sum / n;
      }
    });

    const weightedAvg = QFD_CRITERIA.reduce((acc, cr) => acc + critAvg[cr.id] * cr.weight, 0);
    const rawAvg = QFD_CRITERIA.reduce((acc, cr) => acc + critAvg[cr.id], 0);

    // Role breakdown
    const docRecs = records.filter(r => r.evaluator.role === 'Docente');
    const estRecs = records.filter(r => r.evaluator.role === 'Estudiante');
    const docWeighted = docRecs.length
      ? docRecs.reduce((acc, r) => acc + calcConceptScore(r.ratings[c.id]).weighted, 0) / docRecs.length
      : null;
    const estWeighted = estRecs.length
      ? estRecs.reduce((acc, r) => acc + calcConceptScore(r.ratings[c.id]).weighted, 0) / estRecs.length
      : null;

    // Rescuable attributes vote counts
    const attrVotes = c.rescuableAttributes.map(a => {
      const count = records.reduce((acc, r) => acc + ((r.attributes?.[c.id] || []).includes(a.id) ? 1 : 0), 0);
      return { ...a, conceptId: c.id, conceptName: c.shortName, count, pct: n ? Math.round((count / n) * 100) : 0 };
    }).sort((a, b) => b.count - a.count);

    // Comments
    const comments = records
      .filter(r => r.comments?.[c.id] && r.comments[c.id].trim().length > 0)
      .map(r => ({ author: r.evaluator.name, role: r.evaluator.role, text: r.comments[c.id].trim() }));

    statsByConcept[c.id] = {
      concept: c,
      critAvg,
      weightedAvg: Number(weightedAvg.toFixed(3)),
      rawAvg: Number(rawAvg.toFixed(2)),
      docWeighted: docWeighted !== null ? Number(docWeighted.toFixed(3)) : null,
      estWeighted: estWeighted !== null ? Number(estWeighted.toFixed(3)) : null,
      attrVotes,
      comments
    };
  });

  const ranking = Object.values(statsByConcept).sort((a, b) => b.weightedAvg - a.weightedAvg);
  const winner = ranking[0];
  const nonWinners = ranking.slice(1);

  // Detect QFD criteria where a non-winner outperformed the winner
  const qfdGaps = [];
  if (n > 0) {
    QFD_CRITERIA.forEach(cr => {
      const winScore = winner.critAvg[cr.id];
      let bestOther = null;
      nonWinners.forEach(nw => {
        const s = nw.critAvg[cr.id];
        if (s > winScore + 0.05 && (!bestOther || s > bestOther.score)) {
          bestOther = { concept: nw.concept, score: s, diff: s - winScore };
        }
      });
      if (bestOther) {
        qfdGaps.push({
          criterion: cr,
          winnerScore: Number(winScore.toFixed(2)),
          challenger: bestOther.concept,
          challengerScore: Number(bestOther.score.toFixed(2)),
          diff: Number(bestOther.diff.toFixed(2)),
          weightedImpact: Number((bestOther.diff * cr.weight).toFixed(3)),
          semanticWhy: bestOther.concept.semanticCriteria[cr.id]
        });
      }
    });
    qfdGaps.sort((a, b) => b.weightedImpact - a.weightedImpact);
  }

  // Top voted attributes specifically from NON-WINNING concepts
  const nonWinnerTopAttrs = nonWinners
    .flatMap(nw => nw.attrVotes)
    .filter(a => a.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // Winner's own core strengths
  const winnerTopCriteria = QFD_CRITERIA
    .map(cr => ({ cr, score: Number(winner.critAvg[cr.id].toFixed(2)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  return {
    n,
    docCount: records.filter(r => r.evaluator.role === 'Docente').length,
    estCount: records.filter(r => r.evaluator.role === 'Estudiante').length,
    statsByConcept,
    ranking,
    winner,
    nonWinners,
    qfdGaps,
    nonWinnerTopAttrs,
    winnerTopCriteria
  };
}

function renderAdminDashboard() {
  const allRecords = loadRecords();
  const filtered = AppState.adminFilterRole === 'Todos'
    ? allRecords
    : allRecords.filter(r => r.evaluator.role === AppState.adminFilterRole);

  const an = computeAnalytics(filtered);

  // Sync webhook input
  const whInput = document.getElementById('admin-webhook-input');
  if (whInput) whInput.value = getWebhookUrl();

  // Filter buttons UI
  ['Todos', 'Docente', 'Estudiante'].forEach(r => {
    const btn = document.getElementById(`filter-role-${r}`);
    if (btn) {
      btn.className = `px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
        AppState.adminFilterRole === r
          ? 'bg-sky-600 text-white shadow-xs'
          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
      }`;
    }
  });

  // KPI cards
  document.getElementById('kpi-total-evals').textContent = an.n;
  document.getElementById('kpi-roles-split').textContent = `${an.docCount} Docentes · ${an.estCount} Estudiantes`;

  if (an.n > 0) {
    const margin = (an.ranking[0].weightedAvg - an.ranking[1].weightedAvg).toFixed(3);
    document.getElementById('kpi-winner-name').textContent = an.winner.concept.shortName;
    document.getElementById('kpi-winner-score').textContent = `${an.winner.weightedAvg.toFixed(3)} / 5.000`;
    document.getElementById('kpi-winner-margin').textContent = `+${margin} pts sobre ${an.ranking[1].concept.shortName}`;
    document.getElementById('kpi-gaps-count').textContent = an.qfdGaps.length;
  } else {
    document.getElementById('kpi-winner-name').textContent = 'Sin datos aún';
    document.getElementById('kpi-winner-score').textContent = '0.000 / 5.000';
    document.getElementById('kpi-winner-margin').textContent = 'Registra evaluaciones o importa Excel';
    document.getElementById('kpi-gaps-count').textContent = '0';
  }

  // Toggle empty state vs analytics content
  const emptyBox = document.getElementById('admin-empty-banner');
  const contentBox = document.getElementById('admin-analytics-body');
  if (an.n === 0) {
    emptyBox.classList.remove('hidden');
    contentBox.classList.add('hidden');
  } else {
    emptyBox.classList.add('hidden');
    contentBox.classList.remove('hidden');
    renderAdminCharts(an);
    renderComparisonMatrixTable(an);
    renderHybridizationReport(an);
  }

  renderEvaluatorsTable(allRecords);
}

function renderAdminCharts(an) {
  const labels = CONCEPTS.map(c => c.shortName);
  const colors = ['#0891b2', '#4f46e5', '#d97706', '#059669'];

  // 1. Ranking Bar Chart
  const ctxRank = document.getElementById('chart-ranking').getContext('2d');
  if (AppState.charts.ranking) AppState.charts.ranking.destroy();
  AppState.charts.ranking = new Chart(ctxRank, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Puntaje Ponderado QFD (Global)',
          data: CONCEPTS.map(c => an.statsByConcept[c.id].weightedAvg),
          backgroundColor: colors,
          borderRadius: 8
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, max: 5, grid: { color: '#f1f5f9' } },
        x: { grid: { display: false } }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });

  // 2. Radar Chart across all 10 QFD criteria
  const ctxRadar = document.getElementById('chart-radar').getContext('2d');
  if (AppState.charts.radar) AppState.charts.radar.destroy();
  AppState.charts.radar = new Chart(ctxRadar, {
    type: 'radar',
    data: {
      labels: QFD_CRITERIA.map(cr => `C${cr.num}`),
      datasets: CONCEPTS.map((c, i) => ({
        label: c.shortName,
        data: QFD_CRITERIA.map(cr => Number(an.statsByConcept[c.id].critAvg[cr.id].toFixed(2))),
        borderColor: colors[i],
        backgroundColor: colors[i] + '22',
        borderWidth: 2,
        pointRadius: 3
      }))
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: { min: 0, max: 5, ticks: { stepSize: 1, font: { size: 10 } } }
      },
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
      }
    }
  });
}

function renderComparisonMatrixTable(an) {
  const tbody = document.getElementById('admin-matrix-tbody');
  let html = QFD_CRITERIA.map(cr => {
    const scores = CONCEPTS.map(c => an.statsByConcept[c.id].critAvg[cr.id]);
    const maxScore = Math.max(...scores);
    return `
      <tr class="hover:bg-slate-50">
        <td class="px-3 py-2 text-xs font-medium text-slate-800">${cr.num}. ${cr.name}</td>
        <td class="px-3 py-2 text-xs font-mono text-center text-slate-500">${cr.weightPct}</td>
        ${CONCEPTS.map((c, i) => {
          const val = scores[i];
          const isMax = val === maxScore && maxScore > 0;
          return `
            <td class="px-3 py-2 text-xs font-mono text-center ${isMax ? 'bg-emerald-50 text-emerald-800 font-extrabold' : 'text-slate-700'}">
              ${val.toFixed(2)} ${isMax ? '★' : ''}
            </td>
          `;
        }).join('')}
      </tr>
    `;
  }).join('');

  // Footer total weighted row
  const maxW = an.winner.weightedAvg;
  html += `
    <tr class="bg-slate-900 text-white font-bold">
      <td class="px-3 py-2.5 text-xs">PUNTAJE PONDERADO QFD TOTAL (/ 5.000)</td>
      <td class="px-3 py-2.5 text-xs font-mono text-center">100%</td>
      ${CONCEPTS.map(c => {
        const w = an.statsByConcept[c.id].weightedAvg;
        const isWin = w === maxW;
        return `<td class="px-3 py-2.5 text-xs font-mono text-center ${isWin ? 'text-emerald-300' : 'text-slate-200'}">${w.toFixed(3)} ${isWin ? '🏆' : ''}</td>`;
      }).join('')}
    </tr>
  `;
  tbody.innerHTML = html;
}

function renderHybridizationReport(an) {
  const box = document.getElementById('hybridization-report-box');
  const win = an.winner;

  const gapsHtml = an.qfdGaps.length > 0 ? an.qfdGaps.map(g => `
    <div class="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-extrabold text-amber-900">Criterio ${g.criterion.num}: ${g.criterion.name} (${g.criterion.weightPct})</span>
        <span class="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-200/80 text-amber-950">
          ${g.challenger.shortName}: ${g.challengerScore} vs. ${win.concept.shortName}: ${g.winnerScore} (+${g.diff})
        </span>
      </div>
      <p class="text-xs text-slate-700 leading-relaxed">
        <b>Qué aporta ${g.challenger.shortName}:</b> ${g.semanticWhy}
      </p>
    </div>
  `).join('') : `
    <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
      <b>Dominio absoluto:</b> ${win.concept.shortName} lidera o empata en todos los criterios técnicos del QFD frente a los demás bocetos. Revisa abajo los atributos cualitativos más votados de los otros conceptos para refinar detalles ergonómicos o pedagógicos.
    </div>
  `;

  const attrsHtml = an.nonWinnerTopAttrs.length > 0 ? an.nonWinnerTopAttrs.map(a => `
    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80 text-xs">
      <div>
        <span class="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold mr-1.5">${a.conceptName}</span>
        <span class="font-semibold text-slate-800">${a.label}</span>
      </div>
      <span class="font-mono font-bold text-indigo-700 shrink-0">${a.count} voto(s) (${a.pct}%)</span>
    </div>
  `).join('') : `
    <p class="text-xs text-slate-500 italic">Aún no hay votos cualitativos en atributos rescatables de conceptos no ganadores.</p>
  `;

  // Collect all user comments across non-winners & winner
  const allComments = CONCEPTS.flatMap(c => an.statsByConcept[c.id].comments.map(cm => ({ ...cm, conceptName: c.shortName })));

  // Build synthesis blueprint for Final Hybrid Concept
  const integrations = [];
  an.qfdGaps.slice(0, 4).forEach(g => {
    integrations.push(`Integrar del <b>${g.challenger.shortName}</b> su solución para <b>"${g.criterion.name}"</b> (superó al ganador por +${g.diff} pts en un criterio de peso ${g.criterion.weightPct}).`);
  });
  an.nonWinnerTopAttrs.slice(0, 4).forEach(a => {
    integrations.push(`Adoptar el rasgo <b>"${a.label}"</b> proveniente del <b>${a.conceptName}</b> (respaldado por el ${a.pct}% de los evaluadores).`);
  });

  box.innerHTML = `
    <div class="space-y-5">
      <!-- Base Ganadora -->
      <div class="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50 border border-emerald-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div class="space-y-1">
          <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
            🏆 ARQUITECTURA BASE GANADORA
          </div>
          <h4 class="text-lg font-extrabold text-slate-900">${win.concept.shortName}: ${win.concept.title}</h4>
          <p class="text-xs text-slate-700 leading-relaxed max-w-3xl">
            Obtuvo el mayor puntaje ponderado QFD (<b>${win.weightedAvg.toFixed(3)} / 5.000</b> sobre ${an.n} evaluador${an.n === 1 ? '' : 'es'}).
            Sus principales fortalezas validadas son:
            ${an.winnerTopCriteria.map(x => `<b>${x.cr.name}</b> (${x.score}/5)`).join(', ')}.
          </p>
        </div>
        <img src="${win.concept.renders[0].src}" alt="Ganador" class="w-32 h-24 object-contain bg-white rounded-xl border border-emerald-200 p-1.5 shrink-0 shadow-xs" />
      </div>

      <!-- 2 Columnas: Brechas QFD + Atributos Votados de NO Ganadores -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="space-y-2.5">
          <h5 class="text-xs font-extrabold uppercase tracking-wide text-slate-700">1. Dónde los conceptos NO ganadores superaron al ganador (Brechas QFD)</h5>
          ${gapsHtml}
        </div>
        <div class="space-y-2.5">
          <h5 class="text-xs font-extrabold uppercase tracking-wide text-slate-700">2. Aspectos más valorados de las ideas NO ganadoras</h5>
          <div class="space-y-2">${attrsHtml}</div>
        </div>
      </div>

      <!-- Propuesta de Síntesis para el Nuevo Boceto Final -->
      <div class="p-5 rounded-2xl bg-slate-900 text-slate-100 space-y-3 border border-slate-800">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="text-[10px] font-mono uppercase tracking-widest text-cyan-400">Síntesis de Ingeniería Conceptual · Nexus 601</span>
            <h5 class="text-base font-extrabold text-white">Propuesta para el Nuevo Boceto Final Híbrido</h5>
          </div>
          <button type="button" onclick="copyHybridMarkdown()"
            class="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer transition">
            📋 Copiar Informe para Tesis (Markdown)
          </button>
        </div>

        <p class="text-xs text-slate-300 leading-relaxed">
          Para evolucionar hacia el <b>Boceto Final Definitivo</b> del analizador de seguridad eléctrica formativo, se recomienda tomar como plataforma estructural el <b>${win.concept.shortName} (${win.concept.title})</b> y fusionar selectivamente los siguientes elementos mejor valorados de las alternativas no ganadoras:
        </p>

        <ul class="space-y-1.5 text-xs text-slate-200 list-disc pl-5">
          ${integrations.length > 0 ? integrations.map(item => `<li>${item}</li>`).join('') : `<li>Mantener la arquitectura íntegra del <b>${win.concept.shortName}</b> y validar ergonomía fina con prototipo físico.</li>`}
        </ul>

        ${allComments.length > 0 ? `
          <div class="pt-3 border-t border-slate-800 space-y-1.5">
            <div class="text-[11px] font-bold text-cyan-300">Observaciones textuales registradas por los evaluadores:</div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
              ${allComments.map(cm => `
                <div class="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px]">
                  <div class="font-bold text-white">${cm.conceptName} · <span class="text-cyan-300">${escapeHtml(cm.author)}</span> (${cm.role})</div>
                  <p class="text-slate-300 mt-0.5">"${escapeHtml(cm.text)}"</p>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

function buildHybridMarkdown(an) {
  const win = an.winner;
  let md = `# Análisis de Selección Conceptual e Hibridación — Nexus 601\n\n`;
  md += `- **Total evaluadores analizados:** ${an.n} (${an.docCount} Docentes, ${an.estCount} Estudiantes)\n`;
  md += `- **Filtro aplicado:** ${AppState.adminFilterRole}\n`;
  md += `- **Concepto Ganador:** **${win.concept.shortName} — ${win.concept.title}** (${win.weightedAvg.toFixed(3)} / 5.000)\n\n`;
  md += `## 1. Ranking Ponderado QFD\n\n| Puesto | Concepto | Puntaje Ponderado (/5.000) | Suma Bruta Prom. (/50) |\n|---|---|---:|---:|\n`;
  an.ranking.forEach((r, i) => {
    md += `| ${i + 1} | ${r.concept.shortName} (${r.concept.tagline}) | ${r.weightedAvg.toFixed(3)} | ${r.rawAvg.toFixed(2)} |\n`;
  });
  md += `\n## 2. Oportunidades de Mejora Detectadas en Ideas NO Ganadoras (Brechas QFD)\n\n`;
  if (an.qfdGaps.length === 0) {
    md += `El ${win.concept.shortName} lideró todos los criterios técnicos del QFD.\n`;
  } else {
    an.qfdGaps.forEach(g => {
      md += `- **Criterio ${g.criterion.num} (${g.criterion.name}, peso ${g.criterion.weightPct}):** ${g.challenger.shortName} (${g.challengerScore}) superó a ${win.concept.shortName} (${g.winnerScore}) por **+${g.diff} pts**. *Solución a rescatar:* ${g.semanticWhy}\n`;
    });
  }
  md += `\n## 3. Atributos Más Valorados de los Bocetos NO Ganadores\n\n`;
  an.nonWinnerTopAttrs.forEach(a => {
    md += `- **[${a.conceptName}]** ${a.label} — ${a.count} voto(s) (${a.pct}%)\n`;
  });
  md += `\n## 4. Recomendación de Fusión para el Boceto Final\n\n`;
  md += `Conservar la arquitectura base del **${win.concept.shortName}** y transferir selectivamente los rasgos líderes de las alternativas no ganadoras listados arriba, equilibrando seguridad eléctrica (IEC 60601-1 / IEC 62353), claridad didáctica y viabilidad de fabricación en laboratorio.\n`;
  return md;
}

function copyHybridMarkdown() {
  const all = loadRecords();
  const filtered = AppState.adminFilterRole === 'Todos' ? all : all.filter(r => r.evaluator.role === AppState.adminFilterRole);
  if (!filtered.length) return;
  const md = buildHybridMarkdown(computeAnalytics(filtered));
  navigator.clipboard.writeText(md).then(() => {
    showToast('Informe de análisis e hibridación copiado en Markdown.', 'success');
  }).catch(() => {
    showToast('No se pudo copiar automáticamente; exporta el Excel para ver el reporte completo.', 'info');
  });
}

function renderEvaluatorsTable(records) {
  const tbody = document.getElementById('admin-records-tbody');
  if (!records.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="px-4 py-8 text-center text-xs text-slate-400">No hay evaluaciones registradas todavía.</td></tr>`;
    return;
  }

  tbody.innerHTML = records.slice().reverse().map((r, idx) => {
    const scores = CONCEPTS.map(c => calcConceptScore(r.ratings[c.id]).weighted);
    const maxS = Math.max(...scores);
    const dateStr = new Date(r.timestamp).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
    return `
      <tr class="hover:bg-slate-50 transition">
        <td class="px-3 py-2.5 text-xs font-bold text-slate-900">
          ${escapeHtml(r.evaluator.name)}
          <div class="text-[10px] font-normal text-slate-400">${escapeHtml(r.evaluator.area || r.source || '')}</div>
        </td>
        <td class="px-3 py-2.5 text-xs">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${
            r.evaluator.role === 'Docente' ? 'bg-indigo-100 text-indigo-800' : 'bg-cyan-100 text-cyan-800'
          }">${r.evaluator.role}</span>
        </td>
        <td class="px-3 py-2.5 text-[11px] font-mono text-slate-500">${dateStr}</td>
        ${scores.map(s => `
          <td class="px-3 py-2.5 text-xs font-mono text-center ${s === maxS ? 'font-extrabold text-emerald-700 bg-emerald-50/70' : 'text-slate-700'}">${s.toFixed(3)}</td>
        `).join('')}
        <td class="px-3 py-2.5 text-right space-x-1 whitespace-nowrap">
          <button type="button" onclick="inspectRecord('${r.id}')" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-sky-100 text-slate-700 hover:text-sky-800 text-[11px] font-semibold cursor-pointer transition">Ver</button>
          <button type="button" onclick="deleteRecord('${r.id}')" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold cursor-pointer transition">Eliminar</button>
        </td>
      </tr>
    `;
  }).join('');
}

function inspectRecord(id) {
  const rec = loadRecords().find(r => r.id === id);
  if (!rec) return;
  const body = document.getElementById('modal-detail-body');
  document.getElementById('modal-detail-title').textContent = `${rec.evaluator.name} (${rec.evaluator.role})`;

  body.innerHTML = `
    <div class="space-y-4">
      <div class="overflow-x-auto border border-slate-200 rounded-xl">
        <table class="w-full text-left border-collapse text-xs">
          <thead class="bg-slate-100 text-slate-700">
            <tr>
              <th class="p-2">Criterio QFD</th>
              <th class="p-2 text-center">Peso</th>
              <th class="p-2 text-center">D1</th>
              <th class="p-2 text-center">D2</th>
              <th class="p-2 text-center">D3</th>
              <th class="p-2 text-center">D4</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${QFD_CRITERIA.map(cr => `
              <tr>
                <td class="p-2 font-medium">${cr.num}. ${cr.name}</td>
                <td class="p-2 text-center font-mono text-slate-500">${cr.weightPct}</td>
                ${CONCEPTS.map(c => `<td class="p-2 text-center font-mono font-bold">${rec.ratings[c.id]?.[cr.id] ?? '-'}</td>`).join('')}
              </tr>
            `).join('')}
            <tr class="bg-slate-900 text-white font-bold">
              <td class="p-2" colspan="2">PONDERADO TOTAL (/5.000)</td>
              ${CONCEPTS.map(c => `<td class="p-2 text-center font-mono">${calcConceptScore(rec.ratings[c.id]).weighted.toFixed(3)}</td>`).join('')}
            </tr>
          </tbody>
        </table>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        ${CONCEPTS.map(c => {
          const attrs = (rec.attributes?.[c.id] || []).map(aid => c.rescuableAttributes.find(x => x.id === aid)?.label).filter(Boolean);
          const cm = rec.comments?.[c.id];
          return `
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div class="font-bold text-slate-900">${c.shortName}</div>
              <div class="text-[11px] text-slate-600"><b>Atributos destacados:</b> ${attrs.length ? attrs.join('; ') : 'Ninguno marcado'}</div>
              ${cm ? `<div class="text-[11px] text-slate-700 italic">"${escapeHtml(cm)}"</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
  document.getElementById('modal-detail').classList.remove('hidden');
}

function deleteRecord(id) {
  if (!confirm('¿Eliminar este registro de evaluación? Esta acción no se puede deshacer.')) return;
  const updated = loadRecords().filter(r => r.id !== id);
  saveRecords(updated);
  renderAdminDashboard();
  showToast('Registro eliminado.', 'info');
}

function importExcelSeedData() {
  const current = loadRecords();
  const byId = new Map(current.map(r => [r.id, r]));
  let added = 0;
  let updated = 0;
  EXCEL_SEED_RECORDS.forEach(seed => {
    const existing = byId.get(seed.id);
    if (!existing) {
      current.push(JSON.parse(JSON.stringify(seed)));
      added++;
    } else if (existing.evaluator && (existing.evaluator.name !== seed.evaluator.name || existing.evaluator.role !== seed.evaluator.role)) {
      existing.evaluator.name = seed.evaluator.name;
      existing.evaluator.role = seed.evaluator.role;
      updated++;
    }
  });
  saveRecords(current);
  renderAdminDashboard();
  if (added > 0) showToast(`Se importaron ${added} evaluaciones del Excel original.`, 'success');
  else if (updated > 0) showToast(`Se actualizaron los nombres y roles de ${updated} evaluadores del Excel.`, 'success');
  else showToast('Las 3 evaluaciones del Excel original ya estaban cargadas y actualizadas.', 'info');
}

function saveWebhookFromAdmin() {
  const val = document.getElementById('admin-webhook-input').value.trim();
  setWebhookUrl(val);
  showToast(val ? 'URL de Google Sheets guardada. Cada nueva evaluación se enviará automáticamente.' : 'Sincronización remota desactivada (solo local).', 'success');
}

/* ============================================================================
 * EXPORTACIONES (EXCEL .XLSX MULTI-HOJA, CSV, JSON + IMPORTAR JSON)
 * ============================================================================ */
function exportToExcelXLSX() {
  const records = loadRecords();
  if (!records.length) {
    showToast('No hay registros para exportar.', 'error');
    return;
  }
  if (typeof XLSX === 'undefined') {
    showToast('Librería Excel no disponible sin internet; usando exportación CSV.', 'info');
    exportToCSV();
    return;
  }

  const an = computeAnalytics(records);
  const wb = XLSX.utils.book_new();

  // Hoja 1: Resumen QFD Consolidado
  const resumenRows = [
    ['ANALIZADOR DE SEGURIDAD ELÉCTRICA NEXUS 601 — RESUMEN CONSOLIDADO QFD'],
    ['Fecha de exportación:', new Date().toLocaleString('es-CO'), 'Total Evaluadores:', an.n, 'Docentes:', an.docCount, 'Estudiantes:', an.estCount],
    ['Idea Ganadora:', `${an.winner.concept.shortName} — ${an.winner.concept.title}`, 'Puntaje QFD:', an.winner.weightedAvg],
    [],
    ['Criterio de Evaluación (QFD)', 'Peso (%)', 'Concepto 1 (Prom)', 'Concepto 1 (Pond)', 'Concepto 2 (Prom)', 'Concepto 2 (Pond)', 'Concepto 3 (Prom)', 'Concepto 3 (Pond)', 'Concepto 4 (Prom)', 'Concepto 4 (Pond)']
  ];
  QFD_CRITERIA.forEach(cr => {
    const row = [`${cr.num}. ${cr.name}`, cr.weight];
    CONCEPTS.forEach(c => {
      const avg = Number(an.statsByConcept[c.id].critAvg[cr.id].toFixed(3));
      row.push(avg, Number((avg * cr.weight).toFixed(4)));
    });
    resumenRows.push(row);
  });
  const totalRow = ['PUNTAJE TOTAL', 1.0];
  CONCEPTS.forEach(c => {
    totalRow.push(an.statsByConcept[c.id].rawAvg, an.statsByConcept[c.id].weightedAvg);
  });
  resumenRows.push(totalRow);
  const wsResumen = XLSX.utils.aoa_to_sheet(resumenRows);
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen_QFD');

  // Hoja 2: Análisis de Hibridación
  const hibRows = [
    ['ANÁLISIS DE HIBRIDACIÓN — ASPECTOS IMPORTANTES DE IDEAS NO GANADORAS'],
    ['Concepto Ganador Base:', `${an.winner.concept.shortName} (${an.winner.weightedAvg} / 5.000)`],
    [],
    ['1. BRECHAS QFD (Criterios donde un concepto no ganador superó al ganador)'],
    ['Criterio', 'Peso QFD', 'Nota Ganador', 'Concepto Superior', 'Nota Superior', 'Diferencia', 'Solución a Rescatar']
  ];
  an.qfdGaps.forEach(g => {
    hibRows.push([`${g.criterion.num}. ${g.criterion.name}`, g.criterion.weightPct, g.winnerScore, g.challenger.shortName, g.challengerScore, `+${g.diff}`, g.semanticWhy]);
  });
  hibRows.push([], ['2. ATRIBUTOS MÁS VOTADOS DE CONCEPTOS NO GANADORES'], ['Concepto Origen', 'Atributo Rescatable', 'Votos', '% Evaluadores']);
  an.nonWinnerTopAttrs.forEach(a => {
    hibRows.push([a.conceptName, a.label, a.count, `${a.pct}%`]);
  });
  const wsHib = XLSX.utils.aoa_to_sheet(hibRows);
  XLSX.utils.book_append_sheet(wb, wsHib, 'Analisis_Hibridacion');

  // Hoja 3: Tabla plana de todos los registros
  const flatHeader = ['ID', 'Fecha', 'Nombre', 'Rol', 'Area', 'D1_Pond', 'D2_Pond', 'D3_Pond', 'D4_Pond'];
  CONCEPTS.forEach(c => QFD_CRITERIA.forEach(cr => flatHeader.push(`${c.shortName}_C${cr.num}`)));
  CONCEPTS.forEach(c => flatHeader.push(`${c.shortName}_Atributos`, `${c.shortName}_Comentario`));

  const flatRows = [flatHeader];
  records.forEach(r => {
    const row = [
      r.id,
      r.timestamp,
      r.evaluator.name,
      r.evaluator.role,
      r.evaluator.area || '',
      calcConceptScore(r.ratings.d1).weighted,
      calcConceptScore(r.ratings.d2).weighted,
      calcConceptScore(r.ratings.d3).weighted,
      calcConceptScore(r.ratings.d4).weighted
    ];
    CONCEPTS.forEach(c => QFD_CRITERIA.forEach(cr => row.push(r.ratings[c.id]?.[cr.id] ?? '')));
    CONCEPTS.forEach(c => {
      const labels = (r.attributes?.[c.id] || []).map(aid => c.rescuableAttributes.find(x => x.id === aid)?.label).filter(Boolean).join(' | ');
      row.push(labels, r.comments?.[c.id] || '');
    });
    flatRows.push(row);
  });
  const wsFlat = XLSX.utils.aoa_to_sheet(flatRows);
  XLSX.utils.book_append_sheet(wb, wsFlat, 'Todos_Registros');

  // Hojas individuales (replica el formato Usuario 1, Usuario 2... del Excel original)
  records.forEach((r, i) => {
    const safeName = `Usuario_${i + 1}`.slice(0, 31);
    const uRows = [
      ['Evaluador:', r.evaluator.name, 'Rol:', r.evaluator.role, 'Fecha:', new Date(r.timestamp).toLocaleString('es-CO')],
      ['Criterio de Evaluación (QFD)', 'Peso (%)', 'Concepto 1 (Cal.)', 'Concepto 1 (Pond.)', 'Concepto 2 (Cal.)', 'Concepto 2 (Pond.)', 'Concepto 3 (Cal.)', 'Concepto 3 (Pond.)', 'Concepto 4 (Cal.)', 'Concepto 4 (Pond.)']
    ];
    QFD_CRITERIA.forEach(cr => {
      const row = [`${cr.num}. ${cr.name}`, cr.weight];
      CONCEPTS.forEach(c => {
        const cal = r.ratings[c.id]?.[cr.id] ?? 0;
        row.push(cal, Number((cal * cr.weight).toFixed(4)));
      });
      uRows.push(row);
    });
    const tot = ['PUNTAJE TOTAL', 1.0];
    CONCEPTS.forEach(c => {
      const sc = calcConceptScore(r.ratings[c.id]);
      tot.push(sc.rawSum, sc.weighted);
    });
    uRows.push(tot);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(uRows), safeName);
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Resultados_Matriz_QFD_Nexus601_${dateTag}.xlsx`);
  showToast('Archivo Excel (.xlsx) descargado con todas las hojas y análisis.', 'success');
}

function exportToCSV() {
  const records = loadRecords();
  if (!records.length) return showToast('No hay registros para exportar.', 'error');
  const headers = ['Fecha', 'Nombre', 'Rol', 'Area', 'C1_Pond', 'C2_Pond', 'C3_Pond', 'C4_Pond'];
  CONCEPTS.forEach(c => QFD_CRITERIA.forEach(cr => headers.push(`${c.id}_c${cr.num}`)));

  const lines = [headers.join(',')];
  records.forEach(r => {
    const row = [
      `"${r.timestamp}"`,
      `"${(r.evaluator.name || '').replace(/"/g, '""')}"`,
      `"${r.evaluator.role}"`,
      `"${(r.evaluator.area || '').replace(/"/g, '""')}"`,
      calcConceptScore(r.ratings.d1).weighted,
      calcConceptScore(r.ratings.d2).weighted,
      calcConceptScore(r.ratings.d3).weighted,
      calcConceptScore(r.ratings.d4).weighted
    ];
    CONCEPTS.forEach(c => QFD_CRITERIA.forEach(cr => row.push(r.ratings[c.id]?.[cr.id] ?? '')));
    lines.push(row.join(','));
  });

  downloadBlob('\uFEFF' + lines.join('\n'), `Resultados_Nexus601_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
  showToast('CSV descargado correctamente.', 'success');
}

function exportToJSON() {
  const records = loadRecords();
  if (!records.length) return showToast('No hay registros para respaldar.', 'error');
  downloadBlob(JSON.stringify(records, null, 2), `Respaldo_Nexus601_${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
  showToast('Respaldo JSON descargado.', 'success');
}

function importFromJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const incoming = JSON.parse(e.target.result);
      if (!Array.isArray(incoming)) throw new Error('Formato inválido');
      const current = loadRecords();
      const ids = new Set(current.map(r => r.id));
      let added = 0;
      incoming.forEach(item => {
        if (item && item.id && item.evaluator && item.ratings && !ids.has(item.id)) {
          current.push(item);
          added++;
        }
      });
      saveRecords(current);
      renderAdminDashboard();
      showToast(`Se fusionaron ${added} registro(s) nuevo(s) desde JSON.`, 'success');
    } catch (err) {
      showToast('El archivo JSON no tiene un formato válido de Nexus 601.', 'error');
    }
    event.target.value = '';
  };
  reader.readAsText(file);
}

/* ============================================================================
 * LIGHTBOX + UTILIDADES
 * ============================================================================ */
function initLightbox() {
  const lb = document.getElementById('modal-lightbox');
  lb.addEventListener('click', (e) => {
    if (e.target === lb) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLightbox();
  });
}

function openLightbox(src, title) {
  document.getElementById('lightbox-img').src = src;
  document.getElementById('lightbox-title').textContent = title || 'Vista ampliada';
  document.getElementById('modal-lightbox').classList.remove('hidden');
}

function closeLightbox() {
  document.getElementById('modal-lightbox').classList.add('hidden');
}

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return String(str || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const colors = {
    success: 'bg-emerald-600 text-white border-emerald-500',
    error: 'bg-rose-600 text-white border-rose-500',
    info: 'bg-slate-900 text-white border-slate-700'
  };
  const el = document.createElement('div');
  el.className = `px-4 py-2.5 rounded-xl text-xs font-semibold border shadow-lg transition-all transform translate-y-2 opacity-0 ${colors[type] || colors.info}`;
  el.textContent = msg;
  container.appendChild(el);
  requestAnimationFrame(() => {
    el.classList.remove('translate-y-2', 'opacity-0');
  });
  setTimeout(() => {
    el.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => el.remove(), 300);
  }, 3400);
}
