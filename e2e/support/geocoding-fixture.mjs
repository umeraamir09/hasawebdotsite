import { createServer } from "node:http";

// A local stand-in for Open-Meteo's geocoding search. The jobs Worker's time
// zone lookup calls it in tests (`GEOCODING_ORIGIN`), so no test reaches the
// real service. Known place names answer with a zone; others find nothing.
// `failure` set to a status answers every search with it until cleared.
const PLACES = {
  lahore: "Asia/Karachi",
  berlin: "Europe/Berlin",
  tokyo: "Asia/Tokyo",
};

export async function startGeocodingFixture(port) {
  const state = { failure: null, searched: [] };
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const send = (status, value) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(value));
    };
    if (request.method !== "GET" || url.pathname !== "/v1/search")
      return send(404, {});
    const name = url.searchParams.get("name") ?? "";
    state.searched.push(name);
    if (state.failure) return send(state.failure, { error: true });
    const timezone = PLACES[name.toLowerCase()];
    send(200, timezone ? { results: [{ name, timezone }] } : {});
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${port}`,
    state,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
