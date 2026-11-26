# AGENTS.md — Instructions for coding agents

## 1. Project objective

Build a hackathon MVP for a ToloMEO product passport and lifecycle traceability prototype.

Read `docs/ARCHITECTURE.md` before making changes.
Follow the code conventions in `docs/CODE_STYLE.md` when editing source files.

The goal is a working end-to-end demonstration, not an elaborate enterprise platform. Prioritise a product passport page backed by a real REST API and SQLite.

Do not claim full EU Digital Product Passport compliance.

## 2. Agreed stack

- TypeScript
- React
- Vite
- Tailwind CSS
- Node.js
- Fastify
- SQLite
- HTTP REST API with JSON

Use npm unless the existing repository already uses another package manager. Inspect the repository before changing its setup.

## 3. Working rules

Follow the project code style documented in `docs/CODE_STYLE.md`, including omitting braces around single-statement `if` branches.

1. Inspect before editing. Report the existing structure, scripts and installed dependencies.
2. Do not replace or reconfigure working project setup without a concrete reason.
3. Implement the smallest complete vertical slice first: SQLite seed data -> API -> React passport page.
4. Keep the architecture a modular monolith.
5. Keep frontend and backend separate. The browser must never access SQLite directly.
6. Keep business rules and access checks in the backend.
7. Use explicit TypeScript types for API request and response data.
8. Validate route parameters and handle expected errors.
9. Do not expose raw database rows as the public API contract.
10. Avoid unnecessary abstractions, dependencies and generic frameworks.
11. Do not add Docker, Kubernetes, microservices, blockchain or cloud services.
12. Do not invent real integrations. Mock or document future integrations clearly.
13. Do not represent a UI-only role selector as real authentication.
14. Keep lifecycle history append-only at the application level.
15. Do not overwrite an instance's production Revision after a repair.
16. Preserve document version history and distinguish versions from applicability.
17. Do not silently delete or rewrite existing user work.

## 4. Domain rules

Use these concepts consistently:

- Product Model: general product definition.
- Variant: a specific regional/functional version of a model.
- Revision: engineering/production configuration of a variant.
- Lot: production batch.
- Instance: individual physical product with a serial number.
- Lifecycle Event: an event in the history of an instance.
- Document: logical document identity.
- DocumentVersion: a published version of a document.
- DocumentApplicability: the products/revisions/instances to which a version applies.

Relationships:
- Variant belongs to Product Model.
- Revision belongs to Variant.
- Lot is associated with one production Revision for this MVP.
- Instance references its Model, Variant, production Revision and Lot.
- Enforce consistency between these references where practical.

A repair to one unit creates a lifecycle event; it does not rewrite its production Revision.

A correction to an event should be represented by a new corrective event referencing the original, not silent mutation.

## 5. Backend boundaries

Use Fastify for HTTP routing.

Keep code organised by responsibility. A route should validate input, call the relevant module/service and return an explicit response DTO. Database access belongs behind a repository or focused database layer, not in React components.

Suggested modules:
- products
- instances
- events
- documents

Do not create a complicated dependency-injection framework. A few explicit functions and imports are sufficient.

## 6. API contract

Implement at least:

- `GET /api/health`
- `GET /api/passports/:serialNumber`

If time allows:
- `GET /api/passports/:serialNumber/events`
- `GET /api/passports/:serialNumber/documents`

The passport response should contain enough information for the UI:
- instance identity and serial number;
- product model;
- variant;
- production revision;
- lot;
- production date;
- manufacturer;
- lifecycle events;
- applicable document metadata and versions.

Use `404` for an unknown serial number and sensible validation/error responses.

## 7. Frontend expectations

Build a clean, responsive product passport page.

Prioritise:
- clear product identity at the top;
- model / variant / revision / serial number;
- production and lot information;
- chronological lifecycle timeline;
- documents and version labels;
- loading, empty and error states.

Fetch data from the backend. Do not hardcode the passport data in the React page once the API exists.

A JSON view is useful but secondary to the readable passport page.

## 8. Scope discipline

Must have:
- working local frontend;
- working local API;
- SQLite persistence;
- seed data;
- one working passport lookup;
- readable passport UI;
- basic lifecycle history and document versions.

Nice to have:
- search by serial number;
- JSON view;
- simulated public/service/manufacturer view, clearly labelled as a demo;
- QR code;
- event correction example.

Do not sacrifice the working core to implement nice-to-have features.

## 9. Agent workflow

At the start:
1. Inspect the repository and available tooling.
2. Summarise what is already configured.
3. Propose the smallest implementation plan.
4. Identify any blocker before editing.

Then work in short steps:
1. establish the API and database;
2. add deterministic seed data;
3. verify the API with a real request;
4. connect React to the API;
5. build the passport UI;
6. verify the full flow;
7. write run instructions.

After each meaningful step, report:
- files changed;
- what now works;
- commands/tests run;
- known limitations;
- the next smallest step.

Do not stop after generating scaffolding. Run the application and verify the vertical slice.

## 10. Completion checklist

Before declaring completion:
- [ ] frontend starts;
- [ ] backend starts;
- [ ] database is created and seeded;
- [ ] health endpoint responds;
- [ ] known serial number returns passport JSON;
- [ ] unknown serial number returns 404;
- [ ] React fetches real API data;
- [ ] timeline and documents render;
- [ ] loading and error states work;
- [ ] TypeScript/build checks pass;
- [ ] README contains exact run commands;
- [ ] simulated features and limitations are clearly disclosed.
