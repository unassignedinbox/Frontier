// ---------------------------------------------------------------------------
// ui/hud.js — the in-battle HUD
//
// Everything is plain DOM layered over the canvas. Panels: top bar (clock,
// phase, tide, speed), left column (unit list / selected unit), right column
// (objectives, gaps, nests), bottom strip (event ticker + orders), and the
// intro / codex / debrief modals.
// ---------------------------------------------------------------------------
import { formatClock, SCHEDULE } from '../sim/clock.js';
import { libraryInfo } from '../assets/index.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class HUD {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('hud');
    this.build();
  }

  build() {
    this.el.innerHTML = `
      <div class="hud-top">
        <div class="hud-brand">
          <div class="brand-mark">OP. NEPTUNE</div>
          <div class="brand-sub">OMAHA BEACH · 6 JUNE 1944</div>
        </div>
        <div class="hud-clock">
          <div class="clock-time" id="clock-time">05:35</div>
          <div class="clock-phase" id="clock-phase">Naval bombardment</div>
        </div>
        <div class="hud-meters">
          <div class="meter"><span class="meter-label">TIDE</span><div class="meter-bar"><i id="tide-fill"></i></div><span class="meter-val" id="tide-val">low</span></div>
          <div class="meter"><span class="meter-label">MORALE</span><div class="meter-bar"><i id="morale-fill"></i></div><span class="meter-val" id="morale-val">—</span></div>
        </div>
        <div class="hud-controls">
          <button class="btn-icon" id="btn-pause" title="Pause (Space)">❚❚</button>
          <div class="speed-group" id="speed-group">
            <button data-speed="1" class="active">1×</button>
            <button data-speed="2">2×</button>
            <button data-speed="4">4×</button>
            <button data-speed="8">8×</button>
            <button data-speed="32">32×</button>
          </div>
          <button class="btn-icon" id="btn-sound" title="Sound">🔊</button>
          <button class="btn-icon" id="btn-codex" title="Asset library">☰</button>
          <button class="btn-icon" id="btn-table" title="Tactical table (T)">▦</button>
        </div>
      </div>

      <aside class="hud-left">
        <div class="panel">
          <div class="panel-head"><span>YOUR COMMAND</span><span class="panel-meta" id="us-count">—</span></div>
          <div class="unit-list" id="unit-list"></div>
        </div>
      </aside>

      <aside class="hud-right">
        <div class="panel">
          <div class="panel-head"><span>EXITS</span><span class="panel-meta" id="exit-count">0/5</span></div>
          <div class="objective-list" id="objective-list"></div>
        </div>
        <div class="panel">
          <div class="panel-head"><span>OBSTACLE LANES</span><span class="panel-meta" id="gap-count">0/8</span></div>
          <div class="gap-list" id="gap-list"></div>
        </div>
      </aside>

      <div class="hud-ticker" id="ticker"></div>

      <div class="hud-bottom">
        <div class="order-bar" id="order-bar">
          <button data-order="advance">ADVANCE</button>
          <button data-order="suppress">SUPPRESS</button>
          <button data-order="naval">NAVAL FIRE</button>
          <button data-order="air">AIR STRIKE</button>
          <button data-order="engineers">ENGINEERS</button>
        </div>
        <div class="hint" id="hint">Click a squad to select · right-click ground to move · drag to orbit</div>
      </div>

      <div class="cursor-label" id="cursor-label"></div>

      <div class="modal" id="modal-intro">
        <div class="modal-card briefing">
          <div class="modal-kicker">TOP SECRET · BIGOT · FORCE O</div>
          <h1>Operation Neptune</h1>
          <h2>Omaha Beach, 6 June 1944</h2>
          <div id="intro-body"></div>
          <div class="modal-actions">
            <button class="btn-primary" id="btn-begin">BEGIN THE ASSAULT</button>
            <button class="btn-ghost" id="btn-open-codex">ASSET LIBRARY</button>
            <button class="btn-ghost" id="btn-open-brief">FIELD NOTES</button>
          </div>
        </div>
      </div>

      <div class="modal hidden" id="modal-codex">
        <div class="modal-card codex">
          <div class="codex-head">
            <div>
              <div class="modal-kicker">REFERENCE · THE LIBRARY</div>
              <h2>Asset library</h2>
            </div>
            <button class="btn-icon" id="btn-codex-close">✕</button>
          </div>
          <div class="codex-body">
            <nav class="codex-nav" id="codex-nav"></nav>
            <div class="codex-grid" id="codex-grid"></div>
            <aside class="codex-detail" id="codex-detail">
              <div class="placeholder">Select an asset</div>
            </aside>
          </div>
        </div>
      </div>

      <div class="modal hidden" id="modal-end">
        <div class="modal-card debrief">
          <div class="modal-kicker">AFTER ACTION REPORT · 6 JUNE 1944</div>
          <h2 id="end-title">The beachhead</h2>
          <div id="end-body"></div>
          <div class="modal-actions">
            <button class="btn-primary" id="btn-restart">RUN IT AGAIN</button>
            <button class="btn-ghost" id="btn-end-codex">ASSET LIBRARY</button>
          </div>
        </div>
      </div>

      <div class="modal hidden" id="modal-brief">
        <div class="modal-card brief">
          <button class="btn-icon close-float" id="btn-brief-close">✕</button>
          <div class="modal-kicker">FIELD NOTES</div>
          <h2 id="brief-title">Situation</h2>
          <div id="brief-body"></div>
        </div>
      </div>
    `;
    this.cache = {};
    for (const id of ['clock-time', 'clock-phase', 'tide-fill', 'tide-val', 'morale-fill', 'morale-val',
      'us-count', 'unit-list', 'objective-list', 'exit-count', 'gap-list', 'gap-count',
      'ticker', 'hint', 'cursor-label', 'intro-body', 'end-body', 'end-title', 'codex-nav',
      'codex-grid', 'codex-detail', 'brief-body', 'brief-title']) {
      this.cache[id] = document.getElementById(id);
    }
    this.bind();
  }

  bind() {
    const g = this.game;
    document.getElementById('btn-begin').onclick = () => g.startFromIntro();
    document.getElementById('btn-open-codex').onclick = () => this.openCodex();
    document.getElementById('btn-open-brief').onclick = () => this.openBrief();
    document.getElementById('btn-codex-close').onclick = () => this.closeCodex();
    document.getElementById('btn-brief-close').onclick = () => document.getElementById('modal-brief').classList.add('hidden');
    document.getElementById('btn-codex').onclick = () => this.openCodex();
    document.getElementById('btn-table').onclick = () => g.openTable();
    document.getElementById('btn-end-codex').onclick = () => this.openCodex();
    document.getElementById('btn-restart').onclick = () => location.reload();
    document.getElementById('btn-pause').onclick = () => g.togglePause();
    document.getElementById('btn-sound').onclick = (e) => {
      const muted = g.toggleSound();
      e.currentTarget.textContent = muted ? '🔇' : '🔊';
    };
    for (const b of document.querySelectorAll('#speed-group button')) {
      b.onclick = () => {
        document.querySelectorAll('#speed-group button').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        g.setSpeed(Number(b.dataset.speed));
      };
    }
    for (const b of document.querySelectorAll('#order-bar button')) {
      b.onclick = () => g.order(b.dataset.order);
    }
    // unit list delegation
    this.cache['unit-list'].addEventListener('click', (e) => {
      const row = e.target.closest('[data-unit]');
      if (row) g.selectUnit(Number(row.dataset.unit));
    });
    this.cache['objective-list'].addEventListener('click', (e) => {
      const row = e.target.closest('[data-objective]');
      if (row) g.focusObjective(row.dataset.objective);
    });
  }

  setIntro() {
    const b = this.game.briefing;
    this.cache['intro-body'].innerHTML = `
      <p class="lead">${esc(b.lines[0])}</p>
      <p>${esc(b.lines[1])}</p>
      <p>${esc(b.lines[2])}</p>
      <ul class="brief-rules">${b.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      <div class="brief-meta">
        <span>H-HOUR 06:30</span><span>FIRST WAVE 8 LCVP</span><span>32 DD TANKS</span><span>15 WIDERSTANDSNESTER</span>
      </div>`;
  }

  openBrief() {
    const b = this.game.briefing;
    this.cache['brief-title'].textContent = b.title;
    this.cache['brief-body'].innerHTML = `
      <p class="lead">${esc(b.lines[0])}</p>
      <p>${esc(b.lines[1])}</p>
      <p>${esc(b.lines[2])}</p>
      <p>${esc(b.lines[3])}</p>
      <h3>How to fight this beach</h3>
      <ul class="brief-rules">${b.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      <h3>The day, as it happened</h3>
      <ol class="timeline">${SCHEDULE.map((e) => `<li><b>${e.t}</b><span>${esc(e.title)}</span></li>`).join('')}</ol>
    `;
    document.getElementById('modal-brief').classList.remove('hidden');
  }

  openCodex() {
    document.getElementById('modal-codex').classList.remove('hidden');
    if (!this.codexBuilt) { this.game.codex.mount(); this.codexBuilt = true; }
  }
  closeCodex() {
    document.getElementById('modal-codex').classList.add('hidden');
  }

  showEnd(result) {
    document.getElementById('modal-end').classList.remove('hidden');
    this.cache['end-title'].textContent = result.title;
    this.cache['end-body'].innerHTML = result.body;
  }

  update(battle, clock) {
    const s = battle.stats;
    this.cache['clock-time'].textContent = formatClock(clock.t);
    this.cache['clock-phase'].textContent = phaseName(clock.t);

    // tide: low water 05:25 → high 11:00 → low again 17:40
    const tide = tideLevel(clock.t);
    this.cache['tide-fill'].style.width = `${Math.round(tide * 100)}%`;
    this.cache['tide-val'].textContent = tide < 0.2 ? 'low' : tide > 0.8 ? 'high' : tide > 0.55 ? 'flood' : 'rising';

    const usSquads = battle.squads.filter((q) => q.alive && q.side === 'us');
    const morale = usSquads.length
      ? usSquads.reduce((a, q) => a + q.morale * (1 - q.suppression * 0.5), 0) / usSquads.length
      : 0.5;
    this.cache['morale-fill'].style.width = `${Math.round(morale * 100)}%`;
    this.cache['morale-val'].textContent = `${Math.round(morale * 100)}%`;

    this.cache['us-count'].textContent = `${s.usLanded} ASHORE · ${s.usCasualties} CAS`;
    const list = this.cache['unit-list'];
    const sel = this.game.selectedUnit;
    const rows = usSquads.slice(0, 14).map((q) => `
      <div class="unit-row ${sel && sel.id === q.id ? 'sel' : ''} ${q.suppression > 0.6 ? 'pinned' : ''}" data-unit="${q.id}">
        <span class="unit-name">${esc(q.unit || q.name)}</span>
        <span class="unit-men">${q.men}</span>
        <span class="unit-bar"><i style="width:${Math.round(q.strength * 100)}%"></i></span>
        <span class="unit-state">${q.state === 'wading' ? 'in surf' : q.state}</span>
      </div>`).join('') || '<div class="empty">No units ashore yet</div>';
    if (list.dataset.signature !== rows) { list.innerHTML = rows; list.dataset.signature = rows; }

    // objectives
    const objRows = battle.objectives.map((o) => {
      const nest = battle.emplacements.filter((e) => e.nestId === o.guardedBy);
      const nestAlive = nest.some((e) => e.alive);
      return `<div class="objective-row ${o.open ? 'open' : ''}" data-objective="${esc(o.id)}">
        <span class="obj-name">${esc(o.label)}</span>
        <span class="obj-guard">${o.open ? 'OPEN' : nestAlive ? o.guardedBy : 'cleared'}</span>
        <span class="obj-bar"><i style="width:${Math.round(o.progress * 100)}%"></i></span>
      </div>`;
    }).join('');
    if (this.cache['objective-list'].dataset.sig !== objRows) {
      this.cache['objective-list'].innerHTML = objRows;
      this.cache['objective-list'].dataset.sig = objRows;
    }
    const openCount = battle.objectives.filter((o) => o.open).length;
    this.cache['exit-count'].textContent = `${openCount}/5`;

    // gaps
    const gapRows = battle.gaps.map((g) => `<div class="gap-row ${g.cleared ? 'open' : ''}">
      <span class="gap-name">${esc(g.id)}</span>
      <span class="gap-bar"><i style="width:${Math.round(g.progress * 100)}%"></i></span>
    </div>`).join('');
    if (this.cache['gap-list'].dataset.sig !== gapRows) {
      this.cache['gap-list'].innerHTML = gapRows;
      this.cache['gap-list'].dataset.sig = gapRows;
    }
    this.cache['gap-count'].textContent = `${battle.gaps.filter((g) => g.cleared).length}/8`;

    // ticker (last 3 events)
    const evs = battle.events.slice(0, 3).map((e) => `
      <div class="ticker-row t-${e.type}"><b>${formatClock(e.t)}</b><span>${esc(e.text)}</span></div>`).join('');
    if (this.cache['ticker'].dataset.sig !== evs) {
      this.cache['ticker'].innerHTML = evs;
      this.cache['ticker'].dataset.sig = evs;
    }
  }

  setCursorLabel(text, x, y) {
    const el = this.cache['cursor-label'];
    if (!text) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.style.transform = `translate(${x + 16}px, ${y + 12}px)`;
    el.textContent = text;
  }

  hint(text) {
    this.cache['hint'].textContent = text;
  }
}

export function phaseName(t) {
  const h = t / 3600;
  if (h < 5.6) return 'Night run-in';
  if (h < 6.05) return 'Naval bombardment';
  if (h < 6.45) return 'Air attack · DD launch';
  if (h < 7.0) return 'H-Hour · first wave';
  if (h < 8.0) return 'Engineers · pinned on the shingle';
  if (h < 9.5) return 'Destroyers close the beach';
  if (h < 11.0) return 'Strongpoints falling';
  if (h < 13.0) return 'High water · follow-up waves';
  if (h < 15.5) return 'Breakout from the beach';
  if (h < 18.0) return 'Counter-attack at Colleville';
  return 'Dusk';
}

export function tideLevel(t) {
  // two tides: high 11:00, low 05:25 and 17:40
  const h = t / 3600;
  const high = 11.0, low1 = 5.42, low2 = 17.66;
  let p;
  if (h < high) p = (h - low1) / (high - low1);
  else p = 1 - (h - high) / (low2 - high);
  // ease it
  p = Math.min(1, Math.max(0, p));
  return p * p * (3 - 2 * p);
}

export { esc };
