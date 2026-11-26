import { hasRights, PRESETS, type PresetName, Right, type RightName } from "../../shared/rights.ts";
import { PRESET_LABELS, RIGHT_LABELS } from "./labels.ts";

type Props = { rights: number; onChange: (rights: number) => void };

export function RightsPanel({ rights, onChange }: Props)
{
	return (
		<div className="space-y-4">
			<div>
				<div className="text-[11px] uppercase tracking-wider text-slate-400">Profili predefiniti</div>
				<div className="mt-2 flex flex-wrap gap-1.5">
					{(Object.keys(PRESETS) as PresetName[]).map((preset) => (
						<button
							key={preset}
							onClick={() => onChange(PRESETS[preset])}
							className={`rounded-full px-3 py-1 text-xs transition ${
								rights === PRESETS[preset] ? "bg-teal text-white" : "bg-navy-light text-slate-300 hover:bg-slate-600"
							}`}
						>
							{PRESET_LABELS[preset]}
						</button>
					))}
				</div>
			</div>

			<div>
				<div className="text-[11px] uppercase tracking-wider text-slate-400">Diritti (bit)</div>
				<ul className="mt-2 space-y-1">
					{(Object.keys(Right) as RightName[]).map((name) => (
						<li key={name}>
							<label className="flex cursor-pointer items-center gap-2 text-sm text-slate-200">
								<input
									type="checkbox"
									className="accent-teal"
									checked={hasRights(rights, Right[name])}
									onChange={() => onChange(rights ^ Right[name])}
								/>
								<span className="flex-1">{RIGHT_LABELS[name]}</span>
								<code className="text-[11px] text-slate-500">{Right[name]}</code>
							</label>
						</li>
					))}
				</ul>
			</div>

			<div className="rounded-md bg-navy-light px-3 py-2 font-mono text-xs text-slate-300">
				rights = {rights} = 0b{rights.toString(2).padStart(7, "0")}
			</div>

			<p className="text-[11px] leading-relaxed text-slate-400">
				Simulazione dimostrativa: il server filtra i dati in base alla maschera ricevuta. In produzione la maschera deriva
				dall'utente autenticato, non da questo selettore.
			</p>
		</div>
	);
}