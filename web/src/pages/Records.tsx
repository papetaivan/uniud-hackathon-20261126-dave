import { useState } from "react";
import type { DocumentRowDto, LogEventDto, NotaryRecordDto } from "../../../shared/admin.ts";
import type { EventType, SourceSystem } from "../../../shared/passport.ts";
import { hasRights, Right, rightNames } from "../../../shared/rights.ts";
import {
	DOCUMENT_STATUS_LABELS,
	EVENT_LABELS,
	formatDate,
	formatDateTime,
	RIGHT_LABELS,
	SCOPE_LABELS,
	shortHash,
	SOURCE_LABELS,
} from "../labels.ts";
import { cell, Loader, PageHeader, Table, Tag, useApi } from "../ui.tsx";
import { DocumentUpload } from "./DocumentUpload.tsx";

const select = "rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm";

export function EventsPage()
{
	const events = useApi<LogEventDto[]>("/api/events");
	const [type, setType] = useState<EventType | "">("");
	const [source, setSource] = useState<SourceSystem | "">("");

	return (
		<>
			<PageHeader title="Eventi" subtitle="Registro append-only del ciclo di vita di tutti gli esemplari" />
			<div className="mb-4 flex flex-wrap gap-2">
				<select className={select} value={type} onChange={(event) => setType(event.target.value as EventType | "")}>
					<option value="">Tutti i tipi</option>
					{(Object.keys(EVENT_LABELS) as EventType[]).map((value) => <option key={value} value={value}>{EVENT_LABELS[value]}</option>)}
				</select>
				<select className={select} value={source} onChange={(event) => setSource(event.target.value as SourceSystem | "")}>
					<option value="">Tutte le fonti</option>
					{(Object.keys(SOURCE_LABELS) as SourceSystem[]).map((value) => <option key={value} value={value}>{SOURCE_LABELS[value]}</option>)}
				</select>
			</div>
			<Loader state={events}>
				{(list) => (
					<Table head={["#", "Data", "Esemplare", "Evento", "Attore", "Fonte", "Visibilità", "Hash"]}>
						{list.filter((event) => (!type || event.type === type) && (!source || event.sourceSystem === source)).map((event) => (
							<tr key={event.id} className={event.correctedByEventId ? "text-slate-400" : ""}>
								<td className={`${cell} font-mono text-xs`}>{event.id}</td>
								<td className={`${cell} whitespace-nowrap text-xs`}>{formatDateTime(event.occurredAt)}</td>
								<td className={cell}>
									<a href={`#/esemplari/${event.serial}`} className="font-mono text-xs text-teal-dark hover:underline">{event.serial}</a>
								</td>
								<td className={cell}>
									<div className={`font-medium ${event.correctedByEventId ? "line-through" : ""}`}>{EVENT_LABELS[event.type]}</div>
									<div className="text-xs text-slate-500">{event.description}</div>
									{event.correctsEventId && <Tag tone="amber">corregge #{event.correctsEventId}</Tag>}
									{event.correctedByEventId && <Tag>corretto da #{event.correctedByEventId}</Tag>}
								</td>
								<td className={`${cell} text-xs`}>{event.actor}<div className="text-slate-500">{event.organization}</div></td>
								<td className={cell}><Tag>{SOURCE_LABELS[event.sourceSystem]}</Tag></td>
								<td className={cell}><Tag tone={event.visibility === "ReadPublic" ? "green" : "indigo"}>{RIGHT_LABELS[event.visibility]}</Tag></td>
								<td className={`${cell} font-mono text-[10px] text-slate-400`} title={event.hash}>{shortHash(event.hash)}</td>
							</tr>
						))}
					</Table>
				)}
			</Loader>
		</>
	);
}

export function DocumentsPage({ rights }: { rights: number })
{
	const documents = useApi<DocumentRowDto[]>("/api/documents");

	return (
		<>
			<PageHeader title="Documenti" subtitle="Documenti versionati e loro applicabilità a modello, revisione, lotto o esemplare" />
			<Loader state={documents}>
				{(list) => (
					<>
						{hasRights(rights, Right.WriteDocuments) && <DocumentUpload documents={list} onPublished={documents.reload} />}
						<Table head={["Documento", "Versione", "Stato", "Si applica a", "Lingua", "Emesso", "Visibilità", "SHA-256"]}>
							{list.flatMap((document) =>
								document.versions.map((version, index) => (
									<tr key={version.id}>
										<td className={cell}>{index === 0 && <span className="font-medium">{document.title}</span>}</td>
										<td className={cell}>
											<a href={version.url} target="_blank" rel="noreferrer" className="font-mono text-teal-dark hover:underline">
												v{version.version}
											</a>
										</td>
										<td className={cell}><Tag tone={version.status === "current" ? "green" : "slate"}>{DOCUMENT_STATUS_LABELS[version.status]}</Tag></td>
										<td className={`${cell} text-xs`}>{SCOPE_LABELS[version.scope]} <span className="font-mono">{version.target}</span></td>
										<td className={`${cell} uppercase text-xs`}>{version.language}</td>
										<td className={`${cell} text-xs`}>
										{formatDate(version.issuedAt)}
										{version.publication && (
											<div className="text-slate-500" title={version.publication.reason}>{version.publication.username}: {version.publication.reason}</div>
										)}
									</td>
										<td className={cell}><Tag tone={version.visibility === "ReadPublic" ? "green" : "indigo"}>{RIGHT_LABELS[version.visibility]}</Tag></td>
										<td className={`${cell} font-mono text-[10px] text-slate-400`} title={version.hash}>{shortHash(version.hash)}</td>
									</tr>
								))
							)}
						</Table>
					</>
				)}
			</Loader>
		</>
	);
}

export function NotaryPage({ rights }: { rights: number })
{
	const records = useApi<NotaryRecordDto[]>("/api/notary");

	return (
		<>
			<PageHeader
				title="Registro di notarizzazione"
				subtitle="Hash degli snapshot pubblicati. Implementazione MVP: registro interno, sostituibile da TSA o ledger"
			/>
			{!hasRights(rights, Right.ReadAudit) && (
				<p className="mb-4 rounded-lg bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800">🔒 Serve il diritto «{RIGHT_LABELS.ReadAudit}»</p>
			)}
			<Loader state={records}>
				{(list) => (
					<Table head={["Pubblicato", "Risorsa", "Vista (diritti)", "Algoritmo", "Hash", "Editore"]}>
						{list.map((record) => (
							<tr key={record.hash}>
								<td className={`${cell} whitespace-nowrap text-xs`}>{formatDateTime(record.timestamp)}</td>
								<td className={cell}>
									{record.resourceType === "database_backup"
										? <span className="font-mono text-xs">{record.resourceId}</span>
										: <a href={`#/esemplari/${record.resourceId}`} className="font-mono text-xs text-teal-dark hover:underline">{record.resourceId}</a>}
									<div className="text-[11px] text-slate-500">{record.resourceType}</div>
								</td>
								<td className={`${cell} text-xs`}>
									{record.rights} <span className="text-slate-500">({rightNames(record.rights).map((name) => RIGHT_LABELS[name]).join(", ")})</span>
								</td>
								<td className={`${cell} text-xs`}>{record.hashAlgorithm}</td>
								<td className={`${cell} break-all font-mono text-[10px]`}>{record.hash}</td>
								<td className={`${cell} text-xs`}>{record.publisherId}</td>
							</tr>
						))}
					</Table>
				)}
			</Loader>
		</>
	);
}