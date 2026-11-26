import type { Granularity } from "./passport.ts";

/** Classification of a field inside a profile */
export type FieldRequirement = "required" | "optional" | "reserved" | "derived" | "not_applicable";

/**
 * A rule on one passport field: a path into the passport (`lot.code`) or an extensible attribute (`attributes.weight`).
 * `reserved` fields must not be public; `derived` ones are computed by the platform.
 */
export type FieldRuleDto = {
	path: string;
	requirement: FieldRequirement;
	type?: "string" | "number" | "date";
	/** Name of a vocabulary from the vocabularies file */
	vocabulary?: string;
	unit?: string;
};

/** Versioned information schema, kept as configuration: a new category or customer is a new profile, not new code */
export type ProfileDto = {
	id: string;
	version: string;
	name: string;
	kind: "company" | "regulatory" | "customer";
	regulation: string | null;
	jurisdiction: string | null;
	/** Applies to products made from this date */
	validFrom: string;
	granularity: Granularity;
	/** Model families the profile applies to; absent means every family */
	families?: string[];
	fields: FieldRuleDto[];
	documents: { type: string; requirement: "required" | "optional" }[];
	/** Lifecycle events must not precede the production date */
	temporalCoherence: boolean;
};

export type ProfilesDto = { profiles: ProfileDto[]; vocabularies: Record<string, string[]> };

export type CheckStatus = "ok" | "missing" | "invalid" | "skipped";

export type ProfileOutcome = "conformant" | "incomplete" | "invalid" | "not_applicable";

export type ProfileResultDto = {
	id: string;
	version: string;
	name: string;
	kind: ProfileDto["kind"];
	outcome: ProfileOutcome;
	/** Why the profile does not apply; null when it does */
	reason: string | null;
	checks: { path: string; requirement: FieldRequirement; status: CheckStatus; message: string | null }[];
};

export type ComplianceReportDto = {
	serialNumber: string;
	evaluatedAt: string;
	/** Conformity to a regulation is never inferred from a technical profile */
	regulatoryCompliance: "not_assessed";
	profiles: ProfileResultDto[];
};