import * as A from './atlas-model.js';
import * as T from './tablets-model.js';
import { shared } from './atlas.js';
import { $, el, makeStore, num } from './ui.js';

const store = makeStore('tb.');
const pct = (x) => `${Math.round(x * 100)}%`;
const div = (x) => (x < 0.0005 ? '0' : num(x)), plus = (x) => (Math.abs(x) < 0.0005 ? '0' : `${x < 0 ? '−' : '+'}${num(Math.abs(x))}`);
const th = (t, right) => el('th', { scope: 'col', textContent: t, className: right ? 'r' : '' });
const R = (t) => el('td', { className: 'r', textContent: t });
/** “prefixes a and b, suffixes c and d”: how a set is worded everywhere. */
const wording = (t) => ['prefix', 'suffix'].map((affix) => [affix, t.mods.map((m) => byId.get(m.id)).filter((m) => m.affix === affix).map((m) => lower(T.label(m)))]).filter(([, l]) => l.length).map(([affix, l]) => `${affix}${l.length > 1 ? 'es' : ''} ${l.join(' and ')}`).join(', ');
const lower = (t) => t.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
const PART = { loot: 'More and better monster loot', ...A.MECHANICS, chests: 'Rare Chests', overseer: 'Overseer base: Powerful Map Boss', own: 'Your own values' };
/** Atlas Tree assumptions worth having at hand here. Changing one changes it on that tab too. */
const SHARED = ['tabletShare', 'exileScale', 'riteScale', 'spiritScale', 'boxLoot', 'circleBoss', 'effectiveness', 'packSize', 'mapRarity', 'rarityPull', 'rareShare'];

let data, mods, byId, base, env, best;
let setup = { ...T.SETUP, ...store.get('setup', {}) }, own = { ...T.DEFAULTS, ...store.get('own', {}) };
let search = { exact: false, quality: 0.8, sort: 'price', ...store.get('search', {}) };
let plan = store.get('plan', null), active = 0, aim = null; // plan null: follow the best strategy as prices move
if (!(setup.slots >= 1 && setup.slots <= 4)) setup.slots = T.SETUP.slots;

const blank = () => ({ base: T.ANY, mods: [] });
const copy = (l) => l.map((t) => ({ ...t, mods: t.mods.map((m) => ({ ...m })) }));
const tablets = () => plan ?? best;
/** Saved tablets, cut down to what the current setup and mod pool allow. */
function clean(list) {
  const known = [T.ANY, ...data.bases.map((b) => b.name)];
  return Array.from({ length: setup.slots }, (_, i) => {
    const t = list[i] && Array.isArray(list[i].mods) ? { ...list[i], base: known.includes(list[i].base) ? list[i].base : T.ANY } : blank(), kept = [];
    for (const m of t.mods) if (T.valid(mods, { mods: [...kept, m] }, setup)) kept.push(m);
    return { ...t, mods: kept };
  });
}
/** Every edit freezes the plan, so later price moves cannot change tablets the visitor chose or already bought. */
function edit(fn) { plan = copy(tablets()); fn(plan); store.set('plan', plan); render(); }

function prepare() {
  env = T.environment(base.ctx, base.opts, data, setup, own);
  if (plan) plan = clean(plan);
  best = T.best(env, mods);
  active = Math.min(active, setup.slots - 1);
}

