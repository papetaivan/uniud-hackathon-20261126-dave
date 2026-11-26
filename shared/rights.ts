/**
 * Access rights as a bitmask: every right is one bit, a set of rights is their OR.
 * A new right is a new bit; existing masks keep their meaning.
 */
export const Right = {
	ReadPublic: 1,
	ReadOwner: 2,
	ReadService: 4,
	ReadManufacturing: 8,
	ReadAudit: 16,
	WriteEvents: 32,
	WriteDocuments: 64,
	ManageIntegrations: 128,
	ManageUsers: 256,
} as const;

export type RightName = keyof typeof Right;

export const ALL_RIGHTS = Object.values(Right).reduce((mask, bit) => mask | bit, 0);

/** Ready-made masks for typical actors; any other combination is valid too */
export const PRESETS = {
	public: Right.ReadPublic,
	owner: Right.ReadPublic | Right.ReadOwner,
	maintainer: Right.ReadPublic | Right.ReadOwner | Right.ReadService | Right.WriteEvents,
	auditor: Right.ReadPublic | Right.ReadOwner | Right.ReadService | Right.ReadManufacturing | Right.ReadAudit,
	manufacturer: ALL_RIGHTS,
} as const;

export type PresetName = keyof typeof PRESETS;

/** Whether the mask holds every bit the item requires */
export function hasRights(rights: number, required: number): boolean
{
	return (rights & required) === required;
}

export function rightNames(mask: number): RightName[]
{
	return (Object.keys(Right) as RightName[]).filter((name) => hasRights(mask, Right[name]));
}