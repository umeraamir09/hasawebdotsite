// Runtimes start `wrangler dev` in its own process group (`detached: true`)
// so a stop can kill wrangler and workerd together. Such a group outlives
// this process unless something kills it, and a leaked group keeps its
// ports, so later runs on the checkout fail to start. Each registered group
// is killed when this process exits, and on SIGTERM or SIGHUP before the
// signal takes effect, which covers a standalone suite that nodeSuite stops.
const groups = new Set();

function killAll() {
  for (const pid of groups)
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      // The group already exited.
    }
  groups.clear();
}

process.on("exit", killAll);
for (const signal of ["SIGTERM", "SIGHUP"])
  process.on(signal, function onSignal() {
    killAll();
    // Keep the signal's default effect unless another handler owns it.
    if (process.listenerCount(signal) === 1) {
      process.off(signal, onSignal);
      process.kill(process.pid, signal);
    }
  });

// Registers a detached child's process group; returns the child.
export function killOnExit(child) {
  groups.add(child.pid);
  child.once("exit", () => groups.delete(child.pid));
  return child;
}
