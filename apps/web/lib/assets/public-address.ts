// Which addresses a server-side fetch may reach. Only globally routable unicast
// addresses pass. Everything reserved for private networks, loopback,
// link-local, documentation, translation or multicast use is refused.

function ipv4Octets(value: string): number[] | null {
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    octets.push(octet);
  }
  return octets;
}

function publicIpv4(octets: readonly number[]): boolean {
  const [a = 0, b = 0, c = 0] = octets;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a >= 224) return false; // multicast, reserved and broadcast
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
  if (a === 169 && b === 254) return false; // link-local and cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 192 && b === 88 && c === 99) return false; // 6to4 relay
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

// Eight 16-bit groups, or null when the text is not an IPv6 address.
function ipv6Groups(value: string): number[] | null {
  let text = value;
  const tail = text.lastIndexOf(":");
  if (text.includes(".")) {
    const octets = ipv4Octets(text.slice(tail + 1));
    if (!octets) return null;
    const [a = 0, b = 0, c = 0, d = 0] = octets;
    text = `${text.slice(0, tail + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const read = (half: string) =>
    half === "" ? [] : half.split(":").map((group) => group);
  const head = read(halves[0] ?? "");
  const rest = halves.length === 2 ? read(halves[1] ?? "") : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const groups = [
    ...head,
    ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => "0"),
    ...rest,
  ];
  if (groups.length !== 8) return null;
  const numbers: number[] = [];
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
    numbers.push(Number.parseInt(group, 16));
  }
  return numbers;
}

function publicIpv6(groups: readonly number[]): boolean {
  const [first = 0, second = 0] = groups;
  // Only global unicast, 2000::/3, can be public.
  if (first < 0x2000 || first > 0x3fff) return false;
  if (first === 0x2001 && second < 0x200) return false; // 2001::/23 protocol use, Teredo
  if (first === 0x2001 && second === 0xdb8) return false; // documentation
  if (first === 0x2002) return false; // 6to4 embeds an IPv4 address
  if (first === 0x3fff && second < 0x1000) return false; // documentation
  return true;
}

/** True when `address` is a globally routable IPv4 or IPv6 address. */
export function isPublicAddress(address: string): boolean {
  const text = address.trim().replace(/^\[|\]$/g, "");
  const octets = ipv4Octets(text);
  if (octets) return publicIpv4(octets);
  // An IPv4-mapped IPv6 address is as public as the IPv4 address inside it.
  const groups = ipv6Groups(text.split("%")[0] ?? "");
  if (!groups) return false;
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff)
    return publicIpv4([
      (groups[6] ?? 0) >> 8,
      (groups[6] ?? 0) & 255,
      (groups[7] ?? 0) >> 8,
      (groups[7] ?? 0) & 255,
    ]);
  return publicIpv6(groups);
}

const PRIVATE_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".localdomain",
  ".lan",
  ".home.arpa",
];

/**
 * The https URL a favicon lookup may request, or null. It must have no
 * credentials, no explicit port, and a registered-looking DNS name rather than
 * an IP literal, a single label or a private-use suffix.
 */
export function publicHttpsUrl(value: string, base?: string): URL | null {
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (url.port !== "") return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".") || host.length > 253) return null;
  if (host.includes(":") || ipv4Octets(host) || /^[\d.]+$/.test(host))
    return null;
  if (host === "localhost" || PRIVATE_SUFFIXES.some((s) => host.endsWith(s)))
    return null;
  return url;
}
