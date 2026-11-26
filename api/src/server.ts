import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { randomUUID } from "node:crypto";
import type { LoginDto, NewUserDto, SessionDto, UserDto, UserUpdateDto } from "../../shared/accounts.ts";
import { EVENT_TYPES, type ErrorDto, type GroupPassportDto, type NewDocumentVersionDto, type NewEventDto } from "../../shared/passport.ts";
import { ALL_RIGHTS, hasRights, Right } from "../../shared/rights.ts";
import { createUser, deleteUser, findSessionUser, findUser, listUsers, SESSION_MAX_AGE, seedUsers, signIn, signOut, updateUser } from "./accounts.ts";
import type { NewInstanceDto } from "../../shared/admin.ts";
import { seedAttributes } from "./attributes.ts";
import { listAudit, recordAudit } from "./audit.ts";
import { scheduleBackups } from "./backup.ts";
import { evaluateCompliance, loadProfiles } from "./compliance.ts";
import { buildOverview, listDocuments, listEvents, listInstances, listModels, listNotaryRecords, listSources } from "./admin.ts";
import { openDatabase } from "./db.ts";
import { importErpSerials } from "./import/erp.ts";
import { checkTolomeo, syncTolomeoModels } from "./import/tolomeo.ts";
import { appendEvent, loadEvents } from "./events.ts";
import { createInstance, SERIAL_PATTERN } from "./instances.ts";
import { DOCUMENT_TYPES, MAX_DOCUMENT_BYTES, publishVersion } from "./documents.ts";
import { buildExport, buildIntegrityReport, buildLotPassport, buildModelPassport, buildPassport, findInstance } from "./passport.ts";
import { notarize } from "./notary.ts";
import { seed } from "./seed.ts";

const PORT = Number(process.env.PORT ?? 3000);
const BACKUP_HOURS = Number(process.env.BACKUP_INTERVAL_HOURS ?? 6);
const db = openDatabase(new URL("../passport.db", import.meta.url).pathname, seed);
seedUsers(db, new Date().toISOString());
seedAttributes(db);
const profiles = loadProfiles();
const app = Fastify({ logger: true, requestIdHeader: "x-correlation-id", genReqId: () => randomUUID() });

declare module "fastify"
{
	interface FastifyRequest
	{
		user: UserDto | null;
		/** Rights of the signed-in user; an anonymous request reads public data only */
		rights: number;
	}
}

app.decorateRequest("user", null);
app.decorateRequest("rights", Right.ReadPublic);

function sessionToken(request: FastifyRequest): string | undefined
{
	return request.headers.cookie?.match(/(?:^|;\s*)session=([^;]+)/)?.[1];
}

app.addHook("onRequest", async (request) =>
{
	const token = sessionToken(request);
	request.user = (token && findSessionUser(db, token, new Date())) || null;
	request.rights = request.user?.rights ?? Right.ReadPublic;
});

app.addHook("onRequest", async (request, reply) =>
{
	reply.header("X-Correlation-ID", request.id);
});

/** Audit trail: every write, every document download and every read by a signed-in user; anonymous reads of public data are not logged */
app.addHook("onResponse", async (request, reply) =>
{
	const route = request.routeOptions.url;
	const isProbe = request.method === "GET" && (route === "/api/health" || route === "/api/session");
	const isAudited = request.method !== "GET" || request.user !== null || route?.endsWith("/content");
	if (!route || isProbe || !isAudited)
		return;

	const params = request.params as { serial?: string; id?: number };
	const body = request.body as { serial?: string; username?: string } | undefined;
	recordAudit(db, {
		at: new Date().toISOString(),
		correlationId: request.id,
		user: request.user,
		action: `${request.method} ${route}`,
		resource: params.serial ?? params.id?.toString() ?? body?.serial ?? body?.username ?? null,
		status: reply.statusCode,
		ip: request.ip,
		userAgent: request.headers["user-agent"] ?? null,
	});
});

const serialParams = {
	type: "object",
	required: ["serial"],
	properties: { serial: { type: "string", pattern: SERIAL_PATTERN } },
} as const;

/** Optional ?rights= narrows the passport view below the session rights, e.g. the public view for a signed-in user; it never adds rights */
const rightsQuery = {
	type: "object",
	properties: { rights: { type: "integer", minimum: 0, maximum: ALL_RIGHTS } },
} as const;

