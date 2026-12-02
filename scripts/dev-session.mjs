// `pnpm dev:session` signs the browser in as the seeded local owner for
// `pnpm dev:web`, without OAuth. It replaces earlier dev sessions with one
// that lasts 12 hours, then serves a one-shot page on a spare loopback port
// that sets the session cookie and redirects to the editor. Cookies are
// scoped by host, not port, so the cookie also reaches port 3000. Local only:
// it refuses any origin that is not loopback http.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { sessionCookie } from "./operator/owner-session.mjs";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const flags = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [name, value = "true"] = arg.replace(/^--/, "").split("=");
    return [name, value];
  }),
);
const vars = Object.fromEntries(
  (await readFile("apps/web/.dev.vars", "utf8").catch(() => ""))
    .split("\n")
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => [
      line.slice(0, line.indexOf("=")),
      line.slice(line.indexOf("=") + 1),
    ]),
);
const origin = process.env.APP_ORIGIN ?? vars.APP_ORIGIN;
const secret = process.env.BETTER_AUTH_SECRET ?? vars.BETTER_AUTH_SECRET;
const owner = flags.account ?? "local-owner";
if (!origin || !secret || secret.length < 32) {
  console.error("Set APP_ORIGIN and BETTER_AUTH_SECRET in apps/web/.dev.vars.");
  process.exit(1);
}
const { protocol, hostname } = new URL(origin);
if (protocol !== "http:" || !["127.0.0.1", "localhost"].includes(hostname)) {
  console.error(`Refusing ${origin}: dev sessions are for loopback http only.`);
  process.exit(1);
}
if (!/^[A-Za-z0-9_-]+$/.test(owner)) {
  console.error("--account must be a user ID.");
  process.exit(1);
}

function sql(query) {
  const result = spawnSync(
    "pnpm",
    [
      "exec",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--persist-to",
      ".wrangler/state",
      "--config",
      "apps/web/wrangler.jsonc",
      "--command",
      query,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
}

const token = randomBytes(24).toString("hex");
const now = Date.now();
sql(`DELETE FROM session WHERE id LIKE 'dev-session-%'`);
sql(
  `INSERT INTO session(id,token,user_id,expires_at,created_at,updated_at) VALUES('dev-session-${randomBytes(8).toString("hex")}','${token}','${owner}',${now + 12 * 60 * 60 * 1000},${now},${now})`,
);
const cookie = sessionCookie(token, secret, "hasaweb-local.session_token");
const target = new URL(flags.to ?? "/editor", origin).href;
const server = createServer((_request, response) => {
  response.writeHead(302, {
    "Set-Cookie": `${cookie}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200`,
    Location: target,
  });
  response.end();
  server.close();
});
server.listen(0, hostname, () => {
  const { port } = server.address();
  console.log(`Signed in as ${owner} for 12 hours. Open once:`);
  console.log(`http://${hostname}:${port}/ (redirects to ${target})`);
});
setTimeout(() => process.exit(0), 5 * 60 * 1000).unref();
