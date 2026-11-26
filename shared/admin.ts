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