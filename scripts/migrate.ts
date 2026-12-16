/** Brings the database's tables up to date. Run before a new version starts: npm run migrate */
import { env } from "@/config/env";
import { connect } from "@/server/platform/database";

const connection = await connect(env().databaseUrl);
try {
  await connection.migrate();
  console.log("The tables are up to date.");
} finally {
  await connection.close();
}
