# Architecture decision records

Short records for the decisions listed in section 3.1.4.2 of the challenge, plus the ones specific to this prototype.

## ADR-01 PMS is the authoritative source of product definitions
Models, variants and revisions are imported from the PMS export and keep the PMS UUID as a stable technical id (`models.pms_id`). Other systems stay authoritative for their own data: ERP for serials, lots and production dates, MES for tests, field service for maintenance. Each event records its `source_system`.

## ADR-02 Distinct identities for model, lot and instance
Model, revision, lot and instance are separate tables with their own ids. The instance stores only its production revision and lot; model and variant are reached through the revision, so they cannot contradict it. The ERP adapter rejects a serial whose revision differs from the revision of its lot. Each identity has its own passport URL (`/p/model/…`, `/p/lot/…`, `/p/<serial>`), so the granularity of an identifier is explicit.

## ADR-03 The passport is generated, not stored
The passport is assembled on each request from current data and the requester's rights. There is no static PDF or stored passport document.

## ADR-04 HTML and JSON come from the same model
The React page renders the exact JSON object returned by `GET /api/passports/:serial`; the page has no data of its own.

## ADR-05 Append-only events with compensating corrections
Events cannot be updated or deleted (SQLite triggers). A correction is a new event referencing the original via `corrects_event_id`; both stay visible. A repair is an event and never changes the production revision. Lifecycle status is derived from the latest non-corrected event, never stored.

## ADR-06 Documents are linked, not embedded
The passport carries document metadata, version, hash and a URL; content is fetched separately and checked against the reader's rights. A document has many versions; applicability (model, revision, lot or instance) is set per version, so a new manual version does not silently apply to products built earlier.

## ADR-07 Public and restricted data separated on the server
Every event and document version carries the right required to read it. The server drops what the requester may not see and reports only how many items were withheld.

## ADR-08 Access rights as a bitmask
Rights are bits (`ReadPublic`, `ReadService`, `WriteEvents`, …) combined with OR; roles are named presets over them. Adding a right does not change existing masks, and any combination can be granted without new role types. The mask is stored per user and read from the session on every request; a request may only narrow it. Organizations and delegations would add masks on top without changing the filtering.

## ADR-09 Hashes and snapshots from the MVP
SHA-256 is stored for every document version and every event (as a hash chain). Each served passport view is hashed over canonical JSON and recorded once in the notarization registry.

## ADR-10 Blockchain behind a replaceable notarization interface
`notarize()` accepts resource type and id, hash algorithm and value, timestamp and publisher. The MVP stores them in an internal table; a timestamp authority, transparency log or ledger can replace the implementation without touching the domain.

## ADR-11 Regulatory schemas configurable, not hard-coded
Product facts beyond the base model are extensible attributes on any level of the hierarchy, inherited downwards. Category, regulation and customer requirements are versioned profiles in configuration that classify fields and validate the passport; a new profile needs no code or schema change. A technical outcome never claims regulatory conformity.

## ADR-12 External connectors are idempotent and traceable
Imports go through adapters that translate the source format into the internal model; only the adapter knows the vendor format. Instances keep the source system and source reference. Every connector creates instances through one function: a record the same source already delivered is reported as unchanged, an inconsistent one is quarantined with its cause without stopping the batch.

## ADR-13 No implicit compliance claim
The UI and documentation say "DPP-ready"; they do not claim conformity with Regulation (EU) 2024/1781.

## ADR-14 Modular monolith on Node.js and SQLite
One Fastify process with focused modules and one SQLite file: no services, containers or cloud resources to run the demo. The built-in `node:sqlite` avoids native build dependencies.