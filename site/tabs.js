// Tabs, remembered in the address (#spirits) so each can be linked to. The tab id also picks the palette in style.css.
import { $ } from './ui.js';

const SITE = 'PoE2 Farming Optimizer';
const TABS = { exiles: 'Rogue Exiles', spirits: 'Azmeri Spirits', atlas: 'Atlas Tree', tablets: 'Tablets' };
const ids = Object.keys(TABS);

function show(id) {
  for (const t of ids) {
    $(`#panel-${t}`).hidden = t !== id;
    $(`#tab-${t}`).setAttribute('aria-selected', t === id);
    $(`#tab-${t}`).tabIndex = t === id ? 0 : -1;
  }
  document.documentElement.dataset.tab = id;
  document.title = `${TABS[id]} · ${SITE}`;
  $('#tip').hidden = true;
  dispatchEvent(new CustomEvent('tabshown', { detail: id })); // the atlas tab reads the other tabs' settings each time it opens
}
const current = () => (ids.includes(location.hash.slice(1)) ? location.hash.slice(1) : ids[0]);
function go(id) { if (id !== current()) history.pushState(null, '', id === ids[0] ? location.pathname + location.search : `#${id}`); show(id); }

for (const [i, t] of ids.entries()) {
  $(`#tab-${t}`).onclick = () => go(t);
  $(`#tab-${t}`).onkeydown = (e) => {
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 }[e.key];
    if (n == null) return;
    e.preventDefault();
    const next = ids[(n + ids.length) % ids.length];
    go(next); $(`#tab-${next}`).focus();
  };
}
addEventListener('popstate', () => show(current()));
addEventListener('hashchange', () => show(current()));
show(current());
