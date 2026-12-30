import { h } from '../ui/dom.ts';

const art: Record<string,string>={
  Hull:'<path d="M12 17L44 4C60 1 70 26 57 31L25 44Z" fill="url(#alloy)"/><ellipse cx="19" cy="30" rx="12" ry="15" fill="#b7c1c5"/><ellipse cx="19" cy="30" rx="9" ry="12" fill="#344451"/><ellipse cx="20" cy="30" rx="7" ry="10" fill="#0f1c25"/><path d="M35 8Q53 11 50 34" fill="none" stroke="#ef8032" stroke-width="5"/>',
  Drive:'<path d="M19 16L42 6L56 31L35 40Z" fill="url(#alloy)"/><path d="M42 6L55 5L64 22L56 31Z" fill="#586c77"/><path d="M29 11Q45 14 44 36" stroke="#e17636" stroke-width="5" fill="none"/><ellipse cx="25" cy="28" rx="14" ry="16" fill="#a9b8bc"/><ellipse cx="25" cy="28" rx="11" ry="13" fill="#192936"/><ellipse cx="25" cy="28" rx="7" ry="9" stroke="#7a939f" fill="#394e57" stroke-width="4"/>',
  Fins:'<path d="M10 37L34 8L46 4L43 34L26 41Z" fill="url(#metal)"/><path d="M49 17L65 37L48 44L36 22Z" fill="#8c9da7"/><path d="M27 16L34 8L46 4L45 13Z" fill="#ff7739"/>',
  Wing:'<path d="M5 30L56 6L67 11L23 43Z" fill="#e7eff0"/><path d="M5 30L23 43L67 11L65 16L23 47L5 33" fill="#607685"/><path d="M38 14L51 23L61 16L48 10Z" fill="#f27534"/><path d="M14 33L36 21M24 39L44 24" stroke="#788a94"/>',
  Boom:'<path d="M12 31L51 5L62 16L20 43" fill="url(#alloy)"/><path d="M9 30L21 22L34 35L20 45Z M45 10L55 3L67 15L56 22Z" fill="#f58243"/><path d="M9 30L20 40L20 46L9 37Z" fill="#854824"/>',
  'Solar array':'<g transform="matrix(.92 -.34 .55 .7 1 22)"><path d="M0 0H54V33H0Z" stroke="#94a5b3" stroke-width="4" fill="#285689"/><path d="M0 11H54M0 22H54M9 0V33M18 0V33M27 0V33M36 0V33M45 0V33" stroke="#91b8e0" stroke-width="1.2"/></g>',
  Battery:'<path d="M11 16L44 5L61 13L28 26Z" fill="#b9cab0"/><path d="M11 16L28 26L28 45L11 35Z" fill="#4d605a"/><path d="M28 26L61 13V32L28 45Z" fill="#738a74"/><path d="M18 13L35 23V42M36 8L52 16V35" stroke="#27373c" stroke-width="4" fill="none"/><path d="M46 19L39 29H44L41 36L49 25H45Z" fill="#f7da81"/>',
  'Survey camera':'<path d="M9 16L42 4L60 14V32L30 42L9 34Z" fill="url(#metal)"/><path d="M9 16L31 23L60 14V32L30 42L9 34Z" fill="#546573"/><ellipse cx="25" cy="30" rx="14" ry="15" fill="#16242a" stroke="#a2b6c0" stroke-width="2"/><circle cx="25" cy="30" r="9" fill="#346481"/><circle cx="23" cy="28" r="4" fill="#a1ecff"/>',
  Parachute:'<path d="M12 22L36 44L60 22M28 22L36 44L44 22" fill="none" stroke="#bbcdd9" stroke-width="1.7"/><path d="M11 23C13 -4 59 -4 61 23Q53 18 44 23Q36 18 28 23Q20 18 11 23" fill="#ff7240"/><path d="M28 23Q27 5 36 4Q45 5 44 23Q36 18 28 23" fill="#fbf0db"/>',
  'Ducted fan':'<path d="M15 14L39 4Q63 3 60 30L37 43Z" fill="url(#alloy)"/><circle cx="27" cy="27" r="17" fill="#23323d" stroke="#ff8446" stroke-width="4"/><path d="M27 13V41M13 27H41M17 17L37 37M37 17L17 37" stroke="#95a8b1" stroke-width="3"/><circle cx="27" cy="27" r="5" fill="#e5e5da"/>',
  Radiator:'<path d="M9 33L43 14L63 25L29 45Z" fill="#425865"/>'+Array.from({length:7},(_,i)=>'<path transform="translate('+i*5+' '+i*(-2.8)+')" d="M9 33V18L29 29V44Z" fill="#61747f" stroke="#b5c3c9" stroke-width="1.6"/>').reverse().join(''),
  Pontoon:'<path d="M5 36Q6 25 52 9Q67 4 65 17Q63 25 20 41Q4 45 5 36Z" fill="url(#alloy)"/><path d="M24 21L30 38M48 11L53 27" stroke="#fb7439" stroke-width="5"/><path d="M28 19V9L37 6V16Z" fill="#95a5a9"/>'
};

