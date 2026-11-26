import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import type { SessionDto, UserDto } from "../../shared/accounts.ts";
import type { GroupPassportDto, PassportDto } from "../../shared/passport.ts";
import { hasRights, Right } from "../../shared/rights.ts";
import { groupPassportUrl, login, logout, passportUrl } from "./api.ts";
import { GroupPassport } from "./GroupPassport.tsx";
import { roleLabel } from "./labels.ts";
import { Passport } from "./Passport.tsx";
import { AuditPage } from "./pages/Audit.tsx";
import { InstancePage, InstancesPage, ModelsPage } from "./pages/Catalog.tsx";
import { ProfilesPage } from "./pages/Profiles.tsx";
import { IntegrationsPage } from "./pages/Integrations.tsx";
import { Overview } from "./pages/Overview.tsx";
import { DocumentsPage, EventsPage, NotaryPage } from "./pages/Records.tsx";
import { UsersPage } from "./pages/Users.tsx";
import { Loader, useApi } from "./ui.tsx";

const ICONS = {
	overview: "M3 12l2-2 7-7 7 7 2 2M5 10v10h4v-6h6v6h4V10",
	models: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4",
	instances: "M4 6h16M4 10h16M4 14h16M4 18h16",
	events: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z",
	documents: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.6a1 1 0 01.7.3l5.4 5.4a1 1 0 01.3.7V19a2 2 0 01-2 2z",
	integrations: "M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4",
	notary: "M9 12l2 2 4-4m5.6-4A12 12 0 0112 3a12 12 0 01-8.6 3A12 12 0 003 9c0 5.6 3.8 10.3 9 11.6 5.2-1.3 9-6 9-11.6 0-1-.1-2-.4-3z",
	audit: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4",
	profiles: "M4 6h10M4 12h16M4 18h7m9-12a2 2 0 11-4 0 2 2 0 014 0zm-6 12a2 2 0 11-4 0 2 2 0 014 0z",
	users: "M17 20h5v-2a3 3 0 00-5.4-1.8M17 20H7m10 0v-2c0-.7-.1-1.3-.4-1.8M7 20H2v-2a3 3 0 015.4-1.8M7 20v-2c0-.7.1-1.3.4-1.8m0 0a5 5 0 019.2 0M15 7a3 3 0 11-6 0 3 3 0 016 0z",
};

type NavigationItem = { path: string; label: string; icon: string; right?: number };

const NAVIGATION: { section: string; items: NavigationItem[] }[] = [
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
			{ path: "profili", label: "Profili", icon: ICONS.profiles },
			{ path: "registro", label: "Notarizzazione", icon: ICONS.notary },
			{ path: "audit", label: "Audit", icon: ICONS.audit, right: Right.ReadAudit },
			{ path: "utenti", label: "Utenti", icon: ICONS.users, right: Right.ManageUsers },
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

function Page({ route, user }: { route: string[]; user: UserDto })
{
	const [section, id] = route;
	switch (section)
	{
		case "modelli":
			return <ModelsPage />;
		case "esemplari":
			return id ? <InstancePage key={id} serial={id} /> : <InstancesPage />;
		case "eventi":
			return <EventsPage />;
		case "documenti":
			return <DocumentsPage rights={user.rights} />;
		case "integrazioni":
			return <IntegrationsPage rights={user.rights} />;
		case "registro":
			return <NotaryPage rights={user.rights} />;
		case "profili":
			return <ProfilesPage />;
		case "audit":
			return <AuditPage rights={user.rights} />;
		case "utenti":
			return hasRights(user.rights, Right.ManageUsers) ? <UsersPage currentUserId={user.id} /> : <Overview />;
		default:
			return <Overview />;
	}
}

function UserMenu({ user, onLogout }: { user: UserDto; onLogout: () => void })
{
	const [isOpen, setIsOpen] = useState(false);

	return (
		<div className="relative">
			<button
				onClick={() => setIsOpen(!isOpen)}
				className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 text-sm shadow-sm ring-1 ring-slate-200 hover:ring-teal/50"
			>
				<span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal text-xs font-semibold text-white">{user.name[0]}</span>
				<span className="hidden text-left leading-tight sm:block">
					<span className="block">{user.name}</span>
					<span className="block text-[11px] text-slate-500">{roleLabel(user.rights)}</span>
				</span>
			</button>
			{isOpen && (
				<div className="absolute right-0 z-20 mt-2 w-64 rounded-xl bg-white p-4 text-sm shadow-xl ring-1 ring-slate-200">
					<div className="font-medium">{user.name}</div>
					<div className="text-slate-500">{user.organization}</div>
					<div className="mt-1 font-mono text-xs text-slate-400">{user.username} · rights {user.rights}</div>
					<button onClick={onLogout} className="mt-3 w-full rounded-md bg-slate-100 px-3 py-1.5 text-slate-700 hover:bg-slate-200">Esci</button>
				</div>
			)}
		</div>
	);
}

function LoginPage({ onLogin }: { onLogin: () => void })
{
	const [username, setUsername] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);

	const submit = (event: FormEvent) =>
	{
		event.preventDefault();
		setError(null);
		login({ username, password }).then(onLogin, () => setError("Nome utente o password errati"));
	};

	const field = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

	return (
		<div className="flex min-h-screen items-center justify-center bg-navy px-4">
			<form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-xl">
				<div>
					<div className="text-3xl font-light italic tracking-tight text-navy"><span className="text-teal">T</span>oloMEO</div>
					<div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Product Passport · Console</div>
				</div>
				<label className="block text-xs text-slate-500">
					Nome utente
					<input className={field} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required />
				</label>
				<label className="block text-xs text-slate-500">
					Password
					<input type="password" className={field} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
				</label>
				{error && <p className="text-xs text-red-600">{error}</p>}
				<button className="w-full rounded-md bg-teal py-2 text-sm font-medium text-white hover:bg-teal-dark">Accedi</button>
				<p className="text-xs text-slate-400">Il passaporto pubblico, aperto dal QR, non richiede accesso.</p>
			</form>
		</div>
	);
}

