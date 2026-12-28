import * as A from './atlas-model.js';
import * as M from './model.js';
import * as S from './spirits-model.js';
import { $, el, makeStore, num } from './ui.js';

const store = makeStore('at.'), exiles = makeStore('rx.'), spirits = makeStore('az.');
const DRAWS = 300;
const TAG = { firm: 'Firm', likely: 'Likely', toss: 'Close call', only: 'Only option with loot', open: 'No price data', free: 'Your choice' };
const pct = (x) => `${Math.round(x * 100)}%`;
const signed = (x) => (Math.abs(x) < 0.005 ? '0' : `${x < 0 ? '−' : ''}${num(Math.abs(x))}`);
const listing = (l, word = 'or') => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${word} ${l.at(-1)}`);
const th = (t, right) => el('th', { scope: 'col', textContent: t, className: right ? 'r' : '' });
const R = (t) => el('td', { className: 'r', textContent: t });

let files, opts = { ...A.DEFAULTS, ...store.get('opts', {}) };
async function json(f) { const r = await fetch(`data/${f}.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.json(); }

/** The other tabs' data with whatever the visitor set there, so all tabs give one answer. */
function context() {
  const f = files, metric = exiles.get('metric', 'ev');
  return A.prepare(f.atlas, A.priceMap(f['atlas-prices']),
    { items: M.buildItems(f.prices, f['drop-pool'], { ...f['rarity-tiers'].items, ...exiles.get('tiers', {}) }), exc: exiles.get('exc', null) ?? f['exceptional-prices'].prices, opts: { ...M.DEFAULTS, ...exiles.get('opts', {}) }, metric: metric === 'steadyEv' ? metric : 'ev' },
    { data: f.spirits, prices: S.priceMap(f['idol-prices']), opts: { ...S.DEFAULTS, ...spirits.get('opts', {}) } }, opts);
}

