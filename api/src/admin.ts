import type { DatabaseSync } from "node:sqlite";
import type {
	DocumentRowDto,
	InstanceRowDto,
	LogEventDto,
	ModelTreeDto,
	NotaryRecordDto,
	OverviewDto,
	SourceDto,
} from "../../shared/admin.ts";
import type { DocumentScope, DocumentVersionDto, LifecycleStatus, SourceSystem } from "../../shared/passport.ts";
import { hasRights } from "../../shared/rights.ts";
import { deriveStatus, type EventRow, findBrokenEvent, loadEvents } from "./events.ts";
import { correctedByMap, toEventDto, toPublication, visibilityName } from "./passport.ts";

const AUTHORITATIVE_FOR: Record<SourceSystem, string> = {
	PMS: "Modelli, varianti, revisioni",
	ERP: "Numeri di serie, lotti, ordini",
	MES: "Produzione e collaudi",
	FSM: "Installazioni e interventi",
	TOLOMEO: "Telemetria, OTA, eventi registrati in piattaforma",
};

export function listInstances(db: DatabaseSync, rights: number): InstanceRowDto[]
{
	const rows = db.prepare(`
		SELECT i.id, i.serial, i.produced_at, m.name AS model, v.code AS variant, r.code AS revision, l.code AS lot
		FROM instances i
		JOIN revisions r ON r.id = i.revision_id
		JOIN variants v ON v.id = r.variant_id
		JOIN models m ON m.id = v.model_id
		LEFT JOIN lots l ON l.id = i.lot_id
		ORDER BY i.serial
	`).all() as { id: number; serial: string; produced_at: string; model: string; variant: string; revision: string; lot: string | null }[];

	return rows.map((row) =>
	{
		const events = loadEvents(db, row.id);
		const visible = events.filter((event) => hasRights(rights, event.visibility));
		return {
			serial: row.serial,
			model: row.model,
			variant: row.variant,
			revision: row.revision,
			lot: row.lot,
			producedAt: row.produced_at,
			status: deriveStatus(events),
			events: visible.length,
			lastEventAt: visible.map((event) => event.occurred_at).sort().at(-1) ?? null,
			chainValid: findBrokenEvent(events) === null,
		};
	});
}

export function listModels(db: DatabaseSync): ModelTreeDto[]
{
	const revisions = db.prepare(`
		SELECT m.pms_id, m.name, m.family, m.description, mf.name AS manufacturer,
			v.code AS variant_code, v.name AS variant_name,
			r.code, r.status, r.valid_from, r.valid_to,
			(SELECT count(*) FROM lots WHERE revision_id = r.id) AS lots,
			(SELECT count(*) FROM instances WHERE revision_id = r.id) AS instances
		FROM revisions r
		JOIN variants v ON v.id = r.variant_id
		JOIN models m ON m.id = v.model_id
		JOIN manufacturers mf ON mf.id = m.manufacturer_id
		ORDER BY m.name, v.code, r.valid_from
	`).all() as {
		pms_id: string;
		name: string;
		family: string;
		description: string;
		manufacturer: string;
		variant_code: string;
		variant_name: string;
		code: string;
		status: string;
		valid_from: string;
		valid_to: string | null;
		lots: number;
		instances: number;
	}[];

	return [...Map.groupBy(revisions, (row) => row.pms_id).values()].map((modelRows) => ({
		pmsId: modelRows[0].pms_id,
		name: modelRows[0].name,
		family: modelRows[0].family,
		description: modelRows[0].description,
		manufacturer: modelRows[0].manufacturer,
		instances: modelRows.reduce((sum, row) => sum + row.instances, 0),
		variants: [...Map.groupBy(modelRows, (row) => row.variant_code).values()].map((variantRows) => ({
			code: variantRows[0].variant_code,
			name: variantRows[0].variant_name,
			revisions: variantRows.map((row) => ({
				code: row.code,
				status: row.status,
				validFrom: row.valid_from,
				validTo: row.valid_to,
				lots: row.lots,
				instances: row.instances,
			})),
		})),
	}));
}

function loadAllEvents(db: DatabaseSync): (EventRow & { serial: string })[]
{
	return db.prepare(`
		SELECT e.*, i.serial FROM events e JOIN instances i ON i.id = e.instance_id ORDER BY e.occurred_at DESC, e.id DESC
	`).all() as (EventRow & { serial: string })[];
}

export function listEvents(db: DatabaseSync, rights: number): LogEventDto[]
{
	const events = loadAllEvents(db);
	const correctedBy = correctedByMap(events);
	return events
		.filter((event) => hasRights(rights, event.visibility))
		.map((event) => ({ ...toEventDto(event, correctedBy), serial: event.serial }));
}