function card(t, i, worth) {
  const limit = T.affixLimit(setup), full = t.mods.length >= T.maxMods(setup);
  const select = el('select', { onchange() { edit((p) => { p[i].base = this.value; }); } }, el('option', { value: T.ANY, textContent: 'Any tablet type' }), ...data.bases.map((b) => el('option', { value: b.name, textContent: b.name })));
  select.value = t.base; select.setAttribute('aria-label', `Type of tablet ${i + 1}`);
  const slots = ['prefix', 'suffix'].flatMap((affix) => {
    const on = t.mods.filter((m) => byId.get(m.id).affix === affix);
    return [...on.map((x) => {
      const m = byId.get(x.id), words = el('span', { textContent: T.line(m, x.roll) }), text = el('span', {}, el('small', { className: 'affix', textContent: affix }), words);
      const li = el('li', {}, text, el('button', { className: 'x', textContent: '×', title: 'Remove', onclick() { edit((p) => { p[i].mods = p[i].mods.filter((k) => k.id !== x.id); }); active = i; } }));
      li.lastChild.setAttribute('aria-label', `Remove ${T.label(m)} from tablet ${i + 1}`);
      if (m.max > m.min) {
        const range = el('input', { type: 'range', min: m.min, max: m.max, value: x.roll, step: 1, oninput() { words.textContent = T.line(m, this.value); }, onchange() { const r = +this.value; edit((p) => { p[i].mods.find((k) => k.id === x.id).roll = r; }); } });
        range.setAttribute('aria-label', `Roll of ${T.label(m)}`); li.append(range);
      }
      return li;
    }), ...(full ? [] : Array.from({ length: Math.max(0, limit - on.length) }, () => el('li', { className: 'free', textContent: `Open ${affix}` })))];
  });
  const price = el('input', { type: 'number', min: 0, step: 'any', value: t.price ?? '', placeholder: 'not set', onchange() { const v = parseFloat(this.value); edit((p) => { p[i].price = v > 0 ? v : undefined; }); } });
  const got = el('input', { type: 'checkbox', checked: !!t.bought, onchange() { const v = this.checked; edit((p) => { p[i].bought = v; }); } });
  const box = el('article', { className: `tablet${i === active ? ' on' : ''}${t.bought ? ' got' : ''}` },
    el('div', { className: 'thead' }, el('button', { textContent: `Tablet ${i + 1}`, onclick() { active = i; render(); } }), select),
    el('ul', {}, ...slots),
    el('p', { className: 'tworth' }, el('b', { textContent: `${plus(worth.perMap)} div a map` }), ` · pays back up to ${div(worth.life)} div before it runs out`),
    el('div', { className: 'tfoot' }, el('label', {}, 'Price (div)', price), el('label', { className: 'chk' }, got, el('span', { textContent: 'Bought' }))));
  box.querySelector('.thead button').setAttribute('aria-pressed', i === active);
  return box;
}

function poolList(affix, now, others) {
  const t = tablets()[active], n = setup.slots;
  const rows = mods.filter((m) => m.affix === affix).map((m) => {
    const has = t.mods.some((x) => x.id === m.id), roll = T.middle(m);
    const add = has ? 0 : T.evaluate(env, byId, [...others, { ...t, mods: [...t.mods, { id: m.id, roll }] }], n).total - now;
    return { m, roll, add, has, why: T.blocked(mods, t, m, setup) };
  }).sort((a, b) => !!b.has - !!a.has || !!a.why - !!b.why || b.add - a.add);
  return el('div', {}, el('h3', { textContent: affix === 'prefix' ? 'Prefixes' : 'Suffixes' }), ...rows.map(({ m, roll, add, has, why }) => {
    const b = el('button', { className: 'mod', disabled: !!why, onclick() { edit((p) => { p[active].mods.push({ id: m.id, roll }); }); } },
      el('span', {}, T.line(m, m.min === m.max ? m.min : `${m.min}–${m.max}`), ...(why ? [el('small', { textContent: why })] : [])), el('span', { className: 'v', textContent: has ? '' : env.valued(m) ? plus(add) : 'not valued' }));
    return b;
  }));
}

