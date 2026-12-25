import * as NodeOS from "node:os";
import * as NodeSqlite from "node:sqlite";

import * as Config from "effect/Config";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";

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
const lockUntilScopeCloses = Effect.fn("checkLock.lockUntilScopeCloses")(function* (
  directory: string,
) {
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

/**
 * Whole-workspace checks take turns on a machine. Each peaks near 5 GB, and on a 16 GB laptop two
 * at once took twice as long as one after the other.
 */
export const takeCheckTurn = Effect.gen(function* () {
  // A CI job has its machine to itself.
  if (Option.isSome(yield* Config.option(Config.String("CI")))) return;
  const path = yield* Path.Path;
  yield* lockUntilScopeCloses(path.join(NodeOS.homedir(), ".cache", "chapter"));
}).pipe(
  // The lock only saves memory, so a check without it beats no check.
  Effect.catch((error) => Console.error(`check: running without the lock: ${error}`)),
);
