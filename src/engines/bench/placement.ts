/** Where a new item goes on the bench. Positions are percent of the bench. */
import type { LabItem } from "@/domain/types";

/** Room an item takes with its name below it, on the narrowest bench. */
const WIDTH = 21;
const HEIGHT = 34;

/** Four side by side in two rows. After that things have to stand closer. */
const SPOTS = [30, 65, 88].flatMap((y) => [12, 34, 56, 78, 23, 45, 67].map((x) => ({ x, y })));

/** The first spot nothing stands on, or else the one that hides the least. */
export function roomiestSpot(items: ReadonlyArray<Pick<LabItem, "x" | "y">>): { x: number; y: number } {
  const hidden = (spot: { x: number; y: number }) =>
    items.reduce(
      (sum, i) =>
        sum + Math.max(0, WIDTH - Math.abs(i.x - spot.x)) * Math.max(0, HEIGHT - Math.abs(i.y - spot.y)),
      0,
    );
  return SPOTS.reduce((best, spot) => (hidden(spot) < hidden(best) ? spot : best));
}
