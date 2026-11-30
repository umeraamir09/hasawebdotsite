const png = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAB4AAAAKCAIAAAAsFXl4AAAAIklEQVR4nGN4baSGB8lt9caDVDxe4EEMo0aPGj1qNClGAwAvoHLExPS+kAAAAABJRU5ErkJggg==",
  ),
  (char) => char.charCodeAt(0),
);
// A 64 px square: the smallest icon the favicon lookup accepts.
const siteIcon = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAT0lEQVR42u3PQQkAAAgEsGtiRXOY2gi+hcEKLDX9WgQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQELgv0y5EA1mKGjQAAAABJRU5ErkJggg==",
  ),
  (char) => char.charCodeAt(0),
);
// Fixture sites for the favicon lookup. Their names resolve to public
// addresses, except the one that resolves to a private address.
const SITE_ADDRESSES: Record<string, string> = {
  "icons-fixture.example": "203.0.114.10",
  "plain-fixture.example": "203.0.114.11",
  "private-fixture.example": "10.0.0.5",
};
export let providerRequests = 0;
export let releaseProviderPhoto = () => {};

// Replace external image HTTP only. Authentication, crop, D1 and R2 stay real.
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.hostname === "cloudflare-dns.com") {
    const name = url.searchParams.get("name") ?? "";
    const address = SITE_ADDRESSES[name];
    const answer =
      address && url.searchParams.get("type") === "A"
        ? [{ name, type: 1, data: address }]
        : [];
    return Response.json({ Status: 0, Answer: answer });
  }
  if (url.hostname in SITE_ADDRESSES) {
    if (request.redirect !== "manual")
      throw new Error("Favicon lookup allowed redirects");
    if (url.hostname !== "icons-fixture.example")
      return new Response(null, { status: 404 });
    if (url.pathname === "/")
      return new Response(
        '<!doctype html><link rel="icon" sizes="64x64" href="/icon.png">',
        { headers: { "Content-Type": "text/html" } },
      );
    if (url.pathname === "/icon.png")
      return new Response(siteIcon, {
        headers: { "Content-Type": "image/png" },
      });
    return new Response(null, { status: 404 });
  }
  if (
    !["avatars.githubusercontent.com", "lh3.googleusercontent.com"].includes(
      url.hostname,
    ) ||
    !url.pathname.startsWith("/fixture/")
  )
    throw new Error("Unexpected provider fixture egress");
  if (
    request.headers.has("cookie") ||
    request.headers.has("authorization") ||
    request.redirect !== "manual"
  )
    throw new Error(
      "Provider import forwarded credentials or allowed redirects",
    );
  const mode = url.pathname.split("/").at(-1);
  providerRequests++;
  if (mode === "timeout")
    await new Promise<never>((_resolve, reject) => {
      request.signal.addEventListener(
        "abort",
        () => reject(request.signal.reason),
        { once: true },
      );
    });
  if (mode === "revoke")
    await new Promise<void>((resolve, reject) => {
      releaseProviderPhoto = resolve;
      request.signal.addEventListener(
        "abort",
        () => reject(request.signal.reason),
        { once: true },
      );
    });
  if (mode === "slow")
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 2000);
      request.signal.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          reject(request.signal.reason);
        },
        { once: true },
      );
    });
  if (mode === "redirect")
    return new Response(null, {
      status: 302,
      headers: { Location: "http://127.0.0.1/private" },
    });
  if (mode === "missing") return new Response(null, { status: 404 });
  const body =
    mode === "magic"
      ? new Uint8Array([1, 2, 3, 4])
      : mode === "decode"
        ? png.slice(0, 16)
        : png;
  return new Response(body, {
    headers: {
      "Content-Type": mode === "mime" ? "image/svg+xml" : "image/png",
      "Content-Length":
        mode === "oversize" ? String(5_242_881) : String(body.length),
    },
  });
};
