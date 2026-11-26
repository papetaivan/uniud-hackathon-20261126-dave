import type { DatabaseSync } from "node:sqlite";
import { isUtf8 } from "node:buffer";
import type { UserDto } from "../../shared/accounts.ts";
import type { DocumentScope, NewDocumentVersionDto } from "../../shared/passport.ts";
import { Right } from "../../shared/rights.ts";
import { sha256 } from "./hash.ts";

/** How a document version names what it applies to; a revision is VARIANT/REVISION */
export const TARGET_QUERIES: Record<DocumentScope, string> = {
	model: "SELECT id FROM models WHERE pms_id = ?",
	revision: `SELECT r.id FROM revisions r JOIN variants v ON v.id = r.variant_id WHERE v.code || '/' || r.code = ?`,
	lot: "SELECT id FROM lots WHERE code = ?",
	instance: "SELECT id FROM instances WHERE serial = ?",
};

/** Product a passport is built for; levels below its granularity are null */
export type ProductTarget = { model: number; revision: number | null; lot: number | null; instance: number | null };

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

/** Accepted types and the check that the content really is of that type; HTML and SVG are excluded, they could run scripts */
const CONTENT_CHECKS: Record<string, (content: Buffer) => boolean> = {
	"application/pdf": (content) => content.subarray(0, 5).toString("latin1") === "%PDF-",
	"image/png": (content) => content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
	"image/jpeg": (content) => content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
	"text/plain": (content) => isUtf8(content) && !content.includes(0),
};

export const DOCUMENT_TYPES = Object.keys(CONTENT_CHECKS);

export type PublishOutcome = { result: "published"; versionId: number } | { result: "rejected"; reason: string };

function rejected(reason: string): PublishOutcome
{
	return { result: "rejected", reason };
}

/**
 * Publishes a version after checking its type, size and target. The current version of the same document for the same
 * target becomes superseded; versions for other targets keep applying to the products they were issued for.
 */
export function publishVersion(db: DatabaseSync, input: NewDocumentVersionDto, publisher: UserDto, now: Date): PublishOutcome
{
	const content = Buffer.from(input.contentBase64, "base64");
	const check = CONTENT_CHECKS[input.mimeType];
	if (!check)
		return rejected(`Type ${input.mimeType} is not accepted, allowed: ${DOCUMENT_TYPES.join(", ")}`);

	if (content.length === 0 || content.length > MAX_DOCUMENT_BYTES)
		return rejected(`File of ${content.length} bytes, allowed from 1 byte to ${MAX_DOCUMENT_BYTES}`);

	if (!check(content))
		return rejected(`Content does not match the declared type ${input.mimeType}`);

	const targets = db.prepare(TARGET_QUERIES[input.scope]).all(input.target) as { id: number }[];
	if (targets.length !== 1)
		return rejected(`${input.scope} ${input.target} ${targets.length === 0 ? "does not exist" : `matches ${targets.length} records`}`);

	const isNewDocument = input.documentId === undefined;
	if (isNewDocument && (!input.title || !input.type))
		return rejected("A new document needs a title and a type");

	if (!isNewDocument && !db.prepare("SELECT 1 FROM documents WHERE id = ?").get(input.documentId!))
		return rejected(`Document ${input.documentId} does not exist`);

	if (!isNewDocument && db.prepare("SELECT 1 FROM document_versions WHERE document_id = ? AND version = ?").get(input.documentId!, input.version))
		return rejected(`Document ${input.documentId} already has version ${input.version}`);

	const targetId = targets[0].id;
	db.exec("BEGIN");
	try
	{
		const documentId = isNewDocument
			? Number(db.prepare("INSERT INTO documents (title, type) VALUES (?, ?)").run(input.title!, input.type!).lastInsertRowid)
			: input.documentId!;
		db.prepare(`
			UPDATE document_versions SET status = 'superseded'
			WHERE document_id = ? AND scope = ? AND target_id = ? AND status = 'current'
		`).run(documentId, input.scope, targetId);
		const versionId = Number(db.prepare(`
			INSERT INTO document_versions (document_id, version, status, language, issued_at, scope, target_id, visibility, mime_type,
				content, hash)
			VALUES (?, ?, 'current', ?, ?, ?, ?, ?, ?, ?, ?)
		`).run(documentId, input.version, input.language, now.toISOString(), input.scope, targetId, Right[input.visibility],
			input.mimeType, content, sha256(content)).lastInsertRowid);
		db.prepare(`
			INSERT INTO document_publications (version_id, user_id, username, organization, reason, published_at) VALUES (?, ?, ?, ?, ?, ?)
		`).run(versionId, publisher.id, publisher.username, publisher.organization, input.reason, now.toISOString());
		db.exec("COMMIT");
		return { result: "published", versionId };
	}
	catch (error)
	{
		db.exec("ROLLBACK");
		throw error;
	}
}