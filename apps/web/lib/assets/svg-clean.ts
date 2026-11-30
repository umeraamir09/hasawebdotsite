// Cleans an SVG icon fetched from another site. The input is parsed into
// tokens and written back from an allowlist, so nothing the parser did not
// understand reaches the output. An element, attribute or value outside the
// list that could run code or load another resource rejects the whole file.

const ELEMENTS = new Set([
  "svg",
  "g",
  "path",
  "circle",
  "ellipse",
  "rect",
  "line",
  "polyline",
  "polygon",
  "defs",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
]);
const ATTRIBUTES = new Set([
  "viewBox",
  "width",
  "height",
  "preserveAspectRatio",
  "d",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x",
  "y",
  "x1",
  "x2",
  "y1",
  "y2",
  "fx",
  "fy",
  "points",
  "transform",
  "id",
  "fill",
  "fill-opacity",
  "fill-rule",
  "clip-rule",
  "clip-path",
  "mask",
  "opacity",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-opacity",
  "offset",
  "stop-color",
  "stop-opacity",
  "gradientUnits",
  "gradientTransform",
  "spreadMethod",
  "clipPathUnits",
  "maskUnits",
  "maskContentUnits",
]);
// Any of these means the file tries to run or fetch something.
const HOSTILE_ATTRIBUTE = /^(on|style$|href$|xlink:href$|src$)/i;
export const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const MAX_ELEMENTS = 2000;
const MAX_DEPTH = 32;

// `url(#id)` is the only reference form allowed, and `#` marks a local one.
function safeValue(value: string): boolean {
  if (/[<&\\]/.test(value)) return false;
  // Control characters other than tab, line feed and carriage return.
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code < 32 && code !== 9 && code !== 10 && code !== 13) return false;
  }
  if (/javascript:|data:|expression\(|@import/i.test(value)) return false;
  for (const match of value.matchAll(/url\(([^)]*)\)/gi))
    if (!/^\s*['"]?#[\w-]+['"]?\s*$/.test(match[1] ?? "")) return false;
  return !/https?:|\/\//i.test(value);
}

const TAG =
  /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[^\s=/>"']+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
const ATTRIBUTE = /\s+([^\s=/>"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** The cleaned SVG text, or null when the file is unsafe or not an SVG. */
export function cleanSvg(source: string): string | null {
  if (source.length > 1_048_576) return null;
  const text = source.replace(/^﻿/, "");
  let output = "";
  const stack: string[] = [];
  let elements = 0;
  let rooted = false;
  let position = 0;
  while (position < text.length) {
    if (text[position] !== "<") {
      const next = text.indexOf("<", position);
      const end = next === -1 ? text.length : next;
      // Only whitespace may sit between elements. Visible text is not an icon.
      if (text.slice(position, end).trim() !== "") return null;
      position = end;
      continue;
    }
    if (text.startsWith("<!--", position)) {
      const end = text.indexOf("-->", position + 4);
      if (end === -1) return null;
      position = end + 3;
      continue;
    }
    if (text.startsWith("<?xml", position)) {
      const end = text.indexOf("?>", position);
      if (end === -1 || stack.length || rooted) return null;
      position = end + 2;
      continue;
    }
    // DOCTYPE, entities, CDATA and other processing instructions.
    if (text.startsWith("<!", position) || text.startsWith("<?", position))
      return null;
    TAG.lastIndex = position;
    const tag = TAG.exec(text);
    if (!tag) return null;
    position = TAG.lastIndex;
    const [, closing, name = "", attributes = "", selfClosing] = tag;
    if (!ELEMENTS.has(name)) return null;
    if (closing) {
      if (selfClosing || attributes.trim() || stack.pop() !== name) return null;
      output += `</${name}>`;
      continue;
    }
    if (++elements > MAX_ELEMENTS) return null;
    if (!stack.length) {
      if (name !== "svg" || rooted) return null;
      rooted = true;
    } else if (name === "svg") return null;
    let namespaced = false;
    let kept = "";
    const seen = new Set<string>();
    for (const attribute of attributes.matchAll(ATTRIBUTE)) {
      const key = attribute[1] ?? "";
      const value = attribute[2] ?? attribute[3] ?? "";
      if (HOSTILE_ATTRIBUTE.test(key)) return null;
      if (key === "xmlns" && name === "svg") {
        if (value !== SVG_NAMESPACE) return null;
        namespaced = true;
        continue;
      }
      if (!ATTRIBUTES.has(key)) continue;
      if (seen.has(key) || !safeValue(value)) return null;
      seen.add(key);
      kept += ` ${key}="${value}"`;
    }
    if (name === "svg" && !namespaced) return null;
    output += `<${name}${name === "svg" ? ` xmlns="${SVG_NAMESPACE}"` : ""}${kept}${selfClosing ? "/" : ""}>`;
    if (!selfClosing) {
      stack.push(name);
      if (stack.length > MAX_DEPTH) return null;
    }
  }
  return rooted && !stack.length ? output : null;
}
