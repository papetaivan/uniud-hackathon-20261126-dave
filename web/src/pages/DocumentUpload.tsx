import { type FormEvent, useState } from "react";
import type { DocumentRowDto } from "../../../shared/admin.ts";
import type { DocumentScope } from "../../../shared/passport.ts";
import { Right, type RightName } from "../../../shared/rights.ts";
import { publishDocumentVersion } from "../api.ts";
import { RIGHT_LABELS, SCOPE_LABELS } from "../labels.ts";
import { Card } from "../ui.tsx";

const TARGET_HINTS: Record<DocumentScope, string> = {
	model: "ID PMS del modello",
	revision: "VARIANTE/REVISIONE, es. EU-230/1.1",
	lot: "Codice lotto, es. L2025-031",
	instance: "Numero di serie, es. VF300-000123",
};

const VISIBILITIES = (Object.keys(Right) as RightName[]).filter((name) => name.startsWith("Read"));

function readBase64(file: File): Promise<string>
{
	return new Promise((resolve, reject) =>
	{
		const reader = new FileReader();
		reader.onload = () => resolve((reader.result as string).split(",")[1] ?? "");
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(file);
	});
}

/** Publishes a document version; the server checks type, size and target and supersedes the previous current version */
export function DocumentUpload({ documents, onPublished }: { documents: DocumentRowDto[]; onPublished: () => void })
{
	const [documentId, setDocumentId] = useState("new");
	const [title, setTitle] = useState("");
	const [type, setType] = useState("");
	const [version, setVersion] = useState("");
	const [language, setLanguage] = useState("it");
	const [scope, setScope] = useState<DocumentScope>("revision");
	const [target, setTarget] = useState("");
	const [visibility, setVisibility] = useState<RightName>("ReadPublic");
	const [reason, setReason] = useState("");
	const [file, setFile] = useState<File | null>(null);
	const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
	const isNew = documentId === "new";

	const submit = async (event: FormEvent) =>
	{
		event.preventDefault();
		setMessage(null);
		const document = isNew ? { title, type } : { documentId: Number(documentId) };
		const content = { mimeType: file!.type, contentBase64: await readBase64(file!) };
		publishDocumentVersion({ ...document, ...content, version, language, scope, target, visibility, reason }).then(
			() =>
			{
				setMessage({ text: `Versione ${version} pubblicata`, isError: false });
				onPublished();
			},
			(reason: Error) => setMessage({ text: reason.message, isError: true }),
		);
	};

	const field = "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";

	return (
		<Card title="Pubblica una versione" className="mb-6">
			<form onSubmit={submit} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
				<select className={field} value={documentId} onChange={(e) => setDocumentId(e.target.value)}>
					<option value="new">Nuovo documento…</option>
					{documents.map((document) => <option key={document.id} value={document.id}>{document.title}</option>)}
				</select>
				{isNew && (
					<>
						<input className={field} placeholder="Titolo" value={title} onChange={(e) => setTitle(e.target.value)} required />
						<input className={field} placeholder="Tipo, es. manual" pattern="[a-z_]+" value={type} onChange={(e) => setType(e.target.value)} required />
					</>
				)}
				<input className={field} placeholder="Versione, es. 2.1" value={version} onChange={(e) => setVersion(e.target.value)} required />
				<select className={field} value={language} onChange={(e) => setLanguage(e.target.value)}>
					{["it", "en", "de", "fr", "es"].map((code) => <option key={code} value={code}>{code.toUpperCase()}</option>)}
				</select>
				<select className={field} value={scope} onChange={(e) => setScope(e.target.value as DocumentScope)}>
					{(Object.keys(SCOPE_LABELS) as DocumentScope[]).map((value) => <option key={value} value={value}>Si applica a: {SCOPE_LABELS[value]}</option>)}
				</select>
				<input className={field} placeholder={TARGET_HINTS[scope]} value={target} onChange={(e) => setTarget(e.target.value)} required />
				<select className={field} value={visibility} onChange={(e) => setVisibility(e.target.value as RightName)}>
					{VISIBILITIES.map((name) => <option key={name} value={name}>Visibilità: {RIGHT_LABELS[name]}</option>)}
				</select>
				<input className={`${field} sm:col-span-2`} placeholder="Motivazione della modifica" value={reason} onChange={(e) => setReason(e.target.value)} required />
				<input
					type="file"
					accept="application/pdf,image/png,image/jpeg,text/plain"
					onChange={(e) => setFile(e.target.files?.[0] ?? null)}
					className="text-sm file:mr-3 file:rounded-full file:border-0 file:bg-slate-100 file:px-3 file:py-1 sm:col-span-2"
					required
				/>
				<div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">
					<button type="submit" className="rounded-full bg-teal px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-dark">Pubblica</button>
					<span className="text-xs text-slate-500">PDF, PNG, JPEG o testo, fino a 5 MB; la versione corrente per lo stesso ambito diventa sostituita.</span>
				</div>
				{message && <p className={`text-sm sm:col-span-2 lg:col-span-4 ${message.isError ? "text-red-700" : "text-emerald-700"}`}>{message.text}</p>}
			</form>
		</Card>
	);
}