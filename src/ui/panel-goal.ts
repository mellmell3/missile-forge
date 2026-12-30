/** Flight line: Ziel, Angriffsplan, Flugzeug, Bauauftrag und Startplatz */
import { dropOf, LOW, RUN_IDS, runFor, RUNS, salvoFor, SALVOS } from '../core/attack.ts';
import { misfit, MISFIT } from '../core/boat.ts';
import { kitOf, runKit } from '../core/cargo.ts';
import { checked, parseContract, specText } from '../core/contracts.ts';
import { ARMOR, punch } from '../core/damage.ts';
import { type Design, grounded, stagesOf, statsOf } from '../core/design.ts';
import { blooded } from '../core/first-day.ts';
import { tooMuch } from '../core/jets.ts';
import { hitsFor } from '../core/mission.ts';
import { DAILY, type Order, parseOrder, reward, RULES } from '../core/orders.ts';
import { METALS, partById } from '../core/parts.ts';
import { regionById } from '../core/regions.ts';
import { jetsOf } from '../core/research.ts';
import { courseOf, figuresOf, goalOf, needFor, payloadOf } from '../core/rocket.ts';
import { BONUS, isSat, SERVICE, titleOf, WORK } from '../core/satellites.ts';
import { buySite, isUnlocked, newContract, type Save, takeAim } from '../core/save.ts';
import { isLand, LAND, shipById, type ShipDef, SHIPS } from '../core/ships.ts';
import { type Site, siteById, SITES, spinOf } from '../core/sites.ts';
import { feet, fps, nmi, pounds, range } from '../core/units.ts';
import { reachOf } from '../core/watch.ts';
import type { Builder, Desk } from './builder.ts';
import { coins, h, icons, money } from './dom.ts';
import type { Bay, Hooks, Seen } from './panel.ts';

