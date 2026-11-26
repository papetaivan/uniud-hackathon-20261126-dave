import type { DatabaseSync } from "node:sqlite";
import type { EventType, LifecycleStatus, NewEventDto, SourceSystem } from "../../shared/passport.ts";
import { Right } from "../../shared/rights.ts";
import { canonicalJson, sha256 } from "./hash.ts";

export const GENESIS_HASH = "0".repeat(64);

export type EventRow = {
	id: number;
	instance_id: number;
	type: EventType;
	occurred_at: string;
	recorded_at: string;
	actor: string;
	organization: string;
	source_system: SourceSystem;
	description: string;
	details: string | null;
	visibility: number;
	corrects_event_id: number | null;
	prev_hash: string;
	hash: string;
};

/** Status after an event; event types missing here leave the status unchanged */
const STATUS_AFTER: Partial<Record<EventType, LifecycleStatus>> = {
	production: "produced",
	assembly: "produced",
	test: "tested",
	release: "placed_on_market",
	shipment: "placed_on_market",
	installation: "installed",
	commissioning: "in_service",
	preventive_maintenance: "in_service",
	corrective_maintenance: "repaired",
	repair: "repaired",
	component_replacement: "repaired",
	transfer: "transferred",
	refurbishment: "refurbished",
	reuse: "refurbished",
	recall: "recalled",
	decommissioning: "decommissioned",
	disassembly: "decommissioned",
	recycling: "recycled",
};

function eventHash(prevHash: string, row: Omit<EventRow, "id" | "prev_hash" | "hash">): string
{
	return sha256(prevHash + canonicalJson(row));
}

/** Appends an event and links it into the instance hash chain */
export function appendEvent(
	db: DatabaseSync,
	instanceId: number,
	input: NewEventDto & { actor: string; organization: string; sourceSystem: SourceSystem },
	recordedAt: string,
): number
{
	const last = db.prepare("SELECT hash FROM events WHERE instance_id = ? ORDER BY id DESC LIMIT 1").get(instanceId) as
		| { hash: string }
		| undefined;
	const prevHash = last?.hash ?? GENESIS_HASH;
	const row = {
		instance_id: instanceId,
		type: input.type,
		occurred_at: input.occurredAt,
		recorded_at: recordedAt,
		actor: input.actor,
		organization: input.organization,
		source_system: input.sourceSystem,
		description: input.description,
		details: input.details ? JSON.stringify(input.details) : null,
		visibility: Right[input.visibility ?? "ReadPublic"],
		corrects_event_id: input.correctsEventId ?? null,
	};

	const result = db.prepare(`
		INSERT INTO events (instance_id, type, occurred_at, recorded_at, actor, organization, source_system, description,
			details, visibility, corrects_event_id, prev_hash, hash)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`).run(
		row.instance_id,
		row.type,
		row.occurred_at,
		row.recorded_at,
		row.actor,
		row.organization,
		row.source_system,
		row.description,
		row.details,
		row.visibility,
		row.corrects_event_id,
		prevHash,
		eventHash(prevHash, row),
	);
	return Number(result.lastInsertRowid);
}

export function loadEvents(db: DatabaseSync, instanceId: number): EventRow[]
{
	return db.prepare("SELECT * FROM events WHERE instance_id = ? ORDER BY id").all(instanceId) as EventRow[];
}

/** Id of the first event whose hash or link to the previous one does not match, null when the chain is intact */
export function findBrokenEvent(events: EventRow[]): number | null
{
	let prevHash = GENESIS_HASH;
	for (const { id, prev_hash, hash, ...row } of events)
	{
		if (prev_hash !== prevHash || hash !== eventHash(prevHash, row))
			return id;

		prevHash = hash;
	}
	return null;
}

export function correctedIds(events: EventRow[]): Set<number>
{
	return new Set(events.flatMap((event) => (event.corrects_event_id === null ? [] : [event.corrects_event_id])));
}

/** Status is derived from history, never stored: the latest status-changing event that was not corrected */
export function deriveStatus(events: EventRow[]): LifecycleStatus
{
	const corrected = correctedIds(events);
	const statuses = events
		.filter((event) => !corrected.has(event.id))
		.toSorted((a, b) => a.occurred_at.localeCompare(b.occurred_at))
		.flatMap((event) => STATUS_AFTER[event.type] ?? []);
	return statuses.at(-1) ?? "planned";
}