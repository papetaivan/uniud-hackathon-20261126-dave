# ToloMEO Product Passport — Architecture

## 1. Purpose

Build a small prototype that extends the ToloMEO PMS concept into a product traceability and lifecycle-documentation platform.

The prototype demonstrates:
- a product passport for an individual physical product;
- the relationship between product model, variant, revision, production lot and individual instance;
- an append-only lifecycle history;
- document versions;
- public versus restricted information;
- a REST/JSON interface that could later serve web, mobile and integrations.

This is a prototype and an architectural foundation for future Digital Product Passport (DPP) work. Do **not** claim that it is fully EU DPP-compliant.

## 2. Architectural style

Use a **modular monolith**.

One backend application contains modules with clear responsibilities. They are not separate network services and are deployed together.

Why:
- suitable for a short hackathon;
- easy to run and debug locally;
- simple database transactions;
- avoids service discovery, network calls and distributed deployment;
- clear module boundaries leave room for future extraction if a real need appears.

Do not introduce microservices, Docker, Kubernetes, blockchain or cloud infrastructure into the MVP.

## 3. High-level architecture

```text
Browser
  React + TypeScript
       |
       | HTTP / REST / JSON
       v
Node.js API
  Fastify
       |
       +-- API routes / validation
       |
       +-- Domain modules
       |     Products
       |     Instances
       |     Events
       |     Documents
       |     Organizations / access rules
       |
       +-- Infrastructure
       |     SQLite repository
       |     Document storage
       |     Integration adapters (future)
       |
       v
    SQLite
```

The frontend must never connect directly to SQLite or read database files.

The backend is the enforcement point for validation, business rules and access control. React is responsible for presentation and user interaction, not authorization.

## 4. Main technologies

Source formatting follows the project conventions in [`CODE_STYLE.md`](CODE_STYLE.md), including omitting braces around single-statement `if` branches.

| Part | Technology | Responsibility |
|---|---|---|
| Frontend | React + TypeScript | Passport UI |
| Frontend tooling | Vite | Development server and build |
| Styling | Tailwind CSS | Layout and visual styling |
| Backend runtime | Node.js | Runs the API |
| HTTP server | Fastify | REST endpoints |
| Database | SQLite | Structured persistent data |
| Communication | HTTP + JSON | Frontend/backend contract |

Vite does not replace TypeScript type-checking. Run the project's type-check/build command before considering a task complete.

## 5. Domain model

The conceptual product hierarchy is:

```text
Product Model
  └── Variant
        └── Revision
              └── Lot
                    └── Instance
```

Definitions:

- **Product Model** — general product definition, e.g. a particular device model.
- **Variant** — a market, regional or functional variant, e.g. 110V and 230V.
- **Revision** — an engineering/design configuration of a variant.
- **Lot** — a production batch.
- **Instance** — one physical product with its own serial number and passport.

For the MVP, use these consistency rules:
- a Variant belongs to one Product Model;
- a Revision belongs to one Variant;
- a Lot is associated with one production Revision;
- an Instance belongs to a Model, Variant, Revision and, when applicable, a Lot;
- the referenced Revision must belong to the referenced Variant, and the Variant to the referenced Model.

A one-revision-per-lot rule is a useful MVP simplification, not a universal law. If mixed-revision lots become necessary, record the revision at instance level.

## 6. Production revision versus current condition

Do not overwrite the production Revision when a product is repaired.

Example:
- an instance was manufactured as Revision 1.0;
- later, a service centre replaces its motor;
- the instance remains manufactured as Revision 1.0;
- record a repair event describing the motor replacement.

Revision describes the product's engineering/production configuration. A lifecycle event describes what happened to one physical instance.

The current condition or installed components may be derived from lifecycle events. Do not confuse that with the immutable production revision.

## 7. Lifecycle events

Keep lifecycle history append-only.

An event should contain, where relevant:
- unique ID;
- instance ID;
- event type;
- occurred-at timestamp;
- registered-at timestamp;
- actor or organization;
- structured payload;
- references to related documents;
- optional reference to a corrected event.

Examples: manufactured, shipped, installed, inspected, repaired, component replaced, ownership transferred.

Do not silently edit or delete an event to hide a mistake. Add a corrective event that references the original event. For the MVP, a conventional relational table with append-only application rules is sufficient; full event-sourcing infrastructure is unnecessary.

