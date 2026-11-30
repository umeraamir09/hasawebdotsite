// Cleans an SVG fetched from an icon set before it is stored and inlined into
// a portfolio. The output is built from an allowlist, never by removing bad
// parts from the input: each kept element and attribute is rebuilt from its
// parsed name and a validated value. Text, comments, scripts, styles, links,
// images, foreign objects, animation and event handlers have no path into the
// output. Cleaning the output again returns it unchanged.

export const SKILL_SVG_MAX_INPUT_BYTES = 131_072;
export const SKILL_SVG_MAX_OUTPUT_BYTES = 24_576;
const MAX_ELEMENTS = 600;
const MAX_ATTRIBUTE_CHARS = 16_384;

const ELEMENTS: Record<string, string> = {
  svg: "svg",
  g: "g",
  path: "path",
  circle: "circle",
  ellipse: "ellipse",
  line: "line",
  polyline: "polyline",
  polygon: "polygon",
  rect: "rect",
  defs: "defs",
  lineargradient: "linearGradient",
  radialgradient: "radialGradient",
  stop: "stop",
  clippath: "clipPath",
  mask: "mask",
};
const SHAPES = new Set([
  "path",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "rect",
]);

const NUMBER = /^[A-Za-z0-9\s.,+%-]*$/;
const COLOR = /^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{1,5})?$/;
const FUNCTION_COLOR = /^(?:rgba?|hsla?)\([0-9\s.,%/-]*\)$/;
const ID = /^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,63}$/;
const URL_REF = /^url\(\s*#([A-Za-z0-9_][A-Za-z0-9_.:-]{0,63})\s*\)$/;
const TRANSFORM =
  /^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\([0-9eE\s.,+-]*\)[\s,]*)*$/;
const ENUMS: Record<string, readonly string[]> = {
  "fill-rule": ["evenodd", "nonzero"],
  "clip-rule": ["evenodd", "nonzero"],
  "stroke-linecap": ["butt", "round", "square"],
  "stroke-linejoin": ["miter", "round", "bevel", "miter-clip", "arcs"],
  gradientUnits: ["userSpaceOnUse", "objectBoundingBox"],
  clipPathUnits: ["userSpaceOnUse", "objectBoundingBox"],
  maskUnits: ["userSpaceOnUse", "objectBoundingBox"],
  maskContentUnits: ["userSpaceOnUse", "objectBoundingBox"],
  spreadMethod: ["pad", "reflect", "repeat"],
};
const NUMERIC = new Set([
  "x",
  "y",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "fx",
  "fy",
  "fr",
  "x1",
  "x2",
  "y1",
  "y2",
  "width",
  "height",
  "offset",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "stop-opacity",
  "stroke-width",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
]);
const PAINT = new Set(["fill", "stroke", "stop-color"]);
const REFERENCE = new Set(["clip-path", "mask"]);
// Neutral dark and light paints take the portfolio's own ink and page colors
// through the classes below, so a black logo stays visible in the dark scheme
// and a white cutout stays a cutout.
const THEME_CLASSES = new Set([
  "sl-fill-ink",
  "sl-fill-page",
  "sl-stroke-ink",
  "sl-stroke-page",
]);

type Tone = "ink" | "page" | null;
function tone(value: string): Tone {
  const lower = value.toLowerCase();
  if (lower === "black") return "ink";
  if (lower === "white") return "page";
  const hex = COLOR.exec(value) ? value.slice(1) : "";
  const full =
    hex.length === 3 || hex.length === 4
      ? [...hex.slice(0, 3)].map((digit) => digit + digit).join("")
      : hex.slice(0, 6);
  if (full.length !== 6) return null;
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((at) =>
    Number.parseInt(full.slice(at, at + 2), 16),
  );
  if (Math.max(r, g, b) - Math.min(r, g, b) > 12) return null;
  return r <= 0x33 ? "ink" : r >= 0xee ? "page" : null;
}

type Part = string | { reference: string; name: string };
type Result = { value: string; reference?: string } | null;

