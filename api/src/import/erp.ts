import type { DatabaseSync } from "node:sqlite";

/** SAP-style CSV export: SERNR;MATNR_UUID;VARIANT;REVISION;CHARG;PROD_DATE;WERKS;AUFNR, dates as DD.MM.YYYY */
type ErpRow = {
	serial: string;
	modelPmsId: string;
	variant: string;
	revision: string;
	lot: string;
	producedAt: string;
	plant: string;
	order: string;
};

function toIsoDate(sapDate: string): string
{
	const [day, month, year] = sapDate.split(".");
	return `${year}-${month}-${day}`;
}

function parseCsv(csv: string): ErpRow[]
{
	const [, ...lines] = csv.trim().split(/\r?\n/);
	return lines.map((line) =>
	{
		const [serial, modelPmsId, variant, revision, lot, producedAt, plant, order] = line.split(";");
		return { serial, modelPmsId, variant, revision, lot, producedAt: toIsoDate(producedAt), plant, order };
	});
}

/** ERP is authoritative for serial numbers, lots and production dates; instances must point to a PMS revision */
export function importErpSerials(db: DatabaseSync, csv: string, importedAt: string): void
{
	const findRevision = db.prepare(`
		SELECT r.id FROM revisions r
		JOIN variants v ON v.id = r.variant_id
		JOIN models m ON m.id = v.model_id
		WHERE m.pms_id = ? AND v.code = ? AND r.code = ?
	`);
	const findLot = db.prepare("SELECT id, revision_id FROM lots WHERE code = ?");
	const insertLot = db.prepare("INSERT INTO lots (revision_id, code, produced_at, plant) VALUES (?, ?, ?, ?)");
	const insertInstance = db.prepare(`
		INSERT INTO instances (serial, revision_id, lot_id, produced_at, source_system, source_ref, created_at)
		VALUES (?, ?, ?, ?, 'ERP', ?, ?)
	`);

	for (const row of parseCsv(csv))
	{
		const revision = findRevision.get(row.modelPmsId, row.variant, row.revision) as { id: number } | undefined;
		if (!revision)
		{
			throw new Error(`ERP serial ${row.serial} refers to unknown PMS revision ${row.modelPmsId} ${row.variant}/${row.revision}`);
		}

		const lot = findLot.get(row.lot) as { id: number; revision_id: number } | undefined;
		if (lot && lot.revision_id !== revision.id)
		{
			throw new Error(`ERP serial ${row.serial} is revision ${row.revision}, but lot ${row.lot} holds another revision`);
		}

		const lotId = lot?.id ?? insertLot.run(revision.id, row.lot, row.producedAt, row.plant).lastInsertRowid;
		insertInstance.run(row.serial, revision.id, lotId, row.producedAt, `${row.order}/${row.serial}`, importedAt);
	}
}