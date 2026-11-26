import { type FormEvent, useState } from "react";
import { EVENT_TYPES, type EventDto, type EventType } from "../../shared/passport.ts";
import { postEvent } from "./api.ts";
import { EVENT_LABELS } from "./labels.ts";

type Props = { serial: string; rights: number; events: EventDto[]; onSaved: () => void };

export function EventForm({ serial, rights, events, onSaved }: Props)
{
	const [type, setType] = useState<EventType>("preventive_maintenance");
	const [description, setDescription] = useState("");
	const [actor, setActor] = useState("Tecnico demo");
	const [organization, setOrganization] = useState("Centro Assistenza Friuli");
	const [correctsEventId, setCorrectsEventId] = useState("");
	const [error, setError] = useState<string | null>(null);

	const submit = (event: FormEvent) =>
	{
		event.preventDefault();
		setError(null);
		postEvent(serial, rights, {
			type,
			description,
			actor,
			organization,
			occurredAt: new Date().toISOString(),
			visibility: "ReadService",
			correctsEventId: correctsEventId ? Number(correctsEventId) : undefined,
		}).then(() =>
		{
			setDescription("");
			setCorrectsEventId("");
			onSaved();
		}, (reason: Error) => setError(reason.message));
	};

	const field = "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";

	return (
		<form onSubmit={submit} className="grid gap-2 sm:grid-cols-2">
			<select className={field} value={type} onChange={(e) => setType(e.target.value as EventType)}>
				{EVENT_TYPES.map((value) => (
					<option key={value} value={value}>{EVENT_LABELS[value]}</option>
				))}
			</select>
			<select className={field} value={correctsEventId} onChange={(e) => setCorrectsEventId(e.target.value)}>
				<option value="">Nuovo evento (non una correzione)</option>
				{events.filter((item) => item.correctedByEventId === null).map((item) => (
					<option key={item.id} value={item.id}>Corregge #{item.id} {EVENT_LABELS[item.type]}</option>
				))}
			</select>
			<input className={field} value={actor} onChange={(e) => setActor(e.target.value)} placeholder="Operatore" required />
			<input className={field} value={organization} onChange={(e) => setOrganization(e.target.value)} placeholder="Organizzazione" required />
			<input
				className={`${field} sm:col-span-2`}
				value={description}
				onChange={(e) => setDescription(e.target.value)}
				placeholder="Descrizione dell'intervento"
				required
			/>
			<div className="flex items-center gap-3 sm:col-span-2">
				<button className="rounded-md bg-teal px-4 py-1.5 text-sm text-white hover:bg-teal-dark">Registra evento</button>
				<span className="text-xs text-slate-500">Gli eventi non si modificano: una correzione è un nuovo evento collegato.</span>
			</div>
			{error && <p className="text-xs text-red-600 sm:col-span-2">{error}</p>}
		</form>
	);
}