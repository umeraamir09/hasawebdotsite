import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const helper = fileURLToPath(new URL("./process-groups.mjs", import.meta.url));

// A parent that starts a detached, long-running child the way the runtimes
// start wrangler, registers it, prints its pid and then does `ending`.
function parent(ending) {
  const script = `
    import { spawn } from "node:child_process";
    import { killOnExit } from ${JSON.stringify(helper)};
    const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {
      detached: true,
      stdio: "ignore",
    });
    killOnExit(child);
    console.log(child.pid);
    ${ending}
  `;
  return spawn(process.execPath, ["--input-type=module", "-e", script], {
    stdio: ["ignore", "pipe", "inherit"],
  });
}

async function childPid(process) {
  const [chunk] = await once(process.stdout, "data");
  return Number(String(chunk).trim());
}

// A killed process stays a zombie until its new parent reaps it, and
// kill(pid, 0) still succeeds on a zombie, so it counts as stopped.
function running(pid) {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    return readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1][0] !== "Z";
  } catch {
    return false;
  }
}

// SIGKILL is delivered asynchronously; allow it a moment to land.
async function stopped(pid) {
  for (let attempt = 0; attempt < 40; attempt++) {
    if (!running(pid)) return true;
    await setTimeout(50);
  }
  return false;
}

describe("killOnExit", () => {
  it("kills the group when the parent exits", async () => {
    const running = parent("setTimeout(() => process.exit(0), 100);");
    const pid = await childPid(running);
    await once(running, "exit");
    expect(await stopped(pid)).toBe(true);
  });

  it("kills the group and still ends the parent on SIGTERM", async () => {
    const running = parent("setInterval(() => {}, 1000);");
    const pid = await childPid(running);
    running.kill("SIGTERM");
    const [, signal] = await once(running, "exit");
    expect(signal).toBe("SIGTERM");
    expect(await stopped(pid)).toBe(true);
  });
});
