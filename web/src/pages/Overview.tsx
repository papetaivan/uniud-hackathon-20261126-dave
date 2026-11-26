import type { OverviewDto, SourceDto } from "../../../shared/admin.ts";
import { EVENT_LABELS, formatDateTime, SOURCE_LABELS, STATUS_LABELS } from "../labels.ts";
import { Card, Loader, PageHeader, Tag, useApi } from "../ui.tsx";
import { instancesUrl } from "./Catalog.tsx";

export function Overview()
{
	const overview = useApi<OverviewDto>("/api/overview");
	const sources = useApi<SourceDto[]>("/api/sources");

	return (
		<>
			<PageHeader title="Panoramica" subtitle="Stato della tracciabilità dei prodotti del tenant" />
			<Loader state={overview}>
				{(data) => (
					<div className="space-y-5">
						<div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
							{[
								["Modelli PMS", data.counts.models, "#/modelli"],
								["Revisioni", data.counts.revisions, "#/modelli"],
								["Lotti", data.counts.lots, "#/esemplari"],
								["Esemplari", data.counts.instances, "#/esemplari"],
								["Eventi visibili", data.counts.events, "#/eventi"],
								["Versioni documenti", data.counts.documentVersions, "#/documenti"],
							].map(([label, value, href]) => (
								<a key={label} href={String(href)} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 transition hover:ring-teal/40">
									<div className="text-3xl font-semibold text-slate-900">{value}</div>
									<div className="mt-1 text-xs text-slate-500">{label}</div>
								</a>
							))}
						</div>

						<div className="grid gap-5 lg:grid-cols-3">
							<Card title="Ultimi eventi" className="lg:col-span-2">
								<ul className="divide-y divide-slate-100">
									{data.recentEvents.map((event) => (
										<li key={event.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
											<span className="w-36 shrink-0 text-xs text-slate-500">{formatDateTime(event.occurredAt)}</span>
											<a href={`#/esemplari/${event.serial}`} className="font-mono text-xs text-teal-dark hover:underline">{event.serial}</a>
											<span className="font-medium">{EVENT_LABELS[event.type]}</span>
											<span className="flex-1 truncate text-slate-500">{event.description}</span>
											<Tag>{SOURCE_LABELS[event.sourceSystem]}</Tag>
										</li>
									))}
								</ul>
								{data.restrictedEvents > 0 && (
									<p className="mt-3 text-xs text-indigo-700">🔒 {data.restrictedEvents} eventi riservati non inclusi con i diritti attuali</p>
								)}
							</Card>

							<div className="space-y-5">
								<Card title="Integrità">
									{data.brokenChains.length === 0
										? (
											<div className="flex items-center gap-3">
												<span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-lg text-emerald-700">✓</span>
												<div className="text-sm">
													<div className="font-medium">Tutte le catene di eventi sono integre</div>
													<div className="text-xs text-slate-500">SHA-256 verificato su {data.counts.instances} esemplari</div>
												</div>
											</div>
										)
										: (
											<div className="text-sm text-red-700">
												<div className="font-medium">⚠ Catena compromessa</div>
												{data.brokenChains.map((serial) => (
													<a key={serial} href={`#/esemplari/${serial}`} className="block font-mono text-xs hover:underline">{serial}</a>
												))}
											</div>
										)}
								</Card>

								<Card title="Stato degli esemplari">
									<ul className="space-y-2">
										{data.statuses.map(({ status, instances }) => (
											<li key={status} className="text-sm">
												<a href={instancesUrl({ status })} className="block hover:text-teal-dark">
													<div className="flex justify-between"><span>{STATUS_LABELS[status]}</span><span className="text-slate-500">{instances}</span></div>
													<div className="mt-1 h-1.5 rounded-full bg-slate-100">
														<div className="h-1.5 rounded-full bg-teal" style={{ width: `${(instances / data.counts.instances) * 100}%` }} />
													</div>
												</a>
											</li>
										))}
									</ul>
								</Card>
							</div>
						</div>

						<Loader state={sources}>
							{(list) => (
								<Card title="Fonti dati" actions={<a href="#/integrazioni" className="text-xs text-teal-dark hover:underline">Integrazioni →</a>}>
									<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
										{list.map((source) => (
											<div key={source.system} className="rounded-lg bg-slate-50 p-3">
												<div className="font-medium">{SOURCE_LABELS[source.system]}</div>
												<div className="text-xs text-slate-500">{source.authoritativeFor}</div>
												<div className="mt-2 text-xs">{source.records} record</div>
											</div>
										))}
									</div>
								</Card>
							)}
						</Loader>
					</div>
				)}
			</Loader>
		</>
	);
}