import { type ReactNode, useCallback, useEffect, useState } from "react";
import type { LifecycleStatus } from "../../shared/passport.ts";
import { ApiError } from "./api.ts";
import { STATUS_LABELS } from "./labels.ts";

type ApiState<T> = { data: T | null; error: string | null; reload: () => void };

/** Loads JSON from the API, reloading whenever the URL changes; keeps the previous data while the next one loads */
export function useApi<T>(url: string): ApiState<T>
{
	const [data, setData] = useState<T | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [version, setVersion] = useState(0);

	useEffect(() =>
	{
		let isCurrent = true;
		fetch(url)
			.then(async (response) =>
			{
				const body = await response.json();
				if (!response.ok)
					throw new ApiError(response.status, body.error ?? response.statusText);

				return body as T;
			})
			.then(
				(body) =>
				{
					if (isCurrent)
					{
						setData(body);
						setError(null);
					}
				},
				(reason: Error) => isCurrent && setError(reason.message),
			);
		return () =>
		{
			isCurrent = false;
		};
	}, [url, version]);

	const reload = useCallback(() => setVersion((value) => value + 1), []);
	return { data, error, reload };
}

export function Loader<T>({ state, children }: { state: ApiState<T>; children: (data: T) => ReactNode })
{
	if (state.error)
		return <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{state.error}</p>;

	if (state.data === null)
		return <p className="text-sm text-slate-500">Caricamento…</p>;

	return <>{children(state.data)}</>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle: string; actions?: ReactNode })
{
	return (
		<div className="mb-6 flex flex-wrap items-end justify-between gap-3">
			<div>
				<h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
				<p className="text-sm text-slate-500">{subtitle}</p>
			</div>
			{actions}
		</div>
	);
}

export function Card({ title, children, className = "", actions }: { title?: string; children: ReactNode; className?: string; actions?: ReactNode })
{
	return (
		<section className={`rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5 ${className}`}>
			{title && (
				<div className="mb-4 flex items-center justify-between gap-2">
					<h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
					{actions}
				</div>
			)}
			{children}
		</section>
	);
}

const STATUS_COLORS: Partial<Record<LifecycleStatus, string>> = {
	in_service: "bg-emerald-100 text-emerald-800",
	installed: "bg-emerald-100 text-emerald-800",
	repaired: "bg-amber-100 text-amber-800",
	under_maintenance: "bg-amber-100 text-amber-800",
	recalled: "bg-red-100 text-red-800",
	decommissioned: "bg-slate-200 text-slate-700",
	recycled: "bg-slate-200 text-slate-700",
};

export function StatusBadge({ status }: { status: LifecycleStatus })
{
	return (
		<span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[status] ?? "bg-sky-100 text-sky-800"}`}>
			{STATUS_LABELS[status]}
		</span>
	);
}

export function Tag({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "teal" | "indigo" | "amber" | "red" | "green" })
{
	const tones = {
		slate: "bg-slate-100 text-slate-600",
		teal: "bg-teal/10 text-teal-dark",
		indigo: "bg-indigo-50 text-indigo-700",
		amber: "bg-amber-50 text-amber-700",
		red: "bg-red-50 text-red-700",
		green: "bg-emerald-50 text-emerald-700",
	};
	return <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] ${tones[tone]}`}>{children}</span>;
}

export function Table({ head, children }: { head: string[]; children: ReactNode })
{
	return (
		<div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-900/5">
			<table className="w-full text-left text-sm">
				<thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
					<tr>
						{head.map((cell) => <th key={cell} className="px-4 py-3 font-medium">{cell}</th>)}
					</tr>
				</thead>
				<tbody className="divide-y divide-slate-100">{children}</tbody>
			</table>
		</div>
	);
}

export const cell = "px-4 py-3 align-top";

export function Button({ children, onClick, disabled, variant = "primary" }: { children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "primary" | "ghost" })
{
	const styles = variant === "primary"
		? "bg-teal text-white hover:bg-teal-dark disabled:bg-slate-300"
		: "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 disabled:text-slate-400";
	return (
		<button onClick={onClick} disabled={disabled} className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${styles}`}>
			{children}
		</button>
	);
}