art.Motor=art.Drive!;
art.Spacer=art.Hull!;
art.Booster=art.Drive!;
art.Cruise=art['Ducted fan']!;
art.Guidance='<path d="M4 29L47 7L67 17L24 41Z" fill="#337261" stroke="#99b4a0" stroke-width="2"/><path d="M17 26L41 14L55 20L31 33Z" fill="#14212b" stroke="#cad9d1" stroke-dasharray="3 2" stroke-width="3"/><path d="M4 35L24 46L68 22" fill="none" stroke="#ea9345" stroke-width="3"/>';
art.Warhead='<path d="M8 38Q14 13 47 5L60 30Q39 46 8 38Z" fill="url(#alloy)"/><path d="M32 12Q45 13 47 36" fill="none" stroke="#ff8039" stroke-width="6"/><ellipse cx="53" cy="18" rx="10" ry="15" transform="rotate(-25 53 18)" fill="#596670"/>';
export function tile(label:string){
  const el=h('span.b-thumb',{'aria-hidden':'true'});
  el.innerHTML='<svg width="64" height="44" viewBox="0 0 72 48">'+art[label]+'</svg>';
  return el;
}
export function emblem(){
  const el=h('span.b-mark',{'aria-hidden':'true'});
  el.innerHTML='<svg width="48" height="32" viewBox="0 0 48 32"><defs><linearGradient id="alloy" x1="0" y1="0" x2=".36" y2="1"><stop stop-color="#899ba4"/><stop offset=".34" stop-color="#f9f8e6"/><stop offset=".65" stop-color="#9ba8ad"/><stop offset="1" stop-color="#526472"/></linearGradient><linearGradient id="metal" x2=".2" y2="1"><stop stop-color="#fcf6e9"/><stop offset="1" stop-color="#748c9c"/></linearGradient></defs><path fill="#ff8241" d="M24 1L33 29L24 23L15 29ZM0 8H18L16 13H4ZM6 16H15L13 21H10ZM48 8H30L32 13H44ZM42 16H33L35 21H38Z"/></svg>';
  return el;
}
const lines: Record<string,string>={
  Recenter:'M8 3H3V8M16 3H21V8M3 16V21H8M21 16V21H16M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  Hangar:'M2 21V8L12 3L22 8V21H2ZM6 21V11H18V21M6 14H18M6 17H18',
  'X-ray':'M3 7L12 2L21 7V17L12 22L3 17ZM3 7L12 12L21 7M12 12V22',
  Base:'M20 12H4M11 5L4 12L11 19',Fly:'M3 14L21 3L14 21L10 15ZM10 15L21 3',
  Logbook:'M6 3H20V21H6ZM4 6H8M4 12H8M4 18H8M11 8H16M11 12H16',
  edit:'M4 20L5 15L17 3L21 7L9 19ZM14 6L18 10',
  mouse:'M5 9a7 7 0 0 1 14 0V15a7 7 0 0 1 -14 0ZM12 6V10',
  orbit:'M4 16Q-1 13 4 9Q10 5 19 9Q24 12 20 15Q16 18 9 17M12 14L9 17L12 20M12 5V10',
  top:'M3 10L10 8L12 2L14 8L21 10V13L14 12L13 18L16 21H8L11 18L10 12L3 13Z',
  side:'M2 13L6 10L16 10L20 6L22 13Z'
};
export function glyph(key:string) {
  const el=h('span.b-symbol',{'aria-hidden':'true'});
  el.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"><path d="'+lines[key]+'"/></svg>';
  return el;
}