function Admin({ user, onLogout }: { user: UserDto; onLogout: () => void })
{
	const route = useHashRoute();
	const [serial, setSerial] = useState("");
	const [isMenuOpen, setIsMenuOpen] = useState(false);
	const current = route[0] ?? "";

	const search = (event: FormEvent) =>
	{
		event.preventDefault();
		if (serial.trim())
			location.hash = `#/esemplari/${encodeURIComponent(serial.trim())}`;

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
								{group.items.filter((item) => !item.right || hasRights(user.rights, item.right)).map((item) => (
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
					<UserMenu user={user} onLogout={onLogout} />
				</header>
				<main className="flex-1 px-4 py-6 sm:px-8">
					<Page route={route} user={user} />
				</main>
				<footer className="px-8 pb-6 text-xs text-slate-400">
					Piattaforma di tracciabilità predisposta per il Digital Product Passport (DPP-ready); non costituisce dichiarazione di
					conformità al Regolamento (UE) 2024/1781.
				</footer>
			</div>
		</div>
	);
}

/** Pages opened by a QR code: public data only, no admin chrome, no account needed */
function PublicPage({ children }: { children: ReactNode })
{
	return (
		<div className="min-h-screen">
			<header className="bg-navy px-4 py-3 text-white">
				<div className="mx-auto flex max-w-5xl items-center justify-between">
					<div className="text-xl font-light italic"><span className="text-teal">T</span>oloMEO</div>
					<div className="text-xs text-slate-300">Passaporto digitale di prodotto</div>
				</div>
			</header>
			<main className="mx-auto max-w-5xl px-4 py-6">
				{children}
				<p className="mt-8 text-center text-xs text-slate-400">
					Vista pubblica. Identificazione del prodotto tramite QR: il codice identifica il prodotto ma non ne prova l'autenticità.
				</p>
			</main>
		</div>
	);
}

function PublicPassport({ serial }: { serial: string })
{
	const passport = useApi<PassportDto>(passportUrl(serial, Right.ReadPublic));
	return (
		<PublicPage>
			<Loader state={passport}>{(data) => <Passport passport={data} onChanged={passport.reload} />}</Loader>
		</PublicPage>
	);
}

function PublicGroupPassport({ granularity, id }: { granularity: GroupPassportDto["granularity"]; id: string })
{
	const passport = useApi<GroupPassportDto>(groupPassportUrl(granularity, id, Right.ReadPublic));
	return (
		<PublicPage>
			<Loader state={passport}>{(data) => <GroupPassport passport={data} />}</Loader>
		</PublicPage>
	);
}

function Console()
{
	const session = useApi<SessionDto>("/api/session");

	return (
		<Loader state={session}>
			{({ user }) => user
				? <Admin user={user} onLogout={() => logout().then(session.reload)} />
				: <LoginPage onLogin={session.reload} />}
		</Loader>
	);
}

export function App()
{
	const group = location.pathname.match(/^\/p\/(model|lot)\/([^/]+)$/);
	if (group)
		return <PublicGroupPassport granularity={group[1] as GroupPassportDto["granularity"]} id={decodeURIComponent(group[2])} />;

	const publicSerial = location.pathname.match(/^\/p\/([^/]+)$/)?.[1];
	return publicSerial ? <PublicPassport serial={decodeURIComponent(publicSerial)} /> : <Console />;
}