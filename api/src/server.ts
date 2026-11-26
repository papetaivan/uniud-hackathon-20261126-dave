import Fastify from "fastify";
import { EVENT_TYPES, type ErrorDto, type NewEventDto } from "../../shared/passport.ts";
import { ALL_RIGHTS, hasRights, Right } from "../../shared/rights.ts";
import { buildOverview, listDocuments, listEvents, listInstances, listModels, listNotaryRecords, listSources } from "./admin.ts";
import { openDatabase } from "./db.ts";
import { checkTolomeo, syncTolomeoModels } from "./import/tolomeo.ts";
import { appendEvent, loadEvents } from "./events.ts";
import { buildIntegrityReport, buildPassport, findInstance } from "./passport.ts";
import { notarize } from "./notary.ts";
import { seed } from "./seed.ts";

const PORT = Number(process.env.PORT ?? 3000);
const db = openDatabase(new URL("../passport.db", import.meta.url).pathname, seed);
const app = Fastify({ logger: true });

const serialParams = {
	type: "object",
	required: ["serial"],
	properties: { serial: { type: "string", pattern: "^[A-Za-z0-9-]{3,40}$" } },
} as const;

/**
 * Demo only: the client states its rights mask in ?rights=. A real deployment derives the mask
 * from an authenticated session or token; the filtering below stays the same.
 */
const rightsQuery = {
	type: "object",
	properties: { rights: { type: "integer", minimum: 0, maximum: ALL_RIGHTS, default: Right.ReadPublic } },
} as const;

type SerialRequest = { Params: { serial: string }; Querystring: { rights: number } };

function error(message: string): ErrorDto
{
	return { error: message };
}

app.setErrorHandler((err: { validation?: unknown; message: string; statusCode?: number }, request, reply) =>
{
	if (err.validation)
	{
		return reply.code(400).send(error(err.message));
	}

	request.log.error(err);
	return reply.code(err.statusCode ?? 500).send(error(err.statusCode ? err.message : "Internal server error"));
});

app.get("/api/health", async () => ({ status: "ok", time: new Date().toISOString() }));

type RightsRequest = { Querystring: { rights: number } };
const rightsSchema = { schema: { querystring: rightsQuery } };

app.get<RightsRequest>("/api/overview", rightsSchema, async (request) => buildOverview(db, request.query.rights));
app.get<RightsRequest>("/api/instances", rightsSchema, async (request) => listInstances(db, request.query.rights));
app.get("/api/models", async () => listModels(db));
app.get<RightsRequest>("/api/events", rightsSchema, async (request) => listEvents(db, request.query.rights));
app.get<RightsRequest>("/api/documents", rightsSchema, async (request) => listDocuments(db, request.query.rights));
app.get("/api/sources", async () => listSources(db));
app.get("/api/integrations/tolomeo", async () => checkTolomeo());

app.post<RightsRequest>("/api/integrations/tolomeo/sync", rightsSchema, async (request, reply) =>
{
	if (!hasRights(request.query.rights, Right.ManageIntegrations))
	{
		return reply.code(403).send(error("PMS synchronization requires the ManageIntegrations right"));
	}

	return syncTolomeoModels(db);
});

app.get<RightsRequest>("/api/notary", rightsSchema, async (request, reply) =>
{
	if (!hasRights(request.query.rights, Right.ReadAudit))
	{
		return reply.code(403).send(error("Notary registry requires the ReadAudit right"));
	}

	return listNotaryRecords(db);
});

app.get<SerialRequest>("/api/passports/:serial", { schema: { params: serialParams, querystring: rightsQuery } }, async (request, reply) =>
{
	const instance = findInstance(db, request.params.serial);
	if (!instance)
	{
		return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));
	}

	const passport = buildPassport(db, instance, request.query.rights);
	notarize(db, {
		resourceType: "passport_snapshot",
		resourceId: passport.serialNumber,
		hashAlgorithm: passport.integrity.hashAlgorithm,
		hashValue: passport.integrity.snapshotHash,
		rights: request.query.rights,
		publisherId: passport.manufacturer.name,
		timestamp: new Date().toISOString(),
	});
	return passport;
});