type SerialRequest = { Params: { serial: string }; Querystring: { rights?: number } };

function viewRights(request: FastifyRequest<{ Querystring: { rights?: number } }>): number
{
	return request.rights & (request.query.rights ?? ALL_RIGHTS);
}

function error(message: string): ErrorDto
{
	return { error: message };
}

app.setErrorHandler((err: { validation?: unknown; message: string; statusCode?: number }, request, reply) =>
{
	if (err.validation)
		return reply.code(400).send(error(err.message));

	request.log.error(err);
	return reply.code(err.statusCode ?? 500).send(error(err.statusCode ? err.message : "Internal server error"));
});

app.get("/api/health", async () => ({ status: "ok", time: new Date().toISOString() }));

app.get("/api/session", async (request): Promise<SessionDto> => ({ user: request.user, rights: request.rights }));

const loginBody = {
	type: "object",
	required: ["username", "password"],
	additionalProperties: false,
	properties: { username: { type: "string", maxLength: 100 }, password: { type: "string", maxLength: 200 } },
} as const;

app.post<{ Body: LoginDto }>("/api/session", { schema: { body: loginBody } }, async (request, reply) =>
{
	const session = signIn(db, request.body.username, request.body.password, new Date());
	if (!session)
		return reply.code(401).send(error(`Wrong username or password for ${request.body.username}`));

	return reply
		.header("Set-Cookie", `session=${session.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_MAX_AGE}`)
		.send({ user: session.user, rights: session.user.rights } satisfies SessionDto);
});

app.delete("/api/session", async (request, reply) =>
{
	const token = sessionToken(request);
	if (token)
		signOut(db, token);

	return reply.header("Set-Cookie", "session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0").send({ user: null, rights: Right.ReadPublic } satisfies SessionDto);
});

app.get("/api/overview", async (request) => buildOverview(db, request.rights));
app.get("/api/instances", async (request) => listInstances(db, request.rights));
app.get("/api/models", async () => listModels(db));
app.get("/api/events", async (request) => listEvents(db, request.rights));
app.get("/api/documents", async (request) => listDocuments(db, request.rights));
app.get("/api/sources", async () => listSources(db));
app.get("/api/integrations/tolomeo", async () => checkTolomeo());

app.post("/api/integrations/tolomeo/sync", async (request, reply) =>
{
	if (!hasRights(request.rights, Right.ManageIntegrations))
		return reply.code(403).send(error("PMS synchronization requires the ManageIntegrations right"));

	return syncTolomeoModels(db);
});

app.get<{ Querystring: { resource?: string } }>(
	"/api/audit",
	{ schema: { querystring: { type: "object", properties: { resource: { type: "string", maxLength: 100 } } } } },
	async (request, reply) =>
	{
		if (!hasRights(request.rights, Right.ReadAudit))
			return reply.code(403).send(error("Audit log requires the ReadAudit right"));

		return listAudit(db, request.query.resource);
	},
);

const newInstanceBody = {
	type: "object",
	required: ["serial", "modelPmsId", "variant", "revision", "producedAt", "sourceSystem", "sourceRef"],
	additionalProperties: false,
	properties: {
		serial: { type: "string", pattern: SERIAL_PATTERN },
		modelPmsId: { type: "string", minLength: 1, maxLength: 100 },
		variant: { type: "string", minLength: 1, maxLength: 50 },
		revision: { type: "string", minLength: 1, maxLength: 50 },
		lot: { type: "string", minLength: 1, maxLength: 50 },
		plant: { type: "string", minLength: 1, maxLength: 100 },
		producedAt: { type: "string", format: "date" },
		sourceSystem: { type: "string", enum: ["PMS", "ERP", "MES", "FSM", "TOLOMEO"] },
		sourceRef: { type: "string", minLength: 1, maxLength: 200 },
	},
} as const;

/** Instances come from connected systems (ERP, MES, production line), hence the integrations right */
app.post<{ Body: NewInstanceDto }>("/api/instances", { schema: { body: newInstanceBody } }, async (request, reply) =>
{
	if (!hasRights(request.rights, Right.ManageIntegrations))
		return reply.code(403).send(error("Creating instances requires the ManageIntegrations right"));

	const outcome = createInstance(db, request.body, new Date().toISOString());
	if (outcome.result === "rejected")
		return reply.code(422).send(error(outcome.reason));

	return reply.code(outcome.result === "created" ? 201 : 200).send({ serial: request.body.serial, result: outcome.result });
});

