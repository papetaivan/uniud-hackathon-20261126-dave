import type { DatabaseSync } from "node:sqlite";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import type { NewUserDto, UserDto, UserUpdateDto } from "../../shared/accounts.ts";
import { PRESETS, type PresetName } from "../../shared/rights.ts";
import { sha256 } from "./hash.ts";

const SESSION_DAYS = 7;
export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;

const USER_COLUMNS = "id, username, name, organization, rights, created_at AS createdAt";

/** Stored as `salt:key`, both hex */
function hashPassword(password: string): string
{
	const salt = randomBytes(16).toString("hex");
	return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

function verifyPassword(password: string, stored: string): boolean
{
	const [salt, key] = stored.split(":");
	return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(key, "hex"));
}

/** Demo accounts from `data/users.json`, created once while the user table is empty */
export function seedUsers(db: DatabaseSync, createdAt: string): void
{
	const { count } = db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
	if (count > 0)
		return;

	type SeedUser = Omit<NewUserDto, "rights"> & { preset: PresetName };
	const users = JSON.parse(readFileSync(new URL("../data/users.json", import.meta.url), "utf8")) as SeedUser[];
	for (const { preset, ...user } of users)
	{
		createUser(db, { ...user, rights: PRESETS[preset] }, createdAt);
	}
}

export function listUsers(db: DatabaseSync): UserDto[]
{
	return db.prepare(`SELECT ${USER_COLUMNS} FROM users ORDER BY username`).all() as UserDto[];
}

export function findUser(db: DatabaseSync, id: number): UserDto | undefined
{
	return db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`).get(id) as UserDto | undefined;
}

/** Returns the new user id, or null when the username is taken */
export function createUser(db: DatabaseSync, user: NewUserDto, createdAt: string): number | null
{
	const result = db.prepare(`
		INSERT INTO users (username, name, organization, rights, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT (username) DO NOTHING
	`).run(user.username, user.name, user.organization, user.rights, hashPassword(user.password), createdAt);
	return result.changes > 0 ? Number(result.lastInsertRowid) : null;
}

/** A new password signs the user out everywhere; rights apply to open sessions at once, since sessions read them from the user */
export function updateUser(db: DatabaseSync, id: number, update: UserUpdateDto): void
{
	db.prepare("UPDATE users SET name = ?, organization = ?, rights = ? WHERE id = ?").run(update.name, update.organization, update.rights, id);
	if (update.password === undefined)
		return;

	db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(update.password), id);
	db.prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
}

export function deleteUser(db: DatabaseSync, id: number): void
{
	db.prepare("DELETE FROM users WHERE id = ?").run(id);
}

/** Returns a new session token with its user, or null for a wrong username or password */
export function signIn(db: DatabaseSync, username: string, password: string, now: Date): { token: string; user: UserDto } | null
{
	const row = db.prepare(`SELECT ${USER_COLUMNS}, password_hash FROM users WHERE username = ?`).get(username) as
		| (UserDto & { password_hash: string })
		| undefined;
	if (!row || !verifyPassword(password, row.password_hash))
		return null;

	const { password_hash: _, ...user } = row;
	const token = randomBytes(32).toString("base64url");
	const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE * 1000).toISOString();
	db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(sha256(token), user.id, expiresAt);
	return { token, user };
}

export function signOut(db: DatabaseSync, token: string): void
{
	db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}

/** The database keeps only token hashes: a leaked database file does not open sessions */
export function findSessionUser(db: DatabaseSync, token: string, now: Date): UserDto | undefined
{
	return db.prepare(`
		SELECT ${USER_COLUMNS} FROM sessions JOIN users ON users.id = sessions.user_id
		WHERE token_hash = ? AND expires_at > ?
	`).get(sha256(token), now.toISOString()) as UserDto | undefined;
}