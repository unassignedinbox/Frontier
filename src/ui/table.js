// ---------------------------------------------------------------------------
// ui/table.js — the tactical table (map + timeline)
//
// A top-down SVG chart of the whole beach: obstacle bands, strongpoints, exits,
// landing waves and the current position of every unit. Also hosts the day's
// timeline so you can jump back into any phase of 6 June.
// ---------------------------------------------------------------------------
import { STRONGPOINTS, OBSTACLE_BANDS, OBJECTIVES, CLEARANCE_GAPS, FIRE_SUPPORT } from '../map/level.js';
import { SCHEDULE, clockToSeconds, formatClock } from '../sim/clock.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class TacticalTable {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('modal-table');
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.id = 'modal-table';
      this.el.className = 'modal hidden';
      document.body.appendChild(this.el);
    }
    this.built = false;
  }

  open() {
    this.el.classList.remove('hidden');
    if (!this.built) this.build();
    this.sync();
  }
  close() { this.el.classList.add('hidden'); }

  build() {
    this.el.innerHTML = `
      <div class="modal-card table-card">
        <div class="codex-head">
          <div>
            <div class="modal-kicker">COMMAND POST · 6 JUNE 1944</div>
            <h2>The tactical table</h2>
          </div>
          <button class="btn-icon" id="btn-table-close">✕</button>
        </div>
        <div class="table-body">
          <div class="map-wrap">
            <svg id="beach-map" viewBox="-660 -1100 1140 1500" preserveAspectRatio="xMidYMid meet"></svg>
            <div class="map-legend">
              <span><i class="sw sw-us"></i>US squads</span>
              <span><i class="sw sw-de"></i>Strongpoints</span>
              <span><i class="sw sw-ob"></i>Obstacle bands</span>
              <span><i class="sw sw-exit"></i>Exits</span>
              <span><i class="sw sw-ship"></i>Fire support</span>
            </div>
          </div>
          <div class="table-side">
            <div class="panel-head"><span>THE DAY</span><span class="panel-meta" id="table-clock">05:35</span></div>
            <div class="table-timeline" id="table-timeline"></div>
          </div>
        </div>
      </div>`;
    document.getElementById('btn-table-close').onclick = () => this.close();
    this.svg = document.getElementById('beach-map');
    this._drawBase();
    this._drawTimeline();
    this.built = true;
  }

  _drawBase() {
    const svg = this.svg;
    const ns = 'http://www.w3.org/2000/svg';
    const add = (tag, attrs, parent = svg) => {
      const e = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      parent.appendChild(e);
      return e;
    };
    // sea
    add('rect', { x: -660, y: -1100, width: 1140, height: 1100, fill: '#243a40', opacity: 0.85 });
    // tidal flat
    add('rect', { x: -660, y: 0, width: 1140, height: 116, fill: '#a4936f', opacity: 0.9 });
    // flats
    add('rect', { x: -660, y: 116, width: 1140, height: 184, fill: '#8a8a5e', opacity: 0.85 });
    // bluffs
    add('polygon', {
      points: '-660,300 480,300 480,420 300,470 150,430 -60,480 -290,430 -520,480 -660,440',
      fill: '#5c6135', opacity: 0.9,
    });
    // obstacle bands
    for (const b of OBSTACLE_BANDS) {
      add('line', { x1: -620, y1: b.z, x2: 470, y2: b.z, stroke: '#b9a06a', 'stroke-width': 2, 'stroke-dasharray': b.id === 'hedgehogs' ? '' : '6 6', opacity: 0.8 });
    }
    // gaps
    for (const g of CLEARANCE_GAPS) {
      add('line', { x1: g.x, y1: -262, x2: g.x, y2: -132, stroke: '#7fd4a0', 'stroke-width': 2, opacity: 0.5, 'data-gap': g.id });
    }
    // exits
    for (const o of OBJECTIVES) {
      const c = add('circle', { cx: o.x, cy: o.z, r: 14, fill: 'none', stroke: '#7fd4a0', 'stroke-width': 2, 'data-exit': o.id });
      const t = add('text', { x: o.x, y: o.z - 22, fill: '#cfe8d8', 'font-size': 15, 'text-anchor': 'middle' });
      t.textContent = o.name;
    }
    // strongpoints
    const spGroup = add('g', {});
    for (const sp of STRONGPOINTS) {
      const size = 8 + sp.difficulty * 14;
      add('polygon', {
        points: `${sp.x},${sp.z - size} ${sp.x + size},${sp.z} ${sp.x},${sp.z + size} ${sp.x - size},${sp.z}`,
        fill: sp.anchor ? '#d8643c' : '#b4503a', stroke: '#2a1a12', opacity: 0.9, 'data-nest': sp.id,
      }, spGroup);
      const t = add('text', { x: sp.x, y: sp.z + 4, fill: '#f3e4d0', 'font-size': 11, 'text-anchor': 'middle' }, spGroup);
      t.textContent = sp.id.replace('WN-', '');
    }
    // ships
    for (const s of FIRE_SUPPORT) {
      add('polygon', {
        points: `${s.x},${s.z - 16} ${s.x + 8},${s.z} ${s.x},${s.z + 16} ${s.x - 8},${s.z}`,
        fill: '#8aa0a8', opacity: 0.82, 'data-ship': s.id,
      });
    }
    // labels
    const l1 = add('text', { x: -640, y: -960, fill: '#9fb4b8', 'font-size': 20 });
    l1.textContent = 'THE CHANNEL';
    const l2 = add('text', { x: -640, y: -60, fill: '#d8c9a3', 'font-size': 16 });
    l2.textContent = 'TIDAL FLAT · obstacle bands';
    const l3 = add('text', { x: -640, y: 270, fill: '#c6d0a8', 'font-size': 16 });
    l3.textContent = 'THE BLUFFS · Widerstandsnester';
    // unit layer
    this.unitLayer = add('g', { id: 'unit-layer' });
    this.fireLayer = add('g', { id: 'fire-layer' });
  }

  _drawTimeline() {
    const tl = document.getElementById('table-timeline');
    tl.innerHTML = SCHEDULE.map((e) => `
      <button class="tl-row" data-t="${esc(e.t)}">
        <span class="tl-time">${esc(e.t)}</span>
        <span class="tl-title">${esc(e.title)}</span>
        <span class="tl-text">${esc(e.text)}</span>
      </button>`).join('');
    tl.onclick = (e) => {
      const b = e.target.closest('[data-t]');
      if (!b) return;
      this.game.jumpTo(clockToSeconds(b.dataset.t));
      this.sync();
    };
  }

  sync() {
    if (!this.built) return;
    const battle = this.game.battle;
    if (!battle) return;
    document.getElementById('table-clock').textContent = formatClock(this.game.clock.t);
    const layer = this.unitLayer;
    layer.innerHTML = '';
    const ns = 'http://www.w3.org/2000/svg';
    const add = (tag, attrs) => {
      const e = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      layer.appendChild(e);
      return e;
    };
    for (const sq of battle.squads) {
      if (!sq.alive || sq.state === 'sea') continue;
      add('circle', {
        cx: sq.x, cy: sq.z, r: 3 + Math.min(4, sq.men / 8),
        fill: sq.side === 'us' ? '#7fd4a0' : '#e07a4c', opacity: sq.suppression > 0.6 ? 0.5 : 0.95,
      });
    }
    for (const v of battle.vehicles) {
      if (!v.alive) continue;
      add('rect', { x: v.x - 6, y: v.z - 4, width: 12, height: 8, fill: '#9fe0b0', opacity: 0.85 });
    }
    for (const c of battle.crafts) {
      if (!c.alive) continue;
      add('polygon', {
        points: `${c.x},${c.z - 9} ${c.x + 5},${c.z + 6} ${c.x - 5},${c.z + 6}`,
        fill: '#b9c9c4', opacity: 0.9,
      });
    }
    // objective states
    for (const o of battle.objectives) {
      const el = this.svg.querySelector(`[data-exit="${o.id}"]`);
      if (el) {
        el.setAttribute('fill', o.open ? 'rgba(127,212,160,0.55)' : 'none');
        el.setAttribute('stroke', o.open ? '#a8f0c0' : '#7fd4a0');
      }
    }
    for (const g of battle.gaps) {
      const el = this.svg.querySelector(`[data-gap="${g.id}"]`);
      if (el) {
        el.setAttribute('stroke', g.cleared ? '#eaf7b0' : g.progress > 0 ? '#a8d4a0' : '#6a7a5a');
        el.setAttribute('stroke-width', g.cleared ? 4 : 2);
      }
    }
  }
}
