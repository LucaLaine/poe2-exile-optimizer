import * as S from './spirits-model.js';
import { $, el, makeStore, num, showTip } from './ui.js';

const store = makeStore('az.');
const pct = (a, b) => `${Math.round((a / b - 1) * 100)}%`;
const oneIn = (r) => `1 in ${Math.round(1 / r).toLocaleString('en')}`;
const TYPE_NAME = { ...S.TYPES, sacred: 'Sacred' };
const FEEDER_PICK = 'Anoint in Blood with a Bloodbound Feeder';

let data, snap, prices, picked = null;
let opts = { ...S.DEFAULTS, ...store.get('opts', {}) };

async function json(f) { const r = await fetch(`data/${f}.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.json(); }
const names = (keys, labels) => (keys.length === Object.keys(labels).length ? 'Any' : keys.map((k) => labels[k]).join(' or '));
const th = (t, right) => el('th', { scope: 'col', textContent: t, className: right ? 'r' : '' });
const R = (t) => el('td', { className: 'r', textContent: t });

function render() {
  const all = S.evaluateAll(data, prices, opts), win = all[0];
  const at = (type, biome) => all.find((c) => c.type === type && c.biome === biome && c.sap === win.sap);
  const sel = picked ? at(picked.type, picked.biome) : win;
  const types = S.tied(all, 'type'), biomes = S.tied(all, 'biome'), saps = S.tied(all, 'sap');
  const values = S.spiritValues(data, prices, opts).filter((s) => s.weight || opts.primate).sort((a, b) => b.ev - a.ev);
  const f = S.feeder(data, prices, win, opts, snap.tablet);

  // Verdict
  $('#spType').textContent = names(types, S.TYPES);
  $('#spBiome').textContent = names(biomes, S.BIOMES);
  $('#spSap').textContent = names(saps, S.SAPS);
  const feederPays = f.perMap > f.spirits && f.tabletDiv != null && f.perTablet > f.tabletDiv;
  $('#spTablet').textContent = feederPays ? FEEDER_PICK : 'None needed';
  document.querySelectorAll('[data-sp-type]').forEach((e) => (e.textContent = names(types, S.TYPES)));
  document.querySelectorAll('[data-sp-sap]').forEach((e) => (e.textContent = names(saps, S.SAPS)));

  const rivals = Object.keys(S.TYPES).filter((t) => t !== win.type).map((t) => S.bestWith(all, 'type', t)).sort((a, b) => b.ev - a.ev);
  const key = S.keyIdol(data, win), floor = key && prices.get(key) ? S.breakEven(data, prices, opts, key) : null;
  const sacred = win.rows.filter((r) => ['rabbit', 'fox'].includes(r.spirit)).reduce((a, r) => a + r.ev, 0) / win.ev;
  const withApe = S.evaluateAll(data, prices, { ...opts, primate: true })[0];
  $('#spWhy').replaceChildren(
    ...(feederPays ? [el('li', { textContent: `Tablet: at ${num(opts.batsPerMap)} Bat Idols a map, a Bloodbound Feeder brings about ${num(f.perMap)} div per map. The idols from ${opts.spiritsPerMap} ordinary spirits bring about ${num(f.spirits)}. This is where most of the money is, but the number of Bat Idols per map is a rough estimate.` })] : []),
    el('li', { textContent: `Type: ${types.length > 1 ? 'a tie. ' : ''}${S.TYPES[win.type]} earns ${pct(win.ev, rivals[0].ev)} more than ${S.TYPES[rivals[0].type]} and ${pct(win.ev, rivals[1].ev)} more than ${S.TYPES[rivals[1].type]}.` +
      (floor != null ? ` That rests on ${key} at ${num(prices.get(key).div)} div; below about ${num(floor)} div another type wins.` : '') }),
    el('li', { textContent: `Sacred spirits, the orange ones, are ${Math.round(win.sacredShare * 100)}% of spirits and ${Math.round(sacred * 100)}% of the idol income. Never skip one.` }),
    ...(opts.primate ? [] : [el('li', { textContent: `Ignore the price of Idol of Ralakesh, Idol of Greust and Primate Idol. Only the Spirit of the Primate drops them, and patch 1.0.1 switched it off. If it returns, ${S.TYPES[withApe.type]} would be the pick at today's prices, though those would fall.` })]),
  );
  const covers = f.div ? Math.ceil(f.tabletDiv / f.div) : Infinity;
  $('#spFeeder').textContent = (f.div ? `A Bat Idol sells for ${num(f.div)} div. ` : 'Bat Idol has no reliable price right now. ') +
    (f.matchBats ? `One in every ${Math.round(1 / f.matchBats)} maps is enough to match the idols from ordinary spirits. ` : '') +
    (f.div && f.tabletDiv != null ? `Anoint in Blood lasts ${data.feeder.tabletUses} maps and is listed around ${num(f.tabletDiv)} div, so ${covers === 1 ? 'one Bat Idol covers it' : `it takes ${covers} Bat Idols to cover it`}. At the drop rate set below, those ${data.feeder.tabletUses} maps bring about ${num(f.perTablet)} div.` : '');

  // Grid
  $('#spGridNote').textContent = `Divines per 100 spirits, idols only, with Sacred Sap on ${S.SAPS[win.sap]}. Select a cell to see what drives it.`;
  const cells = all.filter((c) => c.sap === win.sap).map((c) => c.ev), max = Math.max(...cells), min = Math.min(...cells);
  const cols = Object.keys(S.BIOMES);
  $('#spGrid').replaceChildren(
    el('thead', {}, el('tr', {}, el('td'), ...cols.map((b) => el('th', { scope: 'col', textContent: S.BIOMES[b] })))),
    el('tbody', {}, ...Object.keys(S.TYPES).map((t) => el('tr', {}, el('th', { scope: 'row', textContent: S.TYPES[t] }), ...cols.map((b) => {
      const c = at(t, b), k = `${t}-${b}`;
      const btn = el('button', { textContent: num(c.ev), className: c === win ? 'win' : '', onclick: () => { picked = { type: t, biome: b }; render(); $(`#spGrid [data-k="${k}"]`)?.focus(); } });
      btn.dataset.k = k;
      btn.style.background = `rgba(var(--rgb),${(0.06 + 0.36 * (max > min ? (c.ev - min) / (max - min) : 1)).toFixed(2)})`;
      btn.setAttribute('aria-pressed', c === sel);
      if (c === win) btn.append(el('small', { textContent: 'best' }));
      return el('td', {}, btn);
    })))),
  );

  // Drivers
  const spirit = (id) => data.spirits.find((s) => s.id === id).name;
  $('#spDriversTitle').textContent = `What pays with ${S.TYPES[sel.type]} spirits in ${S.BIOMES[sel.biome]} maps`;
  const bars = sel.rows.slice(0, 8).map((r) => ({ name: r.name, v: r.ev, tip: `${r.name} (Spirit of the ${spirit(r.spirit)})\nPrice: ${num(r.div)} div\nDrops: ${oneIn(r.rate)} spirits\nTraded: ${Math.round(prices.get(r.name)?.trades ?? 0).toLocaleString('en')} a day` }));
  const rest = sel.rows.slice(8);
  bars.push({ name: 'All other idols', v: rest.reduce((a, r) => a + r.ev, 0), tip: `${rest.length} more idols` });
  const top = Math.max(...bars.map((b) => b.v)) || 1;
  $('#spBars').replaceChildren(...bars.map((b) => {
    const fill = el('i'); fill.style.width = `calc((100% - 64px) * ${b.v / top})`;
    const row = el('div', { className: 'bar', tabIndex: 0 }, el('span', { className: 'n', textContent: b.name }), el('span', { className: 'track' }, fill, el('span', { textContent: num(b.v) })));
    row.setAttribute('aria-label', `${num(b.v)} divines per 100 spirits. ${b.tip.replaceAll('\n', '. ')}`);
    row.onpointermove = (e) => showTip(b.tip, e.clientX, e.clientY);
    row.onfocus = () => { const q = row.getBoundingClientRect(); showTip(b.tip, q.left + q.width / 2, q.bottom); };
    row.onpointerleave = row.onblur = () => ($('#tip').hidden = true);
    return row;
  }));
  $('#spRows').replaceChildren(
    el('thead', {}, el('tr', {}, th('Idol'), th('Spirit'), th('Price (div)', 1), th('Spirits per drop', 1), th('Traded a day', 1), th('Div / 100', 1))),
    el('tbody', {}, ...sel.rows.filter((r) => r.rate > 0).map((r) => el('tr', {}, el('th', { scope: 'row', textContent: r.name }), el('td', { textContent: spirit(r.spirit) }),
      R(r.div == null ? 'no price' : r.trusted ? num(r.div) : `${num(r.div)} (too few trades)`), R(Math.round(1 / r.rate).toLocaleString('en')), R(Math.round(prices.get(r.name)?.trades ?? 0).toLocaleString('en')), R(num(r.ev))))),
  );
  const out = S.leftOut(data, prices, opts);
  $('#spOutSummary').textContent = `${out.length} idols left out, and why`;
  $('#spOut').replaceChildren(
    el('thead', {}, el('tr', {}, th('Idol'), th('Price (div)', 1), th('Where it comes from'))),
    el('tbody', {}, ...out.map((i) => el('tr', {}, el('th', { scope: 'row', textContent: i.name }), R(num(i.div)), el('td', { textContent: i.why })))),
  );

  // Worth per spirit
  $('#spWorth').replaceChildren(
    el('thead', {}, el('tr', {}, th('Spirit'), th('Type'), th('Div each', 1), th('Mostly from'))),
    el('tbody', {}, ...values.map((s) => el('tr', {}, el('th', { scope: 'row', textContent: s.name }), el('td', { textContent: TYPE_NAME[s.type] }), R(num(s.ev)),
      el('td', { textContent: [...s.rows].sort((a, b) => b.ev - a.ev)[0].name })))),
  );

  // Robustness
  const rb = S.robustness(data, prices, opts), n = (o, k) => o[k] ?? 0;
  const list = (o, labels) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${labels[k]} in ${c}`).join(', ');
  $('#spRobust').textContent = `${S.TYPES[win.type]} wins in ${n(rb.type, win.type)} of ${rb.total} combinations of drop chances, idol splits, spirit sources and a halved ${key} price. ` +
    `Biome is less certain (${list(rb.biome, S.BIOMES)}). Sacred Sap depends on what empowerment does to idols, which nobody has shown: Distilled wins if it raises the chance, otherwise Purified or Commingled (${list(rb.sap, S.SAPS)}).`;
}

const FIELDS = [
  ['ordinary', 'pct', 'Chance of an idol per possessed monster (%)', 'Before the atlas bonus. A guess from the game files.'],
  ['sacred', 'pct', 'The same for Sacred spirits (%)', 'Also a guess. Lower it to 15 if you think Sacred spirits are not special.'],
  ['batsPerMap', 'num', 'Bat Idols per Bloodbound Feeder map', 'One player reports about 1 in 5 maps. At the 2% in the game files that is 10 touched Rares.'],
  ['spiritsPerMap', 'num', 'Ordinary spirits per map', 'Estimate. Only used to compare with Feeder maps.'],
  ['flatShare', 'pct0', 'Spirits from “+1 spirit” sources (%)', 'Estimate. Grass Adept does not add to these.'],
  ['split', { weights: 'Weights from the game files', equal: 'All equally likely' }, 'Which of its idols a spirit drops', ''],
  ['empowerment', 'bool', 'Empowerment raises the idol chance'],
  ['spoils', 'bool', 'Spirit-Touched Spoils taken'],
  ['primate', 'bool', 'Spirit of the Primate is back'],
];
function buildOpts() {
  $('#spOpts').replaceChildren(...FIELDS.map(([k, type, label, hint]) => {
    const set = (v) => { opts = { ...opts, [k]: v }; const d = Object.fromEntries(FIELDS.map(([f]) => [f, opts[f]]).filter(([f, x]) => x !== S.DEFAULTS[f])); store.set('opts', Object.keys(d).length ? d : null); render(); };
    if (type === 'bool') return el('label', { className: 'chk' }, el('input', { type: 'checkbox', checked: opts[k], onchange() { set(this.checked); } }), label);
    let input;
    if (typeof type === 'object') {
      input = el('select', { onchange() { set(this.value); } }, ...Object.entries(type).map(([v, t]) => el('option', { value: v, textContent: t })));
      input.value = opts[k];
    } else {
      const scale = type === 'num' ? 1 : 100, zero = type !== 'pct';
      input = el('input', { type: 'number', min: 0, step: 'any', value: +(opts[k] * scale).toPrecision(6), oninput() { const v = parseFloat(this.value); if ((zero ? v >= 0 : v > 0) && (scale === 1 || v <= 100)) set(v / scale); } });
    }
    return el('label', {}, label, input, el('small', { textContent: hint }));
  }));
}

$('#spOpts').onsubmit = (e) => e.preventDefault();
$('#spReset').onclick = () => { opts = { ...S.DEFAULTS }; store.set('opts', null); buildOpts(); render(); };

try {
  [data, snap] = await Promise.all(['spirits', 'idol-prices'].map(json));
  prices = S.priceMap(snap);
  buildOpts(); render();
  $('#spMain').hidden = false;
} catch (e) {
  $('#spError').textContent = `Could not load the idol data (${e.message}). Reload to try again.`;
  $('#spError').hidden = false;
}