app.get<SerialRequest>("/api/passports/:serial/events", { schema: { params: serialParams, querystring: rightsQuery } }, async (request, reply) =>
{
	const instance = findInstance(db, request.params.serial);
	if (!instance)
	{
		return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));
	}

	return buildPassport(db, instance, request.query.rights).events;
});

app.get<SerialRequest>("/api/passports/:serial/documents", { schema: { params: serialParams, querystring: rightsQuery } }, async (request, reply) =>
{
	const instance = findInstance(db, request.params.serial);
	if (!instance)
	{
		return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));
	}

	return buildPassport(db, instance, request.query.rights).documents;
});

app.get<SerialRequest>("/api/passports/:serial/integrity", { schema: { params: serialParams, querystring: rightsQuery } }, async (request, reply) =>
{
	if (!hasRights(request.query.rights, Right.ReadAudit))
	{
		return reply.code(403).send(error("Integrity report requires the ReadAudit right"));
	}

	const instance = findInstance(db, request.params.serial);
	if (!instance)
	{
		return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));
	}

	return buildIntegrityReport(db, instance);
});

const newEventBody = {
	type: "object",
	required: ["type", "occurredAt", "actor", "organization", "description"],
	additionalProperties: false,
	properties: {
		type: { type: "string", enum: EVENT_TYPES },
		occurredAt: { type: "string", format: "date-time" },
		actor: { type: "string", minLength: 1, maxLength: 200 },
		organization: { type: "string", minLength: 1, maxLength: 200 },
		description: { type: "string", minLength: 1, maxLength: 2000 },
		details: { type: "object", additionalProperties: { type: "string", maxLength: 500 }, maxProperties: 20 },
		visibility: { type: "string", enum: Object.keys(Right) },
		correctsEventId: { type: "integer", minimum: 1 },
	},
} as const;

app.post<SerialRequest & { Body: NewEventDto }>(
	"/api/passports/:serial/events",
	{ schema: { params: serialParams, querystring: rightsQuery, body: newEventBody } },
	async (request, reply) =>
	{
		if (!hasRights(request.query.rights, Right.WriteEvents))
		{
			return reply.code(403).send(error("Registering events requires the WriteEvents right"));
		}

		const instance = findInstance(db, request.params.serial);
		if (!instance)
		{
			return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));
		}

		const { correctsEventId } = request.body;
		const isOwnEvent = loadEvents(db, instance.id).some((event) => event.id === correctsEventId);
		if (correctsEventId !== undefined && !isOwnEvent)
		{
			return reply.code(400).send(error(`Event ${correctsEventId} to correct does not belong to ${instance.serial}`));
		}

		const id = appendEvent(db, instance.id, { ...request.body, sourceSystem: "TOLOMEO" }, new Date().toISOString());
		return reply.code(201).send({ id });
	},
);

app.get<{ Params: { id: number }; Querystring: { rights: number } }>(
	"/api/documents/versions/:id/content",
	{
		schema: {
			params: { type: "object", required: ["id"], properties: { id: { type: "integer", minimum: 1 } } },
			querystring: rightsQuery,
		},
	},
	async (request, reply) =>
	{
		const version = db.prepare("SELECT visibility, mime_type, content, hash FROM document_versions WHERE id = ?").get(request.params.id) as
			| { visibility: number; mime_type: string; content: Uint8Array; hash: string }
			| undefined;
		if (!version)
		{
			return reply.code(404).send(error(`No document version ${request.params.id}`));
		}
		if (!hasRights(request.query.rights, version.visibility))
		{
			return reply.code(403).send(error(`Document version ${request.params.id} is not visible with rights ${request.query.rights}`));
		}

		return reply
			.header("Content-Type", `${version.mime_type}; charset=utf-8`)
			.header("X-Content-SHA256", version.hash)
			.send(Buffer.from(version.content));
	},
);

await app.listen({ port: PORT, host: "127.0.0.1" });