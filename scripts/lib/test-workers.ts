import * as NodeOS from "node:os";

const GiB = 1024 ** 3;

/**
 * Vitest's own default is one worker per core, so two agents testing at once on a 16 GB laptop
 * swap and fail tests on timeouts. A CI job has its machine to itself and keeps that default.
 * `--maxWorkers` and VITEST_MAX_WORKERS still win.
 */
export const localTestWorkers = () => {
  if (process.env.CI) return {};
  const byCores = Math.max(1, NodeOS.availableParallelism() - 1);
  const byMemory = Math.max(1, Math.floor(NodeOS.totalmem() / (4 * GiB)));
  // Any explicit value turns off Vitest's own watch-mode and browser limits.
  return byMemory < byCores ? { maxWorkers: byMemory } : {};
};
