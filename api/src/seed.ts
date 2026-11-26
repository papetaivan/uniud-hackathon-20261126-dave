import type { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import type { DocumentScope, NewEventDto, SourceSystem } from "../../shared/passport.ts";
import { Right, type RightName } from "../../shared/rights.ts";
import { appendEvent } from "./events.ts";
import { sha256 } from "./hash.ts";
import { importErpSerials } from "./import/erp.ts";
import { importPmsModels } from "./import/pms.ts";

const IMPORTED_AT = "2026-11-26T12:00:00Z";

type SeedEvent = NewEventDto & { actor: string; organization: string; key: string; serial: string; sourceSystem: SourceSystem; recordedAt?: string; corrects?: string };

type SeedDocument = {
	title: string;
	type: string;
	versions: {
		version: string;
		status: string;
		language: string;
		issuedAt: string;
		appliesTo: Partial<Record<DocumentScope, string>>;
		visibility: RightName;
		content: string;
	}[];
};

const TARGET_QUERIES: Record<DocumentScope, string> = {
	model: "SELECT id FROM models WHERE pms_id = ?",
	revision: `SELECT r.id FROM revisions r JOIN variants v ON v.id = r.variant_id WHERE v.code || '/' || r.code = ?`,
	lot: "SELECT id FROM lots WHERE code = ?",
	instance: "SELECT id FROM instances WHERE serial = ?",
};

function readJson<T>(file: string): T
{
	return JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), "utf8")) as T;
}

function seedEvents(db: DatabaseSync): void
{
	const findInstance = db.prepare("SELECT id FROM instances WHERE serial = ?");
	const idsByKey = new Map<string, number>();
	for (const { key, serial, recordedAt, corrects, ...event } of readJson<SeedEvent[]>("events.json"))
	{
		const instance = findInstance.get(serial) as { id: number };
		const correctsEventId = corrects ? idsByKey.get(corrects) : undefined;
		idsByKey.set(key, appendEvent(db, instance.id, { ...event, correctsEventId }, recordedAt ?? event.occurredAt));
	}
}

function seedDocuments(db: DatabaseSync): void
{
	const insertDocument = db.prepare("INSERT INTO documents (title, type) VALUES (?, ?)");
	const insertVersion = db.prepare(`
		INSERT INTO document_versions (document_id, version, status, language, issued_at, scope, target_id, visibility,
			mime_type, content, hash)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'text/plain', ?, ?)
	`);

	for (const document of readJson<SeedDocument[]>("documents.json"))
	{
		const documentId = insertDocument.run(document.title, document.type).lastInsertRowid;
		for (const version of document.versions)
		{
			const [scope, key] = Object.entries(version.appliesTo)[0] as [DocumentScope, string];
			const target = db.prepare(TARGET_QUERIES[scope]).get(key) as { id: number };
			const content = Buffer.from(version.content, "utf8");
			insertVersion.run(
				documentId,
				version.version,
				version.status,
				version.language,
				version.issuedAt,
				scope,
				target.id,
				Right[version.visibility],
				content,
				sha256(content),
			);
		}
	}
}

/** Demo data goes through the same adapters a real PMS/ERP import would use */
export function seed(db: DatabaseSync): void
{
	importPmsModels(db, readJson("pms-models.json"));
	const erp = importErpSerials(db, readFileSync(new URL("../data/erp-serials.csv", import.meta.url), "utf8"), IMPORTED_AT);
	if (erp.rejected.length > 0)
	{
		throw new Error(`Demo ERP export has rejected rows: ${JSON.stringify(erp.rejected)}`);
	}

	seedEvents(db);
	seedDocuments(db);
}