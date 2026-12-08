// ---------------------------------------------------------------------------
// ui/codex.js — the asset library browser
//
// Category nav on the left, thumbnail grid in the middle, full data card on the
// right. Thumbnails are rendered live from the same builders the battle uses,
// so the library is self-verifying: if a card renders, the asset works.
// ---------------------------------------------------------------------------
import { ASSETS, CATEGORIES, getAsset, assetThumbnail } from '../assets/index.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Codex {
  constructor({ grid, nav, detail, onPick }) {
    this.grid = grid;
    this.nav = nav;
    this.detail = detail;
    this.onPick = onPick;
    this.active = CATEGORIES[0].id;
    this.thumbs = new Map();
    this.selectedId = null;
    this.filter = '';
  }

  mount() {
    this._buildNav();
    this._buildSearch();
    this._renderGrid();
    this._select('m4a1-sherman');
  }

  _buildNav() {
    const counts = {};
    for (const a of ASSETS) counts[a.category] = (counts[a.category] || 0) + 1;
    this.nav.innerHTML = CATEGORIES.map((c) => `
      <button class="codex-tab ${c.id === this.active ? 'active' : ''}" data-cat="${c.id}">
        <span class="tab-label">${esc(c.label)}</span>
        <span class="tab-count">${counts[c.id] || 0}</span>
        <span class="tab-blurb">${esc(c.blurb)}</span>
      </button>`).join('');
    this.nav.onclick = (e) => {
      const b = e.target.closest('[data-cat]');
      if (!b) return;
      this.active = b.dataset.cat;
      this.filter = '';
      const search = document.getElementById('codex-search');
      if (search) search.value = '';
      this._buildNav();
      this._renderGrid();
    };
  }

  _buildSearch() {
    const head = this.grid.parentElement.querySelector('.codex-grid-head');
    if (head) return;
    const div = document.createElement('div');
    div.className = 'codex-grid-head';
    div.innerHTML = `<input id="codex-search" type="search" placeholder="Search the library — “Tobruk”, “mine”, “DD”…" />
      <span class="codex-count" id="codex-count"></span>`;
    this.grid.parentElement.insertBefore(div, this.grid);
    div.querySelector('input').addEventListener('input', (e) => {
      this.filter = e.target.value.trim().toLowerCase();
      this._renderGrid();
    });
  }

  _renderGrid() {
    let list = ASSETS.filter((a) => a.category === this.active);
    if (this.filter) list = list.filter((a) => (a.name + a.note + JSON.stringify(a.data)).toLowerCase().includes(this.filter));
    this.grid.innerHTML = '';
    const counter = document.getElementById('codex-count');
    if (counter) counter.textContent = `${list.length} assets`;
    for (const a of list) {
      const card = document.createElement('button');
      card.className = 'codex-card';
      card.dataset.id = a.id;
      card.innerHTML = `<span class="card-img">${this.thumbs.has(a.id) ? `<img src="${this.thumbs.get(a.id)}" alt="">` : '<i class="spinner"></i>'}</span>
        <span class="card-name">${esc(a.name)}</span>`;
      card.onclick = () => this._select(a.id);
      this.grid.appendChild(card);
      if (!this.thumbs.has(a.id)) this._thumb(a.id, card.querySelector('.card-img'));
    }
    if (this.selectedId && !this.grid.querySelector(`[data-id="${this.selectedId}"]`)) {
      this._select(list[0]?.id);
    }
  }

  _thumb(id, holder) {
    // defer so the grid paints first, then render one thumbnail per frame
    requestAnimationFrame(() => setTimeout(() => {
      try {
        const url = assetThumbnail(id, 200);
        this.thumbs.set(id, url);
        if (holder.isConnected) holder.innerHTML = `<img src="${url}" alt="">`;
        this.onPick?.(id);
      } catch (e) {
        holder.innerHTML = '<i class="thumb-fail">—</i>';
      }
    }, 8));
  }

  _select(id) {
    if (!id) return;
    this.selectedId = id;
    for (const c of this.grid.querySelectorAll('.codex-card')) {
      c.classList.toggle('active', c.dataset.id === id);
    }
    const def = getAsset(id);
    if (!def) return;
    const rows = Object.entries(def.data).map(([k, v]) =>
      `<div class="data-row"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    this.detail.innerHTML = `
      <div class="detail-kicker">${esc(CATEGORIES.find((c) => c.id === def.category)?.label || '')}</div>
      <h3>${esc(def.name)}</h3>
      <div class="detail-thumb">${this.thumbs.has(id) ? `<img src="${this.thumbs.get(id)}" alt="">` : ''}</div>
      <p class="detail-note">${esc(def.note)}</p>
      <dl class="data-table">${rows}</dl>
      <div class="detail-source">Source: ${esc(def.source)}</div>
      ${def.buildVariant ? `<div class="detail-variant">This asset has a second state (${esc(def.variant || 'variant')}) used in the level.</div>` : ''}
    `;
  }
}
