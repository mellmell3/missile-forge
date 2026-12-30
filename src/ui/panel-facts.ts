/** Werkbank: Werte der Teile und der ganzen Rakete, auf Karten, Datenblättern und Balken */
import { circle } from '../core/ascent.ts';
import { releaseOf, spreadOf } from '../core/bus.ts';
import { RADIO } from '../core/cargo.ts';
import { type Design, statsOf } from '../core/design.ts';
import { EFFECT_NAMES, type FinId, finOf, isFin, partById, type PartId, type SectionId, sectionOf, sectionPart, STAT_KEYS, STAT_MAX, STAT_NAMES, STAT_UNITS } from '../core/parts.ts';
import { BRACE, stackOf } from '../core/racks.ts';
import { courseOf, figuresOf, goalOf, needFor, SCALE } from '../core/rocket.ts';
import { isSat, SERVICE } from '../core/satellites.ts';
import { type Site, siteById, spinOf } from '../core/sites.ts';
import { feet, fps, knots, nmi, pounds, range, yards } from '../core/units.ts';
import type { Builder, Desk } from './builder.ts';
import { coins } from './dom.ts';
import type { Piece } from './panel.ts';

/** Werte in Anzeige-Einheiten */
const shown = (key: string, v: number): number => (key === 'speed' ? knots(v) : key === 'range' ? yards(v) : v);
/** Was ein Teil kann: kurz für die Karte, lang für das Datenblatt */
export function createFacts(site: () => Site) {
  /** Schub in tausend Pfund, Treibstoff in amerikanischen Tonnen */
  const thrust = (n: number) => `${coins(Math.round(n / 4448.2))}k lbf`;
  const tons = (kg: number) => coins(Math.round(kg / 907.185));
  /** Unterzeile: was das Teil kann */
  const gist = (id: PartId): string => {
    const part = partById(id)!;
    if (part.space) {
      if (id === 'sat-8') return 'your own';
      if (part.kind === 'panel') return `+${(part as { watts?: number }).watts!} kW`;
      if (part.kind === 'dish') return 'high orbits';
      if (part.kind === 'leg') return 'lands a stage';
      if (part.kind === 'cargo') {
        const c = sectionPart(id as SectionId);
        return c.like ? `needs ${c.watts} kW` : c.store ? 'for the night' : `+${c.stay} watches`;
      }
      if (part.thrust) return 'solid' in part ? `${thrust(part.thrust.vac).split(' ')[0]!} · solid` : thrust(part.thrust.vac);
      if (part.fuel) return `${tons(part.fuel)} t fuel`;
      if ('orbit' in part && part.orbit) return `${coins(nmi(part.far ?? part.orbit))} nmi`;
      if (id === 'cap-1') return 'ocean test';
      if (id === 'moon-1') return 'the moon';
      if (part.kind === 'rescue') return { tower: 'for escapes', chute: 'soft landing', shield: 'for re-entry', retro: 'leaves orbit' }[sectionPart(id as SectionId).rescue!];
      if (part.kind === 'frame') return `${coins(Math.round(pounds((part as { hold?: number }).hold! / 90) / 500) * 500)} lb`;
      if (part.kind === 'arm') return id === 'arm-4' ? 'drops a stack' : 'holds a stack';
      return part.kind === 'nose' ? 'empty' : part.kind === 'gyro' ? 'turns' : part.kind === 'brain' ? 'flies itself' : part.kind === 'fin' ? 'steadies' : id === 'ring-2' ? 'lights early' : 'separates';
    }
    if (isFin(id)) return part.kind === 'fin' ? ('rips' in part && part.rips ? `to ${knots(part.rips)} kn` : 'steers') : 'spins' in part ? 'rolls' : part.kind === 'brake' ? 'slows down' : part.kind === 'boost' ? `+${knots((part as { power?: number }).power!)} kn` : part.kind === 'pod' ? `${range((part as { range?: number }).range!)} yd` : id === 'arm-1' ? 'holds a stack' : id === 'arm-2' ? 'drops a stack' : id === 'line-1' ? 'feeds the core' : id === 'strut-1' ? 'stiffens' : part.kind === 'rcs' ? 'turns' : 'lifts';
    const p = sectionPart(id);
    if (p.effect) return p.effect === 'pierce' ? `Piercing ${p.damage}` : p.effect === 'torpedo' ? `Torpedo ${p.damage}` : EFFECT_NAMES[p.effect];
    if (p.rush) return `from ${knots(p.rush)} kn`;
    if (p.range) return `${range(p.range)} yd`;
    if (p.kind === 'split') return 'separates';
    if (p.kind === 'frame') return `holds ${coins(Math.round(pounds(p.hold! / 90) / 50) * 50)} lb`;
    if (p.kind === 'mount') return `${p.count} motors`;
    if (p.kind === 'bus') return `${p.count} warheads`;
    if (p.kind === 'tail') return 'less drag';
    if (p.kind === 'shield') return 'stops exhaust';
    if (p.kind === 'gyro') return p.bends ? 'bends' : 'turns';
    if (p.seek) return `${range(p.lock!)} yd`;
    if (p.jam) return 'jams flak';
    // was die beiden besonderen Antriebe ausmacht
    if (p.turn) return 'gimbals';
    if (p.thrift) return 'long range';
    if (p.power) return `${knots(p.power)} kn`;
    if (p.kind === 'ballast') return `${coins(pounds(p.mass))} lb`;
    if (p.kind === 'nose' && !p.damage) return 'no warhead';
    return p.damage ? `Damage ${p.damage}` : 'steadies';
  };
  /** Datenblatt eines Teils */
  const sheetOf = (item: Piece): [string, string][] => {
    const { id } = item;
    const out: [string, string][] = [];
    if (partById(id)!.space) {
      const p = isFin(id) ? finOf(item as Piece & { id: FinId }) : sectionOf(item as Piece & { id: SectionId });
      out.push(['Empty', `${coins(pounds(p.mass))} lb`]);
      if ('length' in p) out.push(['Length', `${feet(p.length * SCALE).toFixed(0)} ft`]);
      if (p.fuel) out.push(['Propellant', `${tons(p.fuel)} tons`]);
      if (p.thrust) out.push(['Sea level', thrust(p.thrust.sea)], ['Vacuum', thrust(p.thrust.vac)], ['Impulse', `${p.thrust.isp} s`]);
      if (p.thrust?.thin) out.push(['Fuel', 'hydrogen, 40 % weight']);
      if ('solid' in p) out.push(['Fuel', 'built in'], ['Throttle', 'none'], ['Relight', 'no']);
      if ('hold' in p && p.hold) out.push(['Holds', `${coins(Math.round(pounds(p.hold / 90) / 500) * 500)} lb`]);
      if (p.kind === 'arm') {
        const { brace, stack } = item as Piece & { brace?: number; stack?: Design };
        out.push(['Each side', stackOf({ stack }).map((s) => sectionPart(s.id).name).join(' + ') || 'empty']);
        if (brace) out.push(['With strut', `×${BRACE}`]);
      }
      if (p.kind === 'gyro') out.push(['Steering', String(Math.round(p.turn! / 2))]);
      if ('orbit' in p && (p.orbit || p.range)) {
        const from = isSat(id) && id !== 'sat-8' && SERVICE[id].only ? siteById(SERVICE[id].only) : site();
        const aim = goalOf(p, from);
        out.push(aim.range ? ['Range', `${coins(nmi(aim.range * 6371))} nmi`] : ['Orbit', p.far ? `${nmi(p.orbit!)} × ${coins(nmi(p.far))} nmi` : `${nmi(p.orbit!)} nmi`], ['Needs', `${coins(fps(needFor(aim, spinOf(from, courseOf(p, from)))))} ft/s`]);
      }
      if ('watts' in p && isFin(id)) out.push(['Power', `gives ${p.watts} kW`]);
      if (p.kind === 'dish') out.push(['High orbits', 'nobody hears it without']);
      if (p.kind === 'cargo') {
        const c = sectionPart(id as SectionId);
        if (c.like) {
          const s = SERVICE[c.like];
          out.push(['Power', `needs ${c.watts} kW`], ['CIC', s.does], ['Works', sectionPart(c.like).far ? 'in a high orbit' : s.only ? `low, from ${siteById(s.only).name}` : 'in a low orbit']);
        }
        if (c.store) out.push(['Night side', `feeds ${c.store} kW`]);
        if (c.stay) out.push(['In service', `+${c.stay} watches`]);
      }
      if (id === 'sat-8') out.push(['Power', `radio needs ${RADIO} kW`]);
      else if (isSat(id)) {
        const { does, best, only } = SERVICE[id];
        out.push(['CIC', does]);
        if (only ?? best) out.push([only ? 'Only from' : 'Best from', siteById((only ?? best)!).name]);
      }
      return out;
    }
    if (isFin(id)) {
      const p = finOf(item as Piece & { id: FinId });
      out.push(['Weight', `${coins(pounds(p.mass))} lb`]);
      if (p.power) out.push(['Extra speed', `${knots(p.power)} kn`]);
      if (p.range) out.push([p.kind === 'pod' ? 'Extra range' : 'Burns for', `${range(p.range)} yd`]);
      if (p.turn) out.push(['Steering', String(Math.round(p.turn))]);
      if (p.brake) out.push(['Open', `−${Math.round(p.brake * 100)}% speed`]);
      if (p.lift > 5) out.push(['Lift', String(Math.round(p.lift))]);
      if (p.glide) out.push(['Glide', `+${Math.round(p.glide * 100)} %`]);
      if (p.kind === 'arm') out.push(['Each side', stackOf(item as Piece & { stack?: Design }).map((s) => sectionPart(s.id).name).join(' + ') || 'empty']);
      out.push(['Drag', p.drag.toFixed(2)]);
      return out;
    }
    const p = sectionOf(item as Piece & { id: SectionId });
    out.push(['Weight', `${coins(pounds(p.mass + (p.fuel ?? 0)))} lb`], ['Length', `${feet(p.length).toFixed(1)} ft`]);
    if (p.effect) out.push(['Effect', EFFECT_NAMES[p.effect]]);
    if (p.damage) out.push(['Damage', String(p.damage)]);
    if (p.range) out.push(['Range', `${range(p.range)} yd`]);
    if (p.power) out.push(['Speed', `${knots(p.power)} kn`]);
    if (p.thrift) out.push(['Economy', `×${p.thrift.toFixed(2)}`]);
    if (p.turn) out.push(['Steering', String(p.turn)]);
    if (p.seek) out.push(['Homing', `${Math.round(p.seek * 100)} %`], ['Locks at', `${range(p.lock!)} yd`]);
    if (p.kind === 'bus') {
      const bus = { n: p.count!, at: releaseOf(item as Piece & { drop?: number }) };
      out.push(['Warheads', String(p.count)], ['Lets go', `${range(bus.at)} yd out`], ['Lands', `${Math.round(feet(spreadOf(bus)))} ft apart`]);
    } else if (p.count) out.push(['Motors', `${p.count} ×`], ['Fuel use', `${p.count} ×`]);
    if (p.hold) out.push(['Holds', `${coins(Math.round(pounds(p.hold / 90) / 50) * 50)} lb`]);
    if (p.solid) out.push(['Fuel', 'built in']);
    if (p.jam) out.push(['Flak', `−${Math.round(p.jam * 100)} %`]);
    if (p.drag) out.push(['Drag', p.drag.toFixed(2)]);
    return out;
  };
  return { tons, gist, sheetOf };
}
/** Balken rechts oben: jetzt gegen angesehen, bei Trägerraketen Delta-v und Nutzlast */
export function createGauges({ space, desk, builder, site }: { space: boolean; desk: Desk; builder: Builder; site: () => Site }) {
  interface Gauge { name: string; now: number; next: number; max: number; text: string; /** Strich auf dem Balken: so viel braucht es */ need?: number }
  const gauges = (): Gauge[] => {
    if (!space) {
      const [now, next] = [statsOf(desk.design), statsOf(builder.shown)];
      return STAT_KEYS.map((key) => ({ name: STAT_NAMES[key], now: now[key], next: next[key], max: STAT_MAX[key], text: key === 'damage' && next.bus ? `${next.bus.n} × ${coins(Math.round(next.damage / next.bus.n))}` : `${coins(shown(key, next[key]))}${STAT_UNITS[key] && ` ${STAT_UNITS[key]}`}` }));
    }
    const [now, next] = [figuresOf(desk.design, site()), figuresOf(builder.shown, site())];
    // höchste Kreisbahn mit dieser Nutzlast, für alle vom gewählten Platz aus
    const base = needFor(circle(200_000), spinOf(site()));
    const high = (f: typeof now) => (f && f.dv > base - 250 ? 200 + (f.dv - base) / 5 : 0);
    return [
      { name: 'Delta-v', now: now?.dv ?? 0, next: next?.dv ?? 0, max: 13_000, text: next ? `${coins(fps(next.dv))} ft/s` : '–', need: next?.need },
      { name: 'Liftoff', now: now?.push ?? 0, next: next?.push ?? 0, max: 2.5, text: next ? `${next.push.toFixed(2)} g` : '–', need: 1.2 },
      { name: 'Payload', now: now?.payload ?? 0, next: next?.payload ?? 0, max: 5000, text: next ? `${coins(pounds(next.payload))} lb` : '–' },
      { name: 'Ceiling', now: high(now), next: high(next), max: 1000, text: high(next) ? `${coins(nmi(high(next)))} nmi` : 'no orbit' }
    ];
  };
  return { gauges };
}
