import type { Outcome, Readout } from '../game/battle.ts';
import type { Input } from '../game/input.ts';
import { MISSILES, payout, type Mission } from '../core/mission.ts';
import { coins, h, icons } from './dom.ts';

export interface Hud {
  root: HTMLElement;
  begin(mission: Mission, hint: string): void;
  frame(data: Readout, input: Input, flying: boolean): void;
  impact(outcome: Outcome, damage: number, mission: Mission): void;
  /** «Nächste Rakete» anbieten */
  offerNext(left: number, go: () => void): void;
  result(mission: Mission, again: { label: string; go: () => void }, workshop: () => void): void;
  pause(resume: () => void): void;
  clear(): void;
}

export function createHud(hooks: { camera(): void; quit(): void }): Hud {
  const ammo = h('div.ammo', { 'aria-label': 'Raketen' });
  const name = h('strong');
  const life = h('b');
  const head = h('div.foe', null, name, h('span.bar', null, life));
  const camera = h('button.round', { type: 'button', 'aria-label': 'Kamera wechseln', onclick: hooks.camera }, icons.camera());
  const quit = h('button.round', { type: 'button', 'aria-label': 'Einsatz beenden', onclick: hooks.quit }, icons.close());
  const mark = h('div.mark', null, h('span'));
  const range = mark.firstElementChild as HTMLElement;
  const arrow = h('div.arrow', null, icons.right());
  const aim = h('div.aim');
  const ring = h('div.stick', null, h('i'));
  const knob = ring.firstElementChild as HTMLElement;
  const fuelBar = h('b');
  const fuel = h('div.fuel', null, h('span.bar', null, fuelBar), h('small', null, 'Reichweite'));
  const fuelText = fuel.lastElementChild as HTMLElement;
  const hint = h('p.hint');
  const banner = h('p.banner', { role: 'status' });
  const flash = h('div.flash');
  const sheet = h('div.sheet');
  const root = h('div.hud', { hidden: true }, flash, mark, arrow, aim, ring, h('header.top', null, ammo, head, h('div.tools', null, camera, quit)), fuel, hint, banner, sheet);

  let hinting = false;
  let lastRange = -1;
  let wasEmpty: boolean | null = null;

  const drawAmmo = (left: number) => ammo.replaceChildren(...Array.from({ length: MISSILES }, (_, i) => {
    const icon = icons.missile();
    if (i >= left) icon.dataset.used = '';
    return icon;
  }));
  const move = (node: HTMLElement, x: number, y: number) => (node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
  const primary = (label: string, go: () => void) => h('button.go', { type: 'button', 'data-primary': '', onclick: go }, label);
  const calm = () => {
    sheet.replaceChildren();
    sheet.className = 'sheet';
    banner.className = 'banner';
    banner.textContent = '';
  };

  return {
    root,
    begin(mission, text) {
      calm();
      root.hidden = false;
      root.dataset.flying = '';
      drawAmmo(mission.left);
      name.textContent = mission.ship.name;
      life.style.width = `${(mission.hp / mission.ship.hp) * 100}%`;
      hinting = !!text;
      hint.textContent = text;
      hint.hidden = !text;
      flash.classList.remove('on');
      wasEmpty = null;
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
        let dx = target.x - w / 2;
        let dy = target.y - ht / 2;
        if (target.behind) { dx = -dx; dy = -dy; }
        const k = Math.min((w / 2 - margin) / Math.max(1, Math.abs(dx)), (ht / 2 - margin) / Math.max(1, Math.abs(dy)));
        arrow.style.transform = `translate(${(w / 2 + dx * k).toFixed(1)}px, ${(ht / 2 + dy * k).toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
      } else {
        const r = Math.max(15, Math.min(w * 0.4, target.size + 10));
        move(mark, target.x, target.y);
        mark.style.setProperty('--r', `${r.toFixed(1)}px`);
        mark.style.opacity = String(Math.max(0, Math.min(1, (w * 0.4 - target.size) / (w * 0.15))));
        const metres = Math.round(data.distance / 10) * 10;
        if (metres !== lastRange) {
          lastRange = metres;
          range.textContent = `${coins(metres)} m`;
        }
      }
      move(aim, data.aim.x, data.aim.y);
      fuelBar.style.transform = `scaleX(${data.fuel.toFixed(3)})`;
      if (data.empty !== wasEmpty) {
        wasEmpty = data.empty;
        fuel.toggleAttribute('data-empty', data.empty);
        fuelText.textContent = data.empty ? 'Antrieb leer' : 'Reichweite';
      }
      root.toggleAttribute('data-nose', data.nose);
      const s = input.stick;
      ring.hidden = !s;
      if (s) {
        move(ring, s.x0, s.y0);
        move(knob, s.x - s.x0, s.y - s.y0);
      }
      if (hinting && input.used) {
        hinting = false;
        hint.hidden = true;
      }
    },
    impact(outcome, damage, mission) {
      delete root.dataset.flying;
      root.removeAttribute('data-nose');
      hint.hidden = true;
      ring.hidden = true;
      flash.classList.remove('on');
      void flash.offsetWidth;
      if (outcome !== 'miss') flash.classList.add('on');
      life.style.width = `${(mission.hp / mission.ship.hp) * 100}%`;
      banner.textContent = outcome === 'miss' ? 'Daneben' : outcome === 'sunk' ? 'Versenkt' : `Treffer −${coins(damage)}`;
      banner.className = `banner on ${outcome}`;
    },
    offerNext(left, go) {
      sheet.className = 'sheet on';
      sheet.replaceChildren(primary(left === 1 ? 'Letzte Rakete' : 'Nächste Rakete', go));
    },
    result(mission, again, workshop) {
      const pay = payout(mission);
      const sunk = mission.hp <= 0;
      delete root.dataset.flying;
      root.removeAttribute('data-nose');
      hint.hidden = true;
      ring.hidden = true;
      banner.className = 'banner';
      const line = (label: string, n: number) => n > 0 && h('li', null, h('span', null, label), h('b', null, `+${coins(n)}`));
      sheet.className = 'sheet on card';
      sheet.replaceChildren(
        h('h2', null, sunk ? `${mission.ship.name} versenkt` : `${mission.ship.name} entkommen`),
        h('ul', null, line('Schiff', pay.ship), line('Treffer', pay.hits), line('Übrige Raketen', pay.spare)),
        h('p.sum', null, icons.coin(), coins(pay.total)),
        h('div.row', null, h('button.quiet', { type: 'button', onclick: workshop }, 'Werkstatt'), primary(again.label, again.go)));
    },
    pause(resume) {
      sheet.className = 'sheet on';
      sheet.replaceChildren(primary('Weiter', () => {
        calm();
        resume();
      }));
    },
    clear() {
      calm();
      root.hidden = true;
      delete root.dataset.flying;
    }
  };
}
