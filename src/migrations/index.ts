import * as addSignInCodeEmail from "./20261209_120000_add_sign_in_code_email";
import * as restoreMissingVersions from "./20261210_000000_restore_missing_versions";

// Run once by each store when it starts after an update (Payload records each one in payload-migrations)
export const migrations = [
  { up: addSignInCodeEmail.up, down: addSignInCodeEmail.down, name: "20261209_120000_add_sign_in_code_email" },
  { up: restoreMissingVersions.up, down: restoreMissingVersions.down, name: "20261210_000000_restore_missing_versions" },
];
