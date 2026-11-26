import { type ReactNode, useState } from "react";
import type { InstanceRowDto, ModelTreeDto } from "../../../shared/admin.ts";
import type { LifecycleStatus, PassportDto } from "../../../shared/passport.ts";
import { passportUrl } from "../api.ts";
import { formatDate, formatDateTime, STATUS_LABELS } from "../labels.ts";
import { Passport } from "../Passport.tsx";
import { Card, cell, Loader, PageHeader, StatusBadge, Table, Tag, useApi } from "../ui.tsx";

const FILTER_LABELS = { model: "Modello", variant: "Variante", revision: "Revisione", lot: "Lotto", status: "Stato" };

type FilterKey = keyof typeof FILTER_LABELS;

/** Narrowing of the instance list, kept in the hash query: `#/esemplari?model=…&variant=…&revision=…` */
export type InstanceFilter = Partial<Record<FilterKey, string>>;

export function instancesUrl(filter: InstanceFilter): string
{
	const query = new URLSearchParams(Object.entries(filter).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString();
	return query ? `#/esemplari?${query}` : "#/esemplari";
}

function readFilter(): InstanceFilter
{
	const params = new URLSearchParams(location.hash.split("?")[1]);
	return Object.fromEntries((Object.keys(FILTER_LABELS) as FilterKey[]).flatMap((key) => params.get(key) ? [[key, params.get(key)]] : []));
}

/** Link to the instance list narrowed by `filter`; stops the click so a clickable table row does not open the passport */
function FilterLink({ filter, className = "", children }: { filter: InstanceFilter; className?: string; children: ReactNode })
{
	return (
		<a href={instancesUrl(filter)} onClick={(event) => event.stopPropagation()} className={`hover:text-teal-dark hover:underline ${className}`}>
			{children}
		</a>
	);
}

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
										<h2 className="text-lg font-semibold"><FilterLink filter={{ model: model.name }}>{model.name}</FilterLink></h2>
										<p className="text-sm text-slate-500">{model.family} · {model.manufacturer}</p>
										<p className="mt-1 max-w-2xl text-sm text-slate-600">{model.description}</p>
									</div>
									<a href={instancesUrl({ model: model.name })} className="rounded-full bg-teal/10 px-3 py-1 text-xs font-medium text-teal-dark hover:bg-teal/20">
										{model.instances} esemplari →
									</a>
								</div>
								<div className="mt-4 grid gap-3 md:grid-cols-2">
									{model.variants.map((variant) => (
										<div key={variant.code} className="rounded-lg border border-slate-200 p-3">
											<FilterLink filter={{ model: model.name, variant: variant.code }} className="text-sm font-medium">
												{variant.code} <span className="font-normal text-slate-500">— {variant.name}</span>
											</FilterLink>
											<ul className="mt-2 space-y-0.5">
												{variant.revisions.map((revision) => (
													<li key={revision.code}>
														<a
															href={instancesUrl({ model: model.name, variant: variant.code, revision: revision.code })}
															className="-mx-1.5 flex flex-wrap items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-teal/5"
														>
															<span className="font-mono font-medium">rev. {revision.code}</span>
															<Tag tone={revision.status === "approved" ? "green" : "slate"}>{revision.status}</Tag>
															<span className="text-slate-500">
																{formatDate(revision.validFrom)} → {revision.validTo ? formatDate(revision.validTo) : "in vigore"}
															</span>
															<span className="ml-auto text-teal-dark">{revision.lots} lotti · {revision.instances} esemplari →</span>
														</a>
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

export function InstancesPage()
{
	const instances = useApi<InstanceRowDto[]>("/api/instances");
	const [query, setQuery] = useState("");
	const filter = readFilter();
	const activeKeys = Object.keys(filter) as FilterKey[];

	return (
		<>
			<PageHeader title="Esemplari" subtitle="Singoli prodotti fisici con numero di serie e passaporto" />
			<div className="mb-4 flex flex-wrap items-center gap-2">
				<input
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					placeholder="Cerca seriale, lotto, modello…"
					className="w-72 rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm"
				/>
				<select
					value={filter.status ?? ""}
					onChange={(event) => (location.hash = instancesUrl({ ...filter, status: event.target.value }))}
					className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm"
				>
					<option value="">Tutti gli stati</option>
					{(Object.keys(STATUS_LABELS) as LifecycleStatus[]).map((value) => <option key={value} value={value}>{STATUS_LABELS[value]}</option>)}
				</select>
				{activeKeys.map((key) => (
					<a
						key={key}
						href={instancesUrl({ ...filter, [key]: "" })}
						title="Rimuovi filtro"
						className="rounded-full bg-teal/10 px-3 py-1 text-xs text-teal-dark hover:bg-teal/20"
					>
						{FILTER_LABELS[key]}: <span className="font-medium">{key === "status" ? STATUS_LABELS[filter.status as LifecycleStatus] : filter[key]}</span> ✕
					</a>
				))}
				{activeKeys.length > 1 && <a href="#/esemplari" className="text-xs text-slate-500 hover:underline">Azzera filtri</a>}
			</div>
			<Loader state={instances}>
				{(list) =>
				{
					const needle = query.trim().toLowerCase();
					const rows = list.filter((row) =>
						activeKeys.every((key) => row[key] === filter[key])
						&& (!needle || [row.serial, row.model, row.lot ?? "", row.variant].some((value) => value.toLowerCase().includes(needle)))
					);
					return (
						<Table head={["Numero di serie", "Modello", "Variante / Rev.", "Lotto", "Prodotto il", "Stato", "Eventi", "Integrità"]}>
							{rows.map((row) => (
								<tr key={row.serial} className="cursor-pointer hover:bg-slate-50" onClick={() => (location.hash = `#/esemplari/${row.serial}`)}>
									<td className={`${cell} font-mono font-medium text-teal-dark`}>{row.serial}</td>
									<td className={cell}><FilterLink filter={{ model: row.model }}>{row.model}</FilterLink></td>
									<td className={cell}>
										<FilterLink filter={{ model: row.model, variant: row.variant }}>{row.variant}</FilterLink>
										{" · "}
										<FilterLink filter={{ model: row.model, variant: row.variant, revision: row.revision }}>rev. {row.revision}</FilterLink>
									</td>
									<td className={`${cell} font-mono text-xs`}>{row.lot ? <FilterLink filter={{ lot: row.lot }}>{row.lot}</FilterLink> : "—"}</td>
									<td className={cell}>{formatDate(row.producedAt)}</td>
									<td className={cell}><FilterLink filter={{ status: row.status }}><StatusBadge status={row.status} /></FilterLink></td>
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

export function InstancePage({ serial }: { serial: string })
{
	const passport = useApi<PassportDto>(passportUrl(serial));

	return (
		<>
			<div className="mb-4 text-sm">
				<a href="#/esemplari" className="text-teal-dark hover:underline">← Esemplari</a>
				<span className="text-slate-400"> / </span>
				<span className="font-mono">{serial}</span>
			</div>
			<Loader state={passport}>
				{(data) => <Passport passport={data} onChanged={passport.reload} />}
			</Loader>
		</>
	);
}