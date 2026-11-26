import type { DatabaseSync } from "node:sqlite";
import type {
	DocumentDto,
	DocumentScope,
	DocumentVersionDto,
	EventDto,
	IntegrityReportDto,
	PassportDto,
	PassportExportDto,
	SourceSystem,
} from "../../shared/passport.ts";
import { hasRights, Right, type RightName, rightNames } from "../../shared/rights.ts";
import { listAudit } from "./audit.ts";
import { deriveStatus, type EventRow, findBrokenEvent, loadEvents } from "./events.ts";
import { canonicalJson, sha256 } from "./hash.ts";

const PUBLIC_URL = process.env.PUBLIC_URL ?? "http://localhost:5173";

type InstanceRow = {
	id: number;
	serial: string;
	produced_at: string;
	source_system: SourceSystem;
	source_ref: string;
	created_at: string;
	manufacturer_name: string;
	manufacturer_country: string;
	model_id: number;
	pms_id: string;
	model_name: string;
	family: string;
	description: string;
	variant_code: string;
	variant_name: string;
	revision_id: number;
	revision_code: string;
	revision_status: string;
	valid_from: string;
	valid_to: string | null;
	lot_id: number | null;
	lot_code: string | null;
	lot_produced_at: string | null;
	plant: string | null;
};

type VersionRow = {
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
	applicable: boolean;
};

export function findInstance(db: DatabaseSync, serial: string): InstanceRow | undefined
{
	return db.prepare(`
		SELECT i.id, i.serial, i.produced_at, i.source_system, i.source_ref, i.created_at,
			mf.name AS manufacturer_name, mf.country AS manufacturer_country,
			m.id AS model_id, m.pms_id, m.name AS model_name, m.family, m.description,
			v.code AS variant_code, v.name AS variant_name,
			r.id AS revision_id, r.code AS revision_code, r.status AS revision_status, r.valid_from, r.valid_to,
			l.id AS lot_id, l.code AS lot_code, l.produced_at AS lot_produced_at, l.plant
		FROM instances i
		JOIN revisions r ON r.id = i.revision_id
		JOIN variants v ON v.id = r.variant_id
		JOIN models m ON m.id = v.model_id
		JOIN manufacturers mf ON mf.id = m.manufacturer_id
		LEFT JOIN lots l ON l.id = i.lot_id
		WHERE i.serial = ?
	`).get(serial) as InstanceRow | undefined;
}

/**
 * Documents with at least one version applicable to the instance (own or inherited from model, revision, lot).
 * Other product-level versions of those documents come along as history, flagged as not applicable.
 */
function loadVersions(db: DatabaseSync, instance: InstanceRow): VersionRow[]
{
	const applies = `(
		(dv.scope = 'model' AND dv.target_id = $model)
		OR (dv.scope = 'revision' AND dv.target_id = $revision)
		OR (dv.scope = 'lot' AND dv.target_id = $lot)
		OR (dv.scope = 'instance' AND dv.target_id = $instance)
	)`;
	const rows = db.prepare(`
		SELECT dv.id, dv.document_id, d.title, d.type, dv.version, dv.status, dv.language, dv.issued_at, dv.scope,
			dv.visibility, dv.mime_type, length(dv.content) AS size, dv.hash, ${applies} AS applicable
		FROM document_versions dv
		JOIN documents d ON d.id = dv.document_id
		WHERE d.id IN (SELECT dv.document_id FROM document_versions dv WHERE ${applies})
			AND (${applies} OR dv.scope IN ('model', 'revision'))
		ORDER BY d.id, dv.issued_at DESC
	`).all({ model: instance.model_id, revision: instance.revision_id, lot: instance.lot_id, instance: instance.id }) as
		(Omit<VersionRow, "applicable"> & { applicable: number })[];
	return rows.map((row) => ({ ...row, applicable: row.applicable === 1 }));
}

export function correctedByMap(events: EventRow[]): Map<number, number>
{
	return new Map(events.flatMap((event) => (event.corrects_event_id === null ? [] : [[event.corrects_event_id, event.id]])));
}

export function visibilityName(mask: number): RightName
{
	return rightNames(mask)[0];
}

export function toEventDto(event: EventRow, correctedBy: Map<number, number>): EventDto
{
	return {
		id: event.id,
		type: event.type,
		occurredAt: event.occurred_at,
		recordedAt: event.recorded_at,
		actor: event.actor,
		organization: event.organization,
		sourceSystem: event.source_system,
		description: event.description,
		details: event.details === null ? null : JSON.parse(event.details),
		visibility: visibilityName(event.visibility),
		correctsEventId: event.corrects_event_id,
		correctedByEventId: correctedBy.get(event.id) ?? null,
		hash: event.hash,
	};
}

