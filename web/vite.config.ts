import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import type { IncomingMessage } from "node:http";

const API = "http://127.0.0.1:3000";

function wantsJson(request: IncomingMessage): boolean
{
	const query = new URL(request.url ?? "/", "http://localhost").searchParams;
	return Boolean(request.headers.accept?.includes("application/json")) || query.get("format") === "json";
}

export default defineConfig({
	plugins: [react(), tailwindcss()],
	server: {
		proxy: {
			"/api": API,
			// The passport URL answers JSON to machine clients and the page to browsers
			"/p/": { target: API, bypass: (request) => (wantsJson(request) ? undefined : request.url) },
		},
	},
});