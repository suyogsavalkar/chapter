// Runs `vp check` with the Effect build of Oxlint. Whole-workspace passes take turns on a machine:
// each peaks near 5 GB, and on a 16 GB laptop two at once took twice as long as one after the other.
// A pass over named paths is small enough to overlap, so it never waits.
import * as NodeOS from "node:os";
import * as NodeSqlite from "node:sqlite";

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Config from "effect/Config";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

class CheckLockError extends Schema.TaggedError<CheckLockError>()("CheckLockError", {
  busy: Schema.Boolean,
  cause: Schema.Defect(),
}) {}

const SQLITE_BUSY = 5;
const MAX_WAIT_SECONDS = 600;
const lockError = (cause: unknown) =>
  new CheckLockError({
    busy: cause instanceof Error && "errcode" in cause && cause.errcode === SQLITE_BUSY,
    cause,
  });

// The OS drops SQLite's lock when its process dies, so a killed check never leaves a stale one.
const takeTurn = Effect.fn("check.takeTurn")(function* (directory: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* fs.makeDirectory(directory, { recursive: true });
  const lock = yield* Effect.acquireRelease(
    Effect.try({
      try: () => new NodeSqlite.DatabaseSync(path.join(directory, "check-lock.sqlite")),
      catch: lockError,
    }),
    (database) => Effect.sync(() => database.close()),
  );
  const take = Effect.try({ try: () => lock.exec("BEGIN EXCLUSIVE"), catch: lockError });
  yield* take.pipe(
    Effect.tapError((error) =>
      error.busy ? Console.error("check: waiting for another check on this machine") : Effect.void,
    ),
    Effect.catchIf(
      (error) => error.busy,
      () =>
        take.pipe(
          Effect.retry({
            while: (error) => error.busy,
            schedule: Schedule.spaced("500 millis"),
            times: MAX_WAIT_SECONDS * 2,
          }),
        ),
    ),
  );
});

const WHOLE_WORKSPACE = /^(\.\/)?(\.|apps|packages)?\/?$/;

const check = Effect.gen(function* () {
  const args = process.argv.slice(2);
  const paths = args.filter((arg) => !arg.startsWith("-"));
  const isWholeWorkspace = paths.length === 0 || paths.some((path) => WHOLE_WORKSPACE.test(path));
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const root = yield* path.fromFileUrl(new URL("..", import.meta.url));
  // A CI job has its machine to itself.
  if (isWholeWorkspace && Option.isNone(yield* Config.option(Config.String("CI")))) {
    // The lock only saves memory, so a check without it beats no check.
    yield* takeTurn(path.join(NodeOS.homedir(), ".cache", "chapter")).pipe(
      Effect.catch((error) => Console.error(`check: running without the lock: ${error}`)),
    );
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
