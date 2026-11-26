import { type ReactNode, useEffect, useState } from "react";
import QRCode from "qrcode";
import type { PassportDto } from "../../shared/passport.ts";
import { hasRights, Right } from "../../shared/rights.ts";
import { passportUrl } from "./api.ts";
import { Attributes } from "./Attributes.tsx";
import { Compliance } from "./Compliance.tsx";
import { Documents } from "./Documents.tsx";
import { EventForm } from "./EventForm.tsx";
import { Integrity } from "./Integrity.tsx";
import { formatDate, SOURCE_LABELS, STATUS_LABELS } from "./labels.ts";
import { Timeline } from "./Timeline.tsx";

type Props = { passport: PassportDto; onChanged: () => void };

export function Card({ title, children, className = "" }: { title: string; children: ReactNode; className?: string })
{
	return (
		<section className={`rounded-xl bg-white p-5 shadow-sm ${className}`}>
			<h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
			{children}
		</section>
	);
}

export function QrCode({ url }: { url: string })
{
	const [image, setImage] = useState("");
	useEffect(() =>
	{
		QRCode.toDataURL(url, { margin: 1, width: 240 }).then(setImage);
	}, [url]);

	return image ? <img src={image} alt={`QR ${url}`} className="h-28 w-28 rounded-md border border-slate-200" /> : null;
}

export function Passport({ passport, onChanged }: Props)
{
	const [showJson, setShowJson] = useState(false);
	const { restricted } = passport;
	const { rights } = passport.access;
	const hasRestricted = restricted.events > 0 || restricted.documentVersions > 0 || restricted.attributes > 0;

	const identity: [string, ReactNode][] = [
		["Modello", <a key="model" href={`/p/model/${encodeURIComponent(passport.model.pmsId)}`} className="text-teal-dark hover:underline">{passport.model.name} · {passport.model.family}</a>],
		["Variante", `${passport.variant.code} — ${passport.variant.name}`],
		["Revisione di produzione", `${passport.revision.code} (${passport.revision.status}, valida dal ${formatDate(passport.revision.validFrom)})`],
		["Lotto", passport.lot
			? <a key="lot" href={`/p/lot/${encodeURIComponent(passport.lot.code)}`} className="text-teal-dark hover:underline">{passport.lot.code} · {passport.lot.plant}</a>
			: "—"],
		["Data di produzione", formatDate(passport.producedAt)],
		["Fabbricante", `${passport.manufacturer.name} · ${passport.manufacturer.country}`],
		["ID modello PMS", <code key="pms" className="text-xs">{passport.model.pmsId}</code>],
		["Fonte esemplare", `${SOURCE_LABELS[passport.source.system]} · ${passport.source.reference}`],
	];

	return (
		<div className="space-y-5">
			<section className="flex flex-col gap-5 rounded-xl bg-white p-5 shadow-sm sm:flex-row sm:items-center">
				<div className="flex-1">
					<div className="flex flex-wrap items-center gap-2">
						<span className="rounded-full bg-teal/10 px-2.5 py-0.5 text-xs font-medium text-teal-dark">DPP-ready</span>
						<span className="rounded-full bg-navy px-2.5 py-0.5 text-xs text-white">{STATUS_LABELS[passport.status]}</span>
					</div>
					<h1 className="mt-2 text-2xl font-semibold">{passport.model.name}</h1>
					<div className="mt-1 font-mono text-lg text-slate-600">S/N {passport.serialNumber}</div>
					<p className="mt-2 max-w-xl text-sm text-slate-500">{passport.model.description}</p>
					<div className="mt-3 flex flex-wrap gap-3 text-xs">
						<a href={passport.passportUrl} className="text-teal-dark hover:underline">{passport.passportUrl}</a>
						<button onClick={() => setShowJson(!showJson)} className="text-teal-dark hover:underline">
							{showJson ? "Vista leggibile" : "Vista JSON"}
						</button>
						<a href={`/api/passports/${encodeURIComponent(passport.serialNumber)}/export?rights=${rights}`} download className="text-teal-dark hover:underline">
							Esporta pacchetto
						</a>
					</div>
				</div>
				<QrCode url={passport.passportUrl} />
			</section>

			{hasRestricted && (
				<div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800">
					🔒 {restricted.events} eventi, {restricted.documentVersions} versioni di documenti e {restricted.attributes} attributi sono riservati
					e non vengono inviati con i diritti attuali.
				</div>
			)}

			{showJson
				? (
					<Card title="Rappresentazione machine-readable">
						<a href={passportUrl(passport.serialNumber, rights)} target="_blank" rel="noreferrer" className="text-xs text-teal-dark hover:underline">
							GET {passportUrl(passport.serialNumber, rights)}
						</a>
						<pre className="mt-3 max-h-[70vh] overflow-auto rounded-md bg-navy p-4 text-xs text-slate-100">
							{JSON.stringify(passport, null, 2)}
						</pre>
					</Card>
				)
				: (
					<div className="grid gap-5 lg:grid-cols-[1fr_380px]">
						<div className="space-y-5">
							<Card title="Storia del ciclo di vita">
								<Timeline events={passport.events} />
							</Card>
							{hasRights(rights, Right.WriteEvents) && (
								<Card title="Registra intervento">
									<EventForm serial={passport.serialNumber} events={passport.events} onSaved={onChanged} />
								</Card>
							)}
						</div>
						<div className="space-y-5">
							<Card title="Identità del prodotto">
								<dl className="space-y-2 text-sm">
									{identity.map(([label, value]) => (
										<div key={label}>
											<dt className="text-xs text-slate-500">{label}</dt>
											<dd>{value}</dd>
										</div>
									))}
								</dl>
							</Card>
							<Card title="Attributi">
								<Attributes attributes={passport.attributes} />
							</Card>
							<Card title="Documenti">
								<Documents documents={passport.documents} />
							</Card>
							{hasRights(rights, Right.ReadManufacturing) && (
								<Card title="Profili di conformità">
									<Compliance key={passport.integrity.snapshotHash} serial={passport.serialNumber} />
								</Card>
							)}
							<Card title="Integrità">
								<Integrity key={passport.integrity.snapshotHash} passport={passport} />
							</Card>
						</div>
					</div>
				)}
		</div>
	);
}