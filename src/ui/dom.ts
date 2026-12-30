type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/** Kleiner Helfer: h('button.start', { onclick }, 'Start') */
export function h<K extends keyof HTMLElementTagNameMap>(spec: K | `${K}.${string}`, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag as K);
  if (classes.length) node.className = classes.join(' ');
  for (const [key, value] of Object.entries(props ?? {})) {
    if (key.startsWith('on')) (node as unknown as Props)[key] = value;
    else if (typeof value === 'boolean') node.toggleAttribute(key, value);
    else if (value !== undefined && value !== null) node.setAttribute(key, String(value));
  }
  node.append(...children.filter((c): c is Node | string => !!c || c === ''));
  return node;
}

const svg = (body: string): HTMLElement => {
  const span = document.createElement('span');
  span.className = 'icon';
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  return span;
};
export const icons = {
  coin: () => svg('<circle cx="12" cy="12" r="8.5" fill="currentColor" stroke="none"/><path d="M12 7.5l4 2.3v4.4l-4 2.3-4-2.3V9.8z" stroke="#0c1013" stroke-width="1.6"/>'),
  dice: () => svg('<rect x="4.500" y="4.500" width="15" height="15" rx="2.500"/><path d="M8.600 8.600h.01M15.400 8.600h.01M12 12h.01M8.600 15.400h.01M15.400 15.400h.01" stroke-width="2.400"/>'),
  left: () => svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
  right: () => svg('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
  lock: () => svg('<rect x="5.5" y="10.5" width="13" height="9" rx="1.5"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/>'),
  camera: () => svg('<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10H4z"/><circle cx="12" cy="13" r="3.2"/>'),
  photo: () => svg('<path d="M4 5.500h16v13H4z"/><path d="M4 15.500l4.500-4.500 4 4 2.800-2.300L20 16.500"/><circle cx="15.300" cy="9.300" r="1.200"/>'),
  close: () => svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  finger: () => svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 3.2v2.6M12 18.2v2.6M3.2 12h2.6M18.2 12h2.6"/>'),
  tilt: () => svg('<rect x="8" y="4" width="8" height="16" rx="1.8" transform="rotate(18 12 12)"/><path d="M3.5 9.5C3.2 12 3.7 14.4 5 16.4M20.5 14.5c.3-2.500-.2-4.900-1.500-6.900"/>'),
  sound: () => svg('<path d="M4 9.500v5h3.500l4.500 4V5.500l-4.500 4z"/><path d="M15.500 9.200c1.500 1.600 1.500 4 0 5.600M18 6.800c3 2.900 3 7.500 0 10.400"/>'),
  mute: () => svg('<path d="M4 9.500v5h3.500l4.500 4V5.500l-4.500 4z"/><path d="M16 9.800l4.500 4.500M20.500 9.800L16 14.300"/>'),
  undo: () => svg('<path d="M8.500 5L4.500 9l4 4"/><path d="M4.500 9H14a5 5 0 010 10H9"/>'),
  redo: () => svg('<path d="M15.500 5L19.500 9l-4 4"/><path d="M19.500 9H10a5 5 0 000 10h5"/>'),
  copy: () => svg('<rect x="8.500" y="8.500" width="11" height="11" rx="1.500"/><path d="M15.500 5.500v-1h-11v11h1"/>'),
  /** Anker: Beute von einem Flaggschiff */
  anchor: () => svg('<circle cx="12" cy="5" r="2"/><path d="M12 7v13M8 10.500h8M4.500 13.500c.5 4 3.500 6.500 7.500 6.500s7-2.500 7.500-6.500"/>'),
  folder: () => svg('<path d="M3.500 18.500v-13h6l2 2.500h9v10.500z"/>'),
  file: () => svg('<path d="M6 3.500h8l4 4v13H6z"/><path d="M14 3.500v4h4"/>'),
  store: () => svg('<path d="M4.500 4.500h12l3 3v12h-15z"/><path d="M8 4.500v5h7v-5M8 19.500v-6h8v6"/>'),
  apart: () => svg('<path d="M7 6.500v11L1.800 12zM10 6.500h4.500v11H10zM17.500 6.500h2v11h-2M19.500 9l2.700-1.500v9L19.500 15"/>'),
  wind: () => svg('<path d="M3 9h11a2.800 2.800 0 10-2.600-3.800M3 13h15.500a2.600 2.600 0 11-2.400 3.600M3 17h7.500a2 2 0 11-1.800 2.900"/>'),
  ring: () => svg('<circle cx="12" cy="12" r="3.200"/><path d="M12 8.800V3.500M12 15.200v5.300M8.800 12H3.500M15.200 12h5.300"/>'),
  snap: () => svg('<path d="M6 4.500v8a6 6 0 0012 0v-8h-4v8a2 2 0 01-4 0v-8zM6 8.500h4M14 8.500h4"/>'),
  plus: () => svg('<path d="M12 5.500v13M5.500 12h13"/>'),
  minus: () => svg('<path d="M5.500 12h13"/>'),
  check: () => svg('<path d="M7 4.500h10v16H7z"/><path d="M9.500 4.500v-1.500h5v1.500M9.500 12l2 2 3.500-4"/>'),
  flask: () => svg('<path d="M9.5 3.5h5M10.5 3.5v6L5 18.8a1.2 1.2 0 001 1.7h12a1.2 1.2 0 001-1.7L13.5 9.5v-6"/><path d="M8 14.5h8"/>'),
  remove: () => svg('<path d="M5 7.500h14M10 7V4.500h4V7M7 7.500l.8 12h8.400l.8-12M10.300 11v5M13.700 11v5"/>'),
  tune: () => svg('<path d="M4 7.5h7M17 7.5h3M4 16.5h3M13 16.5h7"/><circle cx="14" cy="7.5" r="2.7"/><circle cx="10" cy="16.5" r="2.7"/>'),
  radar: () => svg('<path d="M12 12L18.500 5.500"/><path d="M19.800 8.200A8.600 8.600 0 1112 3.400"/><path d="M15.600 13.600A4 4 0 1112 8"/><circle cx="12" cy="12" r="1.200" fill="currentColor"/>'),
  shield: () => svg('<path d="M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z" fill="currentColor" stroke="none"/>'),
  ping: () => svg('<circle cx="12" cy="12" r="1.600" fill="currentColor"/><path d="M8.300 15.700a5.200 5.200 0 010-7.400M15.700 8.300a5.200 5.200 0 010 7.400M5.500 18.500a9.200 9.200 0 010-13M18.500 5.500a9.200 9.200 0 010 13"/>'),
  call: () => svg('<path d="M4.500 5.500h15v10h-8l-4 3.500v-3.500h-3z"/><path d="M10.400 9.200a1.700 1.700 0 113 1.100c-.7.600-1.300.8-1.300 1.700M12.100 13.700v.1"/>'),
  inform: () => svg('<path d="M4.500 5.500h15v10h-8l-4 3.500v-3.500h-3z"/><path d="M12 10v3M12 8v.1"/>'),
  warn: () => svg('<path d="M12 4l9 15.500H3z"/><path d="M12 10v4.500M12 17v.1"/>'),
  done: () => svg('<path d="M5 12.5l4.700 4.700L19 7.500"/>'),
  missile: () => svg('<path d="M12 2.500c2 2 2.700 4.300 2.700 6.500v6.500h-5.400V9c0-2.200.7-4.500 2.700-6.500z" fill="currentColor" stroke="none"/><path d="M9.300 13l-2.800 3.500V19l2.800-1.500M14.700 13l2.800 3.500V19l-2.800-1.500" fill="currentColor" stroke="none"/>')
};

export const coins = (n: number): string => Math.round(n).toLocaleString('en-US');
/** Geld: Haushaltsmittel in Tausend Dollar */
export const money = (n: number): string => (n ? `$${coins(n)}K` : '$0');

/** Jemand tippt Text: dann gelten keine Tastenkürzel */
export const typing = (e: Event): boolean => e.target instanceof HTMLInputElement && e.target.type !== 'checkbox';
