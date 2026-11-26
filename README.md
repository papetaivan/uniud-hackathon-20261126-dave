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

The console has an overview, PMS models with variants and revisions, instances (66, two models, four lots), a global event log, documents, integrations, the notarization registry and user management.
It asks for a login; the public passport `/p/:serial` does not.
Demo accounts are created from `api/data/users.json` on the first start, the password equals the username:

| Username | Preset | Mask |
|---|---|---|
| `produttore` | Produttore | 511 |
| `manutentore` | Manutentore | 39 |
| `auditor` | Auditor | 31 |
| `proprietario` | Proprietario | 3 |

1. Open http://localhost:5173/p/VF300-000123: only public events and documents arrive; the banner counts what was withheld by the server.
2. Log in as `manutentore` and open `VF300-000123`: service events and the maintenance manual appear, the event form appears (`WriteEvents`).
3. Register an event, or a correction of an existing one: the original stays, struck through and linked; the author is the signed-in account.
4. Log in as `auditor`, press *Verifica completa*: event hash chain, document hashes, published snapshot registry.
5. Run `npm run tamper` (edits event #4 directly in SQLite) and reload: the chain is reported broken at event #4.
6. *Vista JSON* shows the same object the page renders; QR and `/p/:serial` resolve to the public passport.
7. On the passport, *Modello* and *Lotto* open the model and lot passports (`/p/model/:pmsId`, `/p/lot/:code`): documents valid for every unit they cover, the instance count, serials with `ReadManufacturing`.
8. As `produttore`, *Documenti → Pubblica una versione* uploads a new version: the previous current version for the same target becomes superseded, the author and the reason are shown with the version.
9. As `auditor`, open `VF300-000123`, `VF300U-000010` and `STA2-10001`: *Profili di conformità* shows conformant, invalid (weight in lb instead of kg) and incomplete (missing material composition and documents); the battery profile does not apply.
10. *Integrazioni*: *Verifica connessione* calls the real ToloMEO API (`GET /iot/models`) and shows its actual answer; *Sincronizza modelli* imports the models once the token has PMS access.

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
- `api/src/accounts.ts` — users, scrypt password hashes, sessions.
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
| 16 | `ReadAudit` | | Produttore | 511 |
| 32 | `WriteEvents` | | | |
| 64 | `WriteDocuments` | | | |
| 128 | `ManageIntegrations` | | | |
| 256 | `ManageUsers` | | | |

A new right is a new bit; presets are just named masks and any combination works.
Each user stores a mask; the server reads it from the session on every request, so a change made in *Utenti* applies at once.
An anonymous request gets `ReadPublic`.
The passport routes accept `?rights=N` to narrow the view below the session mask (the public page sends `?rights=1`); it never adds rights.

### Accounts

- Login `POST /api/session` sets an `HttpOnly`, `SameSite=Strict` cookie with a random token valid for 7 days; SQLite keeps only its SHA-256.
- Passwords are stored as scrypt hashes with a per-user salt.
- A new password set by an administrator closes all sessions of that user; deleting a user deletes their sessions.
- An administrator cannot delete their own account or remove `ManageUsers` from it, so one account can always manage users.

### Integrity

- Each document version stores the SHA-256 of its content (also returned as `X-Content-SHA256`).
- Each event stores `hash = sha256(prev_hash + canonical JSON of the event)`, so editing or removing any past event breaks the chain.
- SQLite triggers reject `UPDATE` and `DELETE` on events; corrections are new events with `correctsEventId`.
- Every served passport view gets a snapshot hash over canonical JSON; the first publication of each hash is recorded in `notary_records` with the fields of FR-VER-006.

### Audit, export, backups

- `audit_log` records every write, every document download and every read by a signed-in user: user and organization at that moment, action, resource, HTTP status, correlation ID, IP. Anonymous reads of public data are not logged.
- The correlation ID comes from the `X-Correlation-ID` request header or is generated, and is returned in the same response header. SQLite triggers reject `UPDATE` and `DELETE` on the log.
- *Esporta pacchetto* on the passport downloads a self-contained JSON: the passport for the current rights, the content of every visible document version in base64, and with `ReadAudit` the integrity report and the audit trail of the instance. `exportHash` covers everything else and goes to the notary registry.
- The API copies the database to `api/backups/` every `BACKUP_INTERVAL_HOURS` (default 6) and at start when the newest copy is older; each copy passes `PRAGMA integrity_check`, its SHA-256 goes to the notary registry, the latest 10 are kept.
- Restore: stop the API, `cp api/backups/<file>.db api/passport.db`, start it; compare `shasum -a 256` of the file with its `database_backup` record in *Notarizzazione*.

### Instance import

- Instances are created through `POST /api/instances` (JSON) or `POST /api/imports/erp` (SAP CSV, also *Integrazioni → Importazione ERP*); both need `ManageIntegrations` and go through one function, `createInstance()`.
- A record the same source already delivered (same serial, source system and source reference) is reported as unchanged, so imports can be repeated.
- An invalid CSV row is quarantined with its line and cause; the other rows are imported.
- `/p/:serial`, `/p/model/:pmsId` and `/p/lot/:code` are the identifier URLs, one per granularity: Vite (a reverse proxy in production) sends requests with `Accept: application/json` or `?format=json` to the API and browsers to the page.

### Document publishing

- `POST /api/documents/versions` needs `WriteDocuments` and takes the file as base64 with its target: PMS id of the model, `VARIANT/REVISION`, lot code or serial number; a target matching more than one record is rejected.
- Accepted are PDF, PNG, JPEG and UTF-8 text up to 5 MB; the first bytes must match the declared type. HTML and SVG are refused, files are served with `X-Content-Type-Options: nosniff`.
- The current version of the same document for the same target becomes superseded; versions for other targets keep applying to the products they were issued for. Author, organization and reason are stored in `document_publications`.

### Profiles and extensible attributes

- Attributes beyond the base model (`product_attributes`: key, value, unit, visibility, source) can be set on a model, revision, lot or instance; the most specific level wins, so an instance overrides what it inherits without changing the definition.
- Visibility applies to the effective value: a restricted override never falls back to the public inherited value.
- Profiles in `api/data/profiles.json` are versioned schemas per category, regulation, jurisdiction, date and granularity. Each field is classified as required, optional, reserved, derived or not applicable; rules check type, unit and vocabulary (`api/data/vocabularies.json`), required documents and that no event precedes production.
- A new category or customer profile is a new entry in the file, read at start; a rule naming a missing vocabulary stops the start.
- `GET /api/passports/:serial/compliance` evaluates the full data against every profile: conformant, incomplete, invalid or not applicable, and always `regulatoryCompliance: "not_assessed"`.

## API

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/health` | |
| GET | `/api/session` | Current user and rights, `user: null` when anonymous |
| POST | `/api/session` | Login, body `{ username, password }`, `401` on wrong credentials |
| DELETE | `/api/session` | Logout |
| GET | `/api/users` | Needs `ManageUsers` (`401` anonymous, `403` without the right) |
| POST | `/api/users` | Body `NewUserDto`, `409` for a taken username |
| PUT | `/api/users/:id` | Body `UserUpdateDto`; without `password` the password stays |
| DELETE | `/api/users/:id` | `400` for the own account |
| GET | `/api/passports/:serial?rights=N` | Passport DTO for the session rights, optionally narrowed by `rights`, `404` unknown serial, `400` invalid serial or mask |
| GET | `/api/passports/:serial/events?rights=N` | Visible events |
| GET | `/api/passports/:serial/documents?rights=N` | Visible documents with version history and applicability |
| GET | `/api/passports/:serial/integrity` | Needs `ReadAudit`, else `403` |
| POST | `/api/passports/:serial/events` | Needs `WriteEvents`; body `NewEventDto`, author from the session |
| GET | `/api/documents/versions/:id/content` | Document file, `403` without the required bit |
| GET | `/api/overview` | Console dashboard |
| GET | `/api/models` | Model → variant → revision tree with lot and instance counts |
| GET | `/api/instances` | Instances with derived status and hash chain check |
| GET | `/api/events` | Event log across all instances |
| GET | `/api/documents` | All document versions with their applicability target |
| GET | `/api/sources` | Authoritative sources and record counts |
| GET | `/api/notary` | Notarization registry, needs `ReadAudit` |
| GET | `/api/integrations/tolomeo` | Live check of the ToloMEO PMS API |
| POST | `/api/integrations/tolomeo/sync` | Imports PMS models, needs `ManageIntegrations` |
| GET | `/p/:serial` | Passport JSON for `Accept: application/json` or `?format=json`, the page otherwise |
| GET | `/api/passports/:serial/export?rights=N` | Export package as an attachment |
| POST | `/api/instances` | Body `NewInstanceDto`, needs `ManageIntegrations`; `201` created, `200` unchanged, `422` rejected with the cause |
| POST | `/api/imports/erp` | `text/csv` body, needs `ManageIntegrations`; returns created, unchanged and quarantined rows |
| GET | `/api/audit?resource=X` | Audit log, needs `ReadAudit`; optionally one serial, id or username |
| GET | `/api/models/:pmsId/passport?rights=N` | Model passport, `404` unknown model; also `/p/model/:pmsId` with JSON negotiation |
| GET | `/api/lots/:code/passport?rights=N` | Lot passport, `404` unknown lot; also `/p/lot/:code` with JSON negotiation |
| GET | `/api/profiles` | Configured profiles and vocabularies |
| GET | `/api/passports/:serial/compliance` | Profile validation, needs `ReadManufacturing` |
| POST | `/api/documents/versions` | Body `NewDocumentVersionDto`, needs `WriteDocuments`; `201`, `422` rejected with the cause |

## Simulated or not implemented

- Authentication: local accounts only, without organizations, delegation, password reset by email, login rate limiting or `Secure` cookies (the demo runs on plain HTTP).
- PMS and ERP data: demo exports in `api/data/`, read through adapters at seed time.
- ToloMEO PMS: the live connector reads `GET https://apis.tolomeo-devel.io/iot/models` (`{ models: [{ id, name, description, tags }] }`, as in `tlm-cli`); an account without PMS permissions gets 403, without credentials 401. Imported models get a default variant and revision.
- Documents are stored in SQLite as BLOBs; no antivirus scan or object storage. The demo documents are small text placeholders.
- Notarization: internal table only; a timestamp authority or ledger would replace `notarize()`.
- Backups are local copies on the same disk; off-site storage is left to the deployment.
- Not done: data carriers other than QR, multilingual content, EU registry adapter, editing profiles and attributes from the console, configurable field mapping for imports, webhooks.

See [docs/DECISIONS.md](docs/DECISIONS.md) for the architecture decision records.