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