/** One or two sentences per wheel. i: model details, g: gains, w: the wheel's result. */
const WHY = {
  chosen: (w, i) => `An exile is worth about ${num(i.encounters.exile.own)} div${opts.jackpots ? ', mostly from a few very rare and expensive uniques' : ' with jackpots discounted'}, at a base chance of ${pct(files.atlas.baseChance.exile)} per map. An Azmeri Spirit is worth about ${num(each(i, 'spirit'))} and is twice as common. ${riteNote(i)} Shrines and strongboxes are as common as spirits and pay about ${num(each(i, 'shrine'))} and ${num(each(i, 'box'))} each.`,
  influence: (w, i) => `A shrine and a strongbox both mainly add monster packs, worth about ${num(each(i, 'shrine'))} and ${num(each(i, 'box'))} div. An Azmeri Spirit is worth about ${num(each(i, 'spirit'))}. ${riteNote(i)}`,
  domain: (w, i) => `One more exile is worth about ${num(i.encounters.exile.own)} div, an essence monster ${num(each(i, 'essence'))}. What a circle boss drops is unknown; this assumes ${num(opts.circleBoss)}.`,
  cleansed: (w, i) => `Spirits: twice the base chance, more Sacred ones and 50% more empowerment, about ${num(i.spiritCleansed.own + i.spiritCleansed.monsters)} div each. Summoning Stones: with Energised Runes, half of the bosses get another modifier, and those have a 5% chance of a Fracturing Orb, about ${num(i.fracturing)} div per circle. Shrines only give stronger buffs.`,
  corrupted: () => 'Avoid Rogue Exiles here unless corrupted gear sells for about as much as clean gear: it corrupts every exile in the map, not just the extra ones. Essences add one essence to each monster, boxes become Rare with full modifiers.',
  journey: () => 'Every 2% effectiveness gives 1% more items from every monster, and few other bonuses share that pool. Pack size adds to what you already have. Rarity adds only to other map rarity, but not all loot gets better with it. The price is monsters that are 25% tougher.',
  throngs: () => 'Magic packs get 30% bigger. The other option adds a modifier to a quarter of the packs, which only raises rarity.',
  nemesis: () => 'Rare Monsters drop 12.5% more items before other bonuses. An additional Rare is better only if the hidden base chance is high. This also makes Rares 25% tougher.',
  desert: () => `A Regal Orb sells for ${num(price('Regal Orb'))} div and an Orb of Alchemy for ${num(price('Orb of Alchemy'))}, so each swap moves only the small difference.`,
  water: () => 'Chests hold little either way. Take Gold only if you need gold, since you cannot sell it.',
  grass: () => `A Greater Exalted Orb that becomes Perfect gains ${num(price('Perfect Exalted Orb') - price('Greater Exalted Orb'))} div. A basic one that becomes Greater gains ${num(price('Greater Exalted Orb') - price('Exalted Orb'))}. Effectiveness wins if you find few Greater orbs, or if your maps already pay a lot.`,
  mountain: () => 'Small amounts whichever you take. If you run out of tablets, take Tablets.',
  swamp: () => { const x = price('Chaos Orb') / price('Exalted Orb'); return x > 1 ? `A Chaos Orb is worth about ${num(x)} Exalted Orbs, so turning Chaos into Exalted loses money.` : `An Exalted Orb is worth about ${num(1 / x)} Chaos Orbs, so turning Exalted into Chaos loses money.`; },
  forest: (w, i) => `All three depend on how often you find them. A Lineage Support that drops anywhere averages about ${num(i.lineage)} div, and Dialla's Desire alone (${num(price("Dialla's Desire"))} div) decides most of that.`,
  ezomyte: () => 'Grass brings its mastery, 6% pack size and more spirits. Swamp brings more circles and a chance of an extra map boss.',
  faridun: () => 'Desert brings effectiveness and more Rares. Mountain brings strongboxes, and its mastery decides whether it catches up.',
  vaal: () => 'Forest Adept adds 30% more Rare Monsters, more exiles, and a 10% chance of a Hunting Ground with two extra exiles.',
  precursors: (w, i) => `After five Powerful Map Bosses in a city, its Citadel boss drops double Crisis Fragments (about ${num(files.atlas.fragments.reduce((s, n) => s + price(n), 0) / files.atlas.fragments.length)} div each) and another Lineage Support. Only worth it if you kill the Citadel boss. If you never do, take Cartography, where four weaker tablets beat three by about ${pct(i.fourth)}.`,
  duels: () => 'From the Rogue Exiles tab. The most expensive uniques decide it.',
  equipped: () => 'From the Rogue Exiles tab. Prices for exceptional bases can decide it.',
  rivers: () => 'From the Azmeri Spirits tab. Idol prices decide it; Rites of Passage and other loot are the same for every type.',
  sap: (w, i) => `From the Azmeri Spirits tab. Empowerment decides how often a spirit is released to possess again. With this setup one spirit gives about ${num(i.spirit.possessed)} possessed monsters. If your spirits already reach maximum empowerment, Distilled adds nothing.`,
  wind: () => 'Changes how spirits move, not what they drop. Trapped holds them until you are ready.',
  dowsing: (w) => `Weighs price against how often each type spawns, together with Crystalline Patterns. It adds about ${num(w.gain[w.pick] * 100)} div per 100 essences, so it matters little.`,
  patterns: (w) => `Solved together with Essence Dowsing. It adds about ${num(w.gain[w.pick] * 100)} div per 100 essences, so it matters little.`,
  lattices: (w, i) => { const loss = i.corruption.rolls * i.corruption.perRoll < i.corruption.orb; return `Only matters if you corrupt essence monsters. ${loss ? `At the reported odds that loses money: a Vaal Orb costs ${num(i.corruption.orb)} div and returns about ${num(i.corruption.rolls * i.corruption.perRoll)} before this wheel.` : `At the reported odds a Vaal Orb costs ${num(i.corruption.orb)} div and returns about ${num(i.corruption.rolls * i.corruption.perRoll)} before this wheel.`} Duplication pays through a second Rare monster.`; },
  blessing: () => 'The only one that adds item rarity. Enlightening gives experience and Gloom gives damage.',
  showdown: () => 'The boss sometimes takes the shrine buff and drops an additional reward. The other option only helps you fight.',
  blood: () => 'Powerful bosses drop extra loot, as the patch notes confirm, but no source says how much. Guardians add two monster packs per rune instead.',
  creed: () => 'Take one of the three attributes that suits the gear you sell: each gives 20% more items from Blacksmith\'s and Armourer\'s boxes. Starkness of Heart does not.',
};
const each = (i, m) => i.encounters[m].own + i.encounters[m].monsters;
const riteNote = (i) => (i.spirit.rites ? `Of that, ${pct(i.spirit.rites / each(i, 'spirit'))} is Rites of Passage, whose drop chance is estimated.` : 'Rites of Passage are not counted.');
const price = (n) => files.prices_.get(n)?.div ?? 0;

const save = (k, v) => {
  opts = { ...opts, [k]: v };
  const d = Object.fromEntries(Object.entries(opts).filter(([f, x]) => f in A.DEFAULTS && x !== A.DEFAULTS[f]));
  store.set('opts', Object.keys(d).length ? d : null);
  clearTimeout(save.t); save.t = setTimeout(render, 300);
};
const amount = (k, v) => { const r = A.ASSUMPTIONS[k]; return r.pct ? pct(v) : num(v); };