app.addContentTypeParser("text/csv", { parseAs: "string" }, (_request, body, done) => done(null, body));

app.post<{ Body: string }>("/api/imports/erp", async (request, reply) =>
{
	if (!hasRights(request.rights, Right.ManageIntegrations))
		return reply.code(403).send(error("Importing ERP serials requires the ManageIntegrations right"));

	if (typeof request.body !== "string")
		return reply.code(415).send(error(`ERP import expects text/csv, got ${request.headers["content-type"]}`));

	return importErpSerials(db, request.body, new Date().toISOString());
});

app.get("/api/notary", async (request, reply) =>
{
	if (!hasRights(request.rights, Right.ReadAudit))
		return reply.code(403).send(error("Notary registry requires the ReadAudit right"));

	return listNotaryRecords(db);
});

async function servePassport(request: FastifyRequest<SerialRequest>, reply: FastifyReply)
{
	const instance = findInstance(db, request.params.serial);
	if (!instance)
		return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));

	const rights = viewRights(request);
	const passport = buildPassport(db, instance, rights);
	notarize(db, {
		resourceType: "passport_snapshot",
		resourceId: passport.serialNumber,
		hashAlgorithm: passport.integrity.hashAlgorithm,
		hashValue: passport.integrity.snapshotHash,
		rights,
		publisherId: passport.manufacturer.name,
		timestamp: new Date().toISOString(),
	});
	return passport;
}

const passportSchema = { schema: { params: serialParams, querystring: rightsQuery } };

app.get<SerialRequest>("/api/passports/:serial", passportSchema, servePassport);

/** The identifier URL in the QR code: the reverse proxy (Vite in development) sends JSON requests here and browsers to the page */
app.get<SerialRequest>("/p/:serial", passportSchema, servePassport);

type GroupRequest = { Params: { id: string }; Querystring: { rights?: number } };

const groupSchema = {
	schema: {
		params: { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[A-Za-z0-9-]{1,64}$" } } },
		querystring: rightsQuery,
	},
};

/** Model and lot passports: the identifier granularities above the single unit */
function serveGroupPassport(build: (id: string, rights: number) => GroupPassportDto | undefined)
{
	return async (request: FastifyRequest<GroupRequest>, reply: FastifyReply) =>
	{
		const passport = build(request.params.id, viewRights(request));
		if (!passport)
			return reply.code(404).send(error(`No passport for ${request.params.id}`));

		notarize(db, {
			resourceType: `${passport.granularity}_passport`,
			resourceId: passport.identifier,
			hashAlgorithm: passport.integrity.hashAlgorithm,
			hashValue: passport.integrity.snapshotHash,
			rights: passport.access.rights,
			publisherId: passport.manufacturer.name,
			timestamp: new Date().toISOString(),
		});
		return passport;
	};
}

const serveModelPassport = serveGroupPassport((pmsId, rights) => buildModelPassport(db, pmsId, rights));
const serveLotPassport = serveGroupPassport((code, rights) => buildLotPassport(db, code, rights));
app.get<GroupRequest>("/api/models/:id/passport", groupSchema, serveModelPassport);
app.get<GroupRequest>("/api/lots/:id/passport", groupSchema, serveLotPassport);
app.get<GroupRequest>("/p/model/:id", groupSchema, serveModelPassport);
app.get<GroupRequest>("/p/lot/:id", groupSchema, serveLotPassport);

app.get<SerialRequest>("/api/passports/:serial/export", passportSchema, async (request, reply) =>
{
	const instance = findInstance(db, request.params.serial);
	if (!instance)
		return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));

	const rights = viewRights(request);
	const exported = buildExport(db, instance, rights, request.user?.username ?? null, new Date().toISOString());
	notarize(db, {
		resourceType: "passport_export",
		resourceId: instance.serial,
		hashAlgorithm: "sha256",
		hashValue: exported.exportHash,
		rights,
		publisherId: exported.passport.manufacturer.name,
		timestamp: exported.exportedAt,
	});
	return reply.header("Content-Disposition", `attachment; filename="passport-${instance.serial}.json"`).send(exported);
});

