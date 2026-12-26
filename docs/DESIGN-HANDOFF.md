# Phase-end design handoff

The [architecture draft](ARCHITECTURE.md) is the initial HLD. Update it at the end of each implementation phase and record changes to assumptions or interfaces. Use the phase plan to link requirements to implementation and test evidence.

| Deliverable | Content |
| --- | --- |
| HLD | System context, container boundaries, service ownership, storage and broker decisions, deployment topology, scale limits, resilience and security assumptions |
| LLD | Affected components, state transitions and guards, tables and constraints, lock order, transaction boundaries, APIs, events, timeouts, retry policy, telemetry and reconciliation |
| C4 views | Context and container baseline, component zooms for Inventory and Orders, deployment when runtime topology is built |
| UML flows | Browse and admission, hold, checkout/capture, cancellation and expiry, duplicate delivery, unknown payment and late capture, reconnect, recovery and replay |
| ASCII companion | Plain-text equivalents for changed diagrams and request paths, with services, decision points, outcomes and sync/async links |
| Evidence | Minimal passing checks, current dashboard and alert links where applicable, reproducible JMeter parameters and results when measured, unresolved items |

Use titled C4-PlantUML diagrams with explicit boundaries, labels and relationship direction. Use PlantUML UML sequence diagrams with actor/service/database/queue participants and named alternative paths. Keep aliases consistent, source diagrams version-controlled, and rendering reproducible with a pinned PlantUML version and bundled C4 standard library. Use monospace fenced blocks for ASCII and keep flows narrow enough for terminal review. [C4 diagram types](https://c4model.com/diagrams) · [C4-PlantUML library](https://github.com/plantuml-stdlib/C4-PlantUML) · [PlantUML sequence notation](https://plantuml.com/sequence-diagram)

## Planning baseline

- [C4 container source](diagrams/containers.puml)
- [Checkout and cancellation sequence source](diagrams/checkout.puml)

```text
Quickdrop containers
-------------------
Shopper -> Storefront -> Gateway -> Catalog -> MySQL catalog schema
                           |          |
                           |          +---- Redis read projections
                           +--------------> Orders -> MySQL order schema
                           +--------------- Redis admission
                                                  |
                           Kafka <----------------+
                             |                  |
                             v                  v
                         Inventory           Payments
                             |                  |
                     MySQL stock schema    MySQL payment schema

Request flow
------------
POST checkout -> Orders persists order + outbox -> 202 with order URL
Kafka Reserve -> Inventory validates offer and holds stock -> HoldGranted
POST payment  -> Orders sends Pay -> Payments captures -> CaptureSucceeded

[commit wins before expiry]
Orders -> Kafka CommitHold -> Inventory commits hold -> Orders confirms

[cancel/expiry wins]
Orders -> Kafka ReleaseHold       -> Inventory restores stock or fences hold
       -> Kafka CompensatePayment -> Payments fences, voids or refunds
Both acknowledgments -> Orders reports terminal cancellation or expiry
Late capture         -> Payments reconciles and refunds before settlement

GET order -> Orders returns latest durable decision and progress
```

## Phase 2 platform

See [local platform setup](../README.md#local-platform), [its design](ARCHITECTURE.md#phase-2-local-platform), [deployment](diagrams/platform-deployment.puml), and [startup and authentication](diagrams/platform-startup.puml). The diagrams above this section describe planned checkout behavior.

```text
Developer -> Compose -> MySQL -> initialize schemas and accounts on empty volume
                       MySQL -> authenticated SQL check -> Compose starts apps
Catalog / Inventory / Orders / Payments -> own schema -> Flyway + DB readiness
Developer -> loopback Gateway -> GET /api/session -> 200 with demo ID or 401
Gateway -> Catalog / Orders -> configured GET paths for future API handlers
Dependencies profile -> Redis, Kafka
Observability profile -> Grafana -> Prometheus -> all five actuator metrics
```

The [platform smoke](../scripts/platform-smoke) builds each service independently, starts a fresh Compose project, checks readiness and authentication, verifies migrations and schema grants inside MySQL, restarts the services and dependencies, and checks them again. It also checks Grafana health and confirms all five Prometheus targets are up. It removes the temporary project, volumes, locally built images, and credentials on exit. [CI](../.github/workflows/platform.yml) uses the same smoke entry point.

Verified on 26 December 2026 with Java 21, Docker Engine 29.9.3, and the pinned MySQL 8.4 image. The Maven reactor build passed for all five applications. The isolated Compose smoke passed before and after restart. PlantUML 1.2025.10 accepted the handoff diagram sources. The smoke covers platform wiring and has no load measurements.

Validate the diagram sources with PlantUML 1.2025.10 and its bundled C4 library.

```sh
java -jar plantuml-1.2025.10.jar -checkonly docs/diagrams/*.puml
```

## Phase 3 catalog and inventory

The [inventory sequence](diagrams/inventory-reserve.puml) describes the implemented catalog read and inventory reserve path. See [Phase 3 architecture](ARCHITECTURE.md#phase-3-catalog-and-inventory) for table ownership, lock order, contracts and deferred saga work.

```text
GET product -> Gateway -> Catalog -> Inventory offer + server clock
                              -> Catalog content -> shopper response
Reserve -> lock sale SKU -> check operation, clock, stock and buyer
        -> update counters + hold + operation in one MySQL transaction
Commit/release -> lock sale SKU then reservation -> one state transition
Overdue hold -> report to Orders for the Phase 4 decision
```

Verified on 26 December 2026 with Java 21 and MySQL 8.4 on an isolated local fixture. The catalog product API returned the authoritative ₹2,499 headphones price and live sale window. A 40-buyer synchronized HTTP run against 30 watches produced 30 holds and 10 sold-out responses. Inventory remained `30 = 0 available + 30 held + 0 committed`. Same-key replay, different-payload conflict, active buyer conflict, competing commit and release, release replay, and buyer eligibility refill passed. Run `python3 scripts/inventory-smoke` against a freshly seeded inventory service to repeat the stock check. These are functional checks, not capacity measurements.

## Browser mock shopper flow

The [shopper sequence](diagrams/mock-shopper-flow.puml) covers the static storefront served by the local Node entry point. Hash navigation supports direct links and refresh. The browser checks the local sale schedule and simulated delivery serviceability before saving a reservation with its quoted price, estimate, and five-minute deadline. Existing browser orders retain their checkout status. Confirmed orders without tracking history start at Processed.

```text
Shopper -> Deal listing -> Product details -> Check pincode for demo estimate
  Scheduled -> countdown, Buy now disabled
  Ended / sold out -> status, Buy now disabled
  Live + stock + serviceable pincode -> browser stores hold -> Payment
    Approved -> Confirmation -> My orders -> Tracking
    Delayed -> pending -> simulated approval, cancellation or expiry
    Declined / timed out / cancelled / expired -> Orders status
Demo controls -> advance confirmed shipments one step per click
  Processed -> Picked up -> Out for delivery -> Delivered
```

The mock uses synthetic delivery estimates, payment outcomes, and shipping events. See the [local prototype instructions](../README.md#local-prototype) for a reproducible walkthrough.

A headless Chromium walkthrough at a 390 px viewport passed the scheduled-to-live transition, sold-out gating, pincode validation, refresh and delayed approval, all four tracking milestones, footer, hold expiry, and cancellation. The page fit the viewport without horizontal overflow on the tracking screen.
