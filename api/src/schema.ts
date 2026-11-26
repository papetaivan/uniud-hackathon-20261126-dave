import { writeFileSync } from "node:fs";
import { SCHEMA_SQL } from "./db.ts";

writeFileSync(new URL("../schema.sql", import.meta.url), SCHEMA_SQL);