import { APP_HOME_ENV } from "@t3tools/shared/appIdentity";

import { SERVICE_LAUNCHER_CONTEXT_ENV } from "../cloud/serviceProtocol.ts";

// Agents inside a managed Chapter service inherit its home and launcher context; CI has neither.
for (const name of [
  APP_HOME_ENV,
  "T3CODE_HOME",
  "T3_BOOT_SERVICE_UNIT",
  SERVICE_LAUNCHER_CONTEXT_ENV,
]) {
  delete process.env[name];
}
