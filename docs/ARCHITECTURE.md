# Distributed checkout design

## Service ownership

| Service | Owns |
| --- | --- |
| Gateway | Public routing, shopper identity, request deadline, throttling and admission. No business state |
| Catalog | Product content, sale schedule and price configuration, Redis read projections |
| Inventory | Immutable inventory allocations and effective sale/price snapshots, mutable stock counters, holds and buyer eligibility |
| Orders | Order resource, request idempotency, checkout deadline and saga decision, compensation tracking |
| Payments | Dummy provider intents, authorization, capture, void and refund ledger, callback inbox and reconciliation |

Publish a versioned sale offer before opening the event. Inventory owns the snapshot used to enforce window, price and quantities. Catalog presents its read projection. Services use separately owned schemas, migrations and credentials. Use the primary for write decisions and read-your-write order status. Cross-service views update asynchronously.

## HTTP and event contracts

- `GET /api/sales/current` and `GET /api/products/{sku}` return offer details, approximate stock, and timing.
- `POST /api/checkouts` accepts sale SKU and a client idempotency key. Return 202 with an order ID and status URL after creating the order and its first outbox command. The first write binds identity, request fingerprint, and order ID. Derive buyer from authenticated identity.
- `POST /api/orders/{id}/payment` requests a simulated payment on a reserved checkout. `POST /api/orders/{id}/cancel` requests cancellation. Both are idempotent and check ownership. Cancel returns 202 while compensation is pending and 409 when confirmation has won.
- `GET /api/orders/{id}` yields reservation and checkout status, quote, deadline, and machine-readable outcome. Malformed requests return 400, absent resources return 404, overload returns 429 or 503 with a retry hint, and mismatched idempotency keys return 409. Business outcomes of admitted operations appear on the order.
- Define versioned command and event schemas. Include message ID, command operation ID, order ID, aggregate version where appropriate, occurred time, trace context and schema version. Partition checkout messages by order ID where practical. Expect duplicates and reordering across topics. Consumers enforce operation identity and valid state transitions independently of Kafka ordering.

## Checkout saga

1. Orders creates a saga with one open decision and an initial command deadline. Inventory atomically attaches buyer eligibility to this reservation, validates the offer window using database time, decrements available by one if positive, increments held, and writes the reservation and outbox reply. Use a primary-key conditional update, scoped uniqueness for current buyer eligibility, and an ordered lock policy for all inventory operations.
2. Orders receives the hold reply and persists the price, expiry and reserved status. The hold has a five-minute deadline from inventory creation. A delayed reply for an aborted order triggers or confirms release. Checkout shows the canonical deadline.
3. Payments authorizes and captures through a durable simulator intent with idempotent operation keys. Payments records intent before invocation and outcome afterward. An uncertain result enters reconciliation. A hold stays held while the open checkout is eligible for confirmation.
4. Orders serializes the decision on its row using database time. Capture success can decide **commit** only while open and before the deadline. Cancellation and expiry can each decide **abort** while open. At exact deadline, expiry wins over commit. Approved payment followed by a missed deadline is refundable.
5. On commit, Orders sends inventory commit. Inventory transitions the hold once from held to committed and acknowledges. Orders marks confirmed after the acknowledgment. A lost reply causes retry and read-back. An unexpected permanent commit rejection opens a reconciliation incident and keeps the order visibly pending.
6. On abort, Orders issues release and payment compensation independently. Inventory restores held stock and eligibility once. A release that arrives before reserve records an abort tombstone keyed by reservation ID so that a late reserve cannot take stock. Payments records a cancellation fence. A pending or late authorization is voided, a capture is refunded, and a declined or absent intent settles only after the service has fenced later payment initiation and resolved any provider request already in flight.
7. Orders records cancellation or expiry as terminal after proving inventory released or absent with a fence and payments compensated or absent with a fence. Late replies are processed against the durable decision. A compensation failure leaves an operator-visible pending state and retries or reconciliation continue.

Use monotonic decisions and state guards on every transition. A scheduler on Orders claims due, open sagas in bounded batches. Inventory reports overdue holds for reconciliation and waits for the Orders decision before releasing them. This preserves the fence between stock expiry and a winning commit. Track stock using a periodic authoritative query and compare order and payment outcomes separately after quiescence.

## Delivery and degradation

