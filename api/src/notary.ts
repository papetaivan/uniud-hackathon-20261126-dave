import type { DatabaseSync } from "node:sqlite";

/** Notarization record from the challenge spec (FR-VER-006) */
export type NotaryRecord = {
	resourceType: string;
	resourceId: string;
	hashAlgorithm: "sha256";
	hashValue: string;
	rights: number;
	publisherId: string;
	timestamp: string;
};

/**
 * MVP notarization: an internal append-only registry, the first publication of each hash is kept.
 * A timestamp authority, transparency log or ledger replaces only this function.
 */
export function notarize(db: DatabaseSync, record: NotaryRecord): void
{
	db.prepare(`
		INSERT OR IGNORE INTO notary_records (hash_value, resource_type, resource_id, hash_algorithm, rights, publisher_id, timestamp)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`).run(
		record.hashValue,
		record.resourceType,
		record.resourceId,
		record.hashAlgorithm,
		record.rights,
		record.publisherId,
		record.timestamp,
	);
}