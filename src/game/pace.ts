/**
 * Hält das Bild flüssig: Wird es zäh, sinkt zuerst die Auflösung in Stufen bis auf 60 %, danach wird das Bild selbst
 * billiger (Kantenglättung, Schatten, Leuchten). Hilft weniger Auflösung nicht, bleibt das Bild scharf und nur der zweite
 * Teil greift; hilft gar nichts (etwa im Stromsparmodus mit 30 Bildern je Sekunde), kommt alles zurück.
 * Jeder Schirm merkt sich seine Stufe. Einzelne Ruckler zählen nicht.
 */
export type Lean = 0 | 1 | 2;
export interface Pace {
  readonly ratio: number;
  /** 0 = volles Bild, 2 = so billig wie möglich */
  readonly lean: Lean;
  /** Schirm wechselt: seine gemerkte Stufe gilt */
  enter(place: string): void;
  /** ein Bild hat dt Sekunden gedauert; wahr, wenn sich Auflösung oder Aufwand ändern */
  frame(dt: number): boolean;
}
export const SCALES = [1, 0.875, 0.75, 0.6] as const;
const LAST = SCALES.length - 1;
const SLOW = 1 / 52;
const FAST = 1 / 57;
/** so zäh, dass kleine Stufen nur Zeit kosten */
const CRAWL = 1 / 32;
interface Room {
  scale: number;
  lean: Lean;
  /** Bildzeit, bevor die erste Stufe kam; 0 = es läuft */
  start: number;
  /** eine Stufe hat das Bild schon einmal flüssig gemacht */
  proven: boolean;
  /** alles versucht */
  settled: boolean;
  calm: number;
  /** zuletzt eine Stufe schärfer geworden: von hier; null = nein, 'never' = ging schief, nicht noch einmal */
  climb: { scale: number; lean: Lean } | 'never' | null;
}

export function createPace(full: number): Pace {
  const rooms = new Map<string, Room>();
  const fresh = (): Room => ({ scale: 0, lean: 0, start: 0, proven: false, settled: false, calm: 0, climb: null });
  let room = fresh();
  let skip = 20;
  let list: number[] = [];
  const restart = () => {
    skip = 20;
    list = [];
  };
  /** eine Stufe billiger; mean = Bildzeit jetzt */
  const down = (mean: number) => {
    if (room.climb && room.climb !== 'never') {
      // schärfer ging schief: zurück und dabei bleiben
      Object.assign(room, room.climb);
      room.climb = 'never';
      return;
    }
    if (!room.start) room.start = mean;
    const helped = room.proven || mean < room.start * 0.94;
    if (room.lean === 0) {
      if (room.scale < LAST) room.scale = mean > CRAWL ? LAST : room.scale + 1;
      else {
        if (!helped) room.scale = 0;
        room.lean = 1;
      }
    } else if (room.lean === 1) room.lean = 2;
    else if (room.scale < LAST) room.scale = LAST;
    else {
      if (!helped) room.scale = room.lean = 0;
      room.settled = true;
    }
  };
  /** lange flüssig: eine Stufe schärfer versuchen */
  const up = () => {
    room.climb = { scale: room.scale, lean: room.lean };
    if (room.scale) room.scale--;
    else room.lean--;
    room.calm = 0;
    // wird es wieder zäh, darf er noch einmal hinunter
    room.settled = false;
  };
  return {
    get ratio() { return full * SCALES[room.scale]!; },
    get lean() { return room.lean; },
    enter(place) {
      room = rooms.get(place) ?? fresh();
      rooms.set(place, room);
      restart();
    },
    frame(dt) {
      if (skip-- > 0) return false;
      list.push(dt);
      if (list.length < 60) return false;
      // die langsamsten Bilder sind Ruckler (Laden, andere Programme) und sagen nichts über die Grafikkarte
      const mean = list.sort((a, b) => a - b).slice(0, 48).reduce((s, v) => s + v, 0) / 48;
      list = [];
      const was = `${room.scale} ${room.lean}`;
      if (mean > SLOW) {
        room.calm = 0;
        if (!room.settled) down(mean);
      } else {
        room.proven ||= !!room.start;
        room.start = 0;
        if ((room.scale || room.lean) && mean < FAST && room.climb !== 'never' && ++room.calm >= 20) up();
        else if (room.calm > 3 && room.climb !== 'never') room.climb = null;
      }
      if (`${room.scale} ${room.lean}` === was) return false;
      restart();
      return true;
    }
  };
}