function totals(list, r) {
  const life = T.life(data, setup), c = T.cost(data, setup, list), open = c.missing > 0; // a tablet without a price is unknown, not free
  const tile = (k, v, note) => el('div', {}, el('span', { className: 'node', textContent: k }), el('strong', { textContent: v }), el('small', { textContent: note }));
  $('#tbTotals').replaceChildren(
    tile('Expected gain per map', `${plus(r.gain)} div`, `From ${num(r.none)} to ${num(r.total)} div`),
    tile('Cost per map', c.missing === list.length ? 'not set' : `${num(c.perMap)} div${open ? ' so far' : ''}`, open ? `${c.missing} of ${list.length} tablets have no price yet` : `Each tablet lasts ${life.toFixed(1)} maps on average`),
    tile(open ? 'Break-even price' : 'Left after cost', open ? `${div(r.gain * life)} div` : `${plus(r.gain - c.perMap)} div`, open ? `For all ${list.length} together, over ${life.toFixed(1)} maps. Price each one to see what is left` : 'Per map'));
  const parts = Object.entries(r.parts).filter(([, v]) => Math.abs(v) > 0.0005).sort((a, b) => b[1] - a[1]), top = parts[0]?.[1] ?? 1;
  $('#tbParts').replaceChildren(...(parts.length ? parts.map(([k, v]) => el('div', { className: 'bar' }, el('span', { className: 'n', textContent: PART[k] ?? k }), el('span', { className: 'track' }, Object.assign(el('i'), { style: `width:${Math.max(0, v / top * 72)}%` }), el('span', { textContent: plus(v) })))) : [el('p', { className: 'muted', textContent: 'Add a modifier below to see what it earns.' })]));

  const rows = mods.map((m) => ({ m, sum: list.reduce((s, t) => s + (t.mods.find((x) => x.id === m.id)?.roll ?? 0), 0) })).filter((x) => x.sum);
  $('#tbStats').replaceChildren(
    el('thead', {}, el('tr', {}, th('Stat on the map'), th('On the tablets', 1), th('With tablet effect', 1))),
    el('tbody', {}, ...rows.map(({ m, sum }) => el('tr', {}, el('th', { scope: 'row', textContent: T.label(m) }), R(m.pct ? `${sum}%` : `${sum}`), R(m.pct ? `${+(sum * r.effect).toFixed(1)}%` : `${sum}`))),
      ...env.mechanics.reduce((out, e) => { (out.find((x) => x.m === e.m) ?? out[out.push({ m: e.m, n: 0 }) - 1]).n += (Math.min(1, e.rate + e.base * r.stats[`more_${e.m}`]) + r.stats[`add_${e.m}`]) / env.biomes; return out; }, [])
        .filter((x) => r.stats[`more_${x.m}`] || r.stats[`add_${x.m}`]).map((x) => el('tr', {}, el('th', { scope: 'row', textContent: `${A.MECHANICS[x.m]} per map, with your atlas` }), R(''), R(x.n.toFixed(2))))));
  $('#tbStatsWrap').hidden = !rows.length;
  $('#tbEffect').textContent = `Percent modifiers are at ${pct(r.effect)} strength${setup.matriarch ? `: 5% more for each of your ${setup.slots} tablets` : ''}${setup.slots > 3 ? ', 25% less from Cartography' : ''}${setup.jado ? ', 20% more on average from Partial Translations' : ''}. “Additional” modifiers stay whole numbers.${r.effect < 1 ? ' Below 100% the game might round an “additional 1” down to nothing. Nobody has reported which, so test one map before you buy four.' : ''}`;
}

