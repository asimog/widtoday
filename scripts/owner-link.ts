/**
 * Prints a link that signs the Owner in, once. Use it to set up a new install, or if the Owner has
 * lost every device. Only someone with this computer or its settings can run it.
 *
 *   npm run owner-link -- Emma --currency INR [--time-zone Asia/Kolkata]
 */
import { parseArgs } from "node:util";
import { env } from "@/config/env";
import { connect, isPostgresAddress } from "@/server/platform/database";
import { ownerLink } from "@/server/people/join";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { currency: { type: "string" }, "time-zone": { type: "string" } },
});
const name = positionals.join(" ").trim();
const currency = values.currency?.toUpperCase();
const timeZone = values["time-zone"] ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

if (currency && !Intl.supportedValuesOf("currency").includes(currency)) stop(`${currency} isn't a currency. Use a code such as INR.`);
try {
  new Intl.DateTimeFormat("en", { timeZone });
} catch {
  stop(`${timeZone} isn't a time zone. Use a name such as Asia/Kolkata.`);
}

const { databaseUrl, appAddress } = env();
const connection = await connect(databaseUrl).catch((error: Error) => stop(error.message));
try {
  if (!isPostgresAddress(databaseUrl)) await connection.migrate();
  const link = await ownerLink(connection.db, name && currency ? { name, currency, timeZone } : undefined);
  if (!link) {
    console.error("This is a new install. Say who the Owner is, for example: npm run owner-link -- Emma --currency INR");
    process.exitCode = 1;
  } else {
    console.log(`\n${link.name}'s link. It works once, until ${link.expiresAt.toLocaleString()}:\n\n  ${appAddress}/join/${link.code}\n`);
  }
} finally {
  await connection.close();
}