export function listDocuments(db: DatabaseSync, rights: number): DocumentRowDto[]
{
	const rows = db.prepare(`
		SELECT dv.id, dv.document_id, d.title, d.type, dv.version, dv.status, dv.language, dv.issued_at, dv.scope,
			dv.visibility, dv.mime_type, length(dv.content) AS size, dv.hash, p.username AS publisher_username,
			p.organization AS publisher_organization, p.reason AS publication_reason,
			CASE dv.scope
				WHEN 'model' THEN (SELECT name FROM models WHERE id = dv.target_id)
				WHEN 'revision' THEN (SELECT v.code || ' rev. ' || r.code FROM revisions r JOIN variants v ON v.id = r.variant_id WHERE r.id = dv.target_id)
				WHEN 'lot' THEN (SELECT code FROM lots WHERE id = dv.target_id)
				ELSE (SELECT serial FROM instances WHERE id = dv.target_id)
			END AS target
		FROM document_versions dv
		JOIN documents d ON d.id = dv.document_id
		LEFT JOIN document_publications p ON p.version_id = dv.id
		ORDER BY d.title, dv.issued_at DESC
	`).all() as {
		id: number;
		document_id: number;
		title: string;
		type: string;
		version: string;
		status: DocumentVersionDto["status"];
		language: string;
		issued_at: string;
		scope: DocumentScope;
		visibility: number;
		mime_type: string;
		size: number;
		hash: string;
		publisher_username: string | null;
		publisher_organization: string | null;
		publication_reason: string | null;
		target: string;
	}[];

	const visible = rows.filter((row) => hasRights(rights, row.visibility));
	return [...Map.groupBy(visible, (row) => row.document_id).values()].map((versions) => ({
		id: versions[0].document_id,
		title: versions[0].title,
		type: versions[0].type,
		versions: versions.map((row) => ({
			id: row.id,
			version: row.version,
			status: row.status,
			language: row.language,
			issuedAt: row.issued_at,
			scope: row.scope,
			applicable: true,
			visibility: visibilityName(row.visibility),
			mimeType: row.mime_type,
			sizeBytes: row.size,
			hash: row.hash,
			publication: toPublication(row),
			url: `/api/documents/versions/${row.id}/content`,
			target: row.target,
		})),
	}));
}

function count(db: DatabaseSync, table: string): number
{
	return (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
}

export function buildOverview(db: DatabaseSync, rights: number): OverviewDto
{
	const instances = listInstances(db, rights);
	const events = listEvents(db, rights);
	const versions = db.prepare("SELECT visibility FROM document_versions").all() as { visibility: number }[];
	const statuses = Map.groupBy(instances, (instance) => instance.status);

	return {
		counts: {
			models: count(db, "models"),
			revisions: count(db, "revisions"),
			lots: count(db, "lots"),
			instances: instances.length,
			events: events.length,
			documentVersions: versions.filter((version) => hasRights(rights, version.visibility)).length,
		},
		statuses: [...statuses].map(([status, items]) => ({ status: status as LifecycleStatus, instances: items.length })),
		brokenChains: instances.filter((instance) => !instance.chainValid).map((instance) => instance.serial),
		recentEvents: events.slice(0, 8),
		restrictedEvents: count(db, "events") - events.length,
	};
}

export function listSources(db: DatabaseSync): SourceDto[]
{
	const stats = db.prepare(`
		SELECT source_system AS system, count(*) AS records, max(recorded_at) AS last FROM events GROUP BY source_system
		UNION ALL
		SELECT source_system, count(*), max(created_at) FROM instances GROUP BY source_system
	`).all() as { system: SourceSystem; records: number; last: string }[];
	const definitions = count(db, "revisions");

	return (Object.keys(AUTHORITATIVE_FOR) as SourceSystem[]).map((system) =>
	{
		const rows = stats.filter((row) => row.system === system);
		return {
			system,
			authoritativeFor: AUTHORITATIVE_FOR[system],
			records: system === "PMS" ? definitions : rows.reduce((sum, row) => sum + row.records, 0),
			lastRecordAt: rows.map((row) => row.last).sort().at(-1) ?? null,
		};
	});
}

export function listNotaryRecords(db: DatabaseSync): NotaryRecordDto[]
{
	return db.prepare(`
		SELECT hash_value AS hash, resource_type AS resourceType, resource_id AS resourceId, hash_algorithm AS hashAlgorithm,
			rights, publisher_id AS publisherId, timestamp
		FROM notary_records ORDER BY timestamp DESC LIMIT 200
	`).all() as NotaryRecordDto[];
}