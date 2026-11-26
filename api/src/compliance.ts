import { readFileSync } from "node:fs";
import type { CheckStatus, ComplianceReportDto, FieldRuleDto, ProfileDto, ProfileResultDto, ProfilesDto } from "../../shared/compliance.ts";
import type { PassportDto } from "../../shared/passport.ts";

type Check = ProfileResultDto["checks"][number];

function readJson<T>(file: string): T
{
	return JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), "utf8")) as T;
}

/** Profiles and vocabularies are configuration files; a rule naming a missing vocabulary stops the start instead of passing silently */
export function loadProfiles(): ProfilesDto
{
	const profiles = readJson<ProfileDto[]>("profiles.json");
	const vocabularies = readJson<Record<string, string[]>>("vocabularies.json");
	for (const profile of profiles)
	{
		const unknown = profile.fields.find((rule) => rule.vocabulary && !vocabularies[rule.vocabulary]);
		if (unknown)
			throw new Error(`Profile ${profile.id} ${profile.version} rule ${unknown.path} refers to missing vocabulary ${unknown.vocabulary}`);

	}
	return { profiles, vocabularies };
}

type FieldValue = { value: string | undefined; unit: string | null; isPublic: boolean };

function readField(passport: PassportDto, path: string): FieldValue
{
	if (path.startsWith("attributes."))
	{
		const attribute = passport.attributes.find((item) => item.key === path.slice("attributes.".length));
		return { value: attribute?.value, unit: attribute?.unit ?? null, isPublic: attribute?.visibility === "ReadPublic" };
	}

	const value = path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown> | null)?.[key], passport);
	return { value: value === null || value === undefined ? undefined : String(value), unit: null, isPublic: true };
}

function check(rule: FieldRuleDto, status: CheckStatus, message: string | null = null): Check
{
	return { path: rule.path, requirement: rule.requirement, status, message };
}

function checkField(rule: FieldRuleDto, field: FieldValue, vocabularies: ProfilesDto["vocabularies"]): Check
{
	if (rule.requirement === "not_applicable")
		return check(rule, "skipped");

	if (field.value === undefined || field.value === "")
		return rule.requirement === "required" ? check(rule, "missing", `${rule.path} is required`) : check(rule, "skipped", `${rule.path} is absent`);

	if (rule.type === "number" && !Number.isFinite(Number(field.value)))
		return check(rule, "invalid", `${rule.path} = ${field.value} is not a number`);

	if (rule.type === "date" && Number.isNaN(Date.parse(field.value)))
		return check(rule, "invalid", `${rule.path} = ${field.value} is not a date`);

	if (rule.vocabulary && !vocabularies[rule.vocabulary].includes(field.value))
		return check(rule, "invalid", `${rule.path} = ${field.value} is not in vocabulary ${rule.vocabulary}`);

	if (rule.unit && field.unit !== rule.unit)
		return check(rule, "invalid", `${rule.path} is in ${field.unit ?? "no unit"}, expected ${rule.unit}`);

	if (rule.requirement === "reserved" && field.isPublic)
		return check(rule, "invalid", `${rule.path} is reserved but published as public`);

	return check(rule, "ok");
}

function checkDocument(passport: PassportDto, document: ProfileDto["documents"][number]): Check
{
	const rule: FieldRuleDto = { path: `documents.${document.type}`, requirement: document.requirement };
	const isPresent = passport.documents.some((item) =>
		item.type === document.type && item.versions.some((version) => version.applicable && version.status === "current")
	);
	if (isPresent)
		return check(rule, "ok");

	return document.requirement === "required"
		? check(rule, "missing", `No current applicable ${document.type} document`)
		: check(rule, "skipped", `No ${document.type} document`);
}

function checkTemporalCoherence(passport: PassportDto): Check
{
	const rule: FieldRuleDto = { path: "events", requirement: "required" };
	const early = passport.events.find((event) => event.occurredAt.slice(0, 10) < passport.producedAt.slice(0, 10));
	return early
		? check(rule, "invalid", `Event ${early.id} on ${early.occurredAt} precedes production on ${passport.producedAt}`)
		: check(rule, "ok");
}

/** Reason the profile does not apply to the product, null when it does */
function notApplicableReason(profile: ProfileDto, passport: PassportDto): string | null
{
	if (profile.granularity !== passport.granularity)
		return `Profile is for ${profile.granularity} passports`;

	if (profile.families && !profile.families.includes(passport.model.family))
		return `Family ${passport.model.family} is not among ${profile.families.join(", ")}`;

	if (passport.producedAt < profile.validFrom)
		return `Produced on ${passport.producedAt}, the profile applies from ${profile.validFrom}`;

	return null;
}

function evaluateProfile(profile: ProfileDto, passport: PassportDto, vocabularies: ProfilesDto["vocabularies"]): ProfileResultDto
{
	const base = { id: profile.id, version: profile.version, name: profile.name, kind: profile.kind };
	const reason = notApplicableReason(profile, passport);
	if (reason)
		return { ...base, outcome: "not_applicable", reason, checks: [] };

	const checks = [
		...profile.fields.map((rule) => checkField(rule, readField(passport, rule.path), vocabularies)),
		...profile.documents.map((document) => checkDocument(passport, document)),
		...(profile.temporalCoherence ? [checkTemporalCoherence(passport)] : []),
	];
	const outcome = checks.some((item) => item.status === "invalid")
		? "invalid"
		: checks.some((item) => item.status === "missing")
		? "incomplete"
		: "conformant";
	return { ...base, outcome, reason: null, checks };
}

/** Evaluates the passport, built with every right, against each configured profile */
export function evaluateCompliance(passport: PassportDto, config: ProfilesDto, evaluatedAt: string): ComplianceReportDto
{
	return {
		serialNumber: passport.serialNumber,
		evaluatedAt,
		regulatoryCompliance: "not_assessed",
		profiles: config.profiles.map((profile) => evaluateProfile(profile, passport, config.vocabularies)),
	};
}