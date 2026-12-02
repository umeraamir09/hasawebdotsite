// Copies apps/web/.dev.vars and apps/jobs/.dev.vars from the main checkout
// into this worktree. Set HASAWEB_MAIN_CHECKOUT to use another source.
import { copyFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const target = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(
  process.env.HASAWEB_MAIN_CHECKOUT ?? join(homedir(), "hasawebdotsite"),
);

if (source === target) {
  console.error("This is the main checkout; there is nothing to copy.");
  process.exit(1);
}

let missing = false;
for (const app of ["web", "jobs"]) {
  const from = join(source, "apps", app, ".dev.vars");
  if (!existsSync(from)) {
    console.error(`Missing ${from}`);
    missing = true;
    continue;
  }
  copyFileSync(from, join(target, "apps", app, ".dev.vars"));
  console.log(`Copied apps/${app}/.dev.vars`);
}
process.exit(missing ? 1 : 0);
