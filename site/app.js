import * as M from './model.js';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('rx.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem('rx.' + k) : localStorage.setItem('rx.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const num = (x) => (x >= 100 ? Math.round(x).toLocaleString('en') : x >= 10 ? x.toFixed(1) : x >= 0.1 ? x.toFixed(2) : x >= 0.001 ? x.toFixed(3) : '<0.001');
const oneIn = (r) => `1 in ${Math.round(1 / r).toLocaleString('en')}`;
const SLOT_NAME = { weapon: 'Weapon', offhand: 'Off-hand', body: 'Body armour', helmet: 'Helmet', gloves: 'Gloves', boots: 'Boots', amulet: 'Amulet', ring: 'Ring', belt: 'Belt' };
const KEYS = { str: 'Str', dex: 'Dex', int: 'Int', 'str/dex': 'Str / Dex', 'str/int': 'Str / Int', 'dex/int': 'Dex / Int' };
const METRIC = {
  ev: 'Divines per 100 exiles on average, including chase drops you may never see.',
  steadyEv: 'Divines per 100 exiles, with each unique counted only by its chance to show up at least once in 1,000 exiles.',
};

let prices, pool, tierFile, excFile, items;
let opts = { ...M.DEFAULTS, ...store.get('opts', {}) };
let exc, myTiers = store.get('tiers', {}), metric = store.get('metric', 'ev'), picked = null;
if (!METRIC[metric]) metric = 'ev';

async function json(f) { const r = await fetch(`data/${f}.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.json(); }

function rebuild() { items = M.buildItems(prices, pool, { ...tierFile.items, ...myTiers }); render(); }

function tradeUrl(slot, key) {
  const category = { weapon: 'weapon', offhand: 'armour.shield', body: 'armour.chest', helmet: 'armour.helmet', gloves: 'armour.gloves', boots: 'armour.boots' }[slot];
  const need = key.split('/');
  const req = Object.fromEntries(['str', 'dex', 'int'].map((a) => [a, need.includes(a) ? { min: 1 } : { max: 0 }]));
  const query = { status: { option: 'online' }, stats: [{ type: 'and', filters: [] }], filters: {
    type_filters: { filters: { category: { option: category }, rarity: { option: 'normal' }, ilvl: { min: 81 } } },
    equipment_filters: { filters: { rune_sockets: { min: slot === 'body' || slot === 'weapon' ? 3 : 2 } } },
    req_filters: { filters: req },
  } };
  return `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(prices.league)}?q=${encodeURIComponent(JSON.stringify({ query, sort: { price: 'asc' } }))}`;
}

function render() {
  const all = M.evaluateAll(items, exc, opts);
  const win = M.best(all, metric);
  const sel = all.find((c) => picked && c.gear === picked.gear && c.attr === picked.attr) ?? win;
  const at = (g, a) => all.find((c) => c.gear === g && c.attr === a);
  const per100 = (x) => x * 100;

  // Verdict
  $('#pickGear').textContent = M.GEAR[win.gear].label;
  document.querySelectorAll('[data-gear]').forEach((e) => (e.textContent = M.GEAR[win.gear].label.toLowerCase()));
  const gears = Object.keys(M.GEAR).filter((g) => g !== win.gear).map((g) => at(g, win.attr)).sort((a, b) => b[metric] - a[metric]);
  const attrs = Object.keys(M.ATTRS).filter((a) => a !== win.attr).map((a) => at(win.gear, a)).sort((a, b) => b[metric] - a[metric]);
  const pct = (a, b) => `${Math.round((a / b - 1) * 100)}%`;
  const attrGap = win[metric] / attrs[0][metric] - 1;
  // Within 2% the model cannot separate them, so name every tied option.
  const tied = [win, ...attrs.filter((c) => win[metric] / c[metric] - 1 < 0.02)].map((c) => M.ATTRS[c.attr]);
  $('#pickAttr').textContent = tied.length === 3 ? 'Any' : tied.join(' or ');
  document.querySelectorAll('[data-attr]').forEach((e) => (e.textContent = tied.join(' or ')));
  const sim = M.simulate(win, { ...opts, exiles: 100 });
  const top = win.rows.slice(0, 2);
  $('#why').replaceChildren(
    el('li', { textContent: `Gear: ${M.GEAR[win.gear].label.toLowerCase()} earns ${pct(win[metric], gears[0][metric])} more than ${M.GEAR[gears[0].gear].label.toLowerCase()} and ${pct(win[metric], gears[1][metric])} more than ${M.GEAR[gears[1].gear].label.toLowerCase()}.` }),
    el('li', { textContent: `Alignment: ${tied.length > 1 ? 'a tie. ' : attrGap < 0.05 ? 'close to a toss-up. ' : ''}${M.ATTRS[win.attr]} is ${attrGap < 0.01 ? 'under 1%' : pct(win[metric], attrs[0][metric])} ahead of ${M.ATTRS[attrs[0].attr]}, and exceptional base prices can flip it.` }),
    el('li', { textContent: `${top[0].name} and ${top[1].name} make up ${Math.round((top[0].ev + top[1].ev) / win.ev * 100)}% of the average. Without a lucky drop, expect about ${num(sim.median)} div per 100 exiles rather than ${num(per100(win.ev))}.` }),
  );

  // Grid
  document.querySelectorAll('[data-metric]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.metric === metric));
  $('#metricNote').textContent = METRIC[metric] + ' Select a setup to see what drives it.';
  const max = win[metric], min = Math.min(...all.map((c) => c[metric]));
  $('#grid').replaceChildren(
    el('thead', {}, el('tr', {}, el('td'), ...Object.values(M.ATTRS).map((a) => el('th', { scope: 'col', textContent: a })))),
    el('tbody', {}, ...Object.keys(M.GEAR).map((g) => el('tr', {}, el('th', { scope: 'row', textContent: M.GEAR[g].label }),
      ...Object.keys(M.ATTRS).map((a) => {
        const c = at(g, a), t = max > min ? (c[metric] - min) / (max - min) : 1;
        const b = el('button', { textContent: num(per100(c[metric])), className: c === win ? 'win' : '', onclick: () => { picked = { gear: g, attr: a }; render(); $(`#grid [data-k="${g}-${a}"]`)?.focus(); } });
        b.dataset.k = `${g}-${a}`;
        b.style.background = `rgba(var(--rgb),${(0.06 + 0.36 * t).toFixed(2)})`;
        b.setAttribute('aria-pressed', c === sel);
        if (c === win) b.append(el('small', { textContent: 'best' }));
        return el('td', {}, b);
      })))),
  );

  // Drivers
  $('#driversTitle').textContent = `What pays in ${M.GEAR[sel.gear].label} + ${M.ATTRS[sel.attr]}`;
  $('#driversNote').textContent = 'Average divines per 100 exiles from each source.';
  const rows = sel.rows.slice(0, 9).map((r) => ({ name: r.name, v: per100(r.ev), tip: `${r.name} (${SLOT_NAME[r.slot].toLowerCase()})\nPrice: ${num(r.div)} div\nDrops: ${oneIn(r.rate)} exiles\nListings: ${r.listings.toLocaleString('en')}${r.listings >= M.LISTING_CAP ? ' or more' : ''}\nRarity: ${r.tier ?? 'estimated from listings'}` }));
  rows.push({ name: 'All other uniques', v: per100(sel.rows.slice(9).reduce((a, r) => a + r.ev, 0)), tip: `${sel.rows.length - 9} more uniques` });
  if (sel.excEv > 0) rows.push({ name: 'Exceptional bases', v: per100(sel.excEv), tip: 'From the prices entered below' });
  const top1 = Math.max(...rows.map((r) => r.v));
  $('#bars').replaceChildren(...rows.map((r) => {
    const fill = el('i'); fill.style.width = `calc((100% - 64px) * ${r.v / top1})`;
    const row = el('div', { className: 'bar', tabIndex: 0 }, el('span', { className: 'n', textContent: r.name }), el('span', { className: 'track' }, fill, el('span', { textContent: num(r.v) })));
    row.setAttribute('aria-label', `${num(r.v)} divines per 100 exiles. ${r.tip.replaceAll('\n', '. ')}`);
    row.onpointermove = (e) => showTip(r.tip, e.clientX, e.clientY);
    row.onfocus = () => { const b = row.getBoundingClientRect(); showTip(r.tip, b.left + b.width / 2, b.bottom); };
    row.onpointerleave = row.onblur = () => ($('#tip').hidden = true);
    return row;
  }));
  const R = (t) => el('td', { className: 'r', textContent: t });
  $('#allRows').replaceChildren(
    el('thead', {}, el('tr', {}, ...['Unique', 'Slot', 'Price (div)', 'Exiles per drop', 'Listings', 'Rarity', 'Div / 100'].map((t, i) => el('th', { scope: 'col', textContent: t, className: [2, 3, 4, 6].includes(i) ? 'r' : '' })))),
    el('tbody', {}, ...sel.rows.map((r) => el('tr', {}, el('th', { scope: 'row', textContent: r.name }), el('td', { textContent: SLOT_NAME[r.slot] }),
      R(r.trusted ? num(r.div) : `${num(r.div)} (too few listings)`), R(Math.round(1 / r.rate).toLocaleString('en')), R(r.listings.toLocaleString('en') + (r.listings >= M.LISTING_CAP ? '+' : '')), el('td', { textContent: r.tier ?? 'estimated' }), R(num(per100(r.ev)))))),
  );

  const out = items.filter((i) => i.status !== 'world').sort((a, b) => b.div - a.div);
  $('#outSummary').textContent = `${out.length} uniques left out, and why`;
  $('#outRows').replaceChildren(
    el('thead', {}, el('tr', {}, ...['Unique', 'Price (div)', 'Where it comes from'].map((t, i) => el('th', { scope: 'col', textContent: t, className: i === 1 ? 'r' : '' })))),
    el('tbody', {}, ...out.map((i) => el('tr', {}, el('th', { scope: 'row', textContent: i.name }), R(num(i.div)), el('td', { textContent: i.why })))),
  );

  // Alignment break-even, on the average measure
  const evWin = M.best(all.filter((c) => c.gear === win.gear), 'ev').attr;
  const flips = Object.keys(M.ATTRS).filter((a) => a !== evWin).map((a) => [a, M.breakEven(items, exc, opts, win.gear, evWin, a)]);
  $('#breakEven').textContent = `On the average measure ${M.ATTRS[evWin]} leads. ` + flips.map(([a, p]) => (p == null ? `No price makes ${M.ATTRS[a]} win.` : `${M.ATTRS[a]} takes over if good pure-${M.ATTRS[a]} bases average more than ${num(p)} div.`)).join(' ');

  // Robustness
  const rb = M.robustness(items, exc, opts);
  const noBelts = M.best(M.evaluateAll(items, exc, { ...opts, beltsAreJewellery: !opts.beltsAreJewellery }), metric);
  const n = (o, k) => o[k] ?? 0;
  $('#robust').textContent = `${M.GEAR[win.gear].label} wins in ${n(rb.gear, win.gear)} of ${rb.total} combinations of rarity weights, drop pool rules and income measures; ${M.ATTRS[win.attr]} wins in ${n(rb.attr, win.attr)}. ` +
    (opts.beltsAreJewellery ? `If belts did not count as jewellery, the pick would be ${M.GEAR[noBelts.gear].label.toLowerCase()}.` : `If belts did count as jewellery, the pick would be ${M.GEAR[noBelts.gear].label.toLowerCase()}.`);

  const reported = items.filter((i) => i.tier).length, mine = Object.keys(myTiers).length;
  $('#tierCount').textContent = `${reported} uniques use a reported class${mine ? `, including ${mine} you added` : ''}.`;
}

