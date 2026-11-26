import type { ProfilesDto } from "../../../shared/compliance.ts";
import { formatDate, PROFILE_KIND_LABELS, REQUIREMENT_LABELS } from "../labels.ts";
import { Card, cell, Loader, PageHeader, Table, Tag, useApi } from "../ui.tsx";

export function ProfilesPage()
{
	const config = useApi<ProfilesDto>("/api/profiles");

	return (
		<>
			<PageHeader
				title="Profili informativi"
				subtitle="Schemi versionati per categoria, normativa e cliente: sono configurazione (api/data/profiles.json), non codice"
			/>
			<Loader state={config}>
				{({ profiles, vocabularies }) => (
					<div className="space-y-6">
						{profiles.map((profile) => (
							<Card key={`${profile.id}-${profile.version}`} title={`${profile.name} · v${profile.version}`}>
								<div className="mb-3 flex flex-wrap gap-2 text-xs">
									<Tag tone="teal">{PROFILE_KIND_LABELS[profile.kind]}</Tag>
									{profile.regulation && <Tag>{profile.regulation}</Tag>}
									{profile.jurisdiction && <Tag>{profile.jurisdiction}</Tag>}
									<Tag>dal {formatDate(profile.validFrom)}</Tag>
									<Tag>granularità: {profile.granularity}</Tag>
									<Tag>{profile.families ? `famiglie: ${profile.families.join(", ")}` : "tutte le famiglie"}</Tag>
								</div>
								<Table head={["Campo", "Classificazione", "Tipo", "Vocabolario", "Unità"]}>
									{profile.fields.map((rule) => (
										<tr key={rule.path}>
											<td className={`${cell} font-mono text-xs`}>{rule.path}</td>
											<td className={`${cell} text-xs`}>{REQUIREMENT_LABELS[rule.requirement]}</td>
											<td className={`${cell} text-xs`}>{rule.type ?? "—"}</td>
											<td className={`${cell} text-xs`} title={rule.vocabulary && vocabularies[rule.vocabulary].join(", ")}>{rule.vocabulary ?? "—"}</td>
											<td className={`${cell} text-xs`}>{rule.unit ?? "—"}</td>
										</tr>
									))}
									{profile.documents.map((document) => (
										<tr key={document.type}>
											<td className={`${cell} font-mono text-xs`}>documents.{document.type}</td>
											<td className={`${cell} text-xs`}>{REQUIREMENT_LABELS[document.requirement]}</td>
											<td className={`${cell} text-xs`} colSpan={3}>documento corrente applicabile</td>
										</tr>
									))}
								</Table>
							</Card>
						))}
					</div>
				)}
			</Loader>
		</>
	);
}