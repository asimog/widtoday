/** Brings the database's tables up to date. Run before a new version starts: npm run migrate */
import { env } from "@/config/env";
import { connect } from "@/server/platform/database";
import { canEncrypt } from "@/server/platform/secrets";
import { convertEarlierPlans } from "@/server/records/planning";

const connection = await connect(env().databaseUrl);
try {
  await connection.migrate();
  // What was decided before planning changed is put in its new shape. Without the key it can't be read, and stays as it is.
  if (canEncrypt()) await convertEarlierPlans(connection.db);
  console.log("The tables are up to date.");
} finally {
  await connection.close();
}
