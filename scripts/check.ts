// Runs `vp check` with the Effect build of Oxlint. A pass over named packages or files is small
// enough to overlap with others, so only a whole-workspace pass waits for its turn.
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import { takeCheckTurn } from "./lib/check-lock.ts";

const check = Effect.gen(function* () {
  const args = process.argv.slice(2);
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const root = path.resolve(yield* path.fromFileUrl(new URL("..", import.meta.url)));
  // `apps` and `packages` each hold enough of the workspace to count as all of it.
  const broad = [root, path.join(root, "apps"), path.join(root, "packages")];
  const paths = args.filter((arg) => !arg.startsWith("-")).map((arg) => path.resolve(arg));
  const isHelp = args.includes("--help") || args.includes("-h");
  if (!isHelp && (paths.length === 0 || paths.some((target) => broad.includes(target)))) {
    const parent = process.ppid;
    yield* takeCheckTurn;
    // `vp run` does not forward SIGTERM, so a check cancelled in the queue would still run here.
    if (process.ppid !== parent) {
      yield* Console.error("check: not started, because the command that queued it has exited");
      process.exitCode = 1;
      return;
    }
  }
  const checker = yield* spawner.spawn(
    ChildProcess.make(
      process.execPath,
      [path.join(root, "node_modules/@effect/tsgo/dist/effect-tsgo.cjs"), "vp", "check", ...args],
      { stdin: "inherit", stdout: "inherit", stderr: "inherit", extendEnv: true },
    ),
  );
  process.exitCode = yield* checker.exitCode;
});

if (import.meta.main) {
  check.pipe(Effect.scoped, Effect.provide(NodeServices.layer), NodeRuntime.runMain);
}