function buying(list) {
  const s = T.nextSearch(env, mods, list, { ...search, index: aim }), n = list.length, box = $('#tbBuy');
  $('#tbBuyHead').textContent = s ? `Search ${s.done + 1} of ${n}` : 'All tablets bought';
  if (!s) { box.replaceChildren(el('p', { textContent: `That is the whole strategy. The set lasts about ${T.life(data, setup).toFixed(1)} maps.` }), el('button', { textContent: 'Start the next set', onclick() { aim = null; edit((p) => p.forEach((t) => { t.bought = false; t.price = undefined; })); } })); return; }
  const t = s.tablet, ex = base.price('Exalted Orb'), cap = t.price > 0 && ex > 0 ? t.price / ex : null, o = { uses: data.uses, maxExalted: cap, sort: search.sort };
  const link = (text, body, cls) => el('a', { className: cls, href: T.tradeUrl(base.league, body), target: '_blank', rel: 'noreferrer', textContent: text });
  const what = t.mods.map((m) => T.line(byId.get(m.id), m.roll)), scored = s.weights.length > 0 && s.sum > 0, perPoint = T.life(data, setup) / 1000;
  const tiers = [1, 0.8, 0.6, 0.4].map((q) => ({ ...s, min: +(s.sum * q).toPrecision(3) }));
  box.replaceChildren(
    el('p', {}, el('b', { textContent: `Tablet ${s.index + 1}: ${t.base === T.ANY ? 'any type' : t.base}` }), what.length ? `. Planned: ${what.join(', ')}` : ''),
    ...(!t.mods.length ? [el('p', { textContent: 'No modifiers yet. Add some in the builder first.' })] : [
      el('p', { className: 'muted', textContent: !scored ? 'None of these modifiers has a value, so there is nothing to weigh.' : search.exact ? `Scores only the ${s.weights.length} modifiers on this tablet.` : `Scores all ${s.weights.length} modifiers that have a value, so any mix worth enough shows up${search.sort === 'price' ? ', cheapest first' : ''}. You do not need these exact ones.` }),
      el('div', { className: 'actions' }, ...(scored ? [link(`Open search ${s.done + 1}`, T.weightedQuery(s, o), 'go')] : []),
        el('button', { textContent: 'I bought these exact modifiers', onclick() { aim = null; edit((p) => { p[s.index].bought = true; }); } }),
        ...(s.left > 1 ? [el('button', { textContent: 'Skip for now', onclick() { const left = list.flatMap((x, i) => (x.bought ? [] : [i])); aim = left[(left.indexOf(s.index) + 1) % left.length]; render(); } })] : [])),
      ...(scored ? [
        el('div', { className: 'scroll' }, el('table', { className: 'list' }, el('thead', {}, el('tr', {}, th('Value against the plan'), th('Minimum sum', 1), th('Worth paying up to', 1), th('Search'))),
          el('tbody', {}, ...tiers.map((x) => el('tr', {}, el('th', { scope: 'row', textContent: pct(x.min / s.sum) }), R(num(x.min)), R(`${num(x.min * perPoint)} div`), el('td', {}, link('Open', T.weightedQuery(x, o)))))))),
        el('p', { className: 'muted', textContent: `To judge any listing, multiply the sum the trade site shows by ${num(perPoint)}: that is what it earns in div before its ${data.uses} uses run out. The best deal is the biggest gap between that and its price, which is often not the highest sum.${t.base === T.OVERSEER ? ' The Overseer base earns extra on top of the sum.' : ''}${cap ? ` Listings above ${num(t.price)} div are hidden, because that is the price on this tablet.` : ''}` })] : []),
      listing(s, list),
      el('p', { className: 'muted' }, link('Search for these exact modifiers', T.exactQuery(t, mods, o)), ' instead if the weighted search finds nothing.'),
      ...(s.weights.length ? [el('details', {}, el('summary', { textContent: `The ${s.weights.length} weights in this search` }), el('table', { className: 'list' }, el('thead', {}, el('tr', {}, th('Stat'), th('Weight per point', 1), th('Average roll', 1))), el('tbody', {}, ...s.weights.map((w) => { const m = byId.get(w.id); return el('tr', {}, el('th', { scope: 'row', textContent: T.label(m) }), R(String(w.weight)), R(num(w.weight * T.mean(m)))); }))),
        el('p', { className: 'muted', textContent: `1 is a thousandth of a divine per map. ${s.done ? `Worked out on top of the ${s.done} you already bought.` : 'Worked out for a map with none of the other tablets yet. They change as you buy.'}` }))] : [])]));
}
/** Paste a listing to see what it is worth, then keep it as the tablet bought. */
let pasted = { text: '', price: '' };
function listing(s, list) {
  const out = el('p', { ariaLive: 'polite' }), keep = el('button', { textContent: 'I bought this one', hidden: true });
  const area = el('textarea', { rows: 3, value: pasted.text, placeholder: 'Copy a tablet on the trade site or in game, then paste it here' }), price = el('input', { type: 'number', min: 0, step: 'any', value: pasted.price, placeholder: 'not set' });
  const read = () => {
    pasted = { text: area.value, price: price.value };
    const got = area.value.trim() ? T.parseTablet(data, mods, area.value) : null, paid = parseFloat(price.value); keep.hidden = true;
    if (!got) { out.textContent = area.value.trim() ? 'This does not look like a tablet. Copy the whole item text.' : ''; return; }
    const tablet = { base: got.base, mods: got.mods }, uses = got.uses ?? data.uses, v = T.tabletValue(env, mods, data, list.filter((t) => t.bought), tablet, list.length, uses), fits = T.valid(mods, tablet, setup);
    const plannedValue = T.tabletValue(env, mods, data, list.filter((t) => t.bought), s.tablet, list.length).perMap;
    out.textContent = `Earns ${div(v.perMap)} div a map, ${pct(v.perMap / plannedValue)} of the planned tablet, and ${div(v.life)} div over its ${uses} uses.${paid > 0 ? ` At ${num(paid)} div that is ${v.life >= paid ? `${div(v.life - paid)} div profit` : `a ${div(paid - v.life)} div loss`}.` : ''} Counted: ${got.mods.map((m) => T.line(byId.get(m.id), m.roll)).join(', ') || 'no base modifiers'}. Modifiers for one mechanic have no value here.`;
    if (!fits) { out.textContent += ' It has more modifiers than your atlas setup above allows.'; return; }
    keep.hidden = false;
    keep.onclick = () => { pasted = { text: '', price: '' }; aim = null; edit((p) => { p[s.index] = { ...tablet, price: paid > 0 ? paid : undefined, bought: true }; }); };
  };
  area.oninput = price.oninput = read; read();
  return el('div', { className: 'listing' }, el('label', {}, el('b', { textContent: 'Is this listing a good deal?' }), area), el('div', { className: 'actions' }, el('label', {}, 'Its price (div) ', price), keep), out);
}

