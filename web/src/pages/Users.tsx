import { type FormEvent, useState } from "react";
import type { UserDto } from "../../../shared/accounts.ts";
import { PRESETS, rightNames } from "../../../shared/rights.ts";
import { createUser, deleteUser, updateUser } from "../api.ts";
import { formatDate, RIGHT_LABELS, roleLabel } from "../labels.ts";
import { RightsPanel } from "../RightsPanel.tsx";
import { Card, cell, Loader, PageHeader, Table, Tag, useApi } from "../ui.tsx";

type Draft = { username: string; name: string; organization: string; rights: number; password: string };

const EMPTY_DRAFT: Draft = { username: "", name: "", organization: "", rights: PRESETS.maintainer, password: "" };

export function UsersPage({ currentUserId }: { currentUserId: number })
{
	const users = useApi<UserDto[]>("/api/users");
	const [editing, setEditing] = useState<UserDto | null>(null);
	const [formKey, setFormKey] = useState(0);

	const open = (user: UserDto | null) =>
	{
		setEditing(user);
		setFormKey((value) => value + 1);
	};

	const remove = (user: UserDto) =>
	{
		if (!confirm(`Eliminare l'account ${user.username}? Le sue sessioni verranno chiuse.`))
		{
			return;
		}

		deleteUser(user.id).then(() =>
		{
			if (editing?.id === user.id)
			{
				open(null);
			}
			users.reload();
		}, (reason: Error) => alert(reason.message));
	};

	return (
		<>
			<PageHeader
				title="Utenti"
				subtitle="Account della console: i diritti di ciascuno decidono quali dati il server invia"
				actions={
					<button onClick={() => open(null)} className="rounded-full bg-teal px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-dark">
						Nuovo utente
					</button>
				}
			/>
			<div className="grid gap-5 xl:grid-cols-[1fr_420px]">
				<Loader state={users}>
					{(list) => (
						<Table head={["Utente", "Organizzazione", "Profilo", "Diritti", "Creato", ""]}>
							{list.map((user) => (
								<tr key={user.id} className={editing?.id === user.id ? "bg-teal/5" : ""}>
									<td className={cell}>
										<div className="font-medium">{user.name}</div>
										<div className="font-mono text-xs text-slate-500">{user.username}</div>
									</td>
									<td className={cell}>{user.organization}</td>
									<td className={cell}><Tag tone="teal">{roleLabel(user.rights)}</Tag></td>
									<td className={`${cell} max-w-xs text-xs text-slate-500`}>
										<code>{user.rights}</code> · {rightNames(user.rights).map((name) => RIGHT_LABELS[name]).join(", ")}
									</td>
									<td className={`${cell} whitespace-nowrap text-xs`}>{formatDate(user.createdAt)}</td>
									<td className={`${cell} whitespace-nowrap text-right text-xs`}>
										<button onClick={() => open(user)} className="text-teal-dark hover:underline">Modifica</button>
										{user.id !== currentUserId && (
											<button onClick={() => remove(user)} className="ml-3 text-red-600 hover:underline">Elimina</button>
										)}
									</td>
								</tr>
							))}
						</Table>
					)}
				</Loader>
				<Card title={editing ? `Modifica ${editing.username}` : "Nuovo utente"}>
					<UserForm
						key={formKey}
						user={editing}
						isSelf={editing?.id === currentUserId}
						onSaved={(user) =>
						{
							open(user);
							users.reload();
						}}
					/>
				</Card>
			</div>
		</>
	);
}

type FormProps = { user: UserDto | null; isSelf: boolean; onSaved: (user: UserDto) => void };

function UserForm({ user, isSelf, onSaved }: FormProps)
{
	const [draft, setDraft] = useState<Draft>(user ? { ...user, password: "" } : EMPTY_DRAFT);
	const [error, setError] = useState<string | null>(null);
	const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });

	const submit = (event: FormEvent) =>
	{
		event.preventDefault();
		setError(null);
		const { username, password, ...fields } = draft;
		const saving = user
			? updateUser(user.id, { ...fields, password: password || undefined })
			: createUser({ ...fields, username, password });
		saving.then(onSaved, (reason: Error) => setError(reason.message));
	};

	const field = "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm disabled:bg-slate-100 disabled:text-slate-500";

	return (
		<form onSubmit={submit} className="space-y-3">
			<label className="block text-xs text-slate-500">
				Nome utente
				<input
					className={`${field} mt-1 font-mono`}
					value={draft.username}
					onChange={(e) => set({ username: e.target.value.toLowerCase() })}
					pattern="[a-z0-9._\-]{3,40}"
					title="3–40 caratteri: lettere minuscole, cifre, punto, trattino"
					disabled={user !== null}
					required
				/>
			</label>
			<label className="block text-xs text-slate-500">
				Nome e cognome
				<input className={`${field} mt-1`} value={draft.name} onChange={(e) => set({ name: e.target.value })} required />
			</label>
			<label className="block text-xs text-slate-500">
				Organizzazione
				<input className={`${field} mt-1`} value={draft.organization} onChange={(e) => set({ organization: e.target.value })} required />
			</label>
			<label className="block text-xs text-slate-500">
				{user ? "Nuova password (vuota: invariata; se impostata, l'utente esce da tutte le sessioni)" : "Password"}
				<input
					type="password"
					autoComplete="new-password"
					className={`${field} mt-1`}
					value={draft.password}
					onChange={(e) => set({ password: e.target.value })}
					minLength={6}
					required={user === null}
				/>
			</label>
			<div>
				<div className="mb-2 text-xs text-slate-500">Diritti</div>
				<RightsPanel rights={draft.rights} onChange={(rights) => set({ rights })} />
				{isSelf && <p className="mt-2 text-xs text-amber-700">Non puoi togliere a te stesso «{RIGHT_LABELS.ManageUsers}».</p>}
			</div>
			<button className="rounded-md bg-teal px-4 py-1.5 text-sm text-white hover:bg-teal-dark">{user ? "Salva" : "Crea utente"}</button>
			{error && <p className="text-xs text-red-600">{error}</p>}
		</form>
	);
}