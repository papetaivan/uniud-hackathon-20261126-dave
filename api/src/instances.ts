import type { DatabaseSync } from "node:sqlite";
import type { NewInstanceDto } from "../../shared/admin.ts";

export const SERIAL_PATTERN = "^[A-Za-z0-9-]{3,40}$";

export type InstanceOutcome = { result: "created" | "unchanged" } | { result: "rejected"; reason: string };

function rejected(reason: string): InstanceOutcome
{
	return { result: "rejected", reason };
}

/**
 * Creates an instance of an existing PMS revision. A record the same source already delivered changes nothing, so imports
 * can be repeated; an inconsistent record is rejected with its cause before anything is written.
 */
export function createInstance(db: DatabaseSync, input: NewInstanceDto, createdAt: string): InstanceOutcome
{
	if (!new RegExp(SERIAL_PATTERN).test(input.serial))
		return rejected(`Serial ${input.serial} must be 3 to 40 letters, digits or dashes`);

	if (!/^\d{4}-\d{2}-\d{2}$/.test(input.producedAt) || Number.isNaN(Date.parse(input.producedAt)))
		return rejected(`Serial ${input.serial} has production date ${input.producedAt}, expected YYYY-MM-DD`);

	const existing = db.prepare("SELECT source_system, source_ref FROM instances WHERE serial = ?").get(input.serial) as
		| { source_system: string; source_ref: string }
		| undefined;
	if (existing)
	{
		const isSameRecord = existing.source_system === input.sourceSystem && existing.source_ref === input.sourceRef;
		return isSameRecord
			? { result: "unchanged" }
			: rejected(`Serial ${input.serial} already exists from ${existing.source_system} record ${existing.source_ref}`);
	}

	const revision = db.prepare(`
		SELECT r.id FROM revisions r
		JOIN variants v ON v.id = r.variant_id
		JOIN models m ON m.id = v.model_id
		WHERE m.pms_id = ? AND v.code = ? AND r.code = ?
	`).get(input.modelPmsId, input.variant, input.revision) as { id: number } | undefined;
	if (!revision)
		return rejected(`Serial ${input.serial} refers to unknown PMS revision ${input.modelPmsId} ${input.variant}/${input.revision}`);

	const lot = input.lot === undefined
		? undefined
		: db.prepare("SELECT id, revision_id FROM lots WHERE code = ?").get(input.lot) as { id: number; revision_id: number } | undefined;
	if (lot && lot.revision_id !== revision.id)
		return rejected(`Serial ${input.serial} is revision ${input.revision}, but lot ${input.lot} holds another revision`);

	if (input.lot !== undefined && !lot && !input.plant)
		return rejected(`Serial ${input.serial} opens new lot ${input.lot} without a production plant`);

	const lotId = input.lot === undefined
		? null
		: lot?.id ?? db.prepare("INSERT INTO lots (revision_id, code, produced_at, plant) VALUES (?, ?, ?, ?)")
			.run(revision.id, input.lot, input.producedAt, input.plant!).lastInsertRowid;
	db.prepare(`
		INSERT INTO instances (serial, revision_id, lot_id, produced_at, source_system, source_ref, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`).run(input.serial, revision.id, lotId, input.producedAt, input.sourceSystem, input.sourceRef, createdAt);
	return { result: "created" };
}