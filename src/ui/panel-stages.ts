/** Werkbank: Stufen und Zündfolge rechts */
import { type Design, type Leg, legsOf, stagesOf } from '../core/design.ts';
import { partById, type PartId, ringOf, sectionPart } from '../core/parts.ts';
import { isArm, stackOf } from '../core/racks.ts';
import { type Burn, figuresOf } from '../core/rocket.ts';
import type { Site } from '../core/sites.ts';
import { isManual } from '../core/staging.ts';
import { fps, knots, pounds, range } from '../core/units.ts';
import type { Builder } from './builder.ts';
import { coins, h, icons } from './dom.ts';
import { autoButton, type createFiring, hasOrder } from './firing.ts';
import type { Hooks, Seen } from './panel.ts';

/** Liste der Stufen rechts, oder die Zündfolge */
export function createStages({ hooks, builder, space, stages, orderTabs, firing, site, seen, hover, stow, draw }: {
  hooks: Hooks; builder: Builder; space: boolean; stages: HTMLElement; orderTabs: HTMLElement; firing: ReturnType<typeof createFiring>; site: () => Site; seen: Seen;
  hover(stage: number | null): void; stow(chunk: Design | null): void; draw(): void;
}) {
  /** Stufen oder Zündfolge */
  let ordering = false;
  // ───────────── Stufen ─────────────
  const drawStages = () => {
    const design = builder.shown;
    const can = !space && hasOrder(design);
    const order = can && ordering;
    orderTabs.hidden = !can;
    stages.hidden = order;
    firing.root.hidden = !order;
    if (can) orderTabs.replaceChildren(
      ...([[false, 'Stages'], [true, 'Firing order']] as const).map(([on, name]) => h('button', { type: 'button', role: 'tab', 'data-order': String(on), 'aria-selected': String(on === ordering), onclick: () => { ordering = on; hooks.heard('click'); draw(); } }, name)),
      autoButton(isManual(design), (to) => builder.arrange(to)));
    if (order) return firing.draw();
    const list = stagesOf(design);
    const legs = space ? [] : legsOf(design);
    const burns = space ? figuresOf(design, site())?.burns ?? [] : [];
    const numbers = (b: Burn) => h('span.figures', null, h('b', null, `${coins(fps(b.dv))} ft/s`), h('b', null, `${b.push.toFixed(2)} g`), h('b', null, `${b.seconds.toFixed(0)} s`));
    const many = list.length > 1;
    const figures = (l: Leg) => {
      const burn = l.speed ? l.range / l.speed : 0;
      return h('span.figures', null, h('b', null, `${knots(l.speed)} kn`), h('b', null, `${range(l.range)} yd`), h('b', null, `${burn.toFixed(0)} s`));
    };
    const icon = (id: PartId) => (seen.thumbs[id] ? h('img', { src: seen.thumbs[id], alt: '', title: partById(id)!.name, draggable: 'false' }) : h('span.blank'));
    const rows = list.map(({ from, to }, stage) => {
      const mine = design.slice(from, to + 1);
      const own = legs.filter((l) => l.stage === stage);
      const beside = mine.flatMap((s) => s.fins).filter(isArm);
      const engine = mine.find((s) => sectionPart(s.id).kind === 'engine') ?? beside.flatMap(stackOf).find((s) => sectionPart(s.id).kind === 'engine');
      const sides = mine.flatMap((s) => s.fins).filter((f) => ['boost', 'pod'].includes(partById(f.id)!.kind));
      const extra = own.filter((l) => l.side).map((l) => {
        const part = sides.find((f) => partById(f.id)!.kind === l.side)!;
        return h('span.leg', null, icon(part.id), h('em', null, `${partById(part.id)!.name} ×${ringOf(part)}`), figures(l));
      });
      const flown = own.filter((l) => !l.side);
      // von Hand abgeworfen, bevor sie zündet: Dann hat die Stufe keinen eigenen Abschnitt
      const main = flown.filter((l) => l.range).at(-1) ?? flown.at(-1);
      // solange Seitenstapel mitbrennen, ist es ein eigener Abschnitt
      for (const l of flown.filter((x) => x !== main && x.racks)) {
        const spot = l.racks!.lit[0] ?? l.racks!.gone[0];
        const arm = spot ? design[spot.section]?.fins[spot.fin ?? -1] : isManual(design) ? undefined : beside[0];
        if (!arm) {
          if (l.range && engine) extra.push(h('span.leg', null, icon(engine.id), h('em', null, partById(engine.id)!.name), figures(l)));
          continue;
        }
        const burner = stackOf(arm).find((s) => sectionPart(s.id).kind === 'engine') ?? arm;
        extra.push(h('span.leg', null, icon(burner.id), h('em', null, `Side stacks ×${ringOf(arm)}`), figures(l)));
      }
      const burn = burns.find((b) => b.stage === stage);
      if (space) extra.push(...beside.filter((f) => stackOf(f).length).map((f) => {
        const burner = stackOf(f).find((s) => ['engine', 'tank'].includes(sectionPart(s.id).kind)) ?? f;
        return h('span.leg', null, icon((stackOf(f).find((s) => sectionPart(s.id).kind === 'engine') ?? burner).id), h('em', null, `Side stacks ×${ringOf(f)}`));
      }), ...sides.map((f) => h('span.leg', null, icon(f.id), h('em', null, `${partById(f.id)!.name} ×${ringOf(f)}`))));
      const lbs = space ? pounds(burn?.mass ?? 0) : own[0] ? pounds(own[0].balance.mass) : 0;
      return h('li', { 'data-on': builder.stage === stage && many ? '' : undefined },
        h('button.stage', {
          type: 'button', 'data-stage': stage, 'aria-pressed': String(builder.stage === stage && many),
          onclick: () => builder.work(stage),
          onpointerenter: () => hover(stage), onpointerleave: () => hover(null)
        },
        h('i.number', null, String(list.length - stage)),
        h('span.leg', null, engine ? icon(engine.id) : h('span.blank'), h('em', null, engine ? partById(engine.id)!.name : space ? 'No engine' : 'No motor'), engine && (space ? burn && numbers(burn) : main && figures(main))),
        ...extra.reverse(),
        h('small', null, `${coins(lbs)} lb at ignition${space || !main ? '' : ` · ${main.agility} °/s`}`)),
        builder.stage === stage && h('button.step.stow', { type: 'button', 'aria-label': 'Save stage as assembly', title: 'Save stage as assembly', onclick: () => stow(builder.piece(stage)) }, icons.store()));
    });
    stages.replaceChildren(...rows, h('li.add', null, h('button', { type: 'button', 'data-extend': '', onclick: () => builder.extend() }, icons.plus(), 'Add stage')));
  };

  return { drawStages };
}
