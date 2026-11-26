import { type FormEvent, useEffect, useState } from "react";
import type { PassportDto } from "../../shared/passport.ts";
import { PRESETS, type PresetName } from "../../shared/rights.ts";
import { passportUrl } from "./api.ts";
import { PRESET_LABELS } from "./labels.ts";
import { Passport } from "./Passport.tsx";
import { InstancePage, InstancesPage, ModelsPage } from "./pages/Catalog.tsx";
import { IntegrationsPage } from "./pages/Integrations.tsx";
import { Overview } from "./pages/Overview.tsx";
import { DocumentsPage, EventsPage, NotaryPage } from "./pages/Records.tsx";
import { RightsPanel } from "./RightsPanel.tsx";
import { Loader, useApi } from "./ui.tsx";

const ICONS = {
	overview: "M3 12l2-2 7-7 7 7 2 2M5 10v10h4v-6h6v6h4V10",
	models: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4",
	instances: "M4 6h16M4 10h16M4 14h16M4 18h16",
	events: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z",
	documents: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.6a1 1 0 01.7.3l5.4 5.4a1 1 0 01.3.7V19a2 2 0 01-2 2z",
	integrations: "M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4",
	notary: "M9 12l2 2 4-4m5.6-4A12 12 0 0112 3a12 12 0 01-8.6 3A12 12 0 003 9c0 5.6 3.8 10.3 9 11.6 5.2-1.3 9-6 9-11.6 0-1-.1-2-.4-3z",
};

const NAVIGATION = [
	{
		section: "Tracciabilità",
		items: [
			{ path: "", label: "Panoramica", icon: ICONS.overview },
			{ path: "modelli", label: "Modelli", icon: ICONS.models },
			{ path: "esemplari", label: "Esemplari", icon: ICONS.instances },
			{ path: "eventi", label: "Eventi", icon: ICONS.events },
			{ path: "documenti", label: "Documenti", icon: ICONS.documents },
		],
	},
	{
		section: "Sistema",
		items: [
			{ path: "integrazioni", label: "Integrazioni", icon: ICONS.integrations },
			{ path: "registro", label: "Notarizzazione", icon: ICONS.notary },
		],
	},
];

function Icon({ path }: { path: string })
{
	return (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0">
			<path d={path} />
		</svg>
	);
}

