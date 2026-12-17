import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { restore } from "@/server/backup";
import { database } from "@/server/platform/database";

// Puts a backup into an empty home: npm run restore -- my-home.widtoday
const path = process.argv[2];
if (!path) {
  console.error("Say which backup to restore: npm run restore -- my-home.widtoday");
  process.exit(1);
}
const { records, files } = await restore(await database(), createInterface({ input: createReadStream(path, "utf8"), crlfDelay: Infinity }));
console.log(`Restored ${records} records and ${files} files.`);
process.exit(0);
