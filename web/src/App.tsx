import { type FormEvent, useEffect, useState } from "react";
import type { PassportDto } from "../../shared/passport.ts";
import { PRESETS } from "../../shared/rights.ts";
import { ApiError, fetchPassport } from "./api.ts";
import { Passport } from "./Passport.tsx";
import { RightsPanel } from "./RightsPanel.tsx";

const DEMO_SERIALS = ["VF300-000123", "VF300-000124", "VF300-000287"];

type State =
	| { kind: "loading" }
	| { kind: "error"; message: string }
	| { kind: "ready"; passport: PassportDto };

function serialFromPath(): string
{
	const match = location.pathname.match(/^\/p\/([^/]+)$/);
	return match ? decodeURIComponent(match[1]) : DEMO_SERIALS[0];
}

export function App()
{
	const [serial, setSerial] = useState(serialFromPath);
	const [input, setInput] = useState(serial);
	const [rights, setRights] = useState<number>(PRESETS.public);
	const [version, setVersion] = useState(0);
	const [state, setState] = useState<State>({ kind: "loading" });

	useEffect(() =>
	{
		let isCurrent = true;
		setState((previous) => (previous.kind === "ready" ? previous : { kind: "loading" }));
		fetchPassport(serial, rights).then(
			(passport) => isCurrent && setState({ kind: "ready", passport }),
			(reason: Error) =>
				isCurrent && setState({
					kind: "error",
					message: reason instanceof ApiError && reason.status === 404
						? `Nessun prodotto con numero di serie ${serial}`
						: `Errore: ${reason.message}`,
				}),
		);
		return () =>
		{
			isCurrent = false;
		};
	}, [serial, rights, version]);

	const open = (value: string) =>
	{
		const trimmed = value.trim();
		history.pushState(null, "", `/p/${encodeURIComponent(trimmed)}`);
		setInput(trimmed);
		setState({ kind: "loading" });
		setSerial(trimmed);
	};

	const submit = (event: FormEvent) =>
	{
		event.preventDefault();
		open(input);
	};

	return (
		<div className="flex min-h-screen flex-col md:flex-row">
			<aside className="bg-navy px-5 py-6 text-white md:w-72 md:shrink-0">
				<div className="text-2xl font-light italic tracking-tight">
					<span className="text-teal">T</span>oloMEO
				</div>
				<div className="text-xs text-slate-400">Passaporto prodotto · prototipo</div>
				<div className="mt-8 text-xs font-medium uppercase tracking-wider text-slate-400">Simulazione accesso</div>
				<div className="mt-3">
					<RightsPanel rights={rights} onChange={setRights} />
				</div>
			</aside>

			<main className="flex-1 px-4 py-6 sm:px-8">
				<form onSubmit={submit} className="mb-6 flex flex-wrap items-center gap-2">
					<input
						value={input}
						onChange={(event) => setInput(event.target.value)}
						placeholder="Numero di serie"
						className="w-64 rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
					/>
					<button className="rounded-md bg-teal px-4 py-2 text-sm text-white hover:bg-teal-dark">Cerca</button>
					<div className="flex flex-wrap gap-1.5 text-xs">
						{DEMO_SERIALS.map((demo) => (
							<button
								type="button"
								key={demo}
								onClick={() => open(demo)}
								className="rounded-full bg-white px-2.5 py-1 font-mono text-slate-600 shadow-sm hover:text-teal-dark"
							>
								{demo}
							</button>
						))}
					</div>
				</form>

				{state.kind === "loading" && <p className="text-slate-500">Caricamento del passaporto…</p>}
				{state.kind === "error" && <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{state.message}</p>}
				{state.kind === "ready" && <Passport passport={state.passport} rights={rights} onChanged={() => setVersion(version + 1)} />}

				<footer className="mt-10 text-xs text-slate-400">
					Piattaforma di tracciabilità predisposta per il Digital Product Passport (DPP-ready). Non costituisce una dichiarazione
					di conformità al Regolamento (UE) 2024/1781.
				</footer>
			</main>
		</div>
	);
}