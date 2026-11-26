import { useState } from "react";
import type { InstanceRowDto, ModelTreeDto } from "../../../shared/admin.ts";
import type { LifecycleStatus, PassportDto } from "../../../shared/passport.ts";
import { passportUrl } from "../api.ts";
import { formatDate, formatDateTime, STATUS_LABELS } from "../labels.ts";
import { Passport } from "../Passport.tsx";
import { Card, cell, Loader, PageHeader, StatusBadge, Table, Tag, useApi } from "../ui.tsx";

export function ModelsPage()
{
	const models = useApi<ModelTreeDto[]>("/api/models");

	return (
		<>
			<PageHeader title="Modelli" subtitle="Definizioni di prodotto da ToloMEO PMS: modello → variante → revisione" />
			<Loader state={models}>
				{(list) => (
					<div className="space-y-5">
						{list.map((model) => (
							<Card key={model.pmsId}>
								<div className="flex flex-wrap items-start justify-between gap-3">
									<div>
										<div className="font-mono text-[11px] text-pink-600">{model.pmsId}</div>
										<h2 className="text-lg font-semibold">{model.name}</h2>
										<p className="text-sm text-slate-500">{model.family} · {model.manufacturer}</p>
										<p className="mt-1 max-w-2xl text-sm text-slate-600">{model.description}</p>
									</div>
									<a href="#/esemplari" className="rounded-full bg-teal/10 px-3 py-1 text-xs font-medium text-teal-dark">{model.instances} esemplari</a>
								</div>
								<div className="mt-4 grid gap-3 md:grid-cols-2">
									{model.variants.map((variant) => (
										<div key={variant.code} className="rounded-lg border border-slate-200 p-3">
											<div className="text-sm font-medium">{variant.code} <span className="font-normal text-slate-500">— {variant.name}</span></div>
											<ul className="mt-2 space-y-1.5">
												{variant.revisions.map((revision) => (
													<li key={revision.code} className="flex flex-wrap items-center gap-2 text-xs">
														<span className="font-mono font-medium">rev. {revision.code}</span>
														<Tag tone={revision.status === "approved" ? "green" : "slate"}>{revision.status}</Tag>
														<span className="text-slate-500">
															{formatDate(revision.validFrom)} → {revision.validTo ? formatDate(revision.validTo) : "in vigore"}
														</span>
														<span className="ml-auto text-slate-500">{revision.lots} lotti · {revision.instances} esemplari</span>
													</li>
												))}
											</ul>
										</div>
									))}
								</div>
							</Card>
						))}
					</div>
				)}
			</Loader>
		</>
	);
}

export function InstancesPage({ rights }: { rights: number })
{
	const instances = useApi<InstanceRowDto[]>(`/api/instances?rights=${rights}`);
	const [query, setQuery] = useState("");
	const [status, setStatus] = useState<LifecycleStatus | "">("");

	return (
		<>
			<PageHeader title="Esemplari" subtitle="Singoli prodotti fisici con numero di serie e passaporto" />
			<div className="mb-4 flex flex-wrap gap-2">
				<input
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					placeholder="Cerca seriale, lotto, modello…"
					className="w-72 rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm"
				/>
				<select
					value={status}
					onChange={(event) => setStatus(event.target.value as LifecycleStatus | "")}
					className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm"
				>
					<option value="">Tutti gli stati</option>
					{(Object.keys(STATUS_LABELS) as LifecycleStatus[]).map((value) => <option key={value} value={value}>{STATUS_LABELS[value]}</option>)}
				</select>
			</div>
			<Loader state={instances}>
				{(list) =>
				{
					const needle = query.trim().toLowerCase();
					const rows = list.filter((row) =>
						(!status || row.status === status)
						&& (!needle || [row.serial, row.model, row.lot ?? "", row.variant].some((value) => value.toLowerCase().includes(needle)))
					);
					return (
						<Table head={["Numero di serie", "Modello", "Variante / Rev.", "Lotto", "Prodotto il", "Stato", "Eventi", "Integrità"]}>
							{rows.map((row) => (
								<tr key={row.serial} className="cursor-pointer hover:bg-slate-50" onClick={() => (location.hash = `#/esemplari/${row.serial}`)}>
									<td className={`${cell} font-mono font-medium text-teal-dark`}>{row.serial}</td>
									<td className={cell}>{row.model}</td>
									<td className={cell}>{row.variant} · rev. {row.revision}</td>
									<td className={`${cell} font-mono text-xs`}>{row.lot ?? "—"}</td>
									<td className={cell}>{formatDate(row.producedAt)}</td>
									<td className={cell}><StatusBadge status={row.status} /></td>
									<td className={`${cell} text-xs text-slate-500`}>
										{row.events}
										{row.lastEventAt && <div>ultimo {formatDateTime(row.lastEventAt)}</div>}
									</td>
									<td className={cell}>{row.chainValid ? <Tag tone="green">✓ integra</Tag> : <Tag tone="red">⚠ alterata</Tag>}</td>
								</tr>
							))}
							{rows.length === 0 && (
								<tr><td colSpan={8} className={`${cell} text-center text-slate-500`}>Nessun esemplare trovato</td></tr>
							)}
						</Table>
					);
				}}
			</Loader>
		</>
	);
}

export function InstancePage({ serial, rights }: { serial: string; rights: number })
{
	const passport = useApi<PassportDto>(passportUrl(serial, rights));

	return (
		<>
			<div className="mb-4 text-sm">
				<a href="#/esemplari" className="text-teal-dark hover:underline">← Esemplari</a>
				<span className="text-slate-400"> / </span>
				<span className="font-mono">{serial}</span>
			</div>
			<Loader state={passport}>
				{(data) => <Passport passport={data} rights={rights} onChanged={passport.reload} />}
			</Loader>
		</>
	);
}