function showTip(text, x, y) {
  const t = $('#tip'); t.textContent = text; t.hidden = false;
  const b = t.getBoundingClientRect();
  t.style.left = `${Math.max(8, Math.min(x + 14, innerWidth - b.width - 8))}px`;
  t.style.top = `${y + 18 + b.height > innerHeight ? y - b.height - 12 : y + 18}px`;
}

function buildExc() {
  $('#exc').replaceChildren(
    el('thead', {}, el('tr', {}, el('td'), ...Object.values(KEYS).map((k) => el('th', { scope: 'col', textContent: k })))),
    el('tbody', {}, ...M.EXC_SLOTS.map((s) => el('tr', {}, el('th', { scope: 'row', textContent: SLOT_NAME[s] }), ...Object.keys(KEYS).map((k) => {
      const label = `${SLOT_NAME[s]}, ${KEYS[k]}`;
      const input = el('input', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', value: exc[s]?.[k] ?? '', oninput() {
        const v = parseFloat(this.value); (exc[s] ??= {})[k] = v > 0 ? v : undefined; store.set('exc', exc); render();
      } });
      input.setAttribute('aria-label', `${label} price in divines`);
      const a = el('a', { href: tradeUrl(s, k), target: '_blank', rel: 'noreferrer', textContent: '↗', title: 'Search on trade' });
      a.setAttribute('aria-label', `Search trade for ${label}`);
      return el('td', {}, el('div', { className: 'cell' }, input, a));
    })))),
  );
}