function toDocumentDtos(versions: VersionRow[]): DocumentDto[]
{
	const byDocument = Map.groupBy(versions, (version) => version.document_id);
	return [...byDocument.values()].map((rows) => ({
		id: rows[0].document_id,
		title: rows[0].title,
		type: rows[0].type,
		versions: rows.map((row) => ({
			id: row.id,
			version: row.version,
			status: row.status,
			language: row.language,
			issuedAt: row.issued_at,
			scope: row.scope,
			applicable: row.applicable,
			visibility: visibilityName(row.visibility),
			mimeType: row.mime_type,
			sizeBytes: row.size,
			hash: row.hash,
			url: `/api/documents/versions/${row.id}/content`,
		})),
	}));
}

/** Passport view for the given rights: HTML (React) and JSON clients get the same object */
export function buildPassport(db: DatabaseSync, instance: InstanceRow, rights: number): PassportDto
{
	const events = loadEvents(db, instance.id);
	const versions = loadVersions(db, instance);
	const visibleEvents = events.filter((event) => hasRights(rights, event.visibility));
	const visibleVersions = versions.filter((version) => hasRights(rights, version.visibility));
	const correctedBy = correctedByMap(events);

	const body = {
		serialNumber: instance.serial,
		passportUrl: `${PUBLIC_URL}/p/${encodeURIComponent(instance.serial)}`,
		status: deriveStatus(events),
		manufacturer: { name: instance.manufacturer_name, country: instance.manufacturer_country },
		model: { pmsId: instance.pms_id, name: instance.model_name, family: instance.family, description: instance.description },
		variant: { code: instance.variant_code, name: instance.variant_name },
		revision: {
			code: instance.revision_code,
			status: instance.revision_status,
			validFrom: instance.valid_from,
			validTo: instance.valid_to,
		},
		lot: instance.lot_code === null
			? null
			: { code: instance.lot_code, producedAt: instance.lot_produced_at!, plant: instance.plant! },
		producedAt: instance.produced_at,
		source: { system: instance.source_system, reference: instance.source_ref },
		events: visibleEvents
			.toSorted((a, b) => a.occurred_at.localeCompare(b.occurred_at))
			.map((event) => toEventDto(event, correctedBy)),
		documents: toDocumentDtos(visibleVersions),
		restricted: { events: events.length - visibleEvents.length, documentVersions: versions.length - visibleVersions.length },
		access: { rights, rightNames: rightNames(rights) },
	};

	return {
		...body,
		integrity: {
			eventChainValid: findBrokenEvent(events) === null,
			snapshotHash: sha256(canonicalJson(body)),
			hashAlgorithm: "sha256",
			lastUpdatedAt: visibleEvents.map((event) => event.recorded_at).reduce((a, b) => (a > b ? a : b), instance.created_at),
		},
	};
}

/** Export package for the given rights; integrity evidence and the audit trail come only with ReadAudit */
export function buildExport(db: DatabaseSync, instance: InstanceRow, rights: number, exportedBy: string | null, exportedAt: string): PassportExportDto
{
	const passport = buildPassport(db, instance, rights);
	const readContent = db.prepare("SELECT mime_type, content, hash FROM document_versions WHERE id = ?");
	const documentContents = passport.documents.flatMap((document) => document.versions).map((version) =>
	{
		const row = readContent.get(version.id) as { mime_type: string; content: Uint8Array; hash: string };
		return { versionId: version.id, mimeType: row.mime_type, sha256: row.hash, base64: Buffer.from(row.content).toString("base64") };
	});
	const evidence = hasRights(rights, Right.ReadAudit)
		? { integrity: buildIntegrityReport(db, instance), audit: listAudit(db, instance.serial) }
		: null;

	const body = { format: "tolomeo-passport-export/1" as const, exportedAt, exportedBy, passport, documentContents, evidence };
	return { ...body, exportHash: sha256(canonicalJson(body)) };
}

export function buildIntegrityReport(db: DatabaseSync, instance: InstanceRow): IntegrityReportDto
{
	const events = loadEvents(db, instance.id);
	const brokenEventId = findBrokenEvent(events);
	const versions = loadVersions(db, instance).map((version) =>
	{
		const { content } = db.prepare("SELECT content FROM document_versions WHERE id = ?").get(version.id) as { content: Uint8Array };
		return { versionId: version.id, title: version.title, version: version.version, valid: sha256(content) === version.hash };
	});
	const snapshots = db.prepare(`
		SELECT hash_value AS hash, rights, timestamp AS firstPublishedAt FROM notary_records
		WHERE resource_type = 'passport_snapshot' AND resource_id = ?
		ORDER BY timestamp
	`).all(instance.serial) as IntegrityReportDto["snapshots"];

	return {
		serialNumber: instance.serial,
		eventChain: { valid: brokenEventId === null, checked: events.length, firstBrokenEventId: brokenEventId },
		documents: versions,
		snapshots,
	};
}