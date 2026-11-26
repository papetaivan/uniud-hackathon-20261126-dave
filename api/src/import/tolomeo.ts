import type { DatabaseSync } from "node:sqlite";
import type { TolomeoStatusDto } from "../../../shared/admin.ts";

const INSTANCE = process.env.TOLOMEO_INSTANCE || "tolomeo-devel.io";
const API_URL = `https://apis.${INSTANCE}`;
const AUTH_URL = `https://accounts.${INSTANCE}`;
const MODELS_PATH = "/iot/models?offset=0&limit=100";

/** Model as returned by GET /iot/models (same fields as IotModel in the official tlm-cli) */
type PmsModel = { id: string; name?: string; description?: string; tags?: string[] };

type Session = { token: string; expiresAt: number };

let session: Session | null = null;

/** Ory Kratos API login, the flow tlm-cli uses: login flow → action URL → session token */
async function login(username: string, password: string): Promise<Session>
{
	const flow = await fetch(`${AUTH_URL}/auth/self-service/login/api`, {
		headers: { Accept: "application/json" },
		signal: AbortSignal.timeout(10_000),
	});
	if (!flow.ok)
		throw new Error(`ToloMEO login flow at ${AUTH_URL} answered HTTP ${flow.status}`);

	const { ui } = (await flow.json()) as { ui: { action: string } };
	const response = await fetch(ui.action, {
		method: "POST",
		headers: { Accept: "application/json", "Content-Type": "application/json" },
		body: JSON.stringify({ identifier: username, password, method: "password" }),
		signal: AbortSignal.timeout(10_000),
	});
	if (!response.ok)
	{
		const failure = (await response.json().catch(() => null)) as { ui?: { messages?: { text: string }[] } } | null;
		const reason = failure?.ui?.messages?.map((message) => message.text).join("; ") ?? "no details";
		throw new Error(`ToloMEO login for ${username} rejected with HTTP ${response.status}: ${reason}`);
	}

	const body = (await response.json()) as { session_token: string; session: { expires_at: string } };
	return { token: body.session_token, expiresAt: Date.parse(body.session.expires_at) };
}

/** Bearer token: TOLOMEO_TOKEN if set, otherwise a Kratos session from TOLOMEO_USERNAME / TOLOMEO_PASSWORD */
async function token(): Promise<{ value: string; source: TolomeoStatusDto["auth"] }>
{
	if (process.env.TOLOMEO_TOKEN)
		return { value: process.env.TOLOMEO_TOKEN, source: "token" };

	const username = process.env.TOLOMEO_USERNAME;
	const password = process.env.TOLOMEO_PASSWORD;
	if (!username || !password)
		return { value: "", source: "none" };

	const isExpired = !session || session.expiresAt - Date.now() < 60_000;
	if (isExpired)
		session = await login(username, password);

	return { value: session!.token, source: "login" };
}

async function fetchModels(): Promise<{ status: number; body: unknown; auth: TolomeoStatusDto["auth"] }>
{
	const { value, source } = await token();
	const response = await fetch(API_URL + MODELS_PATH, {
		headers: { Accept: "application/json", ...(value ? { Authorization: `Bearer ${value}` } : {}) },
		signal: AbortSignal.timeout(10_000),
	});
	return { status: response.status, body: await response.json().catch(() => null), auth: source };
}

function errorMessage(body: unknown): string
{
	return (body as { error?: { message?: string } } | null)?.error?.message ?? "Unexpected response";
}

async function loadModels(): Promise<{ status: TolomeoStatusDto; models: PmsModel[] }>
{
	const base = { apiUrl: API_URL, endpoint: MODELS_PATH, checkedAt: new Date().toISOString() };
	try
	{
		const { status, body, auth } = await fetchModels();
		if (status !== 200)
			return { status: { ...base, auth, httpStatus: status, ok: false, message: errorMessage(body), models: null }, models: [] };

		const models = (body as { models?: PmsModel[] }).models ?? [];
		return { status: { ...base, auth, httpStatus: status, ok: true, message: "Connessione riuscita", models: models.length }, models };
	}
	catch (error)
	{
		return { status: { ...base, auth: "none", httpStatus: null, ok: false, message: (error as Error).message, models: null }, models: [] };
	}
}

export async function checkTolomeo(): Promise<TolomeoStatusDto>
{
	return (await loadModels()).status;
}

/** Imports PMS models missing locally; each gets a default variant and revision until PMS variants are mapped */
export async function syncTolomeoModels(db: DatabaseSync): Promise<{ status: TolomeoStatusDto; imported: number }>
{
	const { status, models } = await loadModels();
	if (!status.ok)
		return { status, imported: 0 };

	const manufacturer = db.prepare("SELECT id FROM manufacturers ORDER BY id LIMIT 1").get() as { id: number };
	const exists = db.prepare("SELECT 1 FROM models WHERE pms_id = ?");
	const insertModel = db.prepare("INSERT INTO models (pms_id, manufacturer_id, name, family, description) VALUES (?, ?, ?, ?, ?)");
	const insertVariant = db.prepare("INSERT INTO variants (model_id, code, name) VALUES (?, 'STD', 'Standard')");
	const insertRevision = db.prepare("INSERT INTO revisions (variant_id, code, status, valid_from) VALUES (?, '1.0', 'approved', ?)");

	const fresh = models.filter((model) => !exists.get(model.id));
	for (const model of fresh)
	{
		const family = model.tags?.length ? model.tags.join(", ") : "ToloMEO PMS";
		const modelId = insertModel.run(model.id, manufacturer.id, model.name ?? model.id, family, model.description ?? "").lastInsertRowid;
		const variantId = insertVariant.run(modelId).lastInsertRowid;
		insertRevision.run(variantId, status.checkedAt.slice(0, 10));
	}
	return { status, imported: fresh.length };
}