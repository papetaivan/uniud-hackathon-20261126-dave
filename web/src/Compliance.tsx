import type { ComplianceReportDto, ProfileOutcome, ProfileResultDto } from "../../shared/compliance.ts";
import { CHECK_LABELS, OUTCOME_LABELS, PROFILE_KIND_LABELS, REQUIREMENT_LABELS } from "./labels.ts";
import { Loader, Tag, useApi } from "./ui.tsx";

const OUTCOME_TONES: Record<ProfileOutcome, "green" | "amber" | "red" | "slate"> = {
	conformant: "green",
	incomplete: "amber",
	invalid: "red",
	not_applicable: "slate",
};

function ProfileResult({ result }: { result: ProfileResultDto })
{
	const problems = result.checks.filter((check) => check.status === "missing" || check.status === "invalid");

	return (
		<li className="rounded-md border border-slate-200 px-3 py-2 text-sm">
			<div className="flex flex-wrap items-center gap-2">
				<span className="font-medium">{result.name}</span>
				<span className="text-xs text-slate-500">v{result.version} · {PROFILE_KIND_LABELS[result.kind]}</span>
				<Tag tone={OUTCOME_TONES[result.outcome]}>{OUTCOME_LABELS[result.outcome]}</Tag>
			</div>
			{result.reason && <p className="mt-1 text-xs text-slate-500">{result.reason}</p>}
			{problems.length > 0 && (
				<ul className="mt-1.5 space-y-0.5 text-xs text-red-700">
					{problems.map((check) => <li key={check.path}>{CHECK_LABELS[check.status]}: {check.message}</li>)}
				</ul>
			)}
			{result.checks.length > 0 && (
				<details className="mt-1.5 text-xs">
					<summary className="cursor-pointer text-slate-500">{result.checks.length} controlli</summary>
					<ul className="mt-1 space-y-0.5">
						{result.checks.map((check) => (
							<li key={check.path} className="flex justify-between gap-2">
								<span className="font-mono">{check.path} <span className="text-slate-400">({REQUIREMENT_LABELS[check.requirement]})</span></span>
								<span className={check.status === "ok" ? "text-emerald-700" : check.status === "skipped" ? "text-slate-400" : "text-red-700"}>
									{CHECK_LABELS[check.status]}
								</span>
							</li>
						))}
					</ul>
				</details>
			)}
		</li>
	);
}

/** Validation against the configured profiles; computed on the full data, shown only with ReadManufacturing */
export function Compliance({ serial }: { serial: string })
{
	const report = useApi<ComplianceReportDto>(`/api/passports/${encodeURIComponent(serial)}/compliance`);

	return (
		<Loader state={report}>
			{(data) => (
				<div className="space-y-3">
					<ul className="space-y-2">
						{data.profiles.map((result) => <ProfileResult key={result.id} result={result} />)}
					</ul>
					<p className="text-xs text-slate-500">
						Conformità normativa non valutata: l'esito riguarda solo i profili tecnici configurati, non costituisce dichiarazione di conformità.
					</p>
				</div>
			)}
		</Loader>
	);
}