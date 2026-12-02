export const $ = (sel, root = document) => root.querySelector(sel);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const sleep = ms => new Promise(r => setTimeout(r, ms));

let toastTimer;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/** Show a modal; buttons with data-act call actions[act]() and close it. */
export function modal(html, actions = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  wrap.onclick = e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    wrap.remove();
    actions[b.dataset.act]?.();
  };
  document.body.append(wrap);
  return wrap;
}