function render() {
  if (!base) return;
  prepare();
  const list = tablets(), r = T.evaluate(env, byId, list, setup.slots), worth = T.tabletWorth(env, byId, data, list);
  const values = T.modValues(env, mods), ideal = T.evaluate(env, byId, best, setup.slots);
  // Verdict
  const lead = values.filter((m) => m.valued).slice(0, 2);
  $('#tbTop1').textContent = T.label(lead[0]); $('#tbTop2').textContent = T.label(lead[1]);
  $('#tbTop1v').textContent = `${plus(lead[0].avg)} div per map`; $('#tbTop2v').textContent = `${plus(lead[1].avg)} div per map`;
  const same = (t) => t.mods.map((m) => m.id).sort().join(), first = best.at(-1), alike = best.every((t) => same(t) === same(first));
  $('#tbBest').textContent = `The best ${setup.slots === 1 ? 'tablet earns' : `${setup.slots} tablets earn`} about ${num(ideal.gain)} div more per map, before what they cost. ${alike ? `${setup.slots > 1 ? 'All of them carry' : 'It carries'}` : 'The last one carries'} ${wording(first)}.`;
  $('#tbOver').textContent = `${num(ideal.parts.overseer)} of that comes from making one of them an Overseer Tablet. Its boss counts as a Powerful Map Boss, which triggers your Overlord’s Influence and Overlord’s Domain wheels.`;
  $('#tbLife').textContent = `A set lasts about ${T.life(data, setup).toFixed(1)} maps, so it breaks even at ${num(ideal.gain * T.life(data, setup))} div for all ${setup.slots}. Rare tablets have no public price list, so put what you pay on each tablet below.`;

  $('#tbCards').replaceChildren(...list.map((t, i) => card(t, i, worth[i])));
  const others = list.filter((_, i) => i !== active);
  $('#tbPoolHead').textContent = `Modifiers for tablet ${active + 1}`;
  $('#tbPoolNote').textContent = `Values are what each would add right now, in div per map at a middle roll. ${T.maxMods(setup) > 2 ? `A tablet holds ${T.maxMods(setup)} modifiers, at most two of each kind.` : 'A tablet holds one prefix and one suffix.'}`;
  $('#tbPool').replaceChildren(poolList('prefix', r.total, others), poolList('suffix', r.total, others));
  $('#tbUseBest').disabled = !plan;
  $('#tbState').textContent = plan ? 'Your own strategy, saved in this browser.' : 'Showing the best strategy at current prices.';
  totals(list, r); buying(list);

  // Values. The stress test runs after the page has painted.
  const table = (test) => {
    const shown = values.filter((m) => m.valued);
    $('#tbValues').replaceChildren(
      el('thead', {}, el('tr', {}, th('Rank'), th('Modifier'), th('Low roll', 1), th('Average', 1), th('High roll', 1), th('Whole tablet', 1), th('Tested range', 1), th('Makes the tablet', 1))),
      el('tbody', {}, ...shown.map((m) => { const s = test?.mods.get(m.id); return el('tr', {}, el('td', { textContent: `${m.rank}${m.tied ? ' =' : ''}` }), el('th', { scope: 'row' }, T.line(m, m.min === m.max ? m.min : `${m.min}–${m.max}`), el('small', { className: 'muted', textContent: ` ${m.affix}` })), R(m.min === m.max ? '' : div(m.lo)), el('td', { className: 'r' }, el('b', { textContent: div(m.avg) })), R(m.min === m.max ? '' : div(m.hi)), R(div(m.avg * T.life(data, setup))), R(s ? `${div(s.lo)}–${div(s.hi)}` : '…'), R(s ? pct(s.top) : '…')); })));
  };
  table(); clearTimeout(render.t);
  render.t = setTimeout(() => {
    const test = T.stress(base.ctx, base.opts, data, setup, own, mods, { plans: [best, list] }), range = (p) => `${div(p.lo)} to ${div(p.hi)}`;
    table(test);
    $('#tbRange').textContent = `Most of this rests on assumptions. Drawing them all at random gives ${range(test.plans[0])} div per map in the middle 80% of tests.`;
    const turn = T.turningPoint(base.ctx, base.opts, data, setup, own, mods, best);
    $('#tbTurn').textContent = turn ? `If the league content on your tablets drops more than about ${num(turn.loot)} div a map (now set to ${num(own.leagueLoot)}), tablets with ${wording(turn.plan.at(-1))} do better.` : 'These stay the best tablets if your league content drops more.';
    $('#tbTotals small').textContent = `From ${num(r.none)} to ${num(r.total)} div. Tests: ${range(test.plans[1])}`;
  }, 60);
  // Which tablets are best depends most on how much the map drops, so say where they change.
  const waystoneTablets = 0.35 * base.opts.tablets * base.opts.tabletValue;
  $('#tbUnvalued').replaceChildren(...mods.filter((m) => !env.valued(m)).map((m) => el('li', {}, el('b', { textContent: `${T.line(m, `${m.min}–${m.max}`)}. ` }), `${T.UNVALUED[m.key] ?? 'New in this patch, and the model does not know it yet.'}${m.key === 'waystones' ? ` On the Atlas Tree tab’s numbers that is about ${num(waystoneTablets)} div a map at most.` : ''}`)));
}