function paint(value: string): Result {
  if (value === "none" || value === "currentColor" || value === "transparent")
    return { value };
  if (COLOR.test(value) || FUNCTION_COLOR.test(value)) return { value };
  if (/^[A-Za-z]{3,24}$/.test(value)) return { value };
  const reference = URL_REF.exec(value);
  return reference?.[1] ? { value, reference: reference[1] } : null;
}
function attributeValue(element: string, name: string, value: string): Result {
  if (value.length > MAX_ATTRIBUTE_CHARS) return null;
  if (name === "d")
    return /^[MmLlHhVvCcSsQqTtAaZz0-9eE\s.,+-]*$/.test(value)
      ? { value }
      : null;
  if (name === "points")
    return /^[0-9eE\s.,+-]*$/.test(value) ? { value } : null;
  if (name === "transform" || name === "gradientTransform")
    return TRANSFORM.test(value) ? { value } : null;
  if (name === "viewBox")
    return element === "svg" && /^-?[0-9.]+(?:[\s,]+-?[0-9.]+){3}$/.test(value)
      ? { value }
      : null;
  if (NUMERIC.has(name)) return NUMBER.test(value) ? { value } : null;
  if (PAINT.has(name)) return paint(value);
  if (REFERENCE.has(name)) {
    if (value === "none") return { value };
    const reference = URL_REF.exec(value);
    return reference?.[1] ? { value, reference: reference[1] } : null;
  }
  const allowed = Object.hasOwn(ENUMS, name) ? ENUMS[name] : undefined;
  return allowed?.includes(value) ? { value } : null;
}

type Attribute = { name: string; value: string };
// Reads the attributes of one start tag. Returns null for a malformed tag.
function readTag(
  source: string,
  from: number,
): { attributes: Attribute[]; selfClosing: boolean; end: number } | null {
  const attributes: Attribute[] = [];
  let at = from;
  while (at < source.length) {
    while (/\s/.test(source[at] ?? "")) at++;
    const char = source[at];
    if (char === ">") return { attributes, selfClosing: false, end: at + 1 };
    if (char === "/") {
      if (source[at + 1] !== ">") return null;
      return { attributes, selfClosing: true, end: at + 2 };
    }
    const start = at;
    while (at < source.length && /[^\s=/>"'<]/.test(source[at] ?? "")) at++;
    const name = source.slice(start, at);
    if (!name) return null;
    while (/\s/.test(source[at] ?? "")) at++;
    let value = "";
    if (source[at] === "=") {
      at++;
      while (/\s/.test(source[at] ?? "")) at++;
      const quote = source[at];
      if (quote === '"' || quote === "'") {
        const close = source.indexOf(quote, at + 1);
        if (close < 0) return null;
        value = source.slice(at + 1, close);
        at = close + 1;
      } else {
        const begin = at;
        while (at < source.length && /[^\s>]/.test(source[at] ?? "")) at++;
        value = source.slice(begin, at);
      }
    }
    attributes.push({ name, value: value.trim() });
  }
  return null;
}

function scopedId(scope: string, index: number): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < scope.length; i++)
    hash = Math.imul(hash ^ scope.charCodeAt(i), 0x01000193) >>> 0;
  return `sl${hash.toString(36)}-${index}`;
}

/**
 * The clean SVG, or null when the input is not an SVG made of plain shapes,
 * is malformed, or is too large. `scope` (the icon ID) names the generated ids,
 * so two logos on one page never share a gradient id. Without it, the ids of
 * an already clean SVG stay as they are.
 */
