import { createHash } from "node:crypto";

export function sha256(data: string | Uint8Array): string
{
	return createHash("sha256").update(data).digest("hex");
}

/** JSON with sorted keys: equal data always gives an equal hash */
export function canonicalJson(value: unknown): string
{
	if (Array.isArray(value))
		return `[${value.map(canonicalJson).join(",")}]`;

	if (value === null || typeof value !== "object")
		return JSON.stringify(value);

	const entries = Object.entries(value)
		.filter(([, item]) => item !== undefined)
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
	return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
}