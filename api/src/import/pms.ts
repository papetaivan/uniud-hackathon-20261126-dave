import type { DatabaseSync } from "node:sqlite";

/** Shape of the PMS model export; only this adapter knows it */
type PmsExport = {
	manufacturer: { name: string; country: string };
	models: {
		uuid: string;
		name: string;
		family: string;
		description: string;
		variants: {
			code: string;
			name: string;
			revisions: { code: string; status: string; validFrom: string; validTo: string | null }[];
		}[];
	}[];
};

/** PMS is the authoritative source of product definitions: model, variant, revision */
export function importPmsModels(db: DatabaseSync, data: PmsExport): void
{
	const manufacturerId = db.prepare("INSERT INTO manufacturers (name, country) VALUES (?, ?)")
		.run(data.manufacturer.name, data.manufacturer.country).lastInsertRowid;
	const insertModel = db.prepare(
		"INSERT INTO models (pms_id, manufacturer_id, name, family, description) VALUES (?, ?, ?, ?, ?)",
	);
	const insertVariant = db.prepare("INSERT INTO variants (model_id, code, name) VALUES (?, ?, ?)");
	const insertRevision = db.prepare(
		"INSERT INTO revisions (variant_id, code, status, valid_from, valid_to) VALUES (?, ?, ?, ?, ?)",
	);

	for (const model of data.models)
	{
		const modelId = insertModel.run(model.uuid, manufacturerId, model.name, model.family, model.description).lastInsertRowid;
		for (const variant of model.variants)
		{
			const variantId = insertVariant.run(modelId, variant.code, variant.name).lastInsertRowid;
			for (const revision of variant.revisions)
			{
				insertRevision.run(variantId, revision.code, revision.status, revision.validFrom, revision.validTo);
			}
		}
	}
}