function useHashRoute(): string[]
{
	const [hash, setHash] = useState(location.hash);
	useEffect(() =>
	{
		const update = () => setHash(location.hash);
		addEventListener("hashchange", update);
		return () => removeEventListener("hashchange", update);
	}, []);
	return hash.replace(/^#\/?/, "").split("?")[0].split("/").filter(Boolean).map(decodeURIComponent);
}

function Page({ route, rights }: { route: string[]; rights: number })
{
	const [section, id] = route;
	switch (section)
	{
		case "modelli":
			return <ModelsPage />;
		case "esemplari":
			return id ? <InstancePage key={id} serial={id} rights={rights} /> : <InstancesPage rights={rights} />;
		case "eventi":
			return <EventsPage rights={rights} />;
		case "documenti":
			return <DocumentsPage rights={rights} />;
		case "integrazioni":
			return <IntegrationsPage rights={rights} />;
		case "registro":
			return <NotaryPage rights={rights} />;
		default:
			return <Overview rights={rights} />;
	}
}

function AccessMenu({ rights, onChange }: { rights: number; onChange: (rights: number) => void })
{
	const [isOpen, setIsOpen] = useState(false);
	const preset = (Object.keys(PRESETS) as PresetName[]).find((name) => PRESETS[name] === rights);

	return (
		<div className="relative">
			<button
				onClick={() => setIsOpen(!isOpen)}
				className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm shadow-sm ring-1 ring-slate-200 hover:ring-teal/50"
			>
				<span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal text-xs font-semibold text-white">
					{(preset ? PRESET_LABELS[preset] : "?")[0]}
				</span>
				<span>{preset ? PRESET_LABELS[preset] : "Personalizzato"}</span>
				<code className="text-xs text-slate-400">{rights}</code>
				<span className="rounded bg-amber-100 px-1.5 text-[10px] font-medium uppercase text-amber-800">demo</span>
			</button>
			{isOpen && (
				<div className="absolute right-0 z-20 mt-2 w-80 rounded-xl bg-navy p-4 shadow-xl">
					<RightsPanel rights={rights} onChange={onChange} />
				</div>
			)}
		</div>
	);
}

function Admin()
{
	const route = useHashRoute();
	const [rights, setRights] = useState<number>(PRESETS.manufacturer);
	const [serial, setSerial] = useState("");
	const [isMenuOpen, setIsMenuOpen] = useState(false);
	const current = route[0] ?? "";

	const search = (event: FormEvent) =>
	{
		event.preventDefault();
		if (serial.trim())
		{
			location.hash = `#/esemplari/${encodeURIComponent(serial.trim())}`;
		}
	};

	return (
		<div className="flex min-h-screen">
			<aside className={`fixed inset-y-0 left-0 z-30 w-64 shrink-0 bg-navy text-slate-300 transition-transform md:static md:translate-x-0 ${isMenuOpen ? "translate-x-0" : "-translate-x-full"}`}>
				<div className="px-6 pb-6 pt-7">
					<div className="text-3xl font-light italic tracking-tight text-white">
						<span className="text-teal">T</span>oloMEO
					</div>
					<div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Product Passport</div>
					<div className="mt-3 text-[11px] text-slate-500">Prototipo · DPP-ready</div>
				</div>
				<nav className="space-y-6 px-3">
					{NAVIGATION.map((group) => (
						<div key={group.section}>
							<div className="px-3 text-[11px] font-medium uppercase tracking-wider text-slate-500">{group.section}</div>
							<ul className="mt-2 space-y-0.5">
								{group.items.map((item) => (
									<li key={item.path}>
										<a
											href={`#/${item.path}`}
											onClick={() => setIsMenuOpen(false)}
											className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
												current === item.path ? "bg-navy-light text-white" : "hover:bg-navy-light/60 hover:text-white"
											}`}
										>
											<Icon path={item.icon} />
											{item.label}
										</a>
									</li>
								))}
							</ul>
						</div>
					))}
				</nav>
			</aside>
			{isMenuOpen && <div className="fixed inset-0 z-20 bg-black/30 md:hidden" onClick={() => setIsMenuOpen(false)} />}

			<div className="flex min-w-0 flex-1 flex-col">
				<header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-page/90 px-4 py-3 backdrop-blur sm:px-8">
					<button className="md:hidden" onClick={() => setIsMenuOpen(true)} aria-label="Menu">
						<Icon path={ICONS.instances} />
					</button>
					<form onSubmit={search} className="flex-1">
						<input
							value={serial}
							onChange={(event) => setSerial(event.target.value)}
							placeholder="Apri passaporto per numero di serie (es. VF300-000123)"
							className="w-full max-w-md rounded-full border border-slate-300 bg-white px-4 py-1.5 font-mono text-sm"
						/>
					</form>
					<AccessMenu rights={rights} onChange={setRights} />
				</header>
				<main className="flex-1 px-4 py-6 sm:px-8">
					<Page route={route} rights={rights} />
				</main>
				<footer className="px-8 pb-6 text-xs text-slate-400">
					Piattaforma di tracciabilità predisposta per il Digital Product Passport (DPP-ready); non costituisce dichiarazione di
					conformità al Regolamento (UE) 2024/1781. Il selettore dei diritti è una simulazione dimostrativa.
				</footer>
			</div>
		</div>
	);
}

/** Page opened by the QR code: public data only, no admin chrome, no account needed */
function PublicPassport({ serial }: { serial: string })
{
	const passport = useApi<PassportDto>(passportUrl(serial, PRESETS.public));

	return (
		<div className="min-h-screen">
			<header className="bg-navy px-4 py-3 text-white">
				<div className="mx-auto flex max-w-5xl items-center justify-between">
					<div className="text-xl font-light italic"><span className="text-teal">T</span>oloMEO</div>
					<div className="text-xs text-slate-300">Passaporto digitale di prodotto</div>
				</div>
			</header>
			<main className="mx-auto max-w-5xl px-4 py-6">
				<Loader state={passport}>
					{(data) => <Passport passport={data} rights={PRESETS.public} onChanged={passport.reload} />}
				</Loader>
				<p className="mt-8 text-center text-xs text-slate-400">
					Vista pubblica. Identificazione del prodotto tramite QR: il codice identifica l'esemplare ma non ne prova l'autenticità.
				</p>
			</main>
		</div>
	);
}

export function App()
{
	const publicSerial = location.pathname.match(/^\/p\/([^/]+)$/)?.[1];
	return publicSerial ? <PublicPassport serial={decodeURIComponent(publicSerial)} /> : <Admin />;
}