function field(k, r, get, set) {
  const scale = r.pct ? 100 : 1;
  const input = el('input', { type: 'number', min: 0, step: 'any', value: +(get(k) * scale).toPrecision(6), onchange() { const v = parseFloat(this.value) / scale, ok = r.lo ? v > 0 && (!r.pct || r.hi > 1 || v <= 1) : v >= 0; this.setAttribute('aria-invalid', !ok); if (ok) set(k, v); } });
  return el('label', {}, r.label, input, el('small', { textContent: [r.hint, r.lo ? `Tested ${+(r.lo * scale).toPrecision(3)} to ${+(r.hi * scale).toPrecision(3)}.` : ''].filter(Boolean).join(' ') }));
}
const diff = (o, d) => { const x = Object.fromEntries(Object.entries(o).filter(([k, v]) => k in d && v !== d[k])); return Object.keys(x).length ? x : null; };
const setSetup = (k, v) => { setup = { ...setup, [k]: v }; store.set('setup', diff(setup, T.SETUP)); if (plan) store.set('plan', plan = clean(plan)); buildForms(); render(); };
const setOwn = (k, v) => { own = { ...own, [k]: v }; store.set('own', diff(own, T.DEFAULTS)); render(); };
const pickOne = (label, hint, value, options, set) => { const s = el('select', { onchange() { set(this.value); } }, ...Object.entries(options).map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = value; return el('label', {}, label, s, el('small', { textContent: hint })); };
const tick = (label, hint, value, set) => el('label', { className: 'chk' }, el('input', { type: 'checkbox', checked: value, onchange() { set(this.checked); } }), el('span', {}, label, el('small', { textContent: hint })));
const setShared = (k) => async (v) => { base = await shared({ [k]: v }); render(); };
const sharedField = (k) => field(k, A.ASSUMPTIONS[k], (x) => base.opts[x], (x, v) => setShared(x)(v));
function buildForms() {
  $('#tbSetup').replaceChildren(
    pickOne('Tablets per map', 'Set by how many modifiers your Waystone has.', setup.slots, { 1: '1 (Waystone with up to 2 modifiers)', 2: '2 (3 to 5 modifiers)', 3: '3 (6 or more modifiers)', 4: '4 (City Map with Cartography)' }, (v) => setSetup('slots', +v)),
    pickOne('The Chosen Path', 'Which mechanic your atlas makes more likely.', setup.chosen, { auto: 'Best pick from the Atlas Tree tab', ...A.MECHANICS }, (v) => setSetup('chosen', v)),
    field('leagueLoot', T.ASSUMPTIONS.leagueLoot, (x) => own[x], setOwn), sharedField('income'),
    tick('Count jackpots in full', 'Off: a very rare drop, such as a Mageblood or a Rite of Passage, counts only by its chance to show up within 1,000 maps.', base.opts.jackpots, setShared('jackpots')));
  $('#tbPassives').replaceChildren(
    tick('Environment of the Exceptional', 'One more modifier per tablet.', setup.exceptional, (v) => setSetup('exceptional', v)),
    tick('Divine Power', 'One more modifier, and 8% chance not to use up a tablet.', setup.divine, (v) => setSetup('divine', v)),
    tick('Matriarch’s Power', '5% increased tablet effect for each tablet in the map.', setup.matriarch, (v) => setSetup('matriarch', v)),
    tick('Partial Translations (Jado)', '0 to 40% increased tablet effect, counted as 20%. Off unless Jado is your Atlas Master.', setup.jado, (v) => setSetup('jado', v)));
  $('#tbOpts').replaceChildren(...Object.entries(T.ASSUMPTIONS).filter(([k]) => k !== 'leagueLoot').map(([k, r]) => field(k, r, (x) => own[x], setOwn)));
  $('#tbShared').replaceChildren(...SHARED.filter((k) => k in A.ASSUMPTIONS).map(sharedField));
  $('#tbSearch').replaceChildren(
    pickOne('Show first', '', search.sort, { price: 'Cheapest', value: 'Highest value' }, (v) => setSearch('sort', v)),
    pickOne('Settle for', '', search.quality, { 1: 'The full value', 0.9: '90% of its value', 0.8: '80% of its value', 0.6: '60% of its value' }, (v) => setSearch('quality', +v)),
    tick('Score only the planned modifiers', 'Off: every modifier with a value counts, so cheaper mixes show up.', search.exact, (v) => setSearch('exact', v)));
}
const setSearch = (k, v) => { search = { ...search, [k]: v }; store.set('search', search); buying(tablets()); };
for (const f of ['#tbSetup', '#tbPassives', '#tbOpts', '#tbShared', '#tbSearch']) $(f).onsubmit = (e) => e.preventDefault();
$('#tbUseBest').onclick = () => {
  const kept = tablets().map((t) => (t.bought ? t : null));
  if (kept.some(Boolean)) { plan = copy(T.best(env, mods, kept)); store.set('plan', plan); } else { plan = null; store.set('plan', null); }
  render();
};
$('#tbClear').onclick = () => { active = 0; edit((p) => p.forEach((t, i) => { if (!t.bought) p[i] = blank(); })); };
$('#tbReset').onclick = () => { own = { ...T.DEFAULTS }; store.set('own', null); buildForms(); render(); };

async function open() {
  try {
    const next = await shared();
    if (!data) {
      const r = await fetch('data/tablets.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(`tablets: HTTP ${r.status}`);
      data = await r.json(); mods = T.modList(data); byId = new Map(mods.map((m) => [m.id, m]));
    }
    base = next; buildForms(); render();
    $('#tbMain').hidden = false; $('#tbError').hidden = true;
  } catch (e) {
    $('#tbError').textContent = `Could not load the tablet data (${e.message}). Reload to try again.`;
    $('#tbError').hidden = false;
  }
}
addEventListener('tabshown', (e) => { if (e.detail === 'tablets') open(); });
