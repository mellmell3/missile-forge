/** Anzeige in amerikanischen Masseinheiten; gerechnet wird überall in Metern, Sekunden und Kilogramm. */
export const yards = (m: number): number => m * 1.09361;
export const knots = (speed: number): number => Math.round(speed * 1.944);
export const pounds = (kg: number): number => kg * 2.20462;
export const feet = (m: number): number => m * 3.28084;

export const num = (n: number): string => Math.round(n).toLocaleString('en-US');
/** Entfernung auf 50 yd gerundet */
export const range = (m: number): string => num(Math.round(yards(m) / 50) * 50);
/** Peilung 0…2π als drei Ziffern */
export const bearing = (x: number, z: number): string => String(Math.round(((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360) % 360).padStart(3, '0');
/** Kurs aus der Blickrichtung (Bug zeigt nach cos h, -sin h) */
export const course = (heading: number): string => bearing(Math.cos(heading), -Math.sin(heading));

/** Buchstabieralphabet: Kontakte heissen SKUNK ALPHA, SKUNK BRAVO … */
export const PHONETIC = [
  'ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL', 'INDIA', 'JULIETT', 'KILO', 'LIMA', 'MIKE',
  'NOVEMBER', 'OSCAR', 'PAPA', 'QUEBEC', 'ROMEO', 'SIERRA', 'TANGO', 'UNIFORM', 'VICTOR', 'WHISKEY', 'XRAY', 'YANKEE', 'ZULU'
] as const;
export const letter = (id: number): string => PHONETIC[(id - 1) % 26]![0]!;
export const skunk = (id: number): string => PHONETIC[(id - 1) % 26]!;

/** Noten gibt es intern von 1 bis 6; angezeigt wird die alte Skala der Navy: 4.0 ist perfekt, 2.5 bestanden */
export const mark = (grade: number): string => (grade >= 4 ? 2.5 + (grade - 4) * 0.75 : ((grade - 1) / 3) * 2.4).toFixed(1);
/** Weltraum: Tempo in Fuss je Sekunde, Höhe in Seemeilen, wie auf den Flugplänen von damals */
export const fps = (ms: number): number => Math.round((ms * 3.28084) / 100) * 100;
export const nmi = (km: number): number => Math.round(km / 1.852);
