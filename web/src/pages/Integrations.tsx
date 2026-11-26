import { useState } from "react";
import type { ImportReportDto, SourceDto, TolomeoStatusDto } from "../../../shared/admin.ts";
import { hasRights, Right } from "../../../shared/rights.ts";
import { formatDateTime, RIGHT_LABELS, SOURCE_LABELS } from "../labels.ts";
import { Button, Card, cell, Loader, PageHeader, Table, Tag, useApi } from "../ui.tsx";

const AUTH_LABELS: Record<TolomeoStatusDto["auth"], string> = {
	login: "Ory Kratos, accesso con utente e password",
	token: "Token di sessione da .env.local",
	none: "Credenziali assenti: TOLOMEO_USERNAME e TOLOMEO_PASSWORD in .env.local",
};

const FILE_ADAPTERS = [
	{ name: "PMS export (JSON)", file: "api/data/pms-models.json", maps: "Modelli, varianti, revisioni" },
	{ name: "SAP ERP export (CSV)", file: "api/data/erp-serials.csv", maps: "Seriali, lotti, date di produzione, ordini" },
	{ name: "MES / Field Service (JSON)", file: "api/data/events.json", maps: "Eventi del ciclo di vita" },
];

function ErpImport({ canManage, onImported }: { canManage: boolean; onImported: () => void })
{
	const [report, setReport] = useState<ImportReportDto | null>(null);
	const [failure, setFailure] = useState<string | null>(null);

	const upload = async (file: File) =>
	{
		const response = await fetch("/api/imports/erp", { method: "POST", headers: { "Content-Type": "text/csv" }, body: await file.text() });
		const body = await response.json();
		setReport(response.ok ? body : null);
		setFailure(response.ok ? null : body.error);
		onImported();
	};

	return (
		<Card title="Importazione ERP · CSV">
			<p className="mb-3 text-xs text-slate-500">
				Formato SAP: <code>SERNR;MATNR_UUID;VARIANT;REVISION;CHARG;PROD_DATE;WERKS;AUFNR</code>. Reimportare lo stesso file non crea
				duplicati; le righe non valide vanno in quarantena con la causa, le altre vengono importate.
			</p>
			<input
				type="file"
				accept=".csv,text/csv"
				disabled={!canManage}
				onChange={(event) => event.target.files?.[0] && upload(event.target.files[0])}
				className="text-sm file:mr-3 file:rounded-full file:border-0 file:bg-teal file:px-4 file:py-1.5 file:text-white disabled:opacity-50"
			/>
			{!canManage && <span className="ml-2 text-xs text-slate-500">🔒 {RIGHT_LABELS.ManageIntegrations}</span>}
			{failure && <p className="mt-3 text-xs text-red-700">{failure}</p>}
			{report && (
				<div className="mt-3 space-y-2 text-sm">
					<div className="flex flex-wrap gap-2">
						<Tag tone="green">{report.created} creati</Tag>
						<Tag>{report.unchanged} già presenti</Tag>
						<Tag tone={report.rejected.length > 0 ? "red" : "slate"}>{report.rejected.length} in quarantena</Tag>
					</div>
					<ul className="space-y-1 text-xs text-red-700">
						{report.rejected.map((row) => <li key={row.line}>Riga {row.line}: {row.reason}</li>)}
					</ul>
				</div>
			)}
		</Card>
	);
}

export function IntegrationsPage({ rights }: { rights: number })
{
	const tolomeo = useApi<TolomeoStatusDto>("/api/integrations/tolomeo");
	const sources = useApi<SourceDto[]>("/api/sources");
	const [syncResult, setSyncResult] = useState<string | null>(null);
	const canManage = hasRights(rights, Right.ManageIntegrations);

	const sync = async () =>
	{
		setSyncResult("Sincronizzazione in corso…");
		const response = await fetch("/api/integrations/tolomeo/sync", { method: "POST" });
		const body = await response.json();
		setSyncResult(response.ok ? `${body.status.message}: ${body.imported} modelli importati` : body.error);
		tolomeo.reload();
		sources.reload();
	};

	return (
		<>
			<PageHeader title="Integrazioni" subtitle="Adapter verso i sistemi autorevoli: ogni fonte resta proprietaria dei propri dati" />
			<div className="grid gap-5 lg:grid-cols-2">
				<Card title="ToloMEO PMS · API live">
					<Loader state={tolomeo}>
						{(status) => (
							<div className="space-y-3 text-sm">
								<div className="flex items-center gap-2">
									<span className={`h-2.5 w-2.5 rounded-full ${status.ok ? "bg-emerald-500" : "bg-amber-500"}`} />
									<span className="font-medium">{status.ok ? "Connesso" : "Non autorizzato"}</span>
									{status.httpStatus && <Tag tone={status.ok ? "green" : "amber"}>HTTP {status.httpStatus}</Tag>}
								</div>
								<dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-xs">
									<dt className="text-slate-500">Endpoint</dt>
									<dd className="break-all font-mono">GET {status.apiUrl}{status.endpoint}</dd>
									<dt className="text-slate-500">Autenticazione</dt>
									<dd>{AUTH_LABELS[status.auth]}</dd>
									<dt className="text-slate-500">Risposta</dt>
									<dd>{status.message}</dd>
									<dt className="text-slate-500">Modelli remoti</dt>
									<dd>{status.models ?? "—"}</dd>
									<dt className="text-slate-500">Verificato</dt>
									<dd>{formatDateTime(status.checkedAt)}</dd>
								</dl>
								<div className="flex flex-wrap items-center gap-2 pt-1">
									<Button variant="ghost" onClick={tolomeo.reload}>Verifica connessione</Button>
									<Button onClick={sync} disabled={!canManage}>Sincronizza modelli</Button>
									{!canManage && <span className="text-xs text-slate-500">🔒 {RIGHT_LABELS.ManageIntegrations}</span>}
								</div>
								{syncResult && <p className="text-xs text-slate-600">{syncResult}</p>}
							</div>
						)}
					</Loader>
				</Card>

				<Card title="Adapter da file">
					<ul className="space-y-3">
						{FILE_ADAPTERS.map((adapter) => (
							<li key={adapter.file} className="flex items-start gap-3 text-sm">
								<span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" />
								<div>
									<div className="font-medium">{adapter.name}</div>
									<div className="text-xs text-slate-500">{adapter.maps}</div>
									<code className="text-[11px] text-slate-400">{adapter.file}</code>
								</div>
							</li>
						))}
					</ul>
					<p className="mt-4 text-xs text-slate-500">
						Il formato del fornitore resta nell'adapter: cambiare ERP o PMS significa cambiare solo l'adapter, non il dominio.
					</p>
				</Card>

				<ErpImport canManage={canManage} onImported={sources.reload} />
			</div>

			<h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wide text-slate-500">Fonti autorevoli</h2>
			<Loader state={sources}>
				{(list) => (
					<Table head={["Sistema", "Autorevole per", "Record", "Ultimo record"]}>
						{list.map((source) => (
							<tr key={source.system}>
								<td className={`${cell} font-medium`}>{SOURCE_LABELS[source.system]}</td>
								<td className={cell}>{source.authoritativeFor}</td>
								<td className={cell}>{source.records}</td>
								<td className={`${cell} text-xs`}>{source.lastRecordAt ? formatDateTime(source.lastRecordAt) : "—"}</td>
							</tr>
						))}
					</Table>
				)}
			</Loader>
		</>
	);
}