## 8. Documents and versions

Keep document identity separate from document versions and applicability.

- **Document** — logical identity, e.g. “User manual”.
- **DocumentVersion** — a specific published version, e.g. 1.0 or 2.0.
- **DocumentApplicability** — which model, revision, lot or instance the version applies to.

Publishing a new version must not erase the previous version. A previous version can be marked superseded or withdrawn while remaining in history.

Do not assume that the newest document version applies to every previously manufactured product. Applicability must be explicit.

For the MVP, document metadata and a sample download link or placeholder are enough. Do not spend the hackathon building a sophisticated document-management system.

## 9. Access control

The backend decides which fields and documents a requester may access.

A QR code identifies a product; it does not prove that the person scanning it owns the product.

For the prototype:
- public passport data can include model, serial number, production date and selected lifecycle information;
- restricted repair details or internal documents must not be sent to an unauthorised client;
- a UI toggle may simulate public/service/manufacturer views, but it is only a demo mechanism;
- never describe a frontend-only role selector as real authentication or production-grade authorization.

A future implementation can use Users, Organizations, Memberships, Roles and Permissions. Keep the MVP's access logic small and server-side.

## 10. PMS and other integrations

ToloMEO PMS is authoritative for product definitions. Other connected systems may be authoritative for data in their own domains.

An **Integration Adapter** translates an external system's format into the platform's internal model.

```text
External PMS A JSON ----\
                         > Integration Adapter -> Internal Product model
External PMS B JSON ----/
```

Business logic and the frontend should not depend on a vendor-specific JSON structure. Replacing a PMS should primarily require changing its adapter, not rewriting the whole application.

Real PMS/ERP integrations are outside the MVP. Demonstrate the boundary in the architecture or with a small mock if time permits.

## 11. API contract

Minimum endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Check API availability |
| GET | `/api/passports/:serialNumber` | Retrieve a passport |
| GET | `/api/passports/:serialNumber/events` | Retrieve lifecycle events |
| GET | `/api/passports/:serialNumber/documents` | Retrieve applicable documents |

The passport endpoint should return a stable JSON structure assembled by the backend. Both the web UI and a future mobile app can consume the same contract.

Use appropriate HTTP status codes:
- `200` successful response;
- `400` invalid input;
- `404` unknown serial number;
- `500` unexpected server error.

Do not expose raw database rows as an accidental public API. Map database records to explicit response DTOs.

## 12. MVP user experience

Build one strong vertical slice:

1. A user opens a product passport by serial number.
2. The frontend requests the passport from the REST API.
3. The page shows product identity and production information.
4. The page shows a chronological lifecycle timeline.
5. The page lists relevant documents and their versions.
6. A JSON view or raw API endpoint demonstrates machine-readable access.

Suggested passport fields:
- product model;
- variant;
- production revision;
- serial number;
- production date;
- lot;
- manufacturer;
- lifecycle timeline;
- applicable documents and versions.

A QR code is optional. A manually entered serial number or a preconfigured passport URL is sufficient for the demo.

## 13. Suggested project structure

```text
tolomeo-passport/
  apps/
    web/
      src/
        components/
        pages/
        services/
    api/
      src/
        modules/
          products/
          instances/
          events/
          documents/
        infrastructure/
          database/
        server.ts
  packages/
    shared/
      src/
  docs/
    ARCHITECTURE.md
  AGENTS.md
  README.md
```

Keep this structure proportional to the code. Do not create empty abstractions or folders just to match the diagram.

## 14. Definition of done

The MVP is demonstrable when:
- frontend starts locally;
- backend starts locally;
- SQLite contains seed data;
- a known serial number returns a passport through the REST API;
- the React page displays data returned by that API;
- lifecycle events appear in chronological order;
- document versions are visible;
- unknown serial numbers produce a sensible 404 response;
- the README explains how to run the project and what is simulated.

## 15. Explicitly out of scope

Unless the core vertical slice is already complete, do not implement:
- real authentication and enterprise-grade authorization;
- live PMS/ERP/PLM integrations;
- EU DPP registry connectivity or a claim of compliance;
- blockchain;
- microservices;
- complex ownership transfer workflows;
- a full document storage/versioning platform;
- production deployment infrastructure.
