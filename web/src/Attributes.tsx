import type { AttributeDto } from "../../shared/passport.ts";
import { RIGHT_LABELS, SCOPE_LABELS } from "./labels.ts";

export function Attributes({ attributes }: { attributes: AttributeDto[] })
{
	if (attributes.length === 0)
		return <p className="text-sm text-slate-500">Nessun attributo visibile con i diritti attuali.</p>;

	return (
		<dl className="space-y-2 text-sm">
			{attributes.map((attribute) => (
				<div key={attribute.key}>
					<dt className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
						<span className="font-mono">{attribute.key}</span>
						<span className="rounded bg-slate-100 px-1 text-[10px]">da {SCOPE_LABELS[attribute.scope]}</span>
						{attribute.visibility !== "ReadPublic" && (
							<span className="rounded bg-indigo-50 px-1 text-[10px] text-indigo-700">🔒 {RIGHT_LABELS[attribute.visibility]}</span>
						)}
					</dt>
					<dd>{attribute.value}{attribute.unit && ` ${attribute.unit}`}</dd>
				</div>
			))}
		</dl>
	);
}