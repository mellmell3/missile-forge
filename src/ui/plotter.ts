/**
 * Der Mann hinter der Tafel: Auf Schiffen stand er auf der Rückseite und schrieb in Spiegelschrift,
 * damit vorne niemand im Weg war. Man ahnt ihn nur im Licht der Tafelkante.
 */
export interface Plotter {
  canvas: HTMLCanvasElement;
  resize(w: number, h: number): void;
  /** pen = wo der Stift gerade ist, sonst null; roll in Grad */
  draw(dt: number, pen: { x: number; y: number } | null, roll: number): void;
}
/** gröber als der Schirm: Das macht ihn weich, und er kostet fast nichts */
const COARSE = 0.5;
const TAU = Math.PI * 2;

export function createPlotter(): Plotter {
  const canvas = document.createElement('canvas');
  canvas.className = 'plotter';
  const c = canvas.getContext('2d')!;
  let w = 1;
  let h = 1;
  const body = { x: 0, lean: 0 };
  const hand = { x: 0, y: 0 };

  /** oben vom Licht der Tafelkante gestreift, nach unten dunkler */
  const lit = (y0: number, y1: number, from: string, to: string) => {
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
  };
  return {
    canvas,
    resize(width, height) {
      w = width;
      h = height;
      canvas.width = Math.max(1, Math.round(w * COARSE));
      canvas.height = Math.max(1, Math.round(h * COARSE));
      Object.assign(body, { x: w * 0.7, lean: 0 });
      Object.assign(hand, { x: w * 0.6, y: h * 0.8 });
      this.draw(0, null, 0);
    },
    draw(dt, pen, roll) {
      const s = Math.min(1.15, h / 330);
      // er schreibt mit gestrecktem Arm; ohne Arbeit sinkt die Hand
      const to = pen ?? { x: body.x - 46 * s, y: h * 0.86 };
      const ease = 1 - Math.exp(-dt * (pen ? 13 : 3));
      hand.x += (to.x - hand.x) * ease;
      hand.y += (to.y - hand.y) * ease;
      const stand = pen ? Math.max(70 * s, Math.min(w - 40 * s, pen.x + 88 * s)) : body.x;
      body.x += (stand - body.x) * (1 - Math.exp(-dt * 2.6));
      body.lean += (roll * 1.3 - body.lean) * (1 - Math.exp(-dt * 2));

      c.setTransform(COARSE, 0, 0, COARSE, 0, 0);
      c.clearRect(0, 0, w, h);
      const x = body.x + body.lean * s;
      const top = h * 0.27;
      const neck = top + 47 * s;
      // Alles deckend gemalt; erst das Glas davor macht die Gestalt schwach (Stil .plotter)
      const cloth = lit(neck, h, '#7fb0a2', '#12201c');
      c.fillStyle = cloth;
      c.beginPath();
      c.moveTo(x - 13 * s, neck);
      c.bezierCurveTo(x - 40 * s, neck + 8 * s, x - 55 * s, neck + 14 * s, x - 59 * s, neck + 46 * s);
      c.lineTo(x - 48 * s, h + 10);
      c.lineTo(x + 50 * s, h + 10);
      c.lineTo(x + 60 * s, neck + 46 * s);
      c.bezierCurveTo(x + 55 * s, neck + 14 * s, x + 40 * s, neck + 8 * s, x + 13 * s, neck);
      c.closePath();
      c.fill();
      // Kragen und Knopfleiste
      c.strokeStyle = 'rgb(10 20 17 / 0.55)';
      c.lineWidth = 2.6 * s;
      c.beginPath();
      c.moveTo(x - 15 * s, neck + 2);
      c.lineTo(x, neck + 21 * s);
      c.lineTo(x + 15 * s, neck + 2);
      c.moveTo(x, neck + 21 * s);
      c.lineTo(x + 1, h);
      c.stroke();
      // Hals und Kopf, leicht zur Hand gedreht
      const turn = Math.max(-1, Math.min(1, (hand.x - x) / (160 * s))) * 5 * s;
      const hx = x + turn * 0.7 + body.lean * 0.4;
      const skin = lit(top - 6 * s, neck + 6 * s, '#d8cdb0', '#4d493d');
      c.fillStyle = '#5f5a4a';
      c.fillRect(hx - 10 * s, top + 38 * s, 20 * s, 15 * s);
      c.fillStyle = skin;
      c.beginPath();
      c.ellipse(hx, top + 21 * s, 19 * s, 26 * s, 0, 0, TAU);
      c.fill();
      c.fillStyle = 'rgb(16 18 15 / 0.62)';
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(hx + side * 7.5 * s + turn, top + 19 * s, 5 * s, 3.2 * s, 0, 0, TAU);
        c.fill();
      }
      c.fillRect(hx + turn - 6 * s, top + 34 * s, 12 * s, 2 * s);
      c.beginPath();
      c.ellipse(hx, top + 6 * s, 21 * s, 14 * s, 0, Math.PI, TAU);
      c.fillStyle = '#1b211d';
      c.fill();
      // Kopfhörer mit Mikrofon vor dem Mund
      c.strokeStyle = c.fillStyle = '#9ccabb';
      c.lineWidth = 3.4 * s;
      c.beginPath();
      c.arc(hx, top + 16 * s, 24 * s, Math.PI * 1.02, Math.PI * 1.98);
      c.stroke();
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(hx + side * 22 * s, top + 22 * s, 6 * s, 10 * s, 0, 0, TAU);
        c.fill();
      }
      c.lineWidth = 2 * s;
      c.beginPath();
      c.moveTo(hx + 22 * s, top + 30 * s);
      c.quadraticCurveTo(hx + 20 * s, top + 42 * s, hx + turn + 7 * s, top + 40 * s);
      c.stroke();
      // Schreibarm: Schulter, Ellbogen nach aussen und unten, Hand am Glas
      const shoulder = { x: x - 45 * s, y: neck + 27 * s };
      const [upper, fore] = [66 * s, 70 * s];
      let dx = hand.x - shoulder.x;
      let dy = hand.y - shoulder.y;
      // weiter als der Arm reicht, kommt die Hand nicht: Dann läuft er erst hinüber
      const long = Math.min(1, (upper + fore - 2) / Math.max(1, Math.hypot(dx, dy)));
      dx *= long;
      dy *= long;
      Object.assign(hand, { x: shoulder.x + dx, y: shoulder.y + dy });
      const far = Math.max(1, Math.hypot(dx, dy));
      const along = Math.atan2(dy, dx);
      const open = Math.acos(Math.max(-1, Math.min(1, (upper ** 2 + far ** 2 - fore ** 2) / (2 * upper * far))));
      const elbows = [along + open, along - open].map((a) => ({ x: shoulder.x + Math.cos(a) * upper, y: shoulder.y + Math.sin(a) * upper }));
      const elbow = elbows[0]!.y > elbows[1]!.y ? elbows[0]! : elbows[1]!;
      const limb = (from: { x: number; y: number }, to: { x: number; y: number }, r0: number, r1: number) => {
        const a = Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2;
        c.beginPath();
        c.arc(from.x, from.y, r0, a, a + Math.PI);
        c.arc(to.x, to.y, r1, a + Math.PI, a + TAU);
        c.closePath();
        c.fill();
      };
      c.fillStyle = 'rgb(10 20 17 / 0.4)';
      limb({ x: shoulder.x + 3 * s, y: shoulder.y + 4 * s }, { x: elbow.x + 3 * s, y: elbow.y + 4 * s }, 16 * s, 13 * s);
      // der Ärmel ist hochgekrempelt, darunter Haut
      c.fillStyle = lit(neck, h, '#c9bfa4', '#5b5647');
      limb(elbow, hand, 10 * s, 6.5 * s);
      c.fillStyle = cloth;
      limb(shoulder, elbow, 16 * s, 13 * s);
      c.fillStyle = '#d8cdb0';
      c.beginPath();
      c.ellipse(hand.x + 3 * s, hand.y + 2 * s, 10 * s, 8.5 * s, 0.4, 0, TAU);
      c.fill();
    }
  };
}
