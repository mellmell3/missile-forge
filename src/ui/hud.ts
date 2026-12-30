import { closeness, PAY, SALVOS, type Salvo } from '../core/attack.ts';
import { hiddenAt } from '../core/flak.ts';
import type { Design } from '../core/design.ts';
import type { Outcome, Readout } from '../game/battle.ts';
import type { Escort } from '../game/guards.ts';
import type { Input } from '../game/input.ts';
import type { Frame } from '../game/ship-thumbs.ts';
import { isLand, type TargetId } from '../core/ships.ts';
import type { First } from '../core/research.ts';
import { zoneName, type Zone } from '../core/damage.ts';
import { flakTip, payout, STREAK, type Mission } from '../core/mission.ts';
import { feet, knots, range as far, yards } from '../core/units.ts';
import { summary, trailMap, type Tape, type Wide } from '../core/recorder.ts';
import { strip } from './strip.ts';
import { coins, h, icons, money } from './dom.ts';
import type { Patrol } from '../core/patrol.ts';
import { carriedRow } from './honors.ts';

/** Rakete, die man als Nächstes nehmen kann; now = die vom letzten Schuss */
export interface Shot { name: string; note: string; design: Design; now: boolean }
export interface Hud {
  root: HTMLElement;
  /** post = Schuss aus der Zentrale: Kontakt statt Schiffsname, Raketen auf Vorrat; 'range' = Testgelände */
  begin(mission: Mission, hint: string, post?: { name: string; left: number } | 'range'): void;
  frame(data: Readout, input: Input, flying: boolean): void;
  /** row = Treffer hintereinander */
  impact(outcome: Outcome, damage: number, mission: Mission, zone: Zone | null, guard?: Escort, row?: number): void;
  /** Salve: kurz melden, was die vorige Rakete getan hat; gelenkt wird schon die nächste */
  next(outcome: Outcome, damage: number, mission: Mission, zone: Zone | null, guard?: Escort): void;
  /** «Nächste Rakete» anbieten; photos = nochmals die Bilder der Drohne ansehen */
  offerNext(mission: Mission, rack: readonly Shot[], go: (shot: Shot | null, salvo: Salvo) => void, photos?: () => void, salvo?: { now: Salvo; most: number }): void;
  /** zurück ans Radar, statt zu warten */
  offerBack(go: () => void, mission: Mission): void;
  /** science = Forschungspunkte samt Bestmarken, news = was neu frei ist */
  result(mission: Mission, gain: { science: number; firsts: readonly First[]; news: readonly HTMLElement[] }, again: { label: string; go: () => void }, workshop: () => void, film?: (() => void) | null): void;
  /** Testflug: Streifen des Flugschreibers, before = der vorige */
  /** Endlosfahrt vorbei; best = bisher meiste Schiffe */
  patrol(p: Patrol, best: number, science: number, again: () => void, workshop: () => void, film?: (() => void) | null): void;
  report(mission: Mission, tape: Tape, before: Tape | null, again: () => void, workshop: () => void, film?: (() => void) | null): void;
  /** Übungsschiessen: nächster Handgriff */
  coach(text: string): void;
  pause(resume: () => void): void;
  clear(): void;
  /** Ränder neu messen (Kerbe, Home-Balken) */
  resize(): void;
}

/** Knopf, der auch mit dem zweiten Finger geht, während der erste steuert (dann gibt es kein «click») */
const alsoSecond = (button: HTMLButtonElement, go: () => void): HTMLButtonElement => {
  let at = -1000;
  button.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch' || e.isPrimary) return;
    at = e.timeStamp;
    go();
  });
  button.addEventListener('click', (e) => {
    if (e.timeStamp - at > 500) go();
  });
  return button;
};

