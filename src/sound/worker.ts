/** Rechnet die Klänge neben dem Spiel her, damit beim Start nichts ruckelt. */
import { RECIPES, type ClipName } from './recipes.ts';

const port = self as unknown as { postMessage(message: unknown, transfer: Transferable[]): void };
for (const name of Object.keys(RECIPES) as ClipName[]) {
  const clip = RECIPES[name]();
  port.postMessage({ name, ...clip }, [clip.data.buffer]);
}
