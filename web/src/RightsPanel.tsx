import { hasRights, PRESETS, type PresetName, Right, type RightName } from "../../shared/rights.ts";
import { PRESET_LABELS, RIGHT_LABELS } from "./labels.ts";

type Props = { rights: number; onChange: (rights: number) => void };

export function RightsPanel({ rights, onChange }: Props)
{
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap gap-1.5">
				{(Object.keys(PRESETS) as PresetName[]).map((preset) => (
					<button
						key={preset}
						type="button"
						onClick={() => onChange(PRESETS[preset])}
						className={`rounded-full px-3 py-1 text-xs transition ${
							rights === PRESETS[preset] ? "bg-teal text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
						}`}
					>
						{PRESET_LABELS[preset]}
					</button>
				))}
			</div>

			<ul className="grid gap-1 sm:grid-cols-2">
				{(Object.keys(Right) as RightName[]).map((name) => (
					<li key={name}>
						<label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
							<input
								type="checkbox"
								className="accent-teal"
								checked={hasRights(rights, Right[name])}
								onChange={() => onChange(rights ^ Right[name])}
							/>
							<span className="flex-1">{RIGHT_LABELS[name]}</span>
							<code className="text-[11px] text-slate-400">{Right[name]}</code>
						</label>
					</li>
				))}
			</ul>

			<div className="font-mono text-xs text-slate-500">
				rights = {rights} = 0b{rights.toString(2).padStart(Object.keys(Right).length, "0")}
			</div>
		</div>
	);
}