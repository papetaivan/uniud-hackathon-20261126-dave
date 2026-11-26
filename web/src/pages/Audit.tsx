import type { AuditRecordDto } from "../../../shared/admin.ts";
import { hasRights, Right } from "../../../shared/rights.ts";
import { formatDateTime, RIGHT_LABELS } from "../labels.ts";
import { cell, Loader, PageHeader, Table, Tag, useApi } from "../ui.tsx";

export function AuditPage({ rights }: { rights: number })
{
	const records = useApi<AuditRecordDto[]>("/api/audit");

	return (
		<>
			<PageHeader
				title="Audit"
				subtitle="Scritture, download e letture di utenti autenticati; il registro non si modifica né si cancella"
			/>
			{!hasRights(rights, Right.ReadAudit) && (
				<p className="mb-4 rounded-lg bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800">🔒 Serve il diritto «{RIGHT_LABELS.ReadAudit}»</p>
			)}
			<Loader state={records}>
				{(list) => (
					<Table head={["Quando", "Utente", "Azione", "Risorsa", "Esito", "Correlation ID", "Origine"]}>
						{list.map((record) => (
							<tr key={record.id}>
								<td className={`${cell} whitespace-nowrap text-xs`}>{formatDateTime(record.at)}</td>
								<td className={`${cell} text-xs`}>
									{record.username ?? <span className="text-slate-400">anonimo</span>}
									{record.organization && <div className="text-slate-500">{record.organization}</div>}
								</td>
								<td className={`${cell} font-mono text-xs`}>{record.action}</td>
								<td className={`${cell} font-mono text-xs`}>{record.resource ?? "—"}</td>
								<td className={cell}><Tag tone={record.status < 400 ? "green" : "red"}>{record.status}</Tag></td>
								<td className={`${cell} font-mono text-[10px] text-slate-400`}>{record.correlationId}</td>
								<td className={`${cell} text-xs text-slate-500`}>{record.ip}</td>
							</tr>
						))}
					</Table>
				)}
			</Loader>
		</>
	);
}