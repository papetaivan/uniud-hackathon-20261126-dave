import type { DocumentDto, DocumentVersionDto } from "../../shared/passport.ts";
import { DOCUMENT_STATUS_LABELS, formatDate, RIGHT_LABELS, SCOPE_LABELS, shortHash } from "./labels.ts";

export function Documents({ documents }: { documents: DocumentDto[] })
{
	if (documents.length === 0)
		return <p className="text-sm text-slate-500">Nessun documento visibile con i diritti attuali.</p>;

	return (
		<ul className="divide-y divide-slate-100">
			{documents.map((document) => (
				<li key={document.id} className="py-3 first:pt-0 last:pb-0">
					<div className="font-medium">{document.title}</div>
					<ul className="mt-1.5 space-y-1.5">
						{document.versions.map((version) => (
							<VersionRow key={version.id} version={version} />
						))}
					</ul>
				</li>
			))}
		</ul>
	);
}

function VersionRow({ version }: { version: DocumentVersionDto })
{
	return (
		<li className={`rounded-md border px-3 py-2 text-sm ${version.applicable ? "border-teal/40 bg-teal/5" : "border-slate-200 bg-white"}`}>
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<a href={version.url} target="_blank" rel="noreferrer" className="font-medium text-teal-dark hover:underline">
					v{version.version}
				</a>
				<span className="text-xs text-slate-500">{formatDate(version.issuedAt)}</span>
				<span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{DOCUMENT_STATUS_LABELS[version.status]}</span>
				<span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] uppercase text-slate-600">{version.language}</span>
				{version.applicable
					? <span className="rounded bg-teal px-1.5 py-0.5 text-[11px] text-white">Applicabile · da {SCOPE_LABELS[version.scope]}</span>
					: <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600">Non applicabile qui</span>}
				{version.visibility !== "ReadPublic" && (
					<span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] text-indigo-700">🔒 {RIGHT_LABELS[version.visibility]}</span>
				)}
			</div>
			<div className="mt-1 font-mono text-[10px] text-slate-400" title={version.hash}>
				{version.mimeType} · {version.sizeBytes} B · sha256 {shortHash(version.hash)}
			</div>
			{version.publication && (
				<div className="mt-1 text-xs text-slate-500">
					Pubblicata da {version.publication.username} ({version.publication.organization}): {version.publication.reason}
				</div>
			)}
		</li>
	);
}