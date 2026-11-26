import type { DatabaseSync } from "node:sqlite";
import type { ImportReportDto } from "../../../shared/admin.ts";
import { createInstance, type InstanceOutcome } from "../instances.ts";

/** SAP-style CSV export: SERNR;MATNR_UUID;VARIANT;REVISION;CHARG;PROD_DATE;WERKS;AUFNR, dates as DD.MM.YYYY */
const COLUMNS = 8;

/** A value that is not DD.MM.YYYY is passed on as is, so the rejection quotes what the ERP sent */
function toIsoDate(sapDate: string): string
{
	const match = sapDate.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
	return match ? `${match[3]}-${match[2]}-${match[1]}` : sapDate;
}

function importRow(db: DatabaseSync, line: string, importedAt: string): InstanceOutcome
{
	const fields = line.split(";");
	if (fields.length !== COLUMNS)
		return { result: "rejected", reason: `Expected ${COLUMNS} fields separated by ';', got ${fields.length}` };

	const [serial, modelPmsId, variant, revision, lot, producedAt, plant, order] = fields;
	return createInstance(db, {
		serial,
		modelPmsId,
		variant,
		revision,
		lot,
		plant,
		producedAt: toIsoDate(producedAt),
		sourceSystem: "ERP",
		sourceRef: `${order}/${serial}`,
	}, importedAt);
}

/** ERP is authoritative for serial numbers, lots and production dates; the first line is the header */
export function importErpSerials(db: DatabaseSync, csv: string, importedAt: string): ImportReportDto
{
	const rows = csv.split(/\r?\n/)
		.map((line, index) => ({ line: index + 1, text: line }))
		.slice(1)
		.filter((row) => row.text.trim() !== "")
		.map((row) => ({ ...row, outcome: importRow(db, row.text, importedAt) }));

	return {
		created: rows.filter((row) => row.outcome.result === "created").length,
		unchanged: rows.filter((row) => row.outcome.result === "unchanged").length,
		rejected: rows.flatMap((row) =>
			row.outcome.result === "rejected" ? [{ line: row.line, serial: row.text.split(";")[0], reason: row.outcome.reason }] : []
		),
	};
}