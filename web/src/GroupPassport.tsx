import type { GroupPassportDto } from "../../shared/passport.ts";
import { groupPassportUrl } from "./api.ts";
import { Attributes } from "./Attributes.tsx";
import { Documents } from "./Documents.tsx";
import { formatDate, RIGHT_LABELS } from "./labels.ts";
import { Card, QrCode } from "./Passport.tsx";

const TITLES: Record<GroupPassportDto["granularity"], string> = { model: "Passaporto di modello", lot: "Passaporto di lotto" };

/** Model or lot passport: what holds for every unit it covers */
export function GroupPassport({ passport }: { passport: GroupPassportDto })
{
	const { lot, instances } = passport;
	const jsonUrl = groupPassportUrl(passport.granularity, passport.identifier, passport.access.rights);

	return (
		<div className="space-y-5">
			<section className="flex flex-col gap-5 rounded-xl bg-white p-5 shadow-sm sm:flex-row sm:items-center">
				<div className="flex-1">
					<div className="flex flex-wrap items-center gap-2">
						<span className="rounded-full bg-teal/10 px-2.5 py-0.5 text-xs font-medium text-teal-dark">DPP-ready</span>
						<span className="rounded-full bg-navy px-2.5 py-0.5 text-xs text-white">{TITLES[passport.granularity]}</span>
					</div>
					<h1 className="mt-2 text-2xl font-semibold">{passport.model.name}</h1>
					<div className="mt-1 font-mono text-lg text-slate-600">{lot ? `Lotto ${lot.code}` : `PMS ${passport.model.pmsId}`}</div>
					<p className="mt-2 max-w-xl text-sm text-slate-500">{passport.model.description}</p>
					<div className="mt-3 flex flex-wrap gap-3 text-xs">
						<a href={passport.passportUrl} className="text-teal-dark hover:underline">{passport.passportUrl}</a>
						<a href={jsonUrl} target="_blank" rel="noreferrer" className="text-teal-dark hover:underline">Vista JSON</a>
					</div>
				</div>
				<QrCode url={passport.passportUrl} />
			</section>

			{(passport.restricted.documentVersions > 0 || passport.restricted.attributes > 0) && (
				<div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800">
					🔒 {passport.restricted.documentVersions} versioni di documenti e {passport.restricted.attributes} attributi sono riservati e non
					vengono inviati con i diritti attuali.
				</div>
			)}

			<div className="grid gap-5 lg:grid-cols-[1fr_380px]">
				<div className="space-y-5">
					<Card title={lot ? "Revisione di produzione" : "Varianti e revisioni"}>
						<ul className="space-y-3 text-sm">
							{passport.variants.map((variant) => (
								<li key={variant.code}>
									<div className="font-medium">{variant.code} — {variant.name}</div>
									<ul className="mt-1 space-y-0.5 text-slate-600">
										{variant.revisions.map((revision) => (
											<li key={revision.code}>
												Rev. {revision.code} · {revision.status} · dal {formatDate(revision.validFrom)}
												{revision.validTo && ` al ${formatDate(revision.validTo)}`}
											</li>
										))}
									</ul>
								</li>
							))}
						</ul>
					</Card>
					<Card title={`Esemplari · ${instances.count}`}>
						{instances.serials
							? (
								<div className="flex flex-wrap gap-1.5">
									{instances.serials.map((serial) => (
										<a key={serial} href={`/p/${encodeURIComponent(serial)}`} className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs hover:bg-teal/10">
											{serial}
										</a>
									))}
								</div>
							)
							: <p className="text-sm text-slate-500">🔒 I numeri di serie richiedono il diritto «{RIGHT_LABELS.ReadManufacturing}».</p>}
					</Card>
				</div>
				<div className="space-y-5">
					<Card title="Identità">
						<dl className="space-y-2 text-sm">
							<div><dt className="text-xs text-slate-500">Fabbricante</dt><dd>{passport.manufacturer.name} · {passport.manufacturer.country}</dd></div>
							<div><dt className="text-xs text-slate-500">Famiglia</dt><dd>{passport.model.family}</dd></div>
							{lot && (
								<>
									<div>
										<dt className="text-xs text-slate-500">Modello</dt>
										<dd><a href={`/p/model/${encodeURIComponent(passport.model.pmsId)}`} className="text-teal-dark hover:underline">{passport.model.name}</a></dd>
									</div>
									<div><dt className="text-xs text-slate-500">Produzione</dt><dd>{formatDate(lot.producedAt)} · {lot.plant}</dd></div>
								</>
							)}
							<div><dt className="text-xs text-slate-500">ID modello PMS</dt><dd><code className="text-xs">{passport.model.pmsId}</code></dd></div>
							<div><dt className="text-xs text-slate-500">Hash dello snapshot</dt><dd className="break-all font-mono text-[10px]">{passport.integrity.snapshotHash}</dd></div>
						</dl>
					</Card>
					<Card title="Attributi">
						<Attributes attributes={passport.attributes} />
					</Card>
					<Card title="Documenti">
						<Documents documents={passport.documents} />
					</Card>
				</div>
			</div>
		</div>
	);
}