import { cleanSvg } from "./svg-clean";

export const MIN_ICON_SIDE = 64;
const MAX_ICON_SIDE = 4096;
// A vector icon has no pixel size. It ranks as a large raster.
const SVG_RANK = 512;

export type Icon = {
  bytes: Uint8Array<ArrayBuffer>;
  contentType: "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml";
  // The shorter side in pixels. Absent for SVG.
  side?: number;
};

const PNG = [137, 80, 78, 71, 13, 10, 26, 10];
const startsWith = (bytes: Uint8Array, signature: readonly number[]) =>
  bytes.length >= signature.length &&
  signature.every((value, index) => bytes[index] === value);
const ascii = (bytes: Uint8Array, start: number, value: string) =>
  [...value].every(
    (char, index) => bytes[start + index] === char.charCodeAt(0),
  );

function pngSize(bytes: Uint8Array): [number, number] | null {
  if (bytes.length < 24 || !ascii(bytes, 12, "IHDR")) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return [view.getUint32(16), view.getUint32(20)];
}

function jpegSize(bytes: Uint8Array): [number, number] | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xff) {
      offset++;
      continue;
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 1) {
      offset += 2;
      continue;
    }
    const length = view.getUint16(offset + 2);
    // Start-of-frame markers carry the size. 0xc4, 0xc8 and 0xcc do not.
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    )
      return [view.getUint16(offset + 7), view.getUint16(offset + 5)];
    if (length < 2) return null;
    offset += 2 + length;
  }
  return null;
}

function webpSize(bytes: Uint8Array): [number, number] | null {
  if (bytes.length < 30) return null;
  if (ascii(bytes, 12, "VP8X"))
    return [
      1 + (bytes[24] ?? 0) + ((bytes[25] ?? 0) << 8) + ((bytes[26] ?? 0) << 16),
      1 + (bytes[27] ?? 0) + ((bytes[28] ?? 0) << 8) + ((bytes[29] ?? 0) << 16),
    ];
  if (ascii(bytes, 12, "VP8 ")) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a)
      return null;
    return [
      view.getUint16(26, true) & 0x3fff,
      view.getUint16(28, true) & 0x3fff,
    ];
  }
  if (ascii(bytes, 12, "VP8L") && bytes[20] === 0x2f) {
    const bits =
      (bytes[21] ?? 0) |
      ((bytes[22] ?? 0) << 8) |
      ((bytes[23] ?? 0) << 16) |
      ((bytes[24] ?? 0) << 24);
    return [1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)];
  }
  return null;
}

// An ICO file holds one or more images. The largest PNG-encoded entry is
// copied out as a plain PNG. Entries stored as BMP are not used.
function icoPng(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (bytes.length < 22) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4, true);
  let best: Uint8Array<ArrayBuffer> | null = null;
  let bestSide = 0;
  for (let index = 0; index < Math.min(count, 64); index++) {
    const entry = 6 + index * 16;
    if (entry + 16 > bytes.length) break;
    const size = view.getUint32(entry + 8, true);
    const offset = view.getUint32(entry + 12, true);
    if (size < 24 || offset > bytes.length || size > bytes.length - offset)
      continue;
    const data = bytes.slice(offset, offset + size);
    if (!startsWith(data, PNG)) continue;
    const dimensions = pngSize(data);
    if (!dimensions) continue;
    const side = Math.min(...dimensions);
    if (side > bestSide) {
      best = data;
      bestSide = side;
    }
  }
  return best;
}

/**
 * Identifies an icon by its bytes, never by the type the server claimed.
 * Returns null for any format outside PNG, ICO, JPEG, WebP and clean SVG, and
 * for a raster smaller than 64 px on either side. An ICO becomes the PNG
 * inside it.
 */
export function inspectIcon(input: Uint8Array<ArrayBuffer>): Icon | null {
  const raster = (
    contentType: "image/png" | "image/jpeg" | "image/webp",
    bytes: Uint8Array<ArrayBuffer>,
    dimensions: [number, number] | null,
  ): Icon | null => {
    if (!dimensions) return null;
    const side = Math.min(...dimensions);
    if (side < MIN_ICON_SIDE || Math.max(...dimensions) > MAX_ICON_SIDE)
      return null;
    return { bytes, contentType, side };
  };
  if (startsWith(input, PNG)) return raster("image/png", input, pngSize(input));
  if (startsWith(input, [255, 216, 255]))
    return raster("image/jpeg", input, jpegSize(input));
  if (ascii(input, 0, "RIFF") && ascii(input, 8, "WEBP"))
    return raster("image/webp", input, webpSize(input));
  if (startsWith(input, [0, 0, 1, 0])) {
    const png = icoPng(input);
    return png ? raster("image/png", png, pngSize(png)) : null;
  }
  const head = new TextDecoder().decode(input.subarray(0, 2048));
  if (/<svg[\s>]/.test(head)) {
    const cleaned = cleanSvg(new TextDecoder().decode(input));
    if (!cleaned) return null;
    return {
      bytes: new TextEncoder().encode(cleaned) as Uint8Array<ArrayBuffer>,
      contentType: "image/svg+xml",
    };
  }
  return null;
}

/** Larger is better. */
export const iconRank = (icon: Icon) => icon.side ?? SVG_RANK;