/** Ziel, Angriffsplan, Flugzeug und Bauauftrag; bei Trägerraketen Startplatz und Bahn */
export function createGoal({ hooks, save, desk, builder, space, proto, sheets, seen, site, unfit, tons, tender, goal, plan, plane, fleet, start, centralButton, draw }: {
  hooks: Hooks; save: Save; desk: Desk; builder: Builder; space: boolean; proto: boolean; sheets(): Bay | 'both'; seen: Seen; site: () => Site; unfit(d: Design): string | null; tons(kg: number): string;
  tender: HTMLElement; goal: HTMLElement; plan: HTMLElement; plane: HTMLElement; fleet: HTMLElement; start: HTMLButtonElement; centralButton: HTMLButtonElement; draw(): void;
}) {
  /** Bauauftrag des Bureau of Ordnance; Klick faltet ihn zusammen */
  let folded = false;
  /** Flugzeug und was es tragen kann */
  const REASON = { heavy: 'Too heavy', long: 'Too long', wide: 'Warhead too big' } as const;
  const jets = new Map<string | number, string>();
  const drawPlane = () => {
    if (proto) {
      const { parts, metals, price, tech, loot } = hooks.order();
      const n = parts.length + metals.length;
      plane.title = loot ? `One part has to be captured from ${regionById(loot).boss.name}` : tech ? 'Some of it has to be researched first' : 'Buy what is missing and move the design to the Missiles bench';
      plane.toggleAttribute('data-over', false);
      return plane.replaceChildren(h('b', null, n ? `${n} part${n > 1 ? 's' : ''} missing` : 'All parts in stock'), h('span', null, n ? money(price) : ''));
    }
    const jet = hooks.carrier();
    /** auf Wache zählt das Flugzeug nur, wenn es die Rakete auch trägt */
    const grounds = () => (hooks.duty()?.pad ?? 'hangar') !== 'hangar';
    const mine = jetsOf(save);
    [fleet.firstElementChild, fleet.lastElementChild].forEach((b, i) => {
      (b as HTMLButtonElement).hidden = mine.length < 2 || grounds();
      (b as HTMLButtonElement).disabled = (i ? mine.at(-1) : mine[0]) === jet.tier;
    });
    const over = desk.design.length ? tooMuch(jet, builder.shown) : null;
    const { mass, length } = jet.carry;
    plane.hidden = grounds();
    plane.toggleAttribute('data-over', !!over);
    if (sheets() === 'line' && !jets.has(jet.tier)) jets.set(jet.tier, hooks.jet(jet.tier));
    plane.replaceChildren(jets.has(jet.tier) ? h('img', { src: jets.get(jet.tier), alt: '' }) : '', h('b', null, jet.name), h('span', null, over === 'wide' ? 'warhead too big' : Number.isFinite(mass) ? `${jet.rails > 1 ? `${jet.rails} × ` : ''}${coins(pounds(mass))} lb, ${feet(length).toFixed(1)} ft` : `${jet.rails} × any size`));
  };
  /** Bahn, Nutzen des Satelliten und was schon oben ist */
  /** Zettel unter dem Ziel: der Befehl dafür, sonst wie viele am Brett hängen */
  const memo = (mine: (o: Order) => string | null): HTMLElement => {
    const all = [save.daily.done ? null : save.daily.id, ...save.orders].map((id, i) => ({ o: parseOrder(id), times: i ? 1 : DAILY }));
    const open = all.flatMap(({ o, times }) => (o ? [{ o, times }] : []));
    const hit = open.map(({ o, times }) => ({ text: mine(o), coins: reward(o).coins * times })).filter((x) => x.text);
    const [first] = hit;
    return h('button.memo', { type: 'button', title: `${hit.map((x) => x.text).join('\n')}${hit.length ? '\n' : ''}Ready room (O)`, 'data-on': !!first, onclick: () => hooks.ready() },
      ...(first ? [h('b', null, hit.length > 1 ? `${hit.length} orders` : 'Order'), hit.length > 1 ? null : h('span', null, first.text!), h('em', null, `+${money(hit.reduce((n, x) => n + x.coins, 0))}`)] : [h('span', null, open.length ? `${open.length} orders posted` : 'Ready room')]));
  };
  const drawOrbit = () => {
    const load = payloadOf(builder.shown);
    const f = figuresOf(builder.shown, site());
    const here = site();
    const owned = save.sites.includes(here.id);
    centralButton.hidden = true;
    plane.hidden = !save.sats.length && !save.film;
    plane.replaceChildren(h('b', null, 'In orbit'), h('span', null, save.sats.map((s) => `${titleOf(s)} ${s.left}`).join(' · ')));
    const { film } = save;
    plane.toggleAttribute('data-film', film);
    if (film) plane.replaceChildren(h('b', null, 'Film capsule ready'), h('span', null, 'Catch it'));
    plane.title = film ? 'Fly out and catch it in the air' : 'Satellites and the watches they have left';
    const step = (d: number) => () => {
      seen.place = Math.min(SITES.length - 1, Math.max(0, seen.place + d));
      if (save.sites.includes(site().id)) {
        save.site = site().id;
        hooks.changed();
      }
      draw();
    };
    const aim = load && goalOf(load, here);
    const needs = f && f.dv < f.need;
    const wish = load && isSat(load.id) && load.id !== 'sat-8' ? SERVICE[load.id] : null;
    const kit = load && kitOf(builder.shown);
    const run = kit && runKit(kit, { peri: goalOf(load, here).low / 1000, apo: goalOf(load, here).far / 1000 }, here.id);
    const lost = wish?.only && wish.only !== here.id;
    goal.replaceChildren(
      h('button.step', { type: 'button', 'aria-label': 'Previous launch site', disabled: seen.place === 0, onclick: step(-1) }, icons.left()),
      h('div.ship.site', { 'data-locked': owned ? undefined : '', 'data-site': here.id },
        h('strong', null, here.name),
        h('small', null, here.note),
        h('small', null, h('span', { class: f && f.mass > here.most ? 'far' : '' }, here.most < 2e6 ? `up to ${tons(here.most)} tons` : 'any weight')),
        aim && h('small', { 'data-kit': '' }, aim.range ? `${here.test.name} ${coins(nmi(aim.range * 6371))} nmi` : `${coins(nmi(aim.low / 1000))}${aim.far > 3e8 ? ' nmi, then the moon' : aim.far > aim.low ? ` × ${coins(nmi(aim.far / 1000))} nmi` : ' nmi'}`, ' · ',
          h('span', { class: needs ? 'far' : '' }, `${coins(fps(needFor(aim, spinOf(here, courseOf(load, here)))))} ft/s`)),
        run && h('small', { 'data-kit': '' }, h('span', { class: kit.give < kit.need ? 'far' : '' }, `Power ${kit.give} of ${kit.need} kW`)),
        run && h('small', { 'data-kit': '' }, run.why ? h('span.far', null, run.why.replace(/\.$/, '').split('. ')[0]!) : `${run.does.map((x) => WORK[x]).join(' + ')} · ${run.left} watch${run.left > 1 ? 'es' : ''}${run.naps ? ', dark at night' : ''}`),
        wish && h('small', null, lost ? h('span.far', null, `Only from ${siteById(wish.only!).name}`) : wish.best === here.id ? `Best site, +${BONUS} watches` : wish.does),
        h('span.pips', null, ...SITES.map((x, i) => h('i', { 'data-now': i === seen.place ? '' : undefined, 'data-done': save.sites.includes(x.id) ? '' : undefined })))),
      h('button.step', { type: 'button', 'aria-label': 'Next launch site', disabled: seen.place === SITES.length - 1, onclick: step(1) }, icons.right()),
      memo((o) => (o.kind === 'space' ? (o.sat === 'moon-1' ? 'hit the moon' : o.sat === 'cap-2' ? 'orbit a man and bring him home' : `orbit a ${partById(o.sat)!.name}`) : null)));
    if (!owned) {
      start.disabled = save.coins < here.price;
      start.replaceChildren(...(start.disabled ? [`Site costs ${money(here.price)}`] : [`Buy site ${money(here.price)}`]));
      return;
    }
    const lack = unfit(desk.design);
    start.disabled = !!lack;
    const extra = builder.preview ? partById(builder.preview)!.name : builder.trial && METALS[builder.trial].name;
    start.textContent = lack ?? (extra ? `Roll out without ${extra}` : 'Roll out');
  };
  const settle = () => {
    if (!buySite(save, site().id)) return;
    save.site = site().id;
    hooks.heard('coins');
    hooks.changed();
    draw();
  };
  const drawTender = () => {
    const c = hooks.bench === 'missiles' && !hooks.duty() ? parseContract(save.contract) : null;
    tender.hidden = !c;
    if (!c) return;
    const done = checked(c, builder.shown);
    const all = done.every(Boolean);
    const shut = folded || stagesOf(builder.shown).length > 2;
    tender.toggleAttribute('data-shut', shut);
    tender.replaceChildren(
      h('button.head', { type: 'button', title: shut ? 'Unfold' : 'Fold', 'aria-expanded': String(!shut), onclick: () => { folded = !folded; drawTender(); } },
        h('small', null, 'Bureau of Ordnance'), h('strong', null, `Project ${c.word}`), h('em', null, `+${money(c.coins)}`, h('span', null, `+${c.science}`, icons.flask()))),
      h('ul', null, ...c.specs.map((s, i) => h('li', { 'data-ok': done[i] ? '' : undefined }, h('i', { 'aria-label': done[i] ? 'met' : 'not met' }), specText(s)))),
      h('p', null, all ? 'Now prove it with a hit' : 'Build it, then hit something',
        h('button.another', { type: 'button', 'aria-label': 'Ask for another contract', title: 'Ask for another contract', onclick: () => {
          newContract(save);
          hooks.heard('click');
          hooks.changed();
          drawTender();
        } }, icons.redo())),
      ...(all ? [h('b.stamp', null, 'Meets spec')] : []));
  };
  const drawGoal = () => {
    drawTender();
    if (space) return drawOrbit();
    drawPlane();
    const duty = hooks.duty();
    const lack = grounded(desk.design);
    if (proto) {
      const { price, tech, loot } = hooks.order();
      centralButton.replaceChildren(loot ? 'Capture' : tech ? 'Research' : price ? 'Order' : 'Build');
      centralButton.title = loot ? 'Show the flagship that carries the missing part' : tech ? 'Research what is missing' : 'Buy what is missing and move the design to the Missiles bench';
      centralButton.disabled = !!lack || (!tech && !loot && save.coins < price);
    } else {
      centralButton.hidden = !duty;
      centralButton.replaceChildren('Strike missions');
    }
    plan.replaceChildren();
    if (duty) {
      const s = statsOf(builder.shown);
      const reach = reachOf(s.range);
      const hits = hitsFor(duty.ship.hp, punch(s, duty.ship));
      goal.replaceChildren(h('span'), h('div.ship.need', null,
        h('strong', null, duty.title),
        h('small', null, h('span', { class: reach < duty.range ? 'far' : '' }, `${range(reach)} of ${range(duty.range)} yd`)),
        h('small', null, h('span', { class: hits > duty.hits ? 'far' : '' }, Number.isFinite(hits) ? `${duty.ship.name}: ${hits} hit${hits === 1 ? '' : 's'}, max ${duty.hits}`  : 'No warhead')),
        duty.pad === 'sub' && !!misfit(builder.shown) && h('small', null, h('span.far', null, MISFIT[misfit(builder.shown)!])),
        duty.pad === 'hangar' && !!tooMuch(hooks.carrier(), builder.shown) && h('small', null, h('span.far', null, `Too much for the ${hooks.carrier().name}`))), h('span'));
      start.disabled = !!lack;
      start.textContent = lack ?? 'Back to CIC';
      return;
    }
    const ship = seen.target;
    const land = isLand(ship.id);
    const list: readonly ShipDef[] = land ? LAND : SHIPS;
    const at = list.findIndex((s) => s.id === ship.id);
    const open = proto || !!ship.flag || isUnlocked(save, ship.id);
    const { range: far, ...force } = statsOf(builder.shown);
    const hits = hitsFor(ship.hp, punch(force, ship));
    const enough = hits <= ship.missiles;
    // Land und See sind zwei Reihen; beim Wechsel zum schwersten Ziel, das schon offen ist
    const last = (of: readonly ShipDef[]) => of.filter((s) => proto || isUnlocked(save, s.id)).at(-1) ?? of[0]!;
    const realm = h('span.realm', { role: 'group', 'aria-label': 'Targets' }, ...([['At sea', SHIPS, false], ['Ashore', LAND, true]] as const).map(([label, of, on]) =>
      h('button', { type: 'button', 'aria-pressed': String(on === land), onclick: on === land && !ship.flag ? () => {} : () => take(last(of))() }, label)),
      !proto && h('button.tochart', { type: 'button', title: 'Sea chart (N)', onclick: () => hooks.chart() }, 'Chart'));
    const picture = (sheets() === 'line' && hooks.portrait(ship.id)) || seen.ships[ship.id];
    const take = (next: ShipDef) => () => {
      seen.target = next;
      if (!proto && takeAim(save, next)) hooks.changed();
      drawGoal();
    };
    // Angriffsplan: Anflug und Salve
    const run = runFor(ship.id, save.run);
    const drop = run === 'low' ? LOW.from : dropOf(run, ship).distance;
    const { rails } = hooks.carrier();
    const torpedo = force.effect === 'torpedo';
    const salvo = torpedo ? 1 : salvoFor(save.salvo, hooks.carrier(), ship.missiles);
    const set = (change: Partial<Pick<Save, 'run' | 'salvo'>>) => () => {
      Object.assign(save, change);
      hooks.changed();
      drawGoal();
    };
    const attack = !proto && open && h('div.attack', null,
      h('span', { role: 'group', 'aria-label': 'Approach' }, ...RUN_IDS.map((r) => h('button', { type: 'button', 'aria-pressed': String(r === run), disabled: runFor(ship.id, r) !== r, title: runFor(ship.id, r) === r ? RUNS[r].note : 'Only pays against armed targets', onclick: set({ run: r }) }, profile(RUNS[r].level), h('strong', null, RUNS[r].name), h('small', null, RUNS[r].brief)))),
      h('span', { role: 'group', 'aria-label': 'Salvo' }, ...SALVOS.map((n) => h('button', { type: 'button', 'aria-pressed': String(n === salvo), 'aria-label': `Salvo of ${n}`, disabled: n > 1 && (torpedo || n > rails || n > ship.missiles), title: n === 1 ? 'One at a time' : torpedo ? 'Torpedoes drop one by one' : n > rails ? `Needs an aircraft with ${n} racks` : `${n} missiles, one behind the other. When one is gone, you fly the next`, onclick: set({ salvo: n }) }, h('strong', null, `×${n}`), h('small', { 'aria-hidden': 'true' }, ...Array.from({ length: n }, () => icons.missile()))))));
    goal.replaceChildren(
      realm,
      h('button.step', { type: 'button', 'aria-label': land ? 'Previous target' : 'Smaller ship', disabled: at === 0, onclick: take(list[at - 1] ?? ship) }, icons.left()),
      h('div.ship', { 'data-locked': open ? undefined : '' },
        h('figure', null, picture ? h('img', { src: picture, alt: '' }) : h('span.blank'), land ? null : h('figcaption', null, `${coins(Math.round(feet(ship.length)))} ft`)),
        h('strong', null, ship.name, ship.flag ? h('em', { title: 'Flagship: more armor, more escorts' }, 'flagship') : ARMOR[ship.id] ? h('em', { title: land ? 'Thick concrete: pierce it or dive at the roof' : 'Pierce the belt or dive at the deck' }, 'armored') : null),
        open
          ? h('small', null, h('span', { class: enough && !(land && force.effect === 'torpedo') ? '' : 'far' }, land && force.effect === 'torpedo' ? 'Torpedoes stop at the beach' : !Number.isFinite(hits) ? 'No explosives' : enough ? `${hits} hit${hits > 1 ? 's' : ''} to ${land ? 'destroy' : 'sink'}` : `${hits} hits, only ${ship.missiles} missiles`),
            ' · ', h('span', { class: far < drop ? 'far' : '' }, `${range(drop)} yd`))
          : h('small', null, icons.lock(), `First: ${ship.opens ? shipById(ship.opens).name : SHIPS[at - 1]!.name}`),
        h('span.pips', null, ...list.map((s) => h('i', { 'data-now': s === ship && !ship.flag ? '' : undefined, 'data-done': save.sunk[s.id] ? '' : undefined })))),
      h('button.step', { type: 'button', 'aria-label': land ? 'Next target' : 'Larger ship', disabled: at === list.length - 1, onclick: take(list[at + 1] ?? ship) }, icons.right()),
      ...(proto || !blooded(save) ? [] : [memo((o) => (o.kind === 'ship' && o.ship === ship.id ? RULES[o.rule].short(o.n) : null))]));
    if (attack) plan.append(attack);
    if (proto) {
      start.disabled = !!lack;
      start.textContent = lack ?? 'Test flight';
      return;
    }
    const over = lack ? null : tooMuch(hooks.carrier(), desk.design);
    start.disabled = !open || !!lack || !!over;
    // angesehenes Teil fliegt nicht mit, solange es nicht gekauft ist
    const extra = builder.preview ? partById(builder.preview)!.name : builder.trial && METALS[builder.trial].name;
    start.textContent = open && lack ? lack : open && over ? REASON[over] : extra ? `Launch without ${extra}` : 'Launch';
  };

  /** Anflug als kleines Bild: Höhe, Abwurf, Ziel auf dem Wasser */
  const profile = (level: number): HTMLElement => {
    const y = 34 - level * 27;
    const box = h('span.profile');
    box.innerHTML = `<svg viewBox="0 0 100 42" aria-hidden="true"><path d="M0 37H100" opacity="0.4"/><path d="M6 ${y}H${62 - level * 34}L88 36"/><path d="M80 37l2 3h12l3-5h-5v-4h-5v4z" fill="currentColor" stroke="none"/><circle cx="${62 - level * 34}" cy="${y}" r="2.6" fill="currentColor" stroke="none"/></svg>`;
    return box;
  };
  return { settle, drawGoal };
}