export function cleanSkillSvg(input: string, scope?: string): string | null {
  if (input.length > SKILL_SVG_MAX_INPUT_BYTES) return null;
  const parts: Part[] = [];
  const ids = new Map<string, string>();
  const stack: string[] = [];
  let skipping = 0;
  let elements = 0;
  let shapes = 0;
  let root = false;
  let closed = false;
  let at = 0;
  while (at < input.length) {
    if (input[at] !== "<") {
      const next = input.indexOf("<", at);
      at = next < 0 ? input.length : next;
      continue;
    }
    if (input.startsWith("<!--", at)) {
      const end = input.indexOf("-->", at + 4);
      if (end < 0) return null;
      at = end + 3;
      continue;
    }
    if (input.startsWith("<![CDATA[", at)) {
      const end = input.indexOf("]]>", at);
      if (end < 0) return null;
      at = end + 3;
      continue;
    }
    if (input.startsWith("<?", at)) {
      const end = input.indexOf("?>", at);
      if (end < 0) return null;
      at = end + 2;
      continue;
    }
    if (input.startsWith("<!", at)) {
      // A DOCTYPE with an internal subset can declare entities.
      const end = input.indexOf(">", at);
      if (end < 0 || input.slice(at, end).includes("[")) return null;
      at = end + 1;
      continue;
    }
    if (input[at + 1] === "/") {
      const end = input.indexOf(">", at);
      if (end < 0) return null;
      const name = input
        .slice(at + 2, end)
        .trim()
        .toLowerCase();
      at = end + 1;
      if (skipping > 0) {
        skipping--;
        continue;
      }
      const open = stack.pop();
      if (!open || open.toLowerCase() !== name) return null;
      parts.push(`</${open}>`);
      if (stack.length === 0) closed = true;
      continue;
    }
    const nameStart = at + 1;
    let nameEnd = nameStart;
    while (/[A-Za-z0-9:_.-]/.test(input[nameEnd] ?? "")) nameEnd++;
    const raw = input.slice(nameStart, nameEnd);
    if (!/^[A-Za-z]/.test(raw)) return null;
    const tag = readTag(input, nameEnd);
    if (!tag) return null;
    at = tag.end;
    const known = raw.toLowerCase();
    const name = Object.hasOwn(ELEMENTS, known) ? ELEMENTS[known] : undefined;
    if (skipping > 0 || !name || (name === "svg" && root) || closed) {
      if (!tag.selfClosing) skipping++;
      if (!name && !root) return null;
      continue;
    }
    if (!root && name !== "svg") return null;
    if (++elements > MAX_ELEMENTS) return null;
    if (SHAPES.has(name)) shapes++;
    root = true;
    const themed: string[] = [];
    const written = new Set<string>();
    const open: Part[] = [`<${name}`];
    if (name === "svg") open.push(' xmlns="http://www.w3.org/2000/svg"');
    for (const attribute of tag.attributes) {
      const local = attribute.name.includes(":") ? "" : attribute.name;
      if (!local || written.has(local)) continue;
      if (local === "id") {
        if (!ID.test(attribute.value) || ids.has(attribute.value)) continue;
        ids.set(
          attribute.value,
          scope === undefined ? attribute.value : scopedId(scope, ids.size + 1),
        );
        written.add(local);
        open.push({ reference: attribute.value, name: "id" });
        continue;
      }
      if (local === "class") {
        const classes = attribute.value
          .split(/\s+/)
          .filter((item) => THEME_CLASSES.has(item));
        themed.push(...classes);
        continue;
      }
      // The icon's own size comes from the page's CSS, not the file.
      if (name === "svg" && local !== "viewBox") continue;
      const result = attributeValue(name, local, attribute.value);
      // A shape that lost its outline would draw nothing, so reject the icon.
      if (!result && (local === "d" || local === "points")) return null;
      if (!result) continue;
      if ((local === "fill" || local === "stroke") && !stack.includes("mask")) {
        const kind = tone(result.value);
        if (kind) {
          themed.push(`sl-${local}-${kind === "ink" ? "ink" : "page"}`);
          written.add(local);
          continue;
        }
      }
      written.add(local);
      if (result.reference !== undefined)
        open.push({ reference: result.reference, name: local });
      else
        open.push(
          ` ${local}="${result.value.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"`,
        );
    }
    if (name === "svg" && !written.has("viewBox")) return null;
    if (themed.length) open.push(` class="${[...new Set(themed)].join(" ")}"`);
    parts.push(...open);
    if (tag.selfClosing) {
      parts.push("/>");
      if (stack.length === 0) closed = true;
    } else {
      parts.push(">");
      stack.push(name);
    }
  }
  if (!root || stack.length > 0 || skipping > 0 || shapes === 0) return null;
  const svg = parts
    .map((part) => {
      if (typeof part === "string") return part;
      const target = ids.get(part.reference);
      if (target === undefined) return "";
      return part.name === "id"
        ? ` id="${target}"`
        : ` ${part.name}="url(#${target})"`;
    })
    .join("");
  return new TextEncoder().encode(svg).byteLength > SKILL_SVG_MAX_OUTPUT_BYTES
    ? null
    : svg;
}

/** Whether the markup is exactly what `cleanSkillSvg` would produce. */
export function isCleanSkillSvg(markup: string): boolean {
  return cleanSkillSvg(markup) === markup;
}