export function createHud(hooks: { camera(): void; photo(): void; quit(): void; /** Seitenansicht mit Ausschnitt in Metern */ picture(id: TargetId): { src: string; frame: Frame } | null }): Hud {
  const ammo = h('div.ammo', { 'aria-label': 'Missiles' });
  const name = h('strong');
  const life = h('b');
  const head = h('div.foe', null, name, h('span.bar', null, life));
  const camera = alsoSecond(h('button.round', { type: 'button', 'aria-label': 'Switch camera' }, icons.camera()), hooks.camera);
  const photo = alsoSecond(h('button.round.snapshot', { type: 'button', 'aria-label': 'Photo mode', title: 'Photo mode (F)' }, icons.photo()), hooks.photo);
  const quit = alsoSecond(h('button.round', { type: 'button', 'aria-label': 'End mission' }, icons.close()), hooks.quit);
  const mark = h('div.mark', null, h('span'));
  const range = mark.firstElementChild as HTMLElement;
  const arrow = h('div.arrow', null, icons.right());
  const aim = h('div.aim');
  const ring = h('div.stick', null, h('i'));
  const knob = ring.firstElementChild as HTMLElement;
  const fuelBar = h('b');
  const fuel = h('div.fuel', null, h('span.bar', null, fuelBar), h('small', null, 'Fuel'));
  const fuelText = fuel.lastElementChild as HTMLElement;
  const hullBar = h('b');
  const hull = h('div.hull', null, h('span.bar', null, hullBar), h('small', null, 'Airframe'));
  const hullText = hull.lastElementChild as HTMLElement;
  let wasStrained = false;
  /** was ein Abwurf aus dieser Nähe je Treffer einbringt */
  const bonus = h('p.bonus');
  const height = h('b');
  const heightText = h('small', null, 'Altitude');
  const alt = h('div.alt', null, height, heightText);
  /** Bremsklappen, nur mit dem Teil am Rumpf */
  const brake = h('p.brake', { hidden: true }, h('kbd', null, 'Space'), 'Air brakes');
  const gauges = h('div.gauges', null, fuel, hull, alt);
  /** Abfangrakete, die uns verfolgt */
  const hunter = h('div.hunter', { hidden: true }, h('span'));
  const hurt = h('div.hurt');
  const hint = h('p.hint');
  const banner = h('p.banner', { role: 'status' });
  const flash = h('div.flash');
  const sheet = h('div.sheet');
  const root = h('div.hud', { hidden: true }, flash, hurt, mark, hunter, arrow, aim, ring, brake, h('header.top', null, ammo, head, h('div.tools', null, camera, photo, quit)), gauges, bonus, hint, banner, sheet);

  let hinting = false;
  let torn = false;
  let lastRange = -1;
  let wasEmpty: boolean | null = null;
  let lastHull = 1;
  let lastHeight = -1;
  /** zuletzt angezeigte Warnung */
  let warned = '';
  const safe = { t: 0, r: 0, b: 0, l: 0 };

  /** air = Raketen, die gerade fliegen */
  const drawAmmo = (left: number, all: number, air = 0) => ammo.replaceChildren(...all > 14 ? [icons.missile(), String(left)] : Array.from({ length: all }, (_, i) => {
    const icon = icons.missile();
    if (i >= left + air) icon.dataset.used = '';
    else if (i >= left) icon.dataset.air = '';
    return icon;
  }));
  const move = (node: HTMLElement, x: number, y: number) => (node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
  /** bester Treffer als Film der Bordkamera */
  const filmButton = (go?: (() => void) | null) => !!go && h('button.quiet', { type: 'button', title: 'Gun camera film of the best hit', onclick: go }, 'Film');
  const primary = (label: string, go: () => void) => h('button.go', { type: 'button', 'data-primary': '', onclick: go }, label);
  const calm = () => {
    sheet.replaceChildren();
    sheet.className = 'sheet';
    banner.className = 'banner';
    banner.textContent = '';
  };

  /** Mehrfachträger: wie viele Köpfe angekommen sind */
  const split = (mission: Mission): string => {
    const heads = mission.shots.at(-1)?.heads;
    return heads?.hit ? `${heads.hit} of ${heads.of} warheads hit` : '';
  };
  /** Abstand zur Bordwand, ab 100 auf Zehner gerundet */
  const gapText = (metres: number): string => {
    const n = Math.max(1, yards(metres));
    return `${coins(n < 100 ? Math.round(n) : Math.round(n / 10) * 10)} yd`;
  };
  /** warum daneben: Seite und Abstand zur Bordwand */
  const passed = (w: Wide | undefined): string => {
    if (!w) return '';
    const gap = gapText(w.gap);
    return w.side === 'short' ? (w.dry ? `Out of fuel ${gap} short` : `${gap} short`) : w.side === 'high' ? `Passed ${gap} over the target` : `Passed ${gap} ${w.side}`;
  };
  /** kleine Karte von oben: Flugrichtung nach oben, das Ziel in der Mitte des Wegs */
  const trail = (mission: Mission): HTMLElement | false => {
    const w = mission.shots.at(-1)?.wide;
    if (!w || mission.shots.at(-1)?.outcome !== 'miss') return false;
    const { width, height, path, end, close, ship, scale } = trailMap(w, mission.ship);
    const from = scale.left ? 10 : width - 10 - scale.px;
    const hull = isLand(mission.ship.id) ? 'M-1 -1H1V1H-1Z' : 'M0 -1C.7 -.62 1 -.2 1 .3L.8 1H-.8L-1 .3C-1 -.2 -.7 -.62 0 -1Z';
    const box = h('figure.trail', null, h('figcaption', null, passed(w)));
    box.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Track from above"><path class="trail-ship" d="${hull}" transform="translate(${ship.x} ${ship.y}) rotate(${ship.turn}) scale(${ship.half.beam} ${ship.half.length})"/><path class="gap" d="M${ship.x} ${ship.y}L${close.x} ${close.y}"/><path class="trail-track" d="${path}"/>${end ? `<path class="end" d="M${end.x - 5} ${end.y - 5}l10 10m0 -10l-10 10"/>` : ''}<path class="scale" d="M${from} ${height - 14}v5h${scale.px}v-5"/><text x="${from + scale.px / 2}" y="${height - 14}">${coins(scale.yards)} yd</text></svg>`);
    return box;
  };
  /** Überschrift und kleine Zeile zu einem Einschlag */
  const say = (outcome: Outcome, damage: number, mission: Mission, zone: Zone | null, guard?: Escort): [string, string] => [
    outcome === 'fail' ? mission.shots.at(-1)?.fail?.title ?? 'Missile lost' : outcome === 'mock' ? 'Plywood!' : outcome === 'miss' ? 'Miss' : outcome === 'shot' ? 'Shot down' : outcome === 'jet' ? 'Aircraft lost' : outcome === 'abort' ? 'Destroyed' : outcome === 'sunk' ? `Target ${isLand(mission.ship.id) ? 'destroyed' : 'sunk'}` : guard ? `${guard.def.name} ${guard.sunk ? 'sunk' : guard.quiet ? 'silenced' : 'hit'}` : damage ? `Hit −${coins(damage)}` : 'Hit',
    (outcome === 'fail' && mission.shots.at(-1)?.fail?.why) || (!guard && split(mission)) || (!guard && outcome === 'hit' && mission.damage.hits.at(-1)?.note) || (zone && zone !== 'hull' ? zoneName(guard ? guard.def.id : mission.ship.id, zone) : outcome === 'mock' ? 'A decoy site' : outcome === 'jet' ? 'Crew picked up' : outcome === 'miss' ? passed(mission.shots.at(-1)?.wide) : '')
  ];
  /** selbst verschuldete Verluste, der letzte mit Grund */
  const failures = (mission: Mission) => {
    const lost = mission.shots.filter((s) => s.fail);
    const flak = flakTip(mission);
    const advice = flak ? [h('p.why', null, h('b', null, `${flak.lost} shot down: `), flak.tip)] : [];
    return lost.length ? [...advice, h('p.why', null, h('b', null, `${lost.length > 1 ? `${lost.length} missiles failed` : lost[0]!.fail!.title}: `), lost.at(-1)!.fail!.why)] : advice;
  };
  const spark = (outcome: Outcome) => {
    flash.classList.remove('on');
    void flash.offsetWidth;
    if (outcome === 'hit' || outcome === 'sunk' || outcome === 'guard') flash.classList.add('on');
  };
  let ending = 0;
  /** was gerade fliegt, für die Anzeige oben links; und was der nahe Abwurf wert ist */
  let aloft: { left: number; all: number; reward: number } | null = null;
  let airborne = -1;
  let worth = -1;

  /** Trefferkarte: Seitenansicht mit den Einschlägen, der letzte ist hell */
  const hitMap = (mission: Mission): HTMLElement | false => {
    const { hits } = mission.damage;
    const p = hits.length > 0 && hooks.picture(mission.ship.id);
    if (!p) return false;
    const { src, frame: f } = p;
    const zones = [...new Set(hits.map((x) => x.zone))].filter((z) => z !== 'hull');
    return h('figure.hits', null,
      h('div', null, h('img', { src, alt: '' }), ...hits.map((x, i) => h('i', { 'data-last': i === hits.length - 1, style: `left:${(((x.x - f.x) / f.w) * 100).toFixed(1)}%;top:${((1 - (x.y - f.y) / f.h) * 100).toFixed(1)}%` }))),
      zones.length > 0 && h('figcaption', null, zones.map((z) => zoneName(mission.ship.id, z)).join(' · ')));
  };

  /** eine Zeile: der Name, wenn es nur einer ist, sonst wie viele */
  const bundle = <T>(list: readonly T[], many: string, name: (x: T) => string, amount: (list: readonly T[]) => (string | HTMLElement)[], kind = 'extra'): HTMLElement | false =>
    list.length > 0 && h(`li.${kind}`, { title: list.length > 1 ? list.map(name).join('\n') : null }, h('span', null, list.length > 1 ? `${list.length} ${many}` : name(list[0]!)), h('b', null, ...amount(list)));

  return {
    root,
    begin(mission, text, from) {
      const post = typeof from === 'object' && from;
      calm();
      root.hidden = false;
      root.dataset.flying = '';
      if (from === 'range') ammo.replaceChildren(h('span', null, 'Test range'));
      else if (post) ammo.replaceChildren(icons.missile(), String(post.left));
      else drawAmmo(mission.left, mission.ship.missiles);
      aloft = from ? null : { left: mission.left, all: mission.ship.missiles, reward: mission.ship.reward };
      airborne = worth = -1;
      clearTimeout(ending);
      root.removeAttribute('data-run');
      name.textContent = post ? post.name : mission.ship.name;
      root.toggleAttribute('data-post', !!post);
      quit.replaceChildren(...(post ? ['Abort'] : [icons.close()]));
      quit.setAttribute('aria-label', post ? 'Self-destruct' : 'End mission');
      life.style.width = `${(mission.hp / mission.ship.hp) * 100}%`;
      hinting = !!text;
      delete gauges.dataset.side;
      torn = false;
      hint.textContent = text;
      hint.hidden = !text;
      flash.classList.remove('on');
      wasEmpty = null;
      lastHull = 1;
      lastHeight = -1;
      warned = '';
      hunter.hidden = ring.hidden = true;
      hurt.classList.remove('on');
    },
    frame(data, input, flying) {
      if (!flying) return;
      const { target } = data;
      const w = innerWidth;
      const ht = innerHeight;
      const margin = 34;
      const off = target.behind || target.x < margin || target.x > w - margin || target.y < margin || target.y > ht - margin;
      mark.hidden = off;
      arrow.hidden = !off;
      if (off) {
        // frei von Kerbe, Kopfzeile und Reichweite
        const l = margin + safe.l;
        const r = w - margin - safe.r;
        const t = 84 + safe.t;
        const b = ht - 74 - safe.b;
        const cx = (l + r) / 2;
        const cy = (t + b) / 2;
        let dx = target.x - cx;
        let dy = target.y - cy;
        if (target.behind) { dx = -dx; dy = -dy; }
        const k = Math.min((r - l) / 2 / Math.max(1, Math.abs(dx)), (b - t) / 2 / Math.max(1, Math.abs(dy)));
        arrow.style.transform = `translate(${(cx + dx * k).toFixed(1)}px, ${(cy + dy * k).toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
      } else {
        const r = Math.max(15, Math.min(w * 0.4, target.size + 10));
        move(mark, target.x, target.y);
        mark.style.setProperty('--r', `${r.toFixed(1)}px`);
        mark.style.opacity = String(Math.max(0, Math.min(1, (w * 0.4 - target.size) / (w * 0.15))));
        // Die Entfernung bleibt im Bild, und die Anzeigen machen dem Ziel Platz
        mark.toggleAttribute('data-up', target.y + r + 34 > ht);
        const wide = Math.min(340, w * 0.44) + 40;
        const low = target.y + r + 30 > ht - 84;
        const [left, right] = [low && target.x - r < wide, low && target.x + r > w - wide];
        if (left && !right) gauges.dataset.side = 'right';
        else if (right && !left) delete gauges.dataset.side;
        // reicht es auf beide Seiten, füllt das Schiff schon das Bild: Dann braucht es keine Marke mehr
        if (left && right) mark.style.opacity = '0';
        const metres = Math.round(data.distance / 10) * 10;
        if (metres !== lastRange) {
          lastRange = metres;
          range.textContent = `${far(metres)} yd`;
        }
      }
      move(aim, data.aim.x, data.aim.y);
      fuelBar.style.transform = `scaleX(${data.fuel.toFixed(3)})`;
      if (data.empty !== wasEmpty) {
        wasEmpty = data.empty;
        fuel.toggleAttribute('data-empty', data.empty);
        fuelText.textContent = data.empty ? 'Burnout' : 'Fuel';
      }
      // in der Zentrale verrät die Anzeige nicht, wer schiessen kann
      const shield = data.armed || root.hasAttribute('data-post');
      const strained = data.strain > 0.04;
      if (strained !== wasStrained) {
        wasStrained = strained;
        hull.toggleAttribute('data-strain', strained);
        hullText.textContent = strained ? 'Ease off!' : data.run ? 'Aircraft' : 'Airframe';
      }
      if (hull.hidden === (shield || strained)) hull.hidden = !(shield || strained);
      if (data.hull !== lastHull) {
        if (data.hull < lastHull) {
          hurt.classList.remove('on');
          void hurt.offsetWidth;
          hurt.classList.add('on');
        }
        lastHull = data.hull;
      }
      hullBar.style.transform = `scaleX(${(strained ? 1 - data.strain : data.hull).toFixed(3)})`;
      hull.toggleAttribute('data-low', data.hull < 0.45);
      root.toggleAttribute('data-nose', data.nose);
      root.toggleAttribute('data-lock', data.lock);
      const shut = data.brake === null || data.carried;
      if (brake.hidden !== shut) brake.hidden = shut;
      brake.toggleAttribute('data-on', (data.brake ?? 0) > 0.1);
      if (data.torn && !torn) {
        torn = true;
        hint.textContent = 'Fin torn off! Hold against it';
        hint.hidden = hinting = false;
        setTimeout(() => { if (hint.textContent?.startsWith('Fin')) hint.hidden = true; }, 3200);
      }
      root.toggleAttribute('data-fooled', data.fooled);
      const warn = data.strain > 0.25 ? 'Ease off! It will tear apart' : data.swim ? 'Torpedo running' : data.wall ? 'Big guns! Climb or turn' : data.sam ? 'Missile inbound! Dive or break' : data.silent ? 'Radar silent! Steer by hand' : data.fooled ? 'Decoys! Steer by hand' : data.smoke ? 'Smoke! Steer by hand' : data.heads ? `${data.heads} warheads away` : '';
      if (warn !== warned) {
        warned = warn;
        if (warn) hint.textContent = warn;
        hint.hidden = !warn;
        hinting = false;
      }
      const { sam } = data;
      hunter.hidden = !sam || sam.behind;
      if (sam && !sam.behind) move(hunter, sam.x, sam.y);
      const ft = Math.round(feet(data.height) / (data.height > 60 ? 50 : 5)) * (data.height > 60 ? 50 : 5);
      if (ft !== lastHeight) {
        lastHeight = ft;
        height.textContent = `${coins(ft)} ft`;
        const low = hiddenAt(data.height) > 0.6;
        if (low !== alt.hasAttribute('data-low')) {
          alt.toggleAttribute('data-low', low);
          heightText.textContent = low ? 'Under radar' : 'Altitude';
        }
      }
      root.toggleAttribute('data-carried', data.carried);
      if (aloft && data.wing !== airborne) {
        airborne = data.wing;
        drawAmmo(aloft.left, aloft.all, airborne + 1);
      }
      if (data.run !== root.hasAttribute('data-run')) {
        root.toggleAttribute('data-run', data.run);
        hullText.textContent = data.run ? 'Aircraft' : 'Airframe';
        hint.textContent = data.run ? 'A and D to weave. Space drops' : '';
        hint.hidden = !data.run;
        hinting = false;
      }
      if (data.run && aloft) {
        const pay = Math.round((closeness(data.distance) * PAY.close * aloft.reward) / 10) * 10;
        if (pay !== worth) {
          worth = pay;
          bonus.textContent = pay ? `+${money(pay)}` : '';
        }
      }
      const s = input.stick;
      ring.hidden = !s;
      if (s) {
        move(ring, s.x0, s.y0);
        move(knob, s.x - s.x0, s.y - s.y0);
      }
      // spätestens beim Zielen aus dem Weg
      if (hinting && (input.used || data.distance < 500)) {
        hinting = false;
        hint.hidden = true;
      }
    },
    impact(outcome, damage, mission, zone, guard, row = 0) {
      // Abbruch aus der Pause: «Weiter» weg
      calm();
      clearTimeout(ending);
      root.removeAttribute('data-run');
      if (aloft) drawAmmo(aloft.left, aloft.all);
      delete root.dataset.flying;
      for (const x of ['data-nose', 'data-lock', 'data-fooled']) root.removeAttribute(x);
      warned = '';
      hunter.hidden = true;
      hint.hidden = true;
      ring.hidden = true;
      spark(outcome);
      life.style.width = `${(mission.hp / mission.ship.hp) * 100}%`;
      const [text, small] = say(outcome, damage, mission, zone, guard);
      banner.textContent = text;
      const streak = row >= STREAK ? `${row} in a row` : '';
      if (small || streak) banner.append(h('small', null, [small, streak].filter(Boolean).join(' · ')));
      banner.className = `banner on ${outcome}`;
    },
    coach(text) {
      // eine Warnung geht vor
      if (warned) return;
      hinting = false;
      if (hint.textContent !== text || hint.hidden) hint.textContent = text;
      hint.hidden = !text;
    },
    next(outcome, damage, mission, zone, guard) {
      // kein Blitz: Die nächste Rakete muss sofort gelenkt werden
      life.style.width = `${(mission.hp / mission.ship.hp) * 100}%`;
      const [text, small] = say(outcome, damage, mission, zone, guard);
      banner.textContent = text;
      banner.append(h('small', null, [small, 'Next one is yours'].filter(Boolean).join(' · ')));
      banner.className = `banner on ${outcome}`;
      lastHull = 1;
      clearTimeout(ending);
      ending = window.setTimeout(() => (banner.className = 'banner'), 1500);
    },
    offerNext(mission, rack, go, photos, salvo = { now: 1, most: 1 }) {
      const { left } = mission;
      const map = trail(mission);
      let many = salvo.now;
      const sizes = SALVOS.filter((n) => n <= salvo.most);
      if (!sizes.includes(many)) many = sizes.at(-1)!;
      const label = () => (many > 1 ? `Fire ${many}` : left === 1 ? 'Last missile' : 'Next missile');
      const fire = primary(label(), () => go(rack[chosen] ?? null, many));
      const pick = sizes.length > 1 && h('span.salvo', { role: 'group', 'aria-label': 'Salvo' }, ...sizes.map((n) => h('button', { type: 'button', 'aria-pressed': String(n === many), 'aria-label': `Salvo of ${n}`, onclick: (e: Event) => {
        many = n;
        const own = e.currentTarget as HTMLButtonElement;
        own.blur();
        own.parentElement!.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === own)));
        fire.textContent = label();
      } }, `×${n}`)));
      let chosen = Math.max(0, rack.findIndex((r) => r.now));
      const cards = rack.length < 2 ? [] : rack.map((r, i) => h('button', {
        type: 'button', 'aria-pressed': String(i === chosen), title: `${r.name} (${i + 1})`, onclick: () => {
          chosen = i;
          // sonst löst die Leertaste nochmals die Karte aus statt den Abschuss
          cards[i]!.blur();
          cards.forEach((c, k) => c.setAttribute('aria-pressed', String(k === i)));
        }
      }, h('strong', null, r.name), h('small', null, r.note)));
      sheet.className = `sheet on${cards.length || map ? ' racked' : ''}`;
      sheet.replaceChildren(map || '', ...(cards.length ? [h('div.rack', { role: 'group', 'aria-label': 'Missile' }, ...cards)] : []), h('div.row', null, photos ? h('button.quiet', { type: 'button', onclick: photos }, 'Photos') : false, pick, fire));
    },
    offerBack(go, mission) {
      const map = trail(mission) || hitMap(mission);
      sheet.className = `sheet on${map ? ' mapped' : ''}`;
      sheet.replaceChildren(...(map ? [map] : []), primary('Back to CIC', go));
    },
    result(mission, { science, firsts, news }, again, workshop, film) {
      const pay = payout(mission);
      const sunk = mission.hp <= 0;
      delete root.dataset.flying;
      root.removeAttribute('data-nose');
      hint.hidden = true;
      ring.hidden = true;
      banner.className = 'banner';
      const line = (label: string, n: number) => n > 0 && h('li', null, h('span', null, label), h('b', null, `+${money(n)}`));
      sheet.className = 'sheet on card';
      sheet.replaceChildren(
        h('h2', null, `${mission.ship.name} ${isLand(mission.ship.id) ? (sunk ? 'destroyed' : 'still standing') : sunk ? 'sunk' : 'escaped'}`),
        hitMap(mission) || trail(mission) || '',
        ...failures(mission),
        h('ul', null, line(isLand(mission.ship.id) ? 'Target' : 'Ship', pay.ship), line('Hits', pay.hits), line('Missiles left', pay.spare),
          ...pay.extra.filter((e) => e.coins < 0).map((e) => h('li.loss', null, h('span', null, e.label), h('b', null, `−${money(-e.coins)}`))),
          ...pay.extra.filter((e) => e.order).map((e) => carriedRow(e.label, `+${money(e.coins)}`)),
          // mehrere Zulagen oder Bestmarken in einer Zeile, sonst passt die Karte nicht auf kleine Schirme
          bundle(pay.extra.filter((e) => !e.order && e.coins > 0), 'bonuses', (e) => e.label, (list) => [`+${money(list.reduce((n, e) => n + e.coins, 0))}`]),
          bundle(firsts, 'records', (f) => f.name, (list) => [`+${list.reduce((n, f) => n + f.science, 0)}`, icons.flask()], 'first')),
        h('p.sum', null, money(pay.total), science > 0 && h('span.gain', { title: 'Research points' }, `+${science}`, icons.flask())),
        ...news,
        h('div.row', null, h('button.quiet', { type: 'button', onclick: workshop }, 'Workshop'), filmButton(film), primary(again.label, again.go)));
    },
    patrol({ sunk, earned }, best, science, again, workshop, film) {
      delete root.dataset.flying;
      root.removeAttribute('data-nose');
      hint.hidden = ring.hidden = true;
      banner.className = 'banner';
      // lange Fahrten: die letzten fünf einzeln, alle davor zusammen
      const early = sunk.length > 6 ? sunk.slice(0, -5) : [];
      sheet.className = 'sheet on card';
      sheet.replaceChildren(
        h('h2', null, sunk.length ? `${sunk.length} ship${sunk.length > 1 ? 's' : ''} sunk` : 'Out of missiles'),
        h('ul', null,
          early.length > 0 ? h('li', null, h('span', null, `First ${early.length}`), h('b', null, `+${money(early.reduce((n, s) => n + s.coins, 0))}`)) : '',
          ...sunk.slice(early.length).map((s, i) => h('li', null, h('span', null, `${early.length + i + 1}. ${s.name}`), h('b', null, `+${money(s.coins)}`)))),
        h('p.sum', null, money(earned), science > 0 && h('span.gain', { title: 'Research points' }, `+${science}`, icons.flask())),
        h('p.news', null, sunk.length > best ? 'Longest patrol yet' : `Longest patrol: ${best}`),
        h('div.row', null, h('button.quiet', { type: 'button', onclick: workshop }, 'Workshop'), filmButton(film), primary('Go again', again)));
    },
    report(mission, tape, before, again, workshop, film) {
      const { ship, hp, damage } = mission;
      const { hits } = damage;
      const { speed, g, seconds, flown } = summary(tape);
      const { miss } = tape;
      const fail = mission.shots.at(-1)?.fail;
      const loss = ship.hp - hp;
      delete root.dataset.flying;
      root.removeAttribute('data-nose');
      hint.hidden = ring.hidden = true;
      banner.className = 'banner';
      const fact = (label: string, value: string) => h('li', null, h('span', null, label), h('b', null, value));
      sheet.className = 'sheet on card tape';
      sheet.replaceChildren(
        h('h2', null, fail ? fail.title : hits.length ? `Hit: ${zoneName(ship.id, hits.at(-1)!.zone).toLowerCase()}` : miss ? `Missed by ${gapText(mission.shots.at(-1)?.wide?.gap ?? miss.distance)}, ${miss.side}` : 'Lost'),
        ...(fail ? [h('p.why', null, fail.why)] : []),
        strip(tape, before, ship.distance),
        h('ul', null,
          fact('Top speed', `${coins(knots(speed))} kn`), fact('Hardest turn', `${g.toFixed(1)} g`),
          fact('Flight', `${seconds.toFixed(0)} s, ${far(flown)} yd`),
          hits.length > 0 ? fact('Damage', hp <= 0 ? `${isLand(ship.id) ? 'destroys' : 'sinks'} a ${ship.name}` : `${coins(loss)} of ${coins(ship.hp)}`) : ''),
        h('div.row', null, h('button.quiet', { type: 'button', onclick: workshop }, 'Workshop'), filmButton(film), primary('Fly again', again)));
    },
    pause(resume) {
      sheet.className = 'sheet on';
      sheet.replaceChildren(primary('Resume', () => {
        calm();
        resume();
      }));
    },
    clear() {
      calm();
      root.hidden = true;
      delete root.dataset.flying;
    },
    resize() {
      const css = getComputedStyle(root);
      const px = (name: string) => parseFloat(css.getPropertyValue(name)) || 0;
      Object.assign(safe, { t: px('--sat'), r: px('--sar'), b: px('--sab'), l: px('--sal') });
    }
  };
}
