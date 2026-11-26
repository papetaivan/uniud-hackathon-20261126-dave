import type { DocumentVersionDto, EventDto, LifecycleStatus, SourceSystem } from "./passport.ts";

export type InstanceRowDto = {
	serial: string;
	model: string;
	variant: string;
	revision: string;
	lot: string | null;
	producedAt: string;
	status: LifecycleStatus;
	events: number;
	lastEventAt: string | null;
	chainValid: boolean;
};

export type ModelTreeDto = {
	pmsId: string;
	name: string;
	family: string;
	description: string;
	manufacturer: string;
	instances: number;
	variants: {
		code: string;
		name: string;
		revisions: { code: string; status: string; validFrom: string; validTo: string | null; lots: number; instances: number }[];
	}[];
};

export type LogEventDto = EventDto & { serial: string };

export type DocumentRowDto = {
	id: number;
	title: string;
	type: string;
	versions: (DocumentVersionDto & { target: string })[];
};

export type OverviewDto = {
	counts: { models: number; revisions: number; lots: number; instances: number; events: number; documentVersions: number };
	statuses: { status: LifecycleStatus; instances: number }[];
	brokenChains: string[];
	recentEvents: LogEventDto[];
	restrictedEvents: number;
};

export type SourceDto = {
	system: SourceSystem;
	authoritativeFor: string;
	records: number;
	lastRecordAt: string | null;
};

export type TolomeoStatusDto = {
	apiUrl: string;
	endpoint: string;
	/** How the connector authenticated: fixed token, Kratos login with username and password, or not at all */
	auth: "token" | "login" | "none";
	checkedAt: string;
	httpStatus: number | null;
	ok: boolean;
	message: string;
	models: number | null;
};

export type NotaryRecordDto = {
	hash: string;
	resourceType: string;
	resourceId: string;
	hashAlgorithm: string;
	rights: number;
	publisherId: string;
	timestamp: string;
};

/** One audited operation; username and organization are kept as they were at that moment */
export type AuditRecordDto = {
	id: number;
	at: string;
	correlationId: string;
	userId: number | null;
	username: string | null;
	organization: string | null;
	action: string;
	resource: string | null;
	status: number;
	ip: string;
	userAgent: string | null;
};

/** Instance delivered by an external system; ERP CSV rows map to the same fields */
export type NewInstanceDto = {
	serial: string;
	modelPmsId: string;
	variant: string;
	revision: string;
	lot?: string;
	plant?: string;
	producedAt: string;
	sourceSystem: SourceSystem;
	sourceRef: string;
};

/** Rejected records are quarantined with their cause, the rest of the batch goes through */
export type ImportReportDto = {
	created: number;
	unchanged: number;
	rejected: { line: number; serial: string; reason: string }[];
};