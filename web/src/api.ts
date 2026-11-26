import type { LoginDto, NewUserDto, SessionDto, UserDto, UserUpdateDto } from "../../shared/accounts.ts";
import type { ErrorDto, Granularity, IntegrityReportDto, NewDocumentVersionDto, NewEventDto, PassportDto } from "../../shared/passport.ts";

export class ApiError extends Error
{
	readonly status: number;

	constructor(status: number, message: string)
	{
		super(message);
		this.status = status;
	}
}

async function request<T>(url: string, init?: RequestInit): Promise<T>
{
	const response = await fetch(url, init);
	if (!response.ok)
	{
		const body = (await response.json().catch(() => ({ error: response.statusText }))) as ErrorDto;
		throw new ApiError(response.status, body.error);
	}
	return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

function sendJson<T>(url: string, method: string, body: unknown): Promise<T>
{
	return request(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

/** `rights` narrows the view below the session rights, e.g. the public view */
export function passportUrl(serial: string, rights?: number): string
{
	const url = `/api/passports/${encodeURIComponent(serial)}`;
	return rights === undefined ? url : `${url}?rights=${rights}`;
}

/** Model or lot passport; `rights` narrows the view as for an instance */
export function groupPassportUrl(granularity: Exclude<Granularity, "instance">, id: string, rights?: number): string
{
	const url = `/api/${granularity === "model" ? "models" : "lots"}/${encodeURIComponent(id)}/passport`;
	return rights === undefined ? url : `${url}?rights=${rights}`;
}

export function publishDocumentVersion(version: NewDocumentVersionDto): Promise<{ versionId: number }>
{
	return sendJson("/api/documents/versions", "POST", version);
}

export function fetchPassport(serial: string): Promise<PassportDto>
{
	return request(passportUrl(serial));
}

export function fetchIntegrity(serial: string): Promise<IntegrityReportDto>
{
	return request(`/api/passports/${encodeURIComponent(serial)}/integrity`);
}

export function postEvent(serial: string, event: NewEventDto): Promise<{ id: number }>
{
	return sendJson(`/api/passports/${encodeURIComponent(serial)}/events`, "POST", event);
}

export function login(credentials: LoginDto): Promise<SessionDto>
{
	return sendJson("/api/session", "POST", credentials);
}

export function logout(): Promise<SessionDto>
{
	return request("/api/session", { method: "DELETE" });
}

export function createUser(user: NewUserDto): Promise<UserDto>
{
	return sendJson("/api/users", "POST", user);
}

export function updateUser(id: number, update: UserUpdateDto): Promise<UserDto>
{
	return sendJson(`/api/users/${id}`, "PUT", update);
}

export function deleteUser(id: number): Promise<void>
{
	return request(`/api/users/${id}`, { method: "DELETE" });
}