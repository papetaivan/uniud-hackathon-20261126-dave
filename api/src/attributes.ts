import type { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import type { AttributeDto, DocumentScope, SourceSystem } from "../../shared/passport.ts";
import { hasRights, Right, type RightName, rightNames } from "../../shared/rights.ts";
import { type ProductTarget, TARGET_QUERIES } from "./documents.ts";

const SPECIFICITY: DocumentScope[] = ["model", "revision", "lot", "instance"];

type AttributeRow = { scope: DocumentScope; key: string; value: string; unit: string | null; visibility: number; source_system: SourceSystem };

/**
 * Effective attributes of a product: a more specific level overrides the inherited value without touching the definition above.
 * Visibility applies to the effective value, so a restricted override never falls back to the public inherited one.
 */
export function loadAttributes(db: DatabaseSync, target: ProductTarget, rights: number): { visible: AttributeDto[]; restricted: number }
{
	const rows = db.prepare(`
		SELECT scope, key, value, unit, visibility, source_system FROM product_attributes
		WHERE (scope = 'model' AND target_id = $model) OR (scope = 'revision' AND target_id = $revision)
			OR (scope = 'lot' AND target_id = $lot) OR (scope = 'instance' AND target_id = $instance)
	`).all(target) as AttributeRow[];
	const effective = [...Map.groupBy(rows, (row) => row.key).values()]
		.map((candidates) => candidates.toSorted((a, b) => SPECIFICITY.indexOf(b.scope) - SPECIFICITY.indexOf(a.scope))[0])
		.toSorted((a, b) => a.key.localeCompare(b.key));
	const visible = effective.filter((row) => hasRights(rights, row.visibility));

	return {
		visible: visible.map((row) => ({
			key: row.key,
			value: row.value,
			unit: row.unit,
			scope: row.scope,
			visibility: rightNames(row.visibility)[0],
			sourceSystem: row.source_system,
		})),
		restricted: effective.length - visible.length,
	};
}

type SeedAttribute = Omit<AttributeDto, "scope" | "visibility"> & { appliesTo: Partial<Record<DocumentScope, string>>; visibility: RightName };

/** Demo attributes from `data/attributes.json`, created once while the table is empty */
export function seedAttributes(db: DatabaseSync): void
{
	const { count } = db.prepare("SELECT COUNT(*) AS count FROM product_attributes").get() as { count: number };
	if (count > 0)
	{
		return;
	}

	const attributes = JSON.parse(readFileSync(new URL("../data/attributes.json", import.meta.url), "utf8")) as SeedAttribute[];
	const insert = db.prepare(`
		INSERT INTO product_attributes (scope, target_id, key, value, unit, visibility, source_system) VALUES (?, ?, ?, ?, ?, ?, ?)
	`);
	for (const attribute of attributes)
	{
		const [scope, key] = Object.entries(attribute.appliesTo)[0] as [DocumentScope, string];
		const target = db.prepare(TARGET_QUERIES[scope]).get(key) as { id: number };
		insert.run(scope, target.id, attribute.key, attribute.value, attribute.unit, Right[attribute.visibility], attribute.sourceSystem);
	}
}