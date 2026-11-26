import type { DatabaseSync } from "node:sqlite";
import type { UserDto } from "../../shared/accounts.ts";
import type { AuditRecordDto } from "../../shared/admin.ts";

export type AuditEntry = {
	at: string;
	correlationId: string;
	user: UserDto | null;
	action: string;
	resource: string | null;
	status: number;
	ip: string;
	userAgent: string | null;
};

const AUDIT_COLUMNS = `id, at, correlation_id AS correlationId, user_id AS userId, username, organization, action, resource, status, ip,
	user_agent AS userAgent`;

export function recordAudit(db: DatabaseSync, entry: AuditEntry): void
{
	db.prepare(`
		INSERT INTO audit_log (at, correlation_id, user_id, username, organization, action, resource, status, ip, user_agent)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`).run(
		entry.at,
		entry.correlationId,
		entry.user?.id ?? null,
		entry.user?.username ?? null,
		entry.user?.organization ?? null,
		entry.action,
		entry.resource,
		entry.status,
		entry.ip,
		entry.userAgent,
	);
}

/** Latest operations first, optionally only those on one resource (serial number, id or username) */
export function listAudit(db: DatabaseSync, resource?: string): AuditRecordDto[]
{
	return resource === undefined
		? db.prepare(`SELECT ${AUDIT_COLUMNS} FROM audit_log ORDER BY id DESC LIMIT 500`).all() as AuditRecordDto[]
		: db.prepare(`SELECT ${AUDIT_COLUMNS} FROM audit_log WHERE resource = ? ORDER BY id DESC`).all(resource) as AuditRecordDto[];
}