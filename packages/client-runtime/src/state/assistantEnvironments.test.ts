import { expect, it } from "vite-plus/test";

import { listAssistantEnvironments } from "./assistantEnvironments.ts";

const list = (current: string | null, ids: ReadonlyArray<string>, eligible = ids) =>
  listAssistantEnvironments({
    current,
    environments: ids.map((environmentId) => ({ environmentId })),
    canCreate: ({ environmentId }) => eligible.includes(environmentId),
  }).map(({ environment, named }) => [environment.environmentId, named]);

it("names every machine an assistant could land on unless it is the only one or the current one", () => {
  expect(list(null, ["laptop"])).toEqual([["laptop", false]]);
  expect(list("laptop", ["laptop", "server"], ["laptop"])).toEqual([["laptop", false]]);
  expect(list("laptop", ["laptop", "server"], ["server"])).toEqual([["server", true]]);
  expect(list(null, ["laptop", "server"], ["server"])).toEqual([["server", true]]);
  expect(list("server", ["laptop", "server"])).toEqual([
    ["server", true],
    ["laptop", true],
  ]);
  expect(list("laptop", ["laptop"], [])).toEqual([]);
});
