/** Die Schreibmaschine: tippt das Protokoll der Wache auf Papier, Zeile für Zeile */
import { h } from './dom.ts';

export interface Entry {
  time: string;
  /** Kontakt; 0 = allgemein */
  id: number;
  /** an = wir funken, von = Antwort, zu = Notiz */
  way: 'an' | 'von' | 'zu' | '';
  text: string;
  /** rotes Farbband */
  red?: boolean;
}
export interface Typist {
  root: HTMLElement;
  clear(): void;
  add(entry: Entry): void;
  /** 'line' = eine Zeile fängt an, 'bell' = Zeile fertig */
  update(dt: number): 'line' | 'bell' | null;
  /** alles sofort fertig tippen */
  settle(): void;
  /** am Handy zeigt das Blatt nur die Zeilen zum gewählten Kontakt */
  pick(id: number | null): void;
}
const KEYS = ['qwertzuiopü', 'asdfghjklöä', 'yxcvbnm,.-'];
/** Sekunden je Zeile, damit das Papier nie hinter dem Funk herhinkt */
const LINE = 0.46;

export function createTypist(): Typist {
  const list = h('ol.typed');
  const ball = h('i.ball');
  const keys = new Map<string, HTMLElement>();
  const board = h('div.keys', { 'aria-hidden': 'true' }, ...KEYS.map((row) => h('div', null, ...[...row].map((k) => {
    const key = h('b', null, k.toUpperCase());
    keys.set(k, key);
    return key;
  }))));
  const root = h('section.typewriter', { 'aria-label': 'Protokoll' },
    h('div.paper', null, list), h('div.platen', null, h('div.rail', null, ball)), board);
  let queue: Entry[] = [];
  let now: { full: string; node: Text; at: number; red: boolean } | null = null;
  let picked: number | null = null;
  let down: HTMLElement | undefined;

  const start = (e: Entry): { full: string; node: Text; at: number; red: boolean } => {
    const node = document.createTextNode('');
    const who = e.way ? `${e.way} ${e.id}`.padEnd(6) : '';
    const li = h('li', { 'data-red': !!e.red, 'data-id': e.id, 'data-mine': picked !== null && e.id === picked }, h('time', null, `${e.time} `), h('span.who', null, who && `${who} `), h('span.said', null, node));
    list.append(li);
    // so viel, wie auf das Blatt passt; der Rest steht am Schluss im Log
    while (list.childElementCount > 60) list.firstElementChild!.remove();
    return { full: e.text, node, at: 0, red: !!e.red };
  };
  const press = (char = '') => {
    down?.classList.remove('down');
    down = keys.get(char.toLowerCase());
    down?.classList.add('down');
  };
  const settle = () => {
    if (now) now.node.data = now.full;
    for (const e of queue) {
      const n = start(e);
      n.node.data = n.full;
    }
    queue = [];
    now = null;
    press();
  };

  return {
    root,
    clear() {
      queue = [];
      now = null;
      picked = null;
      root.removeAttribute('data-picked');
      list.replaceChildren();
      press();
    },
    add: (entry) => void queue.push(entry),
    update(dt) {
      if (!now) {
        const next = queue.shift();
        if (!next) return null;
        now = start(next);
        return 'line';
      }
      now.at += dt * (1 + queue.length);
      const n = Math.min(now.full.length, Math.ceil((now.at / LINE) * now.full.length));
      if (n !== now.node.data.length) {
        now.node.data = now.full.slice(0, n);
        press(now.full[n - 1]);
        const li = now.node.parentElement!.parentElement!;
        ball.style.transform = `translateX(${Math.round(now.node.parentElement!.getBoundingClientRect().right - li.getBoundingClientRect().left)}px)`;
      }
      if (n < now.full.length) return null;
      now = null;
      press();
      return queue.length ? null : 'bell';
    },
    settle,
    pick(id) {
      if (id === picked) return;
      picked = id;
      root.toggleAttribute('data-picked', id !== null);
      for (const li of list.children) (li as HTMLElement).toggleAttribute('data-mine', id !== null && (li as HTMLElement).dataset.id === String(id));
    }
  };
}
