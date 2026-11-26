import type { EventDto } from "../../shared/passport.ts";
import { EVENT_LABELS, formatDateTime, RIGHT_LABELS, shortHash, SOURCE_LABELS } from "./labels.ts";

export function Timeline({ events }: { events: EventDto[] })
{
	if (events.length === 0)
		return <p className="text-sm text-slate-500">Nessun evento visibile con i diritti attuali.</p>;

	return (
		<ol className="relative ml-2 border-l-2 border-slate-200">
			{events.map((event) => (
				<TimelineItem key={event.id} event={event} />
			))}
		</ol>
	);
}

function TimelineItem({ event }: { event: EventDto })
{
	const isCorrected = event.correctedByEventId !== null;
	const isCorrection = event.correctsEventId !== null;
	const isRecordedLate = event.recordedAt !== event.occurredAt;

	return (
		<li id={`event-${event.id}`} className="relative mb-5 ml-5 last:mb-0">
			<span
				className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white ${
					isCorrected ? "bg-slate-300" : isCorrection ? "bg-amber-500" : "bg-teal"
				}`}
			/>
			<div className={isCorrected ? "opacity-60" : ""}>
				<div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
					<span className={`font-medium ${isCorrected ? "line-through" : ""}`}>{EVENT_LABELS[event.type]}</span>
					<span className="text-xs text-slate-500">{formatDateTime(event.occurredAt)}</span>
					<span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{SOURCE_LABELS[event.sourceSystem]}</span>
					{event.visibility !== "ReadPublic" && (
						<span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] text-indigo-700">🔒 {RIGHT_LABELS[event.visibility]}</span>
					)}
					{isCorrection && (
						<a href={`#event-${event.correctsEventId}`} className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-700">
							Correzione dell'evento #{event.correctsEventId}
						</a>
					)}
					{isCorrected && (
						<a href={`#event-${event.correctedByEventId}`} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
							Corretto dall'evento #{event.correctedByEventId}
						</a>
					)}
				</div>
				<p className="mt-1 text-sm">{event.description}</p>
				<p className="mt-0.5 text-xs text-slate-500">
					{event.actor} · {event.organization}
					{isRecordedLate && ` · registrato ${formatDateTime(event.recordedAt)}`}
				</p>
				{event.details && (
					<dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 rounded-md bg-slate-50 px-3 py-2 text-xs">
						{Object.entries(event.details).map(([key, value]) => (
							<div key={key} className="contents">
								<dt className="text-slate-500">{key}</dt>
								<dd>{value}</dd>
							</div>
						))}
					</dl>
				)}
				<p className="mt-1 font-mono text-[10px] text-slate-400" title={event.hash}>
					#{event.id} · sha256 {shortHash(event.hash)}
				</p>
			</div>
		</li>
	);
}