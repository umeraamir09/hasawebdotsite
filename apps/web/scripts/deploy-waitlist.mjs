// Builds the entry page in waitlist mode and deploys it to the
// hasaweb-waitlist Worker. The page flag is read at build time and the
// Worker flag lives in wrangler.waitlist.jsonc, so one script sets both.
// Pass --local to apply migrations and build without deploying.
import { spawnSync } from "node:child_process";

const config = "wrangler.waitlist.jsonc";
const local = process.argv.includes("--local");
const run = (command, args, env = {}) => {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run("pnpm", ["build"], { NEXT_PUBLIC_LANDING_MODE: "waitlist" });
if (local) process.exit(0);
run("pnpm", [
  "exec",
  "wrangler",
  "d1",
  "migrations",
  "apply",
  "WAITLIST_DB",
  "--remote",
  "-c",
  config,
]);
run("pnpm", ["exec", "opennextjs-cloudflare", "deploy", "-c", config]);
