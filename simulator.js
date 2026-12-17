/**
 * Motor de Simulación Interactiva de Uso — Nexus 601
 * Reproductor tipo video demostrativo (Play, Pausa, Reiniciar, Velocidad, Línea de tiempo 5 pasos)
 * con efectos visuales animados sobre los renders reales + soporte automático de .mp4 externo.
 */

class ConceptSimulator {
  constructor(concept) {
    this.concept = concept;
    this.sim = concept.simulation;
    this.currentStep = 0;
    this.isPlaying = false;
    this.speed = 1;
    this.stepDurationMs = 4200;
    this.elapsedInStep = 0;
    this.lastTick = null;
    this.rafId = null;
    this.mode = concept.hasRealVideo ? 'video' : 'interactive'; // 'interactive' | 'video'
  }

  mount(container) {
    this.container = container;
    this.renderShell();
    this.applyStep(0);
    if (this.concept.hasRealVideo) {
      this.activateRealVideoMode();
    }
  }

  activateRealVideoMode() {
    this.mode = 'video';
    const inter = this.container.querySelector('.sim-interactive-stage');
    const vidStage = this.container.querySelector('.sim-video-stage');
    const vidEl = this.container.querySelector('.sim-video-el');
    const fallback = this.container.querySelector('.sim-video-fallback');
    const label = this.container.querySelector('.sim-mode-label');
    const titleEl = this.container.querySelector('.sim-header-title');
    const footerEl = this.container.querySelector('.sim-controls-footer');
    const stepBadge = this.container.querySelector('.sim-step-badge');
    const speedSel = this.container.querySelector('.sim-speed');

    inter.classList.add('hidden');
    vidStage.classList.remove('hidden');
    vidEl.setAttribute('src', this.concept.videoMp4);
    vidEl.classList.remove('hidden');
    fallback.classList.add('hidden');
    label.textContent = 'Ver Simulación Guiada';
    if (titleEl) titleEl.textContent = 'Video Demostrativo de Uso';
    if (footerEl) footerEl.classList.add('hidden');
    if (stepBadge) stepBadge.classList.add('hidden');
    if (speedSel) speedSel.classList.add('hidden');
  }

