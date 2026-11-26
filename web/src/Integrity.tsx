import { useState } from "react";
import type { IntegrityReportDto, PassportDto } from "../../shared/passport.ts";
import { hasRights, Right } from "../../shared/rights.ts";
import { fetchIntegrity } from "./api.ts";
import { formatDateTime, shortHash } from "./labels.ts";

type Props = { passport: PassportDto; rights: number };

export function Integrity({ passport, rights }: Props)
{
	const [report, setReport] = useState<IntegrityReportDto | null>(null);
	const [error, setError] = useState<string | null>(null);
	const { integrity } = passport;

	const verify = () =>
	{
		setError(null);
		fetchIntegrity(passport.serialNumber, rights).then(setReport, (reason: Error) => setError(reason.message));
	};

	return (
		<div className="space-y-3 text-sm">
			<div>
				<div className="text-xs text-slate-500">Hash dello snapshot ({integrity.hashAlgorithm})</div>
				<code className="block break-all font-mono text-[11px] text-slate-700">{integrity.snapshotHash}</code>
			</div>
			<div className="flex items-center gap-2">
				<span className={`h-2.5 w-2.5 rounded-full ${integrity.eventChainValid ? "bg-emerald-500" : "bg-red-500"}`} />
				{integrity.eventChainValid ? "Catena di hash degli eventi integra" : "Catena di hash degli eventi compromessa"}
			</div>
			<div className="text-xs text-slate-500">Ultimo aggiornamento: {formatDateTime(integrity.lastUpdatedAt)}</div>

			{hasRights(rights, Right.ReadAudit) && (
				<button onClick={verify} className="rounded-md bg-teal px-3 py-1.5 text-xs text-white hover:bg-teal-dark">
					Verifica completa (auditor)
				</button>
			)}
			{error && <p className="text-xs text-red-600">{error}</p>}
			{report && <Report report={report} />}
		</div>
	);
}

function Report({ report }: { report: IntegrityReportDto })
{
	return (
		<div className="space-y-2 rounded-md bg-slate-50 p-3 text-xs">
			<div>
				Eventi verificati: {report.eventChain.checked} —{" "}
				{report.eventChain.valid ? "✅ catena integra" : `❌ prima anomalia all'evento #${report.eventChain.firstBrokenEventId}`}
			</div>
			<ul className="space-y-0.5">
				{report.documents.map((document) => (
					<li key={document.versionId}>
						{document.valid ? "✅" : "❌"} {document.title} v{document.version}
					</li>
				))}
			</ul>
			<div>
				<div className="text-slate-500">Registro di notarizzazione (snapshot pubblicati):</div>
				<ul className="mt-1 space-y-0.5 font-mono text-[10px]">
					{report.snapshots.map((snapshot) => (
						<li key={snapshot.hash}>
							{formatDateTime(snapshot.firstPublishedAt)} · rights {snapshot.rights} · {shortHash(snapshot.hash)}
						</li>
					))}
				</ul>
			</div>
		</div>
	);
}