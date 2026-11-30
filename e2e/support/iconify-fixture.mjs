import { createServer } from "node:http";

// A local stand-in for the Iconify API. The jobs Worker's skill logo cache
// calls it in tests (`ICONIFY_ORIGIN`), so no test reaches the real service.
// It answers the two requests the Worker makes: a set's index with its license
// (`/collection?prefix=…&info=true`) and a batch of icons (`/<set>.json?icons=…`).
// `failure` set to a status answers every request with it until cleared.
const shape = (fill, d = "M2 2h20v20H2z") => `<path fill="${fill}" d="${d}"/>`;
const SETS = {
  logos: {
    license: "MIT",
    icons: {
      "typescript-icon": shape("#3178c6"),
      "docker-icon": shape("#2496ed"),
      docker: shape("#2496ed", "M1 1h22v22H1z"),
      react: shape("#00d8ff"),
      vue: shape("#42b883"),
      // A black logo: the page recolors it so it stays visible in dark mode.
      rust: shape("#000"),
    },
  },
  devicon: {
    license: "MIT",
    icons: { docker: shape("#1d63ed"), react: shape("#61dafb") },
  },
  "skill-icons": {
    license: "MIT",
    icons: { docker: shape("#0db7ed"), react: shape("#149eca") },
  },
  "simple-icons": {
    license: "CC0-1.0",
    icons: { docker: shape("#2496ed"), rust: shape("#000") },
  },
};

export async function startIconifyFixture(port) {
  const state = { failure: null, requests: [] };
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const send = (status, value) => {
      response.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      response.end(JSON.stringify(value));
    };
    state.requests.push(`${url.pathname}${url.search}`);
    if (request.method !== "GET") return send(405, {});
    if (state.failure) return send(state.failure, { error: true });
    if (url.pathname === "/collection") {
      const prefix = url.searchParams.get("prefix") ?? "";
      const set = Object.hasOwn(SETS, prefix) ? SETS[prefix] : undefined;
      if (!set) return send(404, {});
      return send(200, {
        prefix,
        info: {
          name: prefix,
          author: {
            name: "Fixture author",
            url: "https://example.test/author",
          },
          license: {
            title: set.license,
            spdx: set.license,
            url: "https://example.test/license",
          },
        },
        uncategorized: Object.keys(set.icons),
        hidden: [],
      });
    }
    const prefix = url.pathname.replace(/^\/|\.json$/g, "");
    const set = Object.hasOwn(SETS, prefix) ? SETS[prefix] : undefined;
    if (!set) return send(404, {});
    const icons = {};
    const notFound = [];
    for (const name of (url.searchParams.get("icons") ?? "").split(",")) {
      if (Object.hasOwn(set.icons, name))
        icons[name] = { body: set.icons[name] };
      else notFound.push(name);
    }
    send(200, { prefix, width: 24, height: 24, icons, not_found: notFound });
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${port}`,
    state,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
