import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

// The slot a clock correction replaced, so it can come back after a restart (Schedule.ts).
export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`ALTER TABLE scheduled_tasks ADD COLUMN slot_correction_json TEXT`;
});