  renderShell() {
    const c = this.concept;
    const steps = this.sim.steps;
    const accentMap = {
      cyan: { badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40', bar: 'bg-cyan-400', dot: 'bg-cyan-400', ring: 'ring-cyan-400/50' },
      indigo: { badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40', bar: 'bg-indigo-400', dot: 'bg-indigo-400', ring: 'ring-indigo-400/50' },
      amber: { badge: 'bg-amber-500/20 text-amber-300 border-amber-400/40', bar: 'bg-amber-400', dot: 'bg-amber-400', ring: 'ring-amber-400/50' },
      emerald: { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40', bar: 'bg-emerald-400', dot: 'bg-emerald-400', ring: 'ring-emerald-400/50' }
    };
    this.accent = accentMap[c.accent] || accentMap.cyan;

    this.container.innerHTML = `
      <div class="rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-lg flex flex-col">
        <!-- Top Studio Bar -->
        <div class="px-4 py-2.5 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="sim-live-dot h-2.5 w-2.5 rounded-full bg-slate-500 transition-colors"></span>
            <span class="sim-header-title text-xs font-bold text-slate-100 tracking-wide">Simulación Interactiva de Uso</span>
            <span class="sim-step-badge px-2 py-0.5 text-[10px] font-mono rounded-full border ${this.accent.badge}">Paso <span class="sim-step-num">1</span> / ${steps.length}</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" class="sim-mode-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition" title="Cargar archivo de video MP4 si está disponible en assets/">
              <span class="sim-mode-label">Cargar MP4</span>
            </button>
            <select class="sim-speed bg-slate-800 text-slate-200 text-[11px] font-mono rounded-lg px-2 py-1 border border-slate-700 focus:outline-none cursor-pointer" title="Velocidad de reproducción">
              <option value="0.75">0.75x</option>
              <option value="1" selected>1.0x</option>
              <option value="1.5">1.5x</option>
            </select>
          </div>
        </div>

        <!-- Stage (Interactive Simulation View) -->
        <div class="sim-interactive-stage relative w-full aspect-[16/10] bg-gradient-to-br from-slate-100 via-white to-slate-200 overflow-hidden select-none">
          <!-- Main Render -->
          <img class="sim-base-img w-full h-full object-contain transition-all duration-500" src="${this.sim.baseRender}" alt="Simulación ${c.shortName}" />

          <!-- Optional Extra Module (e.g., Diseño 2 attachable ECG module) -->
          ${c.id === 'd2' ? `
            <div class="sim-d2-module hidden absolute top-[4%] right-[13%] w-[36%] pointer-events-none transition-all duration-700 drop-shadow-xl">
              <img src="${this.sim.extraRender}" class="w-full rounded-lg border-2 border-indigo-400/70 bg-white/90" alt="Módulo ECG acoplable" />
              <div class="text-center mt-1">
                <span class="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold shadow">⬇ Acople 4 pines</span>
              </div>
            </div>
          ` : ''}

          <!-- Dynamic Visual Overlays Layer -->
          <div class="sim-overlay-layer absolute inset-0 pointer-events-none"></div>

          <!-- Hotspot Pulse Marker -->
          <div class="sim-hotspot absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none transition-all duration-500 z-20" style="left:50%; top:50%;">
            <div class="relative flex items-center justify-center">
              <span class="absolute h-10 w-10 rounded-full ${this.accent.dot} opacity-40 animate-ping"></span>
              <span class="relative h-5 w-5 rounded-full ${this.accent.dot} border-2 border-white shadow-lg flex items-center justify-center">
                <span class="h-1.5 w-1.5 rounded-full bg-white"></span>
              </span>
              <div class="sim-hotspot-label absolute left-7 whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900/92 text-white text-[11px] font-bold shadow-xl border border-white/20 backdrop-blur-xs">
                Paso 1
              </div>
            </div>
          </div>

          <!-- Live Telemetry HUD (top-right corner) -->
          <div class="sim-hud absolute top-3 right-3 z-20 bg-slate-950/90 text-white rounded-xl px-3 py-2 border border-slate-700/80 shadow-xl backdrop-blur-md min-w-[175px] max-w-[230px]">
            <div class="flex items-center justify-between gap-2 mb-0.5">
              <span class="sim-hud-mode text-[9px] font-mono uppercase tracking-wider text-slate-400">MODO</span>
              <span class="sim-hud-pill h-2 w-2 rounded-full bg-emerald-400"></span>
            </div>
            <div class="sim-hud-val font-mono font-bold text-sm text-emerald-300 leading-tight">0.12 mA — OK</div>
            <div class="sim-hud-detail text-[10px] text-slate-300 mt-0.5 leading-snug">IEC 60601-1</div>
          </div>

          <!-- Click to Play Overlay (when paused on step 0) -->
          <button type="button" class="sim-center-play absolute inset-0 z-10 flex items-center justify-center bg-slate-950/15 hover:bg-slate-950/25 transition group cursor-pointer" title="Reproducir simulación de uso">
            <div class="h-14 w-14 rounded-full bg-slate-900/90 group-hover:bg-cyan-600 text-white flex items-center justify-center shadow-2xl border-2 border-white/80 transition transform group-hover:scale-110">
              <svg class="w-6 h-6 ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
            </div>
          </button>
        </div>

        <!-- Optional MP4 Video Stage (hidden unless user switches or uploads video) -->
        <div class="sim-video-stage hidden relative w-full aspect-[16/10] bg-slate-950 flex flex-col items-center justify-center p-4 text-center">
          <video class="sim-video-el hidden w-full h-full object-contain rounded-lg" controls playsinline preload="none"></video>
          <div class="sim-video-fallback space-y-2 max-w-sm">
            <div class="mx-auto h-10 w-10 rounded-xl bg-slate-800 text-cyan-400 flex items-center justify-center border border-slate-700">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
            </div>
            <p class="text-xs font-semibold text-slate-200">Reproductor MP4 listo para <code class="text-cyan-300">${c.videoMp4}</code></p>
            <p class="text-[11px] text-slate-400">Cuando tengas un video externo (.mp4), guárdalo con ese nombre en la carpeta <code class="text-slate-300">assets/</code> o selecciónalo localmente abajo.</p>
            <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer transition">
              <span>Seleccionar archivo .mp4</span>
              <input type="file" accept="video/mp4,video/webm" class="sim-video-file hidden" />
            </label>
          </div>
        </div>

        <!-- Caption & Controls Footer -->
        <div class="sim-controls-footer bg-slate-900 px-4 py-3 space-y-2.5 border-t border-slate-800">
          <!-- Step Caption -->
          <div class="min-h-[46px]">
            <div class="text-xs font-bold text-white sim-step-title"></div>
            <p class="text-[11px] text-slate-300 leading-relaxed sim-step-caption mt-0.5"></p>
          </div>

          <!-- Interactive Timeline (5 Step Segments) -->
          <div class="grid grid-cols-5 gap-1.5">
            ${steps.map((s, idx) => `
              <button type="button" data-step="${idx}" class="sim-seg group text-left cursor-pointer focus:outline-none">
                <div class="h-1.5 rounded-full bg-slate-700 overflow-hidden">
                  <div class="sim-seg-fill h-full w-0 ${this.accent.bar} transition-all duration-150"></div>
                </div>
                <div class="text-[9px] font-mono text-slate-400 group-hover:text-white mt-1 truncate">P${s.step}. ${s.title.split(' ')[0]}</div>
              </button>
            `).join('')}
          </div>

          <!-- Transport Controls -->
          <div class="flex items-center justify-between pt-1">
            <div class="flex items-center gap-1.5">
              <button type="button" class="sim-play-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow cursor-pointer transition">
                <span class="sim-play-icon">▶</span>
                <span class="sim-play-text">Play</span>
              </button>
              <button type="button" class="sim-prev-btn px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer transition" title="Paso anterior">⏮</button>
              <button type="button" class="sim-next-btn px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer transition" title="Siguiente paso">⏭</button>
              <button type="button" class="sim-restart-btn px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer transition" title="Reiniciar simulación">↺</button>
            </div>
            <span class="text-[10px] font-mono text-slate-400 hidden sm:inline">Haz clic en cualquier paso (P1–P5)</span>
          </div>
        </div>
      </div>
    `;

    // Bind events
    this.container.querySelector('.sim-play-btn').addEventListener('click', () => this.togglePlay());
    this.container.querySelector('.sim-center-play').addEventListener('click', () => this.play());
    this.container.querySelector('.sim-prev-btn').addEventListener('click', () => this.prevStep());
    this.container.querySelector('.sim-next-btn').addEventListener('click', () => this.nextStep());
    this.container.querySelector('.sim-restart-btn').addEventListener('click', () => this.restart());
    this.container.querySelector('.sim-speed').addEventListener('change', (e) => {
      this.speed = parseFloat(e.target.value) || 1;
    });
    this.container.querySelectorAll('.sim-seg').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.step, 10);
        this.elapsedInStep = 0;
        this.applyStep(idx);
      });
    });

    // MP4 mode toggle
    const modeBtn = this.container.querySelector('.sim-mode-btn');
    modeBtn.addEventListener('click', () => this.toggleVideoMode());

    const fileInput = this.container.querySelector('.sim-video-file');
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      const vid = this.container.querySelector('.sim-video-el');
      vid.src = url;
      vid.classList.remove('hidden');
      this.container.querySelector('.sim-video-fallback').classList.add('hidden');
      vid.play().catch(() => {});
    });

    // Check if default mp4 exists silently
    const vidEl = this.container.querySelector('.sim-video-el');
    vidEl.addEventListener('loadeddata', () => {
      vidEl.classList.remove('hidden');
      this.container.querySelector('.sim-video-fallback').classList.add('hidden');
    });
  }

  toggleVideoMode() {
    const inter = this.container.querySelector('.sim-interactive-stage');
    const vidStage = this.container.querySelector('.sim-video-stage');
    const label = this.container.querySelector('.sim-mode-label');
    const titleEl = this.container.querySelector('.sim-header-title');
    const footerEl = this.container.querySelector('.sim-controls-footer');
    const stepBadge = this.container.querySelector('.sim-step-badge');
    const speedSel = this.container.querySelector('.sim-speed');
    if (this.mode === 'interactive') {
      this.pause();
      this.mode = 'video';
      inter.classList.add('hidden');
      vidStage.classList.remove('hidden');
      if (footerEl) footerEl.classList.add('hidden');
      if (stepBadge) stepBadge.classList.add('hidden');
      if (speedSel) speedSel.classList.add('hidden');
      if (titleEl) titleEl.textContent = 'Video Demostrativo de Uso';
      label.textContent = 'Ver Simulación Guiada';
      const vidEl = this.container.querySelector('.sim-video-el');
      if (!vidEl.getAttribute('src')) {
        vidEl.setAttribute('src', this.concept.videoMp4);
        vidEl.load();
      }
    } else {
      const vidEl = this.container.querySelector('.sim-video-el');
      if (vidEl) vidEl.pause();
      this.mode = 'interactive';
      vidStage.classList.add('hidden');
      inter.classList.remove('hidden');
      if (footerEl) footerEl.classList.remove('hidden');
      if (stepBadge) stepBadge.classList.remove('hidden');
      if (speedSel) speedSel.classList.remove('hidden');
      if (titleEl) titleEl.textContent = 'Simulación Interactiva de Uso';
      label.textContent = this.concept.hasRealVideo ? 'Ver Video Real' : 'Cargar MP4';
    }
  }

  applyStep(idx) {
    const steps = this.sim.steps;
    this.currentStep = Math.max(0, Math.min(idx, steps.length - 1));
    const s = steps[this.currentStep];

    // Update render source (for Diseño 4 step 5 rear view)
    const imgEl = this.container.querySelector('.sim-base-img');
    const desiredSrc = s.useExtraRender && this.sim.extraRender ? this.sim.extraRender : this.sim.baseRender;
    if (imgEl.getAttribute('src') !== desiredSrc) {
      imgEl.setAttribute('src', desiredSrc);
    }

    // Diseño 2 attachable ECG module visual animation
    const d2Mod = this.container.querySelector('.sim-d2-module');
    if (d2Mod) {
      if (s.effects && s.effects.includes('attach-ecg')) {
        d2Mod.classList.remove('hidden');
        d2Mod.style.transform = 'translateY(0px) scale(1)';
      } else {
        d2Mod.classList.add('hidden');
      }
    }

    // Update step info
    this.container.querySelector('.sim-step-num').textContent = s.step;
    this.container.querySelector('.sim-step-title').textContent = `Paso ${s.step}: ${s.title}`;
    this.container.querySelector('.sim-step-caption').textContent = s.caption;

    // Hotspot position & label
    const hs = this.container.querySelector('.sim-hotspot');
    hs.style.left = `${s.hotspot.x}%`;
    hs.style.top = `${s.hotspot.y}%`;
    const hsLabel = this.container.querySelector('.sim-hotspot-label');
    hsLabel.textContent = s.hotspot.label;
    // Flip label to left if hotspot is on right side
    if (s.hotspot.x > 62) {
      hsLabel.classList.remove('left-7');
      hsLabel.classList.add('right-7');
    } else {
      hsLabel.classList.remove('right-7');
      hsLabel.classList.add('left-7');
    }

    // Telemetry HUD
    const statusColors = {
      ok: { text: 'text-emerald-300', dot: 'bg-emerald-400' },
      warn: { text: 'text-amber-300', dot: 'bg-amber-400' },
      info: { text: 'text-cyan-300', dot: 'bg-cyan-400' }
    };
    const st = statusColors[s.telemetry.status] || statusColors.info;
    this.container.querySelector('.sim-hud-mode').textContent = s.telemetry.mode;
    const valEl = this.container.querySelector('.sim-hud-val');
    valEl.textContent = s.telemetry.value;
    valEl.className = `sim-hud-val font-mono font-bold text-sm leading-tight ${st.text}`;
    this.container.querySelector('.sim-hud-detail').textContent = s.telemetry.detail;
    const pillEl = this.container.querySelector('.sim-hud-pill');
    pillEl.className = `sim-hud-pill h-2 w-2 rounded-full ${st.dot} animate-pulse`;

    // Render custom hardware animated overlays
    this.renderEffects(s);

    // Update timeline bars
    this.updateTimelineBars();
  }

  renderEffects(s) {
    const layer = this.container.querySelector('.sim-overlay-layer');
    let html = '';

    // Simulated live LCD / OLED readout badge (subtle floating hardware display preview)
    if (s.lcd) {
      html += `
        <div class="absolute bottom-3 left-3 bg-emerald-950/92 border-2 border-emerald-400/70 rounded-lg px-2.5 py-1.5 shadow-lg font-mono text-[10px] leading-tight text-emerald-300 whitespace-pre">
          <div class="text-[8px] uppercase tracking-widest text-emerald-500 mb-0.5">Pantalla en vivo</div>${s.lcd.text}
        </div>
      `;
    }

    // Simulated 7-segment red readout for Diseño 3
    if (s.sevenSeg) {
      html += `
        <div class="absolute bottom-3 left-3 bg-slate-950/95 border-2 border-rose-500/70 rounded-lg px-3 py-1.5 shadow-lg font-mono">
          <div class="text-[8px] uppercase tracking-widest text-rose-400 mb-0.5">Display 7-Seg</div>
          <div class="text-lg font-extrabold tracking-[0.2em] text-rose-500 drop-shadow-[0_0_8px_rgba(244,63,94,0.8)]">${s.sevenSeg.text}</div>
        </div>
      `;
    }

    // NeoPixel animated ring glow (Diseño 2)
    if (s.effects && s.effects.includes('neopixel-glow')) {
      html += `
        <div class="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-emerald-400/90 shadow-[0_0_25px_rgba(16,185,129,0.85)] animate-pulse"
             style="left:37.5%; top:51%; width:14%; height:14%;"></div>
      `;
    }

    // Synoptic LED animated circuit pulse (Diseño 3)
    if (s.effects && s.effects.includes('synoptic-flow')) {
      html += `
        <div class="absolute -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 border-emerald-400/90 bg-emerald-500/15 shadow-[0_0_24px_rgba(16,185,129,0.65)] animate-pulse"
             style="left:59%; top:67%; width:26%; height:24%;">
          <div class="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold shadow">
            ⚡ Flujo IEC 60601 Activo
          </div>
        </div>
      `;
    }

    // Wi-Fi / USB transmission pill
    if (s.effects && (s.effects.includes('wifi-sync') || s.effects.includes('usb-sync'))) {
      const label = s.effects.includes('wifi-sync') ? '📡 Enviando vía Wi-Fi ESP32...' : '🔌 Registro enviado vía USB';
      html += `
        <div class="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-cyan-600/95 text-white text-[10px] font-bold shadow-lg border border-cyan-300/60 animate-bounce">
          ${label}
        </div>
      `;
    }

    layer.innerHTML = html;
  }

  updateTimelineBars() {
    const segs = this.container.querySelectorAll('.sim-seg-fill');
    segs.forEach((fill, idx) => {
      if (idx < this.currentStep) {
        fill.style.width = '100%';
      } else if (idx === this.currentStep) {
        const pct = this.isPlaying ? Math.min(100, (this.elapsedInStep / (this.stepDurationMs / this.speed)) * 100) : 100;
        fill.style.width = `${pct}%`;
      } else {
        fill.style.width = '0%';
      }
    });
  }

  play() {
    if (this.mode !== 'interactive') this.toggleVideoMode();
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.lastTick = performance.now();
    this.updatePlayUI();
    this.tick();
  }

  pause() {
    this.isPlaying = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.updatePlayUI();
  }

  togglePlay() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  restart() {
    this.elapsedInStep = 0;
    this.applyStep(0);
    this.play();
  }

  prevStep() {
    this.elapsedInStep = 0;
    const target = this.currentStep > 0 ? this.currentStep - 1 : this.sim.steps.length - 1;
    this.applyStep(target);
  }

  nextStep() {
    this.elapsedInStep = 0;
    const target = (this.currentStep + 1) % this.sim.steps.length;
    this.applyStep(target);
  }

  updatePlayUI() {
    const icon = this.container.querySelector('.sim-play-icon');
    const text = this.container.querySelector('.sim-play-text');
    const centerBtn = this.container.querySelector('.sim-center-play');
    const liveDot = this.container.querySelector('.sim-live-dot');
    if (this.isPlaying) {
      icon.textContent = '⏸';
      text.textContent = 'Pausar';
      centerBtn.classList.add('hidden');
      liveDot.classList.remove('bg-slate-500');
      liveDot.classList.add('bg-emerald-400', 'animate-pulse');
    } else {
      icon.textContent = '▶';
      text.textContent = 'Play';
      centerBtn.classList.remove('hidden');
      liveDot.classList.remove('bg-emerald-400', 'animate-pulse');
      liveDot.classList.add('bg-slate-500');
    }
  }

  tick() {
    if (!this.isPlaying) return;
    const now = performance.now();
    const dt = now - (this.lastTick || now);
    this.lastTick = now;
    this.elapsedInStep += dt;

    const targetDur = this.stepDurationMs / this.speed;
    if (this.elapsedInStep >= targetDur) {
      this.elapsedInStep = 0;
      const next = (this.currentStep + 1) % this.sim.steps.length;
      this.applyStep(next);
    } else {
      this.updateTimelineBars();
    }

    this.rafId = requestAnimationFrame(() => this.tick());
  }
}
