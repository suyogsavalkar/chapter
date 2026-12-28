import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import * as Stream from "effect/Stream";
import * as HostProcess from "@t3tools/shared/HostProcess";

import * as WatchWorker from "./WatchWorker.ts";

const layer = WatchWorker.layer.pipe(
  Layer.provideMerge(NodeServices.layer),
  Layer.provide(Layer.succeed(HostProcess.Platform, "win32")),
);

it.live("reports a file's creation, update and removal in a folder that can then be deleted", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "t3-watch-worker-" });
    const folder = path.join(root, "folder");
    const moved = path.join(root, "moved");
    const other = path.join(root, "other");
    yield* fs.makeDirectory(folder);
    yield* fs.makeDirectory(other);
    const next = (
      tag: string,
      folder: string,
      change: Effect.Effect<void, PlatformError.PlatformError>,
    ) =>
      Effect.gen(function* () {
        const ready = yield* Deferred.make<void>();
        const seen = yield* fs
          .watch(folder, { onReady: () => Deferred.doneUnsafe(ready, Exit.void) })
          .pipe(
            Stream.filter((event) => event._tag === tag && event.path === "settings.json"),
            Stream.runHead,
            Effect.forkChild,
          );
        yield* Deferred.await(ready);
        // On macOS `ready` can come before the native watch listens. libuv finishes closing another
        // watch only once the ones left are listening.
        const otherReady = yield* Deferred.make<void>();
        const otherWatch = yield* fs
          .watch(other, { onReady: () => Deferred.doneUnsafe(otherReady, Exit.void) })
          .pipe(Stream.runDrain, Effect.forkChild);
        yield* Deferred.await(otherReady);
        yield* Fiber.interrupt(otherWatch);
        yield* change;
        return yield* Fiber.join(seen);
      });

    const created = path.join(folder, "settings.json");
    expect((yield* next("Create", folder, fs.writeFileString(created, "{}")))._tag).toBe("Some");
    // macOS reports every later change to a path created moments ago as another creation. Moving
    // the folder gives the file a path without that history.
    yield* fs.rename(folder, moved);
    const file = path.join(moved, "settings.json");
    expect((yield* next("Update", moved, fs.writeFileString(file, '{"a":1}')))._tag).toBe("Some");
    expect((yield* next("Remove", moved, fs.remove(file)))._tag).toBe("Some");
    yield* fs.remove(moved);
    expect(yield* fs.exists(moved)).toBe(false);
  }).pipe(Effect.provide(layer)),
);