const FIELDS = [
  ['baseUnique', 'pct', 'Chance per slot to be unique (%)', 'Before atlas bonuses. Not published; scales uniques in every setup.'],
  ['baseExceptional', 'pct', 'Chance per slot of a sellable exceptional base (%)', 'Before Famous Locals. Not published.'],
  ['rarityMode', { tiers: 'Reported class, else listings', supply: 'Listings only' }, 'Rarity source', 'Listings alone overrate chase items that many people chance for.'],
  ['mythicWeight', { '': '25 (default)', 10: '10', 113: '113' }, 'Mythic weight, where common is 1,000', 'Orb of Chance reports range from about 10 to 113.'],
  ['poolMode', { slot: 'Each slot rolls its own unique', global: 'All slots share one pool' }, 'How uniques are picked', ''],
  ['beltsAreJewellery', 'bool', 'Belts count as jewellery', ''],
  ['dressed', 'bool', 'Dressed in Fineries taken', ''],
  ['famous', 'bool', 'Famous Locals taken', ''],
];
function buildOpts() {
  $('#opts').replaceChildren(...FIELDS.map(([k, type, label, hint]) => {
    const set = (v) => { opts = { ...opts, [k]: v }; const d = Object.fromEntries(FIELDS.map(([f]) => [f, opts[f]]).filter(([f, x]) => x !== M.DEFAULTS[f])); store.set('opts', d); render(); };
    if (type === 'bool') return el('label', { className: 'chk' }, el('input', { type: 'checkbox', checked: opts[k], onchange() { set(this.checked); } }), label);
    let input;
    if (type === 'pct') input = el('input', { type: 'number', min: 0, max: 100, step: 'any', value: +(opts[k] * 100).toPrecision(6), oninput() { const v = parseFloat(this.value); if (v > 0 && v <= 100) set(v / 100); } });
    else {
      input = el('select', { onchange() { set(k === 'mythicWeight' ? (this.value ? Number(this.value) : null) : this.value); } }, ...Object.entries(type).map(([v, t]) => el('option', { value: v, textContent: t })));
      input.value = opts[k] ?? '';
    }
    return el('label', {}, label, input, el('small', { textContent: hint }));
  }));
}