app.get<SerialRequest>("/api/passports/:serial/events", { schema: { params: serialParams, querystring: rightsQuery } }, async (request, reply) =>
{
	const instance = findInstance(db, request.params.serial);
	if (!instance)
		return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));

	return buildPassport(db, instance, viewRights(request)).events;
});

app.get<SerialRequest>("/api/passports/:serial/documents", { schema: { params: serialParams, querystring: rightsQuery } }, async (request, reply) =>
{
	const instance = findInstance(db, request.params.serial);
	if (!instance)
		return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));

	return buildPassport(db, instance, viewRights(request)).documents;
});

app.get("/api/profiles", async () => profiles);

app.get<SerialRequest>("/api/passports/:serial/compliance", { schema: { params: serialParams } }, async (request, reply) =>
{
	if (!hasRights(request.rights, Right.ReadManufacturing))
		return reply.code(403).send(error("Profile validation requires the ReadManufacturing right"));

	const instance = findInstance(db, request.params.serial);
	if (!instance)
		return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));

	return evaluateCompliance(buildPassport(db, instance, ALL_RIGHTS), profiles, new Date().toISOString());
});

app.get<SerialRequest>("/api/passports/:serial/integrity", { schema: { params: serialParams } }, async (request, reply) =>
{
	if (!hasRights(request.rights, Right.ReadAudit))
		return reply.code(403).send(error("Integrity report requires the ReadAudit right"));

	const instance = findInstance(db, request.params.serial);
	if (!instance)
		return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));

	return buildIntegrityReport(db, instance);
});

const newEventBody = {
	type: "object",
	required: ["type", "occurredAt", "description"],
	additionalProperties: false,
	properties: {
		type: { type: "string", enum: EVENT_TYPES },
		occurredAt: { type: "string", format: "date-time" },
		description: { type: "string", minLength: 1, maxLength: 2000 },
		details: { type: "object", additionalProperties: { type: "string", maxLength: 500 }, maxProperties: 20 },
		visibility: { type: "string", enum: Object.keys(Right) },
		correctsEventId: { type: "integer", minimum: 1 },
	},
} as const;

app.post<SerialRequest & { Body: NewEventDto }>(
	"/api/passports/:serial/events",
	{ schema: { params: serialParams, body: newEventBody } },
	async (request, reply) =>
	{
		const { user } = request;
		if (!user || !hasRights(user.rights, Right.WriteEvents))
			return reply.code(403).send(error("Registering events requires the WriteEvents right"));

		const instance = findInstance(db, request.params.serial);
		if (!instance)
			return reply.code(404).send(error(`No product with serial number ${request.params.serial}`));

		const { correctsEventId } = request.body;
		const isOwnEvent = loadEvents(db, instance.id).some((event) => event.id === correctsEventId);
		if (correctsEventId !== undefined && !isOwnEvent)
			return reply.code(400).send(error(`Event ${correctsEventId} to correct does not belong to ${instance.serial}`));

		const author = { actor: user.name, organization: user.organization, sourceSystem: "TOLOMEO" as const };
		const id = appendEvent(db, instance.id, { ...request.body, ...author }, new Date().toISOString());
		return reply.code(201).send({ id });
	},
);

const idParams = { type: "object", required: ["id"], properties: { id: { type: "integer", minimum: 1 } } } as const;

app.get<{ Params: { id: number } }>(
	"/api/documents/versions/:id/content",
	{ schema: { params: idParams } },
	async (request, reply) =>
	{
		const version = db.prepare("SELECT visibility, mime_type, content, hash FROM document_versions WHERE id = ?").get(request.params.id) as
			| { visibility: number; mime_type: string; content: Uint8Array; hash: string }
			| undefined;
		if (!version)
			return reply.code(404).send(error(`No document version ${request.params.id}`));

		if (!hasRights(request.rights, version.visibility))
			return reply.code(403).send(error(`Document version ${request.params.id} is not visible with rights ${request.rights}`));

		return reply
			.header("Content-Type", version.mime_type.startsWith("text/") ? `${version.mime_type}; charset=utf-8` : version.mime_type)
			.header("X-Content-Type-Options", "nosniff")
			.header("X-Content-SHA256", version.hash)
			.send(Buffer.from(version.content));
	},
);