function wheelRow(w, info, ctx) {
  const name = (id) => w.options.find((o) => o.id === id).name;
  const picks = w.pick ? [w.pick, ...w.ties] : [];
  const lead = w.status === 'free' ? 'Any' : w.id === 'creed' ? 'Strength, Skill or Sharpness' : name(picks[0]);
  const row = el('div', { className: 'wheel' }, el('h4', { textContent: w.name }), el('span', { className: 'pick' }, lead, ...(picks.length > 1 ? [el('small', { textContent: ` ${w.ties.every((t) => w.kind !== 'calc' || w.gain[t] / w.gain[w.pick] > 1 - A.TIE) ? 'or' : 'or maybe'} ${listing(picks.slice(1).map(name))}` })] : [])), el('span', { className: `tag ${w.status}`, textContent: TAG[w.status] }), el('p', { textContent: WHY[w.id](w, info) }));
  row.dataset.wheel = w.id;
  if (!w.gain) return row;
  const order = [...w.options].sort((a, b) => w.gain[b.id] - w.gain[a.id]);
  const zero = w.kind === 'calc' ? 'Gain' : 'Value';
  row.append(el('details', {}, el('summary', { textContent: 'Compare options' }),
    el('table', { className: 'list' }, el('thead', {}, el('tr', {}, th('Option'), th(`${zero} per 100 ${w.unit.replace(/^(\S+ )*?(map|exile|spirit|essence)\b/, (m) => `${m}s`)} (div)`, 1), th('Wins tests', 1))),
      el('tbody', {}, ...order.map((o) => el('tr', {}, el('th', { scope: 'row' }, o.name, ...(o.text ? [el('small', { className: 'muted', textContent: ` ${o.text}` })] : [])), R(signed(w.gain[o.id] * 100)), R(pct(w.share[o.id] ?? 0)))))),
    el('p', {})));
  const d = row.querySelector('details');
  // Which single input would change the pick. Worked out on opening, because it takes many model runs.
  d.ontoggle = () => {
    if (!d.open || d.dataset.done || w.kind !== 'calc') return;
    d.dataset.done = 1;
    const near = A.flips(ctx, opts, [w.id])[w.id].map((f) => ({ ...f, by: Math.abs(Math.log(f.at / opts[f.key])) })).sort((a, b) => a.by - b.by).slice(0, 3);
    const say = (f) => { const l = A.ASSUMPTIONS[f.key].label; return `“${l.replace(/ \((%|div)\)$/, '')}” is ${f.above ? 'above' : 'below'} ${amount(f.key, f.at)}${l.endsWith('(div)') ? ' div' : ''} (then ${name(f.to)})`; };
    d.lastChild.textContent = near.length ? `Changes if: ${near.map(say).join('; ')}.` : 'No single assumption changes this pick within its tested range.';
  };
  return row;
}

function render() {
  if (!files) return;
  const ctx = context(), { list, info } = A.recommend(ctx, opts, DRAWS);
  const n = (s) => list.filter((w) => w.status === s).length;
  $('#atSummary').textContent = `${n('firm')} picks are firm, ${n('likely')} are likely and ${n('toss')} are close calls. ${n('only')} have a single option that adds loot, ${n('open')} cannot be priced, and ${n('free')} is purely your choice.`;
  const open = new Set([...document.querySelectorAll('#atWheels .wheel')].filter((r) => r.querySelector('details')?.open).map((r) => r.dataset.wheel));
  const out = [];
  for (const g of new Set(list.map((w) => w.group))) out.push(el('h3', { textContent: g }), ...list.filter((w) => w.group === g).map((w) => wheelRow(w, info, ctx)));
  $('#atWheels').replaceChildren(...out);
  for (const id of open) { const d = $(`#atWheels [data-wheel=${id}] details`); if (d) d.open = true; }

  const rows = Object.entries(info.encounters).map(([m, e]) => ({ m, ...e, total: e.own + e.monsters })).sort((a, b) => b.rateChosen * b.total - b.rate * b.total - (a.rateChosen * a.total - a.rate * a.total));
  $('#atWorth').replaceChildren(
    el('thead', {}, el('tr', {}, th('Mechanic'), th('Base chance', 1), th('With the tree', 1), th('Chosen Path', 1), th('Own drops (div)', 1), th('Monsters (div)', 1), th('Each (div)', 1))),
    el('tbody', {}, ...rows.map((r) => el('tr', {}, el('th', { scope: 'row', textContent: A.MECHANICS[r.m] }), R(pct(files.atlas.baseChance[r.m])), R(pct(r.rate)), R(pct(r.rateChosen)), R(num(r.own)), R(r.monsters ? num(r.monsters) : '–'), R(num(r.total))))));
  $('#atWorthNote').textContent = 'Chances are per map outside cities, before tablets. “With the tree” adds the 300% from each mechanic’s own passive and the biome’s Adept passive. “Monsters” is ordinary loot from the packs and Rares that come with it, or the extra loot of a possessed monster. For spirits, own drops are idols and Rites of Passage, and released spirits are included.';

  const out2 = Object.entries(files['atlas-prices'].groups).filter(([, g]) => g.fetchedAt !== files['atlas-prices'].fetchedAt).map(([t, g]) => `${t} (${new Date(g.fetchedAt).toLocaleDateString('en', { day: 'numeric', month: 'long' })})`);
  const lineage = files['atlas-prices'].groups.LineageSupportGems, skipped = lineage ? lineage.items.filter((x) => !files.atlas.globalLineage.includes(x.name)).map((x) => x.name) : [];
  $('#atOut').textContent = `${out2.length ? `Not refreshed at the last update, so older: ${listing(out2, 'and')}. ` : ''}Lineage Supports not counted because they come from a boss or league, or have no confirmed source: ${skipped.join(', ')}.`;
}