$('#opts').onsubmit = (e) => e.preventDefault();
document.querySelectorAll('[data-metric]').forEach((b) => (b.onclick = () => { metric = b.dataset.metric; store.set('metric', metric); picked = null; render(); }));
$('#optsReset').onclick = () => { opts = { ...M.DEFAULTS }; store.set('opts', null); buildOpts(); render(); };
$('#excClear').onclick = () => { exc = {}; store.set('exc', exc); buildExc(); render(); };
$('#excReset').onclick = () => { exc = structuredClone(excFile.prices); store.set('exc', null); buildExc(); render(); };
$('#tierAdd').onclick = () => {
  const found = M.parseTiers($('#tierText').value, items.map((i) => i.name)), n = Object.keys(found).length;
  $('#tierMsg').textContent = n ? `Read ${n} tier${n === 1 ? '' : 's'}.` : 'No line had both a known unique and a tier.';
  if (n) { myTiers = { ...myTiers, ...found }; store.set('tiers', myTiers); rebuild(); }
};
$('#tierClear').onclick = () => { myTiers = {}; store.set('tiers', null); $('#tierMsg').textContent = 'Removed.'; rebuild(); };

try {
  [prices, pool, tierFile, excFile] = await Promise.all(['prices', 'drop-pool', 'rarity-tiers', 'exceptional-prices'].map(json));
  exc = store.get('exc', null) ?? structuredClone(excFile.prices);
  const h = (Date.now() - new Date(prices.fetchedAt)) / 36e5;
  const age = h < 1 ? 'under an hour ago' : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`;
  $('#stamp').textContent = `${prices.league} · prices from ${age} · 1 div = ${Math.round(prices.rates.exalted)} ex`;
  buildExc(); buildOpts(); rebuild();
  $('#main').hidden = false;
} catch (e) {
  $('#stamp').textContent = `Could not load the price data (${e.message}). Reload to try again.`;
}
