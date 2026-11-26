# ToloMEO Product Passport — prototype

A DPP-ready product traceability prototype built on top of the ToloMEO PMS concept: one passport per physical unit, an append-only lifecycle history, versioned documents, server-side access rights and SHA-256 integrity.
It is **not** a fully compliant EU Digital Product Passport (Regulation (EU) 2024/1781): the mandatory data depends on delegated acts per product category.

## Run

Requires Node.js 24+ (uses the built-in `node:sqlite` and runs TypeScript directly).

```bash
npm run install:all
```

```bash
npm run api
```

```bash
npm run web
```

Open http://localhost:5173 for the manufacturer console and http://localhost:5173/p/VF300-000123 for the public passport (what the QR code opens).
The API listens on http://localhost:3000, Vite proxies `/api` to it.
The database `api/passport.db` is created and seeded on first start. To start from clean data: stop the API, run `npm run reset`, start it again.

The live ToloMEO connector logs in the same way as the official `tlm-cli`: Ory Kratos at `https://accounts.<instance>`, then `Authorization: Bearer <session token>` to `https://apis.<instance>`.
Put `TOLOMEO_USERNAME` and `TOLOMEO_PASSWORD` (or a ready `TOLOMEO_TOKEN`) in `.env.local` (not in git) and restart the API; the instance and other defaults are in `.env.local.defaults`.

Checks:

```bash
npm run typecheck
```

## Demo script

| Serial | What it shows |
|---|---|
| `VF300-000123` | Revision 1.0, installation date corrected by a linked event, motor replaced (production revision unchanged), status `Riparato` |
| `VF300-000124` | Full life cycle up to recycling, material recovery data |
| `VF300-000287` | Revision 1.1: gets user manual v2.0 while 000123 gets v1.0 of the same document |

The console has an overview, PMS models with variants and revisions, instances (66, two models, four lots), a global event log, documents, integrations and the notarization registry.
The access menu in the top bar switches the rights mask (demo only).

1. Open `VF300-000123` as **Pubblico**: only public events and documents arrive; the banner counts what was withheld by the server.
2. Switch to **Manutentore**: service events and the maintenance manual appear, the event form appears (`WriteEvents`).
3. Register an event, or a correction of an existing one: the original stays, struck through and linked.
4. Switch to **Auditor**, press *Verifica completa*: event hash chain, document hashes, published snapshot registry.
5. Run `npm run tamper` (edits event #4 directly in SQLite) and reload: the chain is reported broken at event #4.
6. *Vista JSON* shows the same object the page renders; QR and `/p/:serial` resolve to the public passport.
7. *Integrazioni*: *Verifica connessione* calls the real ToloMEO API (`GET /iot/models`) and shows its actual answer; *Sincronizza modelli* imports the models once the token has PMS access.

## Architecture

```text
React + Vite (web/)  --HTTP/JSON-->  Fastify (api/)  -->  SQLite (node:sqlite)
                                         ^
          PMS JSON export --adapter------+   (api/src/import/pms.ts)
          ERP/SAP CSV export --adapter---+   (api/src/import/erp.ts)
          ToloMEO PMS REST API --adapter-+   (api/src/import/tolomeo.ts)
```

- `shared/` — the API contract: response types (`passport.ts`) and the rights bitmask (`rights.ts`), used by both sides.
- `api/src/passport.ts` — assembles the passport DTO for a given rights mask; HTML and JSON views come from this one object.
- `api/src/events.ts` — append-only events, SHA-256 hash chain, status derived from history.
- `api/src/notary.ts` — notarization interface; the MVP writes to an internal registry table.
- `api/src/admin.ts` — console lists: overview, models, instances, event log, documents, sources, notary registry.
- `api/data/` — demo exports from PMS (models, variants, revisions), ERP (serials, lots), field events and documents.

Domain: Product Model → Variant → Revision → Lot → Instance. An instance stores its production revision and lot; model and variant are reached through the revision, so they cannot disagree.

### Access rights

Rights are a bitmask; every piece of data carries the bit required to read it, and the server returns only what the mask allows.

| Bit | Right | | Preset | Mask |
|---|---|---|---|---|
| 1 | `ReadPublic` | | Pubblico | 1 |
| 2 | `ReadOwner` | | Proprietario | 3 |
| 4 | `ReadService` | | Manutentore | 39 |
| 8 | `ReadManufacturing` | | Auditor | 31 |
| 16 | `ReadAudit` | | Produttore | 255 |
| 32 | `WriteEvents` | | | |
| 64 | `WriteDocuments` | | | |
| 128 | `ManageIntegrations` | | | |

A new right is a new bit; presets are just named masks and any combination works.
**Demo simplification:** the client sends its mask as `?rights=`. A real deployment derives the mask from the authenticated user, organization and delegation; the filtering code stays the same.

### Integrity

- Each document version stores the SHA-256 of its content (also returned as `X-Content-SHA256`).
- Each event stores `hash = sha256(prev_hash + canonical JSON of the event)`, so editing or removing any past event breaks the chain.
- SQLite triggers reject `UPDATE` and `DELETE` on events; corrections are new events with `correctsEventId`.
- Every served passport view gets a snapshot hash over canonical JSON; the first publication of each hash is recorded in `notary_records` with the fields of FR-VER-006.

## API

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/health` | |
| GET | `/api/passports/:serial?rights=N` | Passport DTO, `404` unknown serial, `400` invalid serial or mask |
| GET | `/api/passports/:serial/events?rights=N` | Visible events |
| GET | `/api/passports/:serial/documents?rights=N` | Visible documents with version history and applicability |
| GET | `/api/passports/:serial/integrity?rights=N` | Needs `ReadAudit`, else `403` |
| POST | `/api/passports/:serial/events?rights=N` | Needs `WriteEvents`; body `NewEventDto` |
| GET | `/api/documents/versions/:id/content?rights=N` | Document file, `403` without the required bit |
| GET | `/api/overview?rights=N` | Console dashboard |
| GET | `/api/models` | Model → variant → revision tree with lot and instance counts |
| GET | `/api/instances?rights=N` | Instances with derived status and hash chain check |
| GET | `/api/events?rights=N` | Event log across all instances |
| GET | `/api/documents?rights=N` | All document versions with their applicability target |
| GET | `/api/sources` | Authoritative sources and record counts |
| GET | `/api/notary?rights=N` | Notarization registry, needs `ReadAudit` |
| GET | `/api/integrations/tolomeo` | Live check of the ToloMEO PMS API |
| POST | `/api/integrations/tolomeo/sync?rights=N` | Imports PMS models, needs `ManageIntegrations` |

## Simulated or not implemented

- Authentication: none, rights are chosen in the UI (see above).
- PMS and ERP data: demo exports in `api/data/`, read through adapters at seed time.
- ToloMEO PMS: the live connector reads `GET https://apis.tolomeo-devel.io/iot/models` (`{ models: [{ id, name, description, tags }] }`, as in `tlm-cli`); an account without PMS permissions gets 403, without credentials 401. Imported models get a default variant and revision.
- Documents are small text placeholders stored in SQLite; no upload, antivirus or object storage.
- Notarization: internal table only; a timestamp authority or ledger would replace `notarize()`.
- Not done: CSV upload endpoint, data carriers other than QR, multilingual content, backups, EU registry adapter, configurable regulatory schemas.

See [docs/DECISIONS.md](docs/DECISIONS.md) for the architecture decision records.