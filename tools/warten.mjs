/**
 * Frist für ein einzelnes Warten, in Millisekunden. In einer Runde laufen mehrere Prüfungen gleichzeitig, dann ist jede langsamer: ZEIT=2 verdoppelt sie.
 * Nicht für die ganze Prüfung: Der unsichtbare Chrome beendet sich auf dem Mac nach 30 Sekunden selbst.
 */
export const frist = (ms) => ms * +(process.env.ZEIT ?? 1);

/** Zufall ab jetzt festlegen. Unmittelbar vor game.run(…) aufrufen: Jedes Bild davor verbraucht schon Zufallszahlen, je nach Last verschieden viele. */
export const samen = (p, seed) => p.evaluate((s) => { Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }, seed);

/**
 * Warten auf einen Zustand statt auf eine geschätzte Zeit.
 * ruhe(p): bis die Oberfläche steht und Klicks annimmt (die Werkbank sperrt sie nach dem Betreten kurz), also keine Bewegung läuft, sich drei Bilder lang nichts am Dokument ändert und die Kamera (Werkbank, Zentrale) stillsteht.
 * Nur für «jetzt ist es da». Für «es passiert nichts» eine echte Zeit warten: Drei ruhige Bilder beweisen das nicht.
 * Unter Last dauert das länger, ohne Last nur ein paar Bilder. Was dauernd läuft (Radar, Windkanal), hört nach «höchstens» auf.
 */
export const ruhe = (p, max = 1500) => p.evaluate((most) => new Promise((done) => {
  const start = performance.now();
  let quiet = 0;
  let changed = true;
  let was = '';
  const watch = new MutationObserver(() => (changed = true));
  watch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  const look = () => {
    const moving = !!document.querySelector('[inert]') || document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
    const spots = window.game?.screen === 'workshop' ? [0, 1].map((z) => game.workshop.point({ z, angle: 0 })) : window.game?.screen === 'central' ? [game.central.at('orders', 0.5, 0.5), game.central.at('door', 0.5, 0.5)] : [];
    const at = spots.map((q) => (q ? `${Math.round(q.x * 2)},${Math.round(q.y * 2)}` : '')).join(' ');
    quiet = changed || moving || at !== was ? 0 : quiet + 1;
    changed = false;
    was = at;
    if (quiet < 3 && performance.now() - start < most) return requestAnimationFrame(look);
    watch.disconnect();
    done(quiet >= 3);
  };
  requestAnimationFrame(look);
}), max);
