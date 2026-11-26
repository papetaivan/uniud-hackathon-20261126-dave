import type { ErrorDto, IntegrityReportDto, NewEventDto, PassportDto } from "../../shared/passport.ts";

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
	return (await response.json()) as T;
}

export function passportUrl(serial: string, rights: number): string
{
	return `/api/passports/${encodeURIComponent(serial)}?rights=${rights}`;
}

export function fetchPassport(serial: string, rights: number): Promise<PassportDto>
{
	return request(passportUrl(serial, rights));
}

export function fetchIntegrity(serial: string, rights: number): Promise<IntegrityReportDto>
{
	return request(`/api/passports/${encodeURIComponent(serial)}/integrity?rights=${rights}`);
}

export function postEvent(serial: string, rights: number, event: NewEventDto): Promise<{ id: number }>
{
	return request(`/api/passports/${encodeURIComponent(serial)}/events?rights=${rights}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(event),
	});
}