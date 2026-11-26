import type { DatabaseSync } from "node:sqlite";
import type { TolomeoStatusDto } from "../../../shared/admin.ts";

const API_URL = process.env.TOLOMEO_API_URL || "https://apis.tolomeo-devel.io";
const TOKEN = process.env.TOLOMEO_TOKEN || "";
const MODELS_PATH = "/iot/models?offset=0&limit=100";

// TODO: Field names of the PMS model are an assumption (id/uuid, name, description): the API reference is not public, check against a real response
type PmsModel = { id?: string; uuid?: string; name?: string; description?: string };

async function fetchModels(): Promise<{ status: number; body: unknown }>
{
	const response = await fetch(API_URL + MODELS_PATH, {
		headers: { Accept: "application/json", ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) },
		signal: AbortSignal.timeout(10_000),
	});
	return { status: response.status, body: await response.json().catch(() => null) };
}

function modelList(body: unknown): PmsModel[]
{
	if (Array.isArray(body))
	{
		return body as PmsModel[];
	}

	const wrapped = body as { data?: unknown; items?: unknown; results?: unknown } | null;
	const list = wrapped?.data ?? wrapped?.items ?? wrapped?.results;
	return Array.isArray(list) ? (list as PmsModel[]) : [];
}

function errorMessage(body: unknown): string
{
	const error = (body as { error?: { message?: string } } | null)?.error;
	return error?.message ?? "Unexpected response";
}

export async function checkTolomeo(): Promise<TolomeoStatusDto>
{
	const base = { apiUrl: API_URL, endpoint: MODELS_PATH, tokenConfigured: TOKEN !== "", checkedAt: new Date().toISOString() };
	try
	{
		const { status, body } = await fetchModels();
		return status === 200
			? { ...base, httpStatus: status, ok: true, message: "Connessione riuscita", models: modelList(body).length }
			: { ...base, httpStatus: status, ok: false, message: errorMessage(body), models: null };
	}
	catch (error)
	{
		return { ...base, httpStatus: null, ok: false, message: (error as Error).message, models: null };
	}
}

/** Imports PMS models missing locally; each gets a default variant and revision until PMS variants are mapped */
export async function syncTolomeoModels(db: DatabaseSync): Promise<{ status: TolomeoStatusDto; imported: number }>
{
	const status = await checkTolomeo();
	if (!status.ok)
	{
		return { status, imported: 0 };
	}

	const { body } = await fetchModels();
	const manufacturer = db.prepare("SELECT id FROM manufacturers ORDER BY id LIMIT 1").get() as { id: number };
	const exists = db.prepare("SELECT 1 FROM models WHERE pms_id = ?");
	const insertModel = db.prepare(
		"INSERT INTO models (pms_id, manufacturer_id, name, family, description) VALUES (?, ?, ?, 'ToloMEO PMS', ?)",
	);
	const insertVariant = db.prepare("INSERT INTO variants (model_id, code, name) VALUES (?, 'STD', 'Standard')");
	const insertRevision = db.prepare("INSERT INTO revisions (variant_id, code, status, valid_from) VALUES (?, '1.0', 'approved', ?)");

	const fresh = modelList(body).filter((model) => (model.uuid ?? model.id) && !exists.get(model.uuid ?? model.id!));
	for (const model of fresh)
	{
		const modelId = insertModel.run(model.uuid ?? model.id!, manufacturer.id, model.name ?? "Senza nome", model.description ?? "").lastInsertRowid;
		const variantId = insertVariant.run(modelId).lastInsertRowid;
		insertRevision.run(variantId, status.checkedAt.slice(0, 10));
	}
	return { status, imported: fresh.length };
}