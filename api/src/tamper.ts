// Demo of tamper detection: edits an event directly in SQLite, bypassing the API and the append-only trigger.
// The passport then reports a broken hash chain. Restore with `npm run reset` and restart the API.
import { DatabaseSync } from "node:sqlite";

const db = new DatabaseSync(new URL("../passport.db", import.meta.url).pathname);
const eventId = Number(process.argv[2] ?? 4);

db.exec("DROP TRIGGER events_no_update");
db.prepare("UPDATE events SET occurred_at = '2025-10-30T10:00:00Z' WHERE id = ?").run(eventId);
db.exec(`
	CREATE TRIGGER events_no_update BEFORE UPDATE ON events
	BEGIN
		SELECT RAISE(ABORT, 'events are append-only');
	END
`);
console.log(`Event ${eventId} date changed directly in the database`);