const newVersionBody = {
	type: "object",
	required: ["version", "language", "scope", "target", "visibility", "reason", "mimeType", "contentBase64"],
	additionalProperties: false,
	properties: {
		documentId: { type: "integer", minimum: 1 },
		title: { type: "string", minLength: 1, maxLength: 200 },
		type: { type: "string", pattern: "^[a-z_]{1,50}$" },
		version: { type: "string", pattern: "^[A-Za-z0-9.-]{1,20}$" },
		language: { type: "string", pattern: "^[a-z]{2}$" },
		scope: { type: "string", enum: ["model", "revision", "lot", "instance"] },
		target: { type: "string", minLength: 1, maxLength: 100 },
		visibility: { type: "string", enum: Object.keys(Right) },
		reason: { type: "string", minLength: 1, maxLength: 1000 },
		mimeType: { type: "string", enum: DOCUMENT_TYPES },
		contentBase64: { type: "string", minLength: 1 },
	},
} as const;

app.post<{ Body: NewDocumentVersionDto }>(
	"/api/documents/versions",
	{ schema: { body: newVersionBody }, bodyLimit: Math.ceil(MAX_DOCUMENT_BYTES * 4 / 3) + 64 * 1024 },
	async (request, reply) =>
	{
		const { user } = request;
		if (!user || !hasRights(user.rights, Right.WriteDocuments))
			return reply.code(403).send(error("Publishing documents requires the WriteDocuments right"));

		const outcome = publishVersion(db, request.body, user, new Date());
		if (outcome.result === "rejected")
			return reply.code(422).send(error(outcome.reason));

		return reply.code(201).send({ versionId: outcome.versionId });
	},
);

const userFields = {
	name: { type: "string", minLength: 1, maxLength: 200 },
	organization: { type: "string", minLength: 1, maxLength: 200 },
	rights: { type: "integer", minimum: 0, maximum: ALL_RIGHTS },
	password: { type: "string", minLength: 6, maxLength: 200 },
} as const;

const newUserBody = {
	type: "object",
	required: ["username", "name", "organization", "rights", "password"],
	additionalProperties: false,
	properties: { username: { type: "string", pattern: "^[a-z0-9._-]{3,40}$" }, ...userFields },
} as const;

const userUpdateBody = {
	type: "object",
	required: ["name", "organization", "rights"],
	additionalProperties: false,
	properties: userFields,
} as const;

/** User management needs ManageUsers; checked for every /api/users route */
app.register(async (users) =>
{
	users.addHook("onRequest", async (request, reply) =>
	{
		if (!hasRights(request.rights, Right.ManageUsers))
			return reply.code(request.user ? 403 : 401).send(error("User management requires the ManageUsers right"));

	});

	users.get("/api/users", async () => listUsers(db));

	users.post<{ Body: NewUserDto }>("/api/users", { schema: { body: newUserBody } }, async (request, reply) =>
	{
		const id = createUser(db, request.body, new Date().toISOString());
		if (id === null)
			return reply.code(409).send(error(`Username ${request.body.username} is already taken`));

		return reply.code(201).send(findUser(db, id));
	});

	users.put<{ Params: { id: number }; Body: UserUpdateDto }>("/api/users/:id", { schema: { params: idParams, body: userUpdateBody } }, async (request, reply) =>
	{
		const { id } = request.params;
		if (!findUser(db, id))
			return reply.code(404).send(error(`No user ${id}`));

		// Hence at least one account can always manage users
		if (id === request.user!.id && !hasRights(request.body.rights, Right.ManageUsers))
			return reply.code(400).send(error(`User ${id} cannot remove ManageUsers from their own account`));

		updateUser(db, id, request.body);
		return findUser(db, id);
	});

	users.delete<{ Params: { id: number } }>("/api/users/:id", { schema: { params: idParams } }, async (request, reply) =>
	{
		const { id } = request.params;
		if (!findUser(db, id))
			return reply.code(404).send(error(`No user ${id}`));

		if (id === request.user!.id)
			return reply.code(400).send(error(`User ${id} cannot delete their own account`));

		deleteUser(db, id);
		return reply.code(204).send();
	});
});

await app.listen({ port: PORT, host: "127.0.0.1" });
scheduleBackups(db, new URL("../backups", import.meta.url).pathname, BACKUP_HOURS * 60 * 60 * 1000, app.log);