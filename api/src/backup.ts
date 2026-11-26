import { backup, DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import type { FastifyBaseLogger } from "fastify";
import { ALL_RIGHTS } from "../../shared/rights.ts";
import { sha256 } from "./hash.ts";
import { notarize } from "./notary.ts";

const KEEP_COPIES = 10;

/** Oldest first: names carry an ISO timestamp */
function backupFiles(dir: string): string[]
{
	return readdirSync(dir).filter((name) => name.endsWith(".db")).sort();
}

/** Copies the live database, checks the copy, records its SHA-256 in the notary registry and keeps the latest copies */
export async function backupDatabase(db: DatabaseSync, dir: string, now: Date): Promise<string>
{
	mkdirSync(dir, { recursive: true });
	const name = `passport-${now.toISOString().replace(/[:.]/g, "-")}.db`;
	const file = join(dir, name);
	await backup(db, file);

	const copy = new DatabaseSync(file, { readOnly: true });
	const { integrity_check: check } = copy.prepare("PRAGMA integrity_check").get() as { integrity_check: string };
	copy.close();
	if (check !== "ok")
		throw new Error(`Backup ${file} failed the integrity check: ${check}`);

	notarize(db, {
		resourceType: "database_backup",
		resourceId: name,
		hashAlgorithm: "sha256",
		hashValue: sha256(readFileSync(file)),
		rights: ALL_RIGHTS,
		publisherId: "ToloMEO Passport",
		timestamp: now.toISOString(),
	});
	for (const old of backupFiles(dir).slice(0, -KEEP_COPIES))
	{
		unlinkSync(join(dir, old));
	}
	return file;
}

/** Backs up every interval; at start only when the newest copy is older than that, so restarts in watch mode do not pile up copies */
export function scheduleBackups(db: DatabaseSync, dir: string, intervalMs: number, log: FastifyBaseLogger): void
{
	const run = () =>
		backupDatabase(db, dir, new Date()).then(
			(file) => log.info(`Database backed up to ${file}`),
			(error: Error) => log.error(error, `Database backup to ${dir} failed`),
		);
	setInterval(run, intervalMs);

	const newest = existsSync(dir) ? backupFiles(dir).at(-1) : undefined;
	const isDue = !newest || Date.now() - statSync(join(dir, newest)).mtimeMs > intervalMs;
	if (isDue)
		run();

}