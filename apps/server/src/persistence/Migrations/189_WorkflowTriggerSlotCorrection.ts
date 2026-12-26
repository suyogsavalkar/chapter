import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

// The slot a clock correction replaced, as for scheduled tasks.
export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`ALTER TABLE workflow_triggers ADD COLUMN slot_correction_json TEXT`;
});
