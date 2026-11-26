import type { DocumentScope, EventType, LifecycleStatus, SourceSystem } from "../../shared/passport.ts";
import { PRESETS, type PresetName, type RightName } from "../../shared/rights.ts";

export const EVENT_LABELS: Record<EventType, string> = {
	production: "Produzione",
	assembly: "Assemblaggio",
	test: "Collaudo",
	release: "Rilascio",
	shipment: "Spedizione",
	installation: "Installazione",
	commissioning: "Messa in servizio",
	inspection: "Ispezione",
	preventive_maintenance: "Manutenzione preventiva",
	corrective_maintenance: "Manutenzione correttiva",
	repair: "Riparazione",
	component_replacement: "Sostituzione componente",
	software_update: "Aggiornamento software",
	transfer: "Trasferimento",
	refurbishment: "Ricondizionamento",
	recall: "Richiamo",
	decommissioning: "Dismissione",
	disassembly: "Disassemblaggio",
	reuse: "Riutilizzo",
	recycling: "Riciclo",
};

export const STATUS_LABELS: Record<LifecycleStatus, string> = {
	planned: "Pianificato",
	produced: "Prodotto",
	tested: "Collaudato",
	placed_on_market: "Immesso sul mercato",
	installed: "Installato",
	in_service: "Operativo",
	under_maintenance: "In manutenzione",
	repaired: "Riparato",
	refurbished: "Ricondizionato",
	transferred: "Trasferito",
	recalled: "Richiamato",
	decommissioned: "Dismesso",
	recycled: "Riciclato",
};

export const RIGHT_LABELS: Record<RightName, string> = {
	ReadPublic: "Dati pubblici",
	ReadOwner: "Dati proprietario",
	ReadService: "Dati assistenza",
	ReadManufacturing: "Dati produzione",
	ReadAudit: "Verifica integrità",
	WriteEvents: "Registra eventi",
	WriteDocuments: "Pubblica documenti",
	ManageIntegrations: "Gestione integrazioni",
	ManageUsers: "Gestione utenti",
};

export const PRESET_LABELS: Record<PresetName, string> = {
	public: "Pubblico",
	owner: "Proprietario",
	maintainer: "Manutentore",
	auditor: "Auditor",
	manufacturer: "Produttore",
};

/** Name of the preset with exactly this mask, otherwise «Personalizzato» */
export function roleLabel(rights: number): string
{
	const preset = (Object.keys(PRESETS) as PresetName[]).find((name) => PRESETS[name] === rights);
	return preset ? PRESET_LABELS[preset] : "Personalizzato";
}

export const SOURCE_LABELS: Record<SourceSystem, string> = {
	PMS: "PMS",
	ERP: "ERP (SAP)",
	MES: "MES",
	FSM: "Field Service",
	TOLOMEO: "ToloMEO",
};

export const SCOPE_LABELS: Record<DocumentScope, string> = {
	model: "modello",
	revision: "revisione",
	lot: "lotto",
	instance: "esemplare",
};

export const DOCUMENT_STATUS_LABELS = {
	current: "Corrente",
	superseded: "Sostituita",
	withdrawn: "Ritirata",
} as const;

export function formatDate(iso: string): string
{
	return new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string): string
{
	return new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function shortHash(hash: string): string
{
	return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}