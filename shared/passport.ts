import type { RightName } from "./rights.ts";
import type { AuditRecordDto } from "./admin.ts";

export const EVENT_TYPES = [
	"production",
	"assembly",
	"test",
	"release",
	"shipment",
	"installation",
	"commissioning",
	"inspection",
	"preventive_maintenance",
	"corrective_maintenance",
	"repair",
	"component_replacement",
	"software_update",
	"transfer",
	"refurbishment",
	"recall",
	"decommissioning",
	"disassembly",
	"reuse",
	"recycling",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export type LifecycleStatus =
	| "planned"
	| "produced"
	| "tested"
	| "placed_on_market"
	| "installed"
	| "in_service"
	| "under_maintenance"
	| "repaired"
	| "refurbished"
	| "transferred"
	| "recalled"
	| "decommissioned"
	| "recycled";

export type SourceSystem = "PMS" | "ERP" | "MES" | "FSM" | "TOLOMEO";

export type DocumentScope = "model" | "revision" | "lot" | "instance";

export type EventDto = {
	id: number;
	type: EventType;
	occurredAt: string;
	recordedAt: string;
	actor: string;
	organization: string;
	sourceSystem: SourceSystem;
	description: string;
	details: Record<string, string> | null;
	visibility: RightName;
	correctsEventId: number | null;
	correctedByEventId: number | null;
	hash: string;
};

export type DocumentVersionDto = {
	id: number;
	version: string;
	status: "current" | "superseded" | "withdrawn";
	language: string;
	issuedAt: string;
	scope: DocumentScope;
	/** Whether this version applies to this instance; others are shown as history of the same document */
	applicable: boolean;
	visibility: RightName;
	mimeType: string;
	sizeBytes: number;
	hash: string;
	url: string;
};

export type DocumentDto = {
	id: number;
	title: string;
	type: string;
	versions: DocumentVersionDto[];
};

export type PassportDto = {
	serialNumber: string;
	passportUrl: string;
	status: LifecycleStatus;
	manufacturer: { name: string; country: string };
	model: { pmsId: string; name: string; family: string; description: string };
	variant: { code: string; name: string };
	revision: { code: string; status: string; validFrom: string; validTo: string | null };
	lot: { code: string; producedAt: string; plant: string } | null;
	producedAt: string;
	source: { system: SourceSystem; reference: string };
	events: EventDto[];
	documents: DocumentDto[];
	restricted: { events: number; documentVersions: number };
	access: { rights: number; rightNames: RightName[] };
	integrity: {
		eventChainValid: boolean;
		snapshotHash: string;
		hashAlgorithm: "sha256";
		lastUpdatedAt: string;
	};
};

export type IntegrityReportDto = {
	serialNumber: string;
	eventChain: { valid: boolean; checked: number; firstBrokenEventId: number | null };
	documents: { versionId: number; title: string; version: string; valid: boolean }[];
	snapshots: { hash: string; rights: number; firstPublishedAt: string }[];
};

/** The author and organization come from the signed-in account */
export type NewEventDto = {
	type: EventType;
	occurredAt: string;
	description: string;
	details?: Record<string, string>;
	visibility?: RightName;
	correctsEventId?: number;
};

/** Self-contained passport package: data and document contents, plus integrity evidence and the audit trail for auditors */
export type PassportExportDto = {
	format: "tolomeo-passport-export/1";
	exportedAt: string;
	exportedBy: string | null;
	passport: PassportDto;
	documentContents: { versionId: number; mimeType: string; sha256: string; base64: string }[];
	evidence: { integrity: IntegrityReportDto; audit: AuditRecordDto[] } | null;
	/** SHA-256 over the canonical JSON of every other field */
	exportHash: string;
};

export type ErrorDto = { error: string };