// Pixel icons for the canvas format bar, on the Pixel town icon grid (Figma
// 605:114): 9 by 9 pixels of 2 px on a 20 px frame, filled in currentColor.
// The Figma frame has no text formatting icons, so these are drawn here as
// bitmaps; `#` is a pixel. The link, image, upload and trash icons come from the Figma set.
import { pixelIconShapes } from "../../components/workbench/icon-shapes";

const SVG = "http://www.w3.org/2000/svg";

export const formatBitmaps = {
  paragraph: [
    "..######.",
    ".####.#..",
    ".####.#..",
    "..###.#..",
    "....#.#..",
    "....#.#..",
    "....#.#..",
    "....#.#..",
    ".........",
  ],
  "heading-2": [
    ".........",
    ".........",
    "#..#.###.",
    "#..#...#.",
    "####.###.",
    "#..#.#...",
    "#..#.###.",
    ".........",
    ".........",
  ],
  "heading-3": [
    ".........",
    ".........",
    "#..#.###.",
    "#..#...#.",
    "####..##.",
    "#..#...#.",
    "#..#.###.",
    ".........",
    ".........",
  ],
  "heading-4": [
    ".........",
    ".........",
    "#..#.#.#.",
    "#..#.#.#.",
    "####.###.",
    "#..#...#.",
    "#..#...#.",
    ".........",
    ".........",
  ],
  bold: [
    ".........",
    "..#####..",
    "..##..##.",
    "..##..##.",
    "..#####..",
    "..##..##.",
    "..##..##.",
    "..#####..",
    ".........",
  ],
  italic: [
    ".........",
    "...#####.",
    ".....#...",
    ".....#...",
    "....#....",
    "....#....",
    "...#.....",
    ".#####...",
    ".........",
  ],
  "list-bullet": [
    ".........",
    "##.######",
    "##.......",
    ".........",
    "##.######",
    "##.......",
    ".........",
    "##.######",
    "##.......",
  ],
  "list-number": [
    ".#.......",
    "##..#####",
    ".#.......",
    "###......",
    ".........",
    "##.......",
    "..#.#####",
    ".#.......",
    "###......",
  ],
} as const satisfies Record<string, readonly string[]>;

// Icons the Figma set already has.
const PIXEL = ["link", "photo", "trash", "upload"] as const;
type PixelName = (typeof PIXEL)[number];
export type FormatIconName = keyof typeof formatBitmaps | PixelName;
const isPixel = (name: FormatIconName): name is PixelName =>
  (PIXEL as readonly string[]).includes(name);

/** One path of 2 px squares for a 9 by 9 bitmap, one rectangle per run. */
export function bitmapPath(rows: readonly string[]): string {
  const runs: string[] = [];
  rows.forEach((row, y) => {
    for (const match of row.matchAll(/#+/g)) {
      const left = 1 + 2 * match.index;
      const right = left + 2 * match[0].length;
      const top = 1 + 2 * y;
      runs.push(`M${left} ${top}H${right}V${top + 2}H${left}Z`);
    }
  });
  return runs.join(" ");
}

export function formatIcon(name: FormatIconName, size = 20): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("shape-rendering", "crispEdges");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute(
    "d",
    isPixel(name) ? pixelIconShapes[name] : bitmapPath(formatBitmaps[name]),
  );
  path.setAttribute("fill", "currentColor");
  path.setAttribute("fill-rule", "evenodd");
  svg.appendChild(path);
  return svg;
}
