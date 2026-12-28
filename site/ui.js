// Small DOM helpers shared by both tabs.
export const $ = (s) => document.querySelector(s);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const makeStore = (prefix) => ({
  get(k, d) { try { return JSON.parse(localStorage.getItem(prefix + k)) ?? d; } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem(prefix + k) : localStorage.setItem(prefix + k, JSON.stringify(v)); } catch { /* private mode */ } },
});
export const num = (x) => (x >= 100 ? Math.round(x).toLocaleString('en') : x >= 10 ? x.toFixed(1) : x >= 0.1 ? x.toFixed(2) : x >= 0.001 ? x.toFixed(3) : '<0.001');
export function showTip(text, x, y) {
  const t = $('#tip'); t.textContent = text; t.hidden = false;
  const b = t.getBoundingClientRect();
  t.style.left = `${Math.max(8, Math.min(x + 14, innerWidth - b.width - 8))}px`;
  t.style.top = `${y + 18 + b.height > innerHeight ? y - b.height - 12 : y + 18}px`;
}
