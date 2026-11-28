import { spawn } from "node:child_process";
import { once } from "node:events";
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

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

describe("killOnExit", () => {
  it("kills the group when the parent exits", async () => {
    const running = parent("setTimeout(() => process.exit(0), 100);");
    const pid = await childPid(running);
    await once(running, "exit");
    expect(alive(pid)).toBe(false);
  });

  it("kills the group and still ends the parent on SIGTERM", async () => {
    const running = parent("setInterval(() => {}, 1000);");
    const pid = await childPid(running);
    running.kill("SIGTERM");
    const [, signal] = await once(running, "exit");
    expect(signal).toBe("SIGTERM");
    expect(alive(pid)).toBe(false);
  });
});
