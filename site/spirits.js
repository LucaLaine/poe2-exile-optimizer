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

const signed = (x) => (x < 0 ? '−' : '') + num(Math.abs(x));

function tabletLine(f, rare) {
  if (!f.div) return 'Tablet: Bat Idol has no reliable price right now, so the Feeder tablet cannot be valued.';
  if (f.price == null) return `Tablet: poe.ninja has no price for Anoint in Blood right now. It is worth buying below ${num(f.maxPrice)} div.`;
  const sum = `${num(f.perMap)} div of Bat Idols a map, minus ${num(f.costPerMap)} for the tablet`;
  return f.pays
    ? `Tablet: a Bloodbound Feeder tablet nets about ${num(f.netPerMap)} div per map (${sum}). Do not pay more than ${num(f.maxPrice)} div for it. The drop rate is one player's estimate` + (rare ? ', and poe.ninja sees no Feeder version for sale right now.' : '.')
    : `Tablet: a Bloodbound Feeder tablet loses about ${num(-f.netPerMap)} div per map (${sum}). It pays only below ${num(f.maxPrice)} div.`;
}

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
  const rare = f.listed === false && f.priceSource !== 'yours'; // nobody seems to be selling the Feeder version
  $('#spTablet').textContent = f.price == null ? 'Price unknown' : !f.pays ? 'None pays for itself' : FEEDER_PICK + (rare ? ', if you can find one' : '');
  document.querySelectorAll('[data-sp-type]').forEach((e) => (e.textContent = names(types, S.TYPES)));
  document.querySelectorAll('[data-sp-sap]').forEach((e) => (e.textContent = names(saps, S.SAPS)));

  const rivals = Object.keys(S.TYPES).filter((t) => t !== win.type).map((t) => S.bestWith(all, 'type', t)).sort((a, b) => b.ev - a.ev);
  const key = S.keyIdol(data, win), floor = key && prices.get(key) ? S.breakEven(data, prices, opts, key) : null;
  const sacred = win.idols ? win.rows.filter((r) => ['rabbit', 'fox'].includes(r.spirit)).reduce((a, r) => a + r.ev, 0) / win.idols : 0;
  const part = (x) => `${Math.round(x / win.ev * 100)}%`, rite = prices.get(S.RITE), chain = win.chain.ordinary;
  const withApe = S.evaluateAll(data, prices, { ...opts, primate: true })[0];
  $('#spWhy').replaceChildren(
    el('li', { textContent: `One spirit is worth about ${num(win.ev / 100)} div: ${part(win.rites)} from Rites of Passage, ${part(win.idols)} from idols and ${part(win.loot)} from the better loot of possessed monsters. ` +
      (rite ? `Rite of Passage sells for ${num(rite.div)} div, but its drop chance is our estimate, so set your own below if you keep count.` : 'Rite of Passage has no price right now, so it counts as zero.') }),
    el('li', { textContent: `Kill influenced monsters before the possessed one. At about ${Math.round(chain.empowerment)} empowerment a spirit has a ${Math.round(chain.release * 100)}% chance to come back and possess again, so one spirit gives about ${num(chain.monsters)} possessed monsters.` }),
    el('li', { textContent: tabletLine(f, rare) }),
    el('li', { textContent: `Type: ${types.length > 1 ? 'a tie. ' : ''}idols from ${S.TYPES[win.type]} are worth ${pct(win.idols, rivals[0].idols)} more than from ${S.TYPES[rivals[0].type]} and ${pct(win.idols, rivals[1].idols)} more than from ${S.TYPES[rivals[1].type]}. Everything else pays the same for every type.` +
      (floor != null ? ` That rests on ${key} at ${num(prices.get(key).div)} div; below about ${num(floor)} div another type wins.` : '') }),
    el('li', { textContent: `Sacred spirits, the orange ones, are ${Math.round(win.sacredShare * 100)}% of spirits and ${Math.round(sacred * 100)}% of the idol income. Never skip one.` }),
    ...(opts.primate ? [] : [el('li', { textContent: `Ignore the price of Idol of Ralakesh, Idol of Greust and Primate Idol. Only the Spirit of the Primate drops them, and patch 1.0.1 switched it off. If it returns, ${S.TYPES[withApe.type]} would be the pick at today's prices, though those would fall.` })]),
  );
  const bats = (n) => (n >= 1 ? `${num(n)} Bat Idols a map` : `one Bat Idol every ${num(1 / n)} maps`);
  $('#spFeeder').replaceChildren(...[
    ['Bat Idols per map, before cost', f.div ? `${num(f.perMap)} div` : 'Bat Idol has no reliable price'],
    ['Tablet cost per map', f.price == null ? 'unknown: poe.ninja has no price' : `${num(f.costPerMap)} div (${num(f.price)} div over ${+f.maps.toFixed(2)} maps)`],
    ['Net per map', f.netPerMap == null ? 'enter a tablet price below' : `${signed(f.netPerMap)} div`, 'total'],
    ['Highest price worth paying', `${num(f.maxPrice)} div`],
    ['Lowest drop rate that covers the price', f.minBats == null ? 'unknown' : f.minBats === 0 ? 'any' : bats(f.minBats)],
  ].map(([k, v, c]) => el('tr', { className: c ?? '' }, el('th', { scope: 'row', textContent: k }), R(v))));
  $('#spPriceNote').textContent = f.priceSource === 'yours' ? 'Using the price you entered.' + (f.tabletDiv != null ? ` poe.ninja lists ${num(f.tabletDiv)} div for all versions.` : '')
    : f.price == null ? 'poe.ninja has no price for Anoint in Blood right now, so the net figure is left open.'
    : `The price is poe.ninja's ${num(f.price)} div, which covers all versions of the tablet.` + (f.listed === false ? ' None of the versions it lists right now is the Bloodbound Feeder one, so expect it to be hard to find and to cost more.' : ' The Bloodbound Feeder version may cost more.');
  $('#spSlot').textContent = `The tablet also takes a slot. A tablet with one more Azmeri Spirit would bring about ${num(f.slot)} div in its place. What else you farm with that slot is not counted.`;

  // Grid
  $('#spGridNote').textContent = `Divines per 100 spirits, counting released ones, idols, Rites of Passage and extra loot, with Sacred Sap on ${S.SAPS[win.sap]}. Select a cell to see what drives it.`;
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
  bars.unshift({ name: S.RITE, v: sel.rites, tip: rite && sel.riteRate ? `Price: ${num(rite.div)} div\nEstimated drop: ${oneIn(sel.riteRate)} spirits\nListed for sale: ${rite.listings}` : 'Not counted' },
    { name: 'Extra loot', v: sel.loot, tip: 'Possessed monsters drop 2 more items\nat 100% more rarity, plus their empowerment' });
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

  // Empowerment and releases
  $('#spChain').replaceChildren(
    el('thead', {}, el('tr', {}, th('Sacred Sap'), th('Empowerment', 1), th('Comes back', 1), th('Monsters possessed per spirit', 1), th('Div / 100', 1))),
    el('tbody', {}, ...all.filter((c) => c.type === win.type && c.biome === win.biome).map((c) => el('tr', {}, el('th', { scope: 'row', textContent: S.SAPS[c.sap] }),
      R(Math.round(c.chain.ordinary.empowerment)), R(`${Math.round(c.chain.ordinary.release * 100)}%`), R(num(c.monsters)), R(num(c.ev))))),
  );
  $('#spChainNote').textContent = `For ${S.TYPES[win.type]} spirits in ${S.BIOMES[win.biome]} maps, at ${opts.gain} empowerment before passives and a maximum of ${Math.round(opts.maximum * (1 + S.NODES.viridiMaximum))} with Viridi's Sacrifice. If your spirits reach the maximum without Distilled, it adds nothing: then take ${names(S.tied(S.evaluateAll(data, prices, { ...opts, gain: opts.maximum * 3 }), 'sap'), S.SAPS)}.`;

  // Worth per spirit
  $('#spWorth').replaceChildren(
    el('thead', {}, el('tr', {}, th('Spirit'), th('Type'), th('Div each', 1), th('Mostly from'))),
    el('tbody', {}, ...values.map((s) => el('tr', {}, el('th', { scope: 'row', textContent: s.name }), el('td', { textContent: TYPE_NAME[s.type] }), R(num(s.ev)),
      el('td', { textContent: [...s.rows].sort((a, b) => b.ev - a.ev)[0].name })))),
  );

  // Robustness
  const rb = S.robustness(data, prices, opts), n = (o, k) => o[k] ?? 0;
  const list = (o, labels) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${labels[k]} in ${c}`).join(', ');
  $('#spRobust').textContent = `${S.TYPES[win.type]} wins in ${n(rb.type, win.type)} of ${rb.total} combinations of drop chances, idol splits, empowerment, spirit sources and a halved ${key} price. ` +
    `Biome: ${list(rb.biome, S.BIOMES)}. Sacred Sap: ${list(rb.sap, S.SAPS)}; Distilled loses only where spirits reach the maximum empowerment without it.`;
}

const FIELDS = [
  ['ordinary', 'pct', 'Chance of an idol per possessed monster (%)', 'Before the atlas bonus. A guess from the game files.'],
  ['sacred', 'pct', 'The same for Sacred spirits (%)', 'Also a guess. Lower it to 15 if you think Sacred spirits are not special.'],
  ['gain', 'num', 'Empowerment a spirit gathers, before passives', 'Estimate. More if you kill every influenced monster first.'],
  ['maximum', 'pos', 'Maximum empowerment, before passives', 'Worked out from players who saw 50 to 300 with these passives.'],
  ['again', 'pct0', 'Influenced monsters left for a released spirit (%)', 'Estimate, compared with the first time.'],
  ['riteOdds', 'pos', 'Possessed monsters per Rite of Passage', 'Before the atlas bonus. Estimated from how many are for sale: could be 1,500 or 30,000.'],
  ['rareValue', 'num', 'Loot from one ordinary Rare monster (div)', 'Estimate. Possession improves this loot.'],
  ['rareDrops', 'pos', 'Items a Rare monster drops', 'Estimate. A possessed one drops 2 more.'],
  ['beasts', 'pct0', 'Possessed monsters in Forest that are Beasts (%)', 'Estimate. Forest Adept releases more spirits from them.'],
  ['spiritsPerMap', 'num', 'Ordinary spirits per map', 'Estimate. Only used to compare with Feeder maps.'],
  ['flatShare', 'pct0', 'Spirits from “+1 spirit” sources (%)', 'Estimate. Grass Adept does not add to these.'],
  ['split', { weights: 'Weights from the game files', equal: 'All equally likely' }, 'Which of its idols a spirit drops', ''],
  ['empowerment', 'bool', 'Empowerment also raises the idol chance (not confirmed)'],
  ['rites', 'bool', 'Count Rites of Passage'],
  ['spoils', 'bool', 'Spirit-Touched Spoils taken'],
  ['primate', 'bool', 'Spirit of the Primate is back'],
];
const TABLET_FIELDS = [
  ['tabletPrice', 'blank', 'What you pay for the tablet (div)', 'Empty: poe.ninja’s price for all versions.', () => snap.tablet?.div ?? 'no price'],
  ['tabletUses', 'blank', 'Uses left on it', 'A fresh one has 3. Used ones are sold too.', () => data.feeder.tabletUses],
  ['batsPerMap', 'num', 'Bat Idols per Bloodbound Feeder map', 'One player reports about 1 in 5 maps. At the 2% in the game files that is 10 touched Rares.'],
  ['divinePower', 'bool', 'Divine Power taken (8% chance to keep a tablet use)'],
];
function buildOpts() {
  buildForm('#spTabletOpts', TABLET_FIELDS);
  buildForm('#spOpts', FIELDS);
}
function buildForm(form, fields) {
  $(form).replaceChildren(...fields.map(([k, type, label, hint, live]) => {
    const set = (v) => { opts = { ...opts, [k]: v }; const d = Object.fromEntries([...TABLET_FIELDS, ...FIELDS].map(([f]) => [f, opts[f]]).filter(([f, x]) => x !== S.DEFAULTS[f])); store.set('opts', Object.keys(d).length ? d : null); render(); };
    if (type === 'bool') return el('label', { className: 'chk' }, el('input', { type: 'checkbox', checked: opts[k], onchange() { set(this.checked); } }), label);
    let input;
    if (type === 'blank') {
      const min = k === 'tabletUses' ? 1 : 0;
      input = el('input', { type: 'number', min, step: 'any', inputMode: 'decimal', placeholder: live(), value: opts[k] ?? '', oninput() { const v = parseFloat(this.value); if (this.value === '' && !this.validity.badInput) set(null); else if (v >= min) set(v); } });
    } else if (typeof type === 'object') {
      input = el('select', { onchange() { set(this.value); } }, ...Object.entries(type).map(([v, t]) => el('option', { value: v, textContent: t })));
      input.value = opts[k];
    } else {
      const scale = type === 'num' || type === 'pos' ? 1 : 100, zero = type !== 'pct' && type !== 'pos';
      input = el('input', { type: 'number', min: 0, step: 'any', value: +(opts[k] * scale).toPrecision(6), oninput() { const v = parseFloat(this.value); if ((zero ? v >= 0 : v > 0) && (scale === 1 || v <= 100)) set(v / scale); } });
    }
    return el('label', {}, label, input, el('small', { textContent: hint }));
  }));
}

$('#spOpts').onsubmit = $('#spTabletOpts').onsubmit = (e) => e.preventDefault();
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
