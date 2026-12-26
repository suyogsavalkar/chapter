import * as NodeOS from "node:os";

import { testWorkerLimit } from "../../packages/shared/src/testing/workerLimit.ts";

const GiB = 1024 ** 3;

/**
 * Vitest's own default is one worker per core, so two agents testing at once on a 16 GB laptop
 * swap and fail tests on timeouts. A CI job has its machine to itself and keeps that default.
 * `--maxWorkers` and VITEST_MAX_WORKERS still win.
 */
export const localTestWorkers = () => {
  if (process.env.CI) return testWorkerLimit();
  const byCores = Math.max(1, NodeOS.availableParallelism() - 1);
  const byMemory = Math.max(1, Math.floor(NodeOS.totalmem() / (4 * GiB)));
  // Any explicit value turns off Vitest's own watch-mode and browser limits.
  const cap = testWorkerLimit().maxWorkers ?? byCores;
  return byMemory < Math.min(byCores, cap) ? { maxWorkers: byMemory } : testWorkerLimit();
};
