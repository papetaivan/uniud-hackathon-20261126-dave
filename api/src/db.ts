import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";

const SCHEMA = `
CREATE TABLE manufacturers (
	id INTEGER PRIMARY KEY,
	name TEXT NOT NULL,
	country TEXT NOT NULL
);

CREATE TABLE models (
	id INTEGER PRIMARY KEY,
	pms_id TEXT NOT NULL UNIQUE,
	manufacturer_id INTEGER NOT NULL REFERENCES manufacturers(id),
	name TEXT NOT NULL,
	family TEXT NOT NULL,
	description TEXT NOT NULL
);

CREATE TABLE variants (
	id INTEGER PRIMARY KEY,
	model_id INTEGER NOT NULL REFERENCES models(id),
	code TEXT NOT NULL,
	name TEXT NOT NULL,
	UNIQUE (model_id, code)
);

CREATE TABLE revisions (
	id INTEGER PRIMARY KEY,
	variant_id INTEGER NOT NULL REFERENCES variants(id),
	code TEXT NOT NULL,
	status TEXT NOT NULL CHECK (status IN ('draft', 'approved', 'withdrawn', 'obsolete')),
	valid_from TEXT NOT NULL,
	valid_to TEXT,
	UNIQUE (variant_id, code)
);

CREATE TABLE lots (
	id INTEGER PRIMARY KEY,
	revision_id INTEGER NOT NULL REFERENCES revisions(id),
	code TEXT NOT NULL UNIQUE,
	produced_at TEXT NOT NULL,
	plant TEXT NOT NULL
);

-- Model and variant come from the revision: one source, nothing to keep in sync
CREATE TABLE instances (
	id INTEGER PRIMARY KEY,
	serial TEXT NOT NULL,
	revision_id INTEGER NOT NULL REFERENCES revisions(id),
	lot_id INTEGER REFERENCES lots(id),
	produced_at TEXT NOT NULL,
	source_system TEXT NOT NULL,
	source_ref TEXT NOT NULL,
	created_at TEXT NOT NULL,
	UNIQUE (serial)
);

CREATE TABLE events (
	id INTEGER PRIMARY KEY,
	instance_id INTEGER NOT NULL REFERENCES instances(id),
	type TEXT NOT NULL,
	occurred_at TEXT NOT NULL,
	recorded_at TEXT NOT NULL,
	actor TEXT NOT NULL,
	organization TEXT NOT NULL,
	source_system TEXT NOT NULL,
	description TEXT NOT NULL,
	details TEXT,
	visibility INTEGER NOT NULL,
	corrects_event_id INTEGER REFERENCES events(id),
	prev_hash TEXT NOT NULL,
	hash TEXT NOT NULL
);

CREATE TRIGGER events_no_update BEFORE UPDATE ON events
BEGIN
	SELECT RAISE(ABORT, 'events are append-only');
END;

CREATE TRIGGER events_no_delete BEFORE DELETE ON events
BEGIN
	SELECT RAISE(ABORT, 'events are append-only');
END;

CREATE TABLE documents (
	id INTEGER PRIMARY KEY,
	title TEXT NOT NULL,
	type TEXT NOT NULL
);

CREATE TABLE document_versions (
	id INTEGER PRIMARY KEY,
	document_id INTEGER NOT NULL REFERENCES documents(id),
	version TEXT NOT NULL,
	status TEXT NOT NULL CHECK (status IN ('current', 'superseded', 'withdrawn')),
	language TEXT NOT NULL,
	issued_at TEXT NOT NULL,
	scope TEXT NOT NULL CHECK (scope IN ('model', 'revision', 'lot', 'instance')),
	target_id INTEGER NOT NULL,
	visibility INTEGER NOT NULL,
	mime_type TEXT NOT NULL,
	content BLOB NOT NULL,
	hash TEXT NOT NULL,
	UNIQUE (document_id, version)
);

CREATE TABLE notary_records (
	hash_value TEXT PRIMARY KEY,
	resource_type TEXT NOT NULL,
	resource_id TEXT NOT NULL,
	hash_algorithm TEXT NOT NULL,
	rights INTEGER NOT NULL,
	publisher_id TEXT NOT NULL,
	timestamp TEXT NOT NULL
);
`;

/** Applied on every start: databases created before accounts existed get the tables too */
const ACCOUNTS_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
	id INTEGER PRIMARY KEY,
	username TEXT NOT NULL UNIQUE,
	name TEXT NOT NULL,
	organization TEXT NOT NULL,
	rights INTEGER NOT NULL,
	password_hash TEXT NOT NULL,
	created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
	token_hash TEXT PRIMARY KEY,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	expires_at TEXT NOT NULL
);
`;

/**
 * Applied on every start. The log keeps username and organization as they were at the time of the operation
 * and has no foreign key, so deleting a user does not touch their history.
 */
const AUDIT_SCHEMA = `
CREATE TABLE IF NOT EXISTS audit_log (
	id INTEGER PRIMARY KEY,
	at TEXT NOT NULL,
	correlation_id TEXT NOT NULL,
	user_id INTEGER,
	username TEXT,
	organization TEXT,
	action TEXT NOT NULL,
	resource TEXT,
	status INTEGER NOT NULL,
	ip TEXT NOT NULL,
	user_agent TEXT
);

CREATE TRIGGER IF NOT EXISTS audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN
	SELECT RAISE(ABORT, 'audit log is append-only');
END;

CREATE TRIGGER IF NOT EXISTS audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN
	SELECT RAISE(ABORT, 'audit log is append-only');
END;
`;

/** Applied on every start: who published a document version through the platform and why */
const PUBLICATIONS_SCHEMA = `
CREATE TABLE IF NOT EXISTS document_publications (
	version_id INTEGER PRIMARY KEY REFERENCES document_versions(id),
	user_id INTEGER NOT NULL,
	username TEXT NOT NULL,
	organization TEXT NOT NULL,
	reason TEXT NOT NULL,
	published_at TEXT NOT NULL
);
`;

/** Applied on every start: attributes beyond the base model, set at any level and inherited downwards */
const ATTRIBUTES_SCHEMA = `
CREATE TABLE IF NOT EXISTS product_attributes (
	id INTEGER PRIMARY KEY,
	scope TEXT NOT NULL CHECK (scope IN ('model', 'revision', 'lot', 'instance')),
	target_id INTEGER NOT NULL,
	key TEXT NOT NULL,
	value TEXT NOT NULL,
	unit TEXT,
	visibility INTEGER NOT NULL,
	source_system TEXT NOT NULL,
	UNIQUE (scope, target_id, key)
);
`;

/** Full structure in creation order, as written to schema.sql */
export const SCHEMA_SQL = [SCHEMA, ACCOUNTS_SCHEMA, AUDIT_SCHEMA, PUBLICATIONS_SCHEMA, ATTRIBUTES_SCHEMA].map(part => part.trim()).join("\n\n");

export function openDatabase(path: string, seed: (db: DatabaseSync) => void): DatabaseSync
{
	const isNew = !existsSync(path);
	const db = new DatabaseSync(path);
	db.exec("PRAGMA foreign_keys = ON");
	db.exec(ACCOUNTS_SCHEMA);
	db.exec(AUDIT_SCHEMA);
	db.exec(PUBLICATIONS_SCHEMA);
	db.exec(ATTRIBUTES_SCHEMA);
	if (!isNew)
		return db;

	db.exec("BEGIN");
	db.exec(SCHEMA);
	seed(db);
	db.exec("COMMIT");
	return db;
}