function field(k, label, hint, type) {
  const v = opts[k];
  if (type === 'bool') return el('label', { className: 'chk' }, el('input', { type: 'checkbox', checked: v, onchange() { save(k, this.checked); } }), el('span', {}, label, ...(hint ? [el('small', { textContent: hint })] : [])));
  if (typeof type === 'object') { const s = el('select', { onchange() { save(k, this.value); } }, ...Object.entries(type).map(([x, t]) => el('option', { value: x, textContent: t }))); s.value = v; return el('label', {}, label, s, el('small', { textContent: hint })); }
  const scale = type === 'pct' ? 100 : 1, r = A.ASSUMPTIONS[k];
  const input = el('input', { type: 'number', min: 0, step: 'any', value: +(v * scale).toPrecision(6), oninput() {
    const x = parseFloat(this.value) / scale, ok = r ? x > 0 && (!r.pct || r.hi > 1 || x <= 1) : x >= 0 && x <= 1;
    this.setAttribute('aria-invalid', !ok); if (ok) save(k, x);
  } });
  const range = r ? `Tested ${+(r.lo * scale).toPrecision(3)} to ${+(r.hi * scale).toPrecision(3)}.` : '';
  return el('label', {}, label, input, el('small', { textContent: [hint, range].filter(Boolean).join(' ') }));
}
function buildForms() {
  $('#atSetup').replaceChildren(
    field('biome', 'Biome you run outside cities', 'Pick “A mix” if you take maps as they come.', { mix: 'A mix', ...A.BIOMES }),
    field('cityPct', 'Maps in cities (%)', '', 'pct'), field('corruptedPct', 'Corrupted maps (%)', '', 'pct'), field('cleansedPct', 'Cleansed maps (%)', '', 'pct'),
    field('jackpots', 'Count jackpots in full', 'Off: a rare drop counts only by its chance to show up within 1,000 maps or exiles.', 'bool'),
    field('essenceCap', 'Distrust thin essence prices', 'A lower tier never counts for more than the next one.', 'bool'));
  const groups = { mech: 'What each mechanic drops', maps: 'Your maps', drops: 'Ordinary drops', city: 'Cities' };
  const open = [...document.querySelectorAll('#atOpts details')].map((d) => d.open);
  $('#atOpts').replaceChildren(...Object.entries(groups).map(([g, t], i) => el('details', { open: open[i] ?? false }, el('summary', { textContent: t }),
    el('div', { className: 'opts' }, ...Object.entries(A.ASSUMPTIONS).filter(([, r]) => r.group === g).map(([k, r]) => field(k, r.label, r.hint ?? '', r.pct ? 'pct' : 'num'))))));
}
for (const f of ['#atOpts', '#atSetup']) $(f).onsubmit = (e) => e.preventDefault();
$('#atReset').onclick = () => { opts = { ...opts, ...Object.fromEntries(Object.keys(A.ASSUMPTIONS).map((k) => [k, A.DEFAULTS[k]])) }; save('biome', opts.biome); buildForms(); };

async function load() {
  if (files) return;
  const names = ['atlas', 'atlas-prices', 'prices', 'drop-pool', 'rarity-tiers', 'exceptional-prices', 'spirits', 'idol-prices'];
  const all = Object.fromEntries((await Promise.all(names.map(json))).map((d, i) => [names[i], d]));
  files = { ...all, prices_: A.priceMap(all['atlas-prices']) };
  buildForms();
}
/** This tab's inputs and assumptions for the tablet tab, so both price a map the same way. change: assumptions edited there. */
export async function shared(change) {
  await load();
  if (change) { for (const [k, v] of Object.entries(change)) save(k, v); buildForms(); }
  return { ctx: context(), opts, league: files['atlas-prices'].league, price };
}
async function open() {
  try {
    await load();
    render();
    $('#atMain').hidden = false; $('#atError').hidden = true;
  } catch (e) {
    $('#atError').textContent = `Could not load the atlas data (${e.message}). Reload to try again.`;
    $('#atError').hidden = false;
  }
}
addEventListener('tabshown', (e) => { if (e.detail === 'atlas') open(); });
