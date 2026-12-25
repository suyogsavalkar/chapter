import * as NodeOS from "node:os";

const GiB = 1024 ** 3;

/**
 * Vitest's own default is one worker per core, so two agents testing at once on a 16 GB laptop
 * swap and fail tests on timeouts. A CI job has its machine to itself and keeps that default.
 * `--maxWorkers` and VITEST_MAX_WORKERS still win.
 */
export const localTestWorkers = () => {
  if (process.env.CI) return {};
  const perMemory = Math.floor(NodeOS.totalmem() / (4 * GiB));
  return { maxWorkers: Math.max(1, Math.min(NodeOS.availableParallelism() - 1, perMemory)) };
};
