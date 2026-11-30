import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
// Next.js starts the route with the application root as its working directory.
const ROOT = process.cwd();

export async function runHermesModule(module: string, values: string[], signal?: AbortSignal): Promise<unknown> {
  const hermes = process.env.AIDE_OS_HERMES_BIN || "hermes";
  const resolved = await run(hermes, ["--print-runtime-command", "--module", module, ...values], {
    cwd: ROOT, timeout: 10000, maxBuffer: 65536, signal,
  });
  const [command, ...args] = JSON.parse(resolved.stdout) as string[];
  const bootstrap = args.indexOf("-c");
  if (!command || bootstrap < 0 || typeof args[bootstrap + 1] !== "string") throw new Error("Unexpected Hermes runtime command");
  args[bootstrap + 1] = `import sys; sys.path.insert(0, ${JSON.stringify(ROOT)}); ${args[bootstrap + 1]}`;
  const { stdout } = await run(command, args, { cwd: ROOT, timeout: 25000, maxBuffer: 262144, signal });
  return JSON.parse(stdout);
}
