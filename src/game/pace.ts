/**
 * Hält das Bild flüssig, ohne es unscharf zu machen: Wird es zäh, sinkt die Auflösung in kleinen Stufen, nie unter
 * drei Viertel. Bringt eine Stufe nichts (etwa im Stromsparmodus mit 30 Bildern je Sekunde), kommt sie zurück.
 * Jeder Schirm merkt sich seine Stufe. Einzelne Ruckler zählen nicht.
 */
export interface Pace {
  readonly ratio: number;
  /** Schirm wechselt: seine gemerkte Stufe gilt */
  enter(place: string): void;
  /** ein Bild hat dt Sekunden gedauert; wahr, wenn sich die Auflösung ändert */
  frame(dt: number): boolean;
}
const STEPS = [1, 0.875, 0.75];
const SLOW = 1 / 52;
const FAST = 1 / 57;
interface Room { step: number; before: number; settled: boolean; calm: number }

export function createPace(full: number): Pace {
  const rooms = new Map<string, Room>();
  const fresh = (): Room => ({ step: 0, before: 0, settled: false, calm: 0 });
  let room = fresh();
  let skip = 20;
  let list: number[] = [];
  const restart = () => {
    skip = 20;
    list = [];
  };
  return {
    get ratio() { return Math.max(1, full * STEPS[room.step]!); },
    enter(place) {
      room = rooms.get(place) ?? fresh();
      rooms.set(place, room);
      restart();
    },
    frame(dt) {
      if (full <= 1) return false;
      if (skip-- > 0) return false;
      list.push(dt);
      if (list.length < 60) return false;
      // die langsamsten Bilder sind Ruckler (Laden, andere Programme) und sagen nichts über die Grafikkarte
      const mean = list.sort((a, b) => a - b).slice(0, 48).reduce((s, v) => s + v, 0) / 48;
      list = [];
      const was = room.step;
      if (room.before && !room.settled && mean > room.before * 0.94 && mean < room.before * 1.1) {
        // weniger Punkte helfen nicht: also scharf bleiben
        room.step = 0;
        room.settled = true;
      } else if (mean > SLOW && !room.settled) {
        if (room.step < STEPS.length - 1) {
          room.before = mean;
          room.step++;
        }
        room.calm = 0;
      } else {
        room.before = 0;
        // lange flüssig: eine Stufe schärfer versuchen, höchstens zweimal
        if (room.step && mean < FAST && ++room.calm >= 20 && room.calm < 1000) {
          room.step--;
          room.calm = 1000;
        }
      }
      if (room.step === was) return false;
      restart();
      return true;
    }
  };
}
