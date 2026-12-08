// ---------------------------------------------------------------------------
// main.js — boot
// ---------------------------------------------------------------------------
import './styles.css';
import { Game } from './game.js';

function boot() {
  const app = document.getElementById('app');

  // boot screen
  const bootEl = document.createElement('div');
  bootEl.id = 'boot';
  bootEl.innerHTML = `
    <div class="boot-inner">
      <div class="boot-title">OPERATION NEPTUNE</div>
      <div class="boot-bar"><i id="boot-fill"></i></div>
      <div class="boot-status" id="boot-status">marshalling the assault group…</div>
    </div>`;
  document.body.appendChild(bootEl);

  const fill = document.getElementById('boot-fill');
  const status = document.getElementById('boot-status');
  const steps = [
    'assembling the asset library…',
    'surveying the tidal flat…',
    'laying the obstacle bands…',
    'pouring concrete for fifteen WNs…',
    'briefing the first wave…',
  ];
  let i = 0;
  const tick = setInterval(() => {
    fill.style.width = `${Math.min(100, (i + 1) * 20)}%`;
    status.textContent = steps[i] || 'ready';
    i++;
    if (i > steps.length) {
      clearInterval(tick);
      setTimeout(() => {
        bootEl.classList.add('done');
        setTimeout(() => bootEl.remove(), 900);
      }, 260);
    }
  }, 160);

  // build the game after the first paint so the boot screen shows
  requestAnimationFrame(() => {
    try {
      window.__game = new Game(app);
      console.info('[neptune] game ready');
    } catch (e) {
      console.error('[neptune] boot failure', e);
      status.textContent = `boot failure: ${e.message}`;
      const err = document.createElement('pre');
      err.style.cssText = 'position:fixed;bottom:0;left:0;right:0;max-height:40vh;overflow:auto;background:#200;color:#f99;font:10px monospace;padding:12px;z-index:9999';
      err.textContent = String(e.stack || e);
      document.body.appendChild(err);
    }
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