- Write service state and outbox in one SQL transaction. Publish at least once with a leased relay and recover expired leases. Consume into an inbox in the same transaction as business effects and acknowledge after commit. Persist command identity separately for logical retries with new delivery IDs.
- Apply timeout budgets, bulkheads, capped exponential backoff with jitter, circuit breaking for synchronous dependencies, and retry ownership at one layer per operation. Reconcile stuck work by scanning durable state. Use dead letter queues for poison messages with alerting and audited replay.
- Treat Redis stock and catalog data as hints. For Redis loss use bounded fallback for catalog and conservative local admission or 503 on checkout, according to the approved capacity envelope. Make MySQL failure explicit and avoid accepting checkout writes before durable persistence. With broker lag, return pending for accepted orders and reduce admission based on age/backlog. Recover expired work after restarts.
- Enable graceful draining and separate liveness from dependency-sensitive readiness. Limit JDBC connections across replicas and bound concurrency at the edge and around dependencies. Validate Java 21 pinning and scheduler behavior with JFR. Keep provider I/O outside transaction locks.
- Use local transactions and saga compensations across services. Audit decisions, releases, voids and refunds for repair. Retain idempotency, fences and inbox records for at least the configured replay and reconciliation horizon. Bound and monitor that horizon before purging.

## Path to larger sales

Cache product content at the edge and prewarm sale projections. Apply paced admission and a waiting room per hot sale before scaling write traffic. Scale stateless replicas within a measured connection budget. A single hot inventory row remains a throughput bound. If measurements warrant stock partitioning, assign disjoint quotas to inventory buckets and route allocation across them while keeping buyer deduplication globally authoritative. Rebalance quotas with fenced, audited transfers. Keep multi-region stock ownership single-writer per partition until ownership and failover semantics are explicitly designed and tested.

## Phase 2 local platform

The local deployment runs five independently packaged Java 21 applications with Spring Boot 4.2.1 and Spring Cloud 2026.0.1. The loopback gateway provides the platform's synthetic shopper session endpoint. It accepts HTTP Basic for the generated local credential and returns the stable `demo-shopper` identifier. Gateway route predicates cover catalog and order reads, with credentials stripped before proxying. Catalog, inventory, order, and payment business handlers are future phases. Gateway proxy budgets are two seconds to connect and three seconds to read.

MySQL initializes a schema and credential for each data-owning service on first boot. The gateway is stateless. Each service's Flyway V1 creates and seeds `service_metadata` with its service identifier. Readiness probes for those four services include JDBC, while liveness tracks the application. Each JDBC pool has a maximum of five connections. The smoke reset rebuilds fixtures from an empty, temporary volume.

The optional dependencies profile starts Redis and single-node KRaft Kafka on the internal Compose network. The optional observability profile starts Prometheus and Grafana with loopback ports. Prometheus scrapes the five service endpoints. Checkout workflows, message publication and consumption, sale fixtures, production identity, and dashboard behavior are delivered by subsequent phases.

## Phase 3 catalog and inventory

Catalog owns product descriptions, categories and image paths in its MySQL schema. Its public read API joins that content with an Inventory offer response. Inventory owns the effective INR price in minor units, sale window, server time and stock counters. Catalog uses `INVENTORY_URL` for the internal read. An unavailable inventory service makes the catalog request fail, while the owning stock remains unchanged.

Inventory V2 creates `sale_sku`, `inventory_reservation` and `inventory_operation`. A MySQL check constraint enforces `initial = available + held + committed`. A generated active buyer key prevents two held or committed reservations for the same buyer and sale SKU, and frees eligibility on release. Reserve locks the sale SKU row, checks the database sale clock and available stock, then updates counters and inserts the hold plus operation record in one transaction. The hold deadline is five minutes from creation. Commit and release serialize on the same sale SKU row and reservation row. Overdue holds are exposed for Orders to reconcile in Phase 4. Inventory does not independently release them because an Orders commit decision may already have won.

The internal API accepts a stable reservation ID and `Idempotency-Key` for reserve, commit and release. An identical successful operation replay returns the original operation outcome. Reusing a key with different input returns 409. A closed sale or active buyer returns 409, and sold-out returns 410. Product reads return 404 for an unknown SKU. Phase 4 adds order-owned abort decisions, reserve tombstones, and event delivery with the transactional outbox.
