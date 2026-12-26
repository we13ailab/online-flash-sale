# Flash Sale demo requirements

Status · Draft for review. This phase delivers design documents and a browser prototype.

## Shopper experience

- Browse searchable, filterable sale listings with product details, price, sale window, and estimated availability. Show scheduled, live, ended, and sold-out states. Server time governs eligibility.
- Reserve one unit per shopper per sale item. The demo checks out one SKU per order. A successful hold locks the quoted INR price for five minutes, inclusive of the demo's zero shipping and tax. The countdown reflects the server deadline.
- Resume a checkout after refreshing. Show payment pending, approved, declined, timed out, cancelled, expired, and sold-out outcomes. Let a shopper cancel while checkout remains open and track compensation. Show order ID, total, and final order status.
- Simulate authorization, capture, void, refund, delayed callbacks, duplicate deliveries, and ambiguous responses. Use scenario controls and synthetic identities. Collect no card data.
- Support keyboard operation, mobile through desktop layouts, focus management, announced status changes, and readable timers without per-second screen reader interruptions.

## Operator experience

- Seed and reset isolated demo sales with reproducible stock, schedules, products, prices, and shopper identities. Restrict operator actions and fault injection to authorized demo environments.
- Inspect sale health, stock conservation, HTTP saturation, event lag, checkout outcomes, expiry, and compensation. Link dashboards and alerts to runbooks and traces. Support auditable reconciliation and event replay.
- Provide repeatable local startup, fixture reset, smoke tests, JMeter execution, reporting, and alert drills.

## Correctness and cancellation

- Preserve `initial = available + held + committed` per sale SKU at every committed inventory transaction. Confirm at most one order per shopper per sale SKU. A cancelled or expired attempt frees eligibility once its stock is released. Sold-out responses never create holds.
- Every write carries a stable operation identity. An identical replay recovers the original resource or outcome. Reusing an HTTP idempotency key with different input returns a conflict.
- Use the transactional outbox pattern for every domain command or event that follows a service state change. Commit state and its outbox record in the same owning MySQL transaction, then publish outside the transaction with at-least-once delivery. Consumers record message receipt and business effects atomically, so retries, duplicate deliveries, crashes, and replay do not apply effects twice. Monitor relay lag and reconcile stuck records.
- Confirmation, cancellation, and deadline expiry compete through a durable order decision. Cancellation wins only while the decision is open. A successful cancellation eventually releases stock and voids or refunds any payment effect. Report cancellation pending until both effects reconcile. After confirmation, return a conflict and the confirmed order. Returns are outside demo scope.
- A transport timeout or process crash does not establish a payment outcome. Resolve ambiguous results by querying the simulator and handling late events. Terminal cancellation requires proof of no outstanding payment effect.
- Database outage, Redis outage, broker outage, pressure, and downstream delays have explicit responses. Preserve authoritative writes, bound waiting, and offer retry guidance where applicable.

## Proposed acceptance targets

- In an uncontended smoke run, confirm a purchase, decline a payment, expire a hold, and cancel an in-flight payment. Run the same scenario on repeated requests and after a restart.
- Release 500 distinct authenticated shoppers against 50 units using a synchronized JMeter burst. With healthy dependencies and successful payment, verify exactly 50 confirmed orders, zero negative stock, zero duplicate confirmations, and terminal accounting for all admitted attempts. For bursts with overload rejection, separately measure rejection and verify no more than 50 confirmations. Test refill after compensation.
- Starting targets on a documented local hardware profile are checkout submission p95 ≤ 500 ms, catalog p95 ≤ 200 ms, admitted checkout terminal convergence within 60 seconds under healthy conditions (excluding deliberate payment delays and hold expiry), and zero unexpected 5xx for the healthy baseline. Track rejections and p99 separately. Ratify targets with measured capacity.
- Pass the failure and replay matrix in the implementation plan. Verify a provisioned alert fires and resolves during a controlled outage.

## Boundaries

The prototype runs on port 4174 with local simulated data. The approved implementation adds distributed persistence and real concurrency tests. Fulfillment, real payments, tax calculation, and a production customer identity integration are outside the demo scope.

## Delivery and design traceability

- Implement one approved phase at a time. Keep a small test set that proves critical behavior and each phase's exit criteria.
- Use Java 21 with virtual threads and a compatible stable Spring Boot 4 release. Deploy gateway, catalog, inventory, orders, and payments independently with MySQL ownership boundaries and Redis-assisted caching and admission.
- Run durable, observable, cancellable distributed checkout with event replay and compensation. Use Kafka for the initial delivery path. Evaluate RabbitMQ only if a distinct queueing need emerges.
- Deliver individual Grafana boards for sale business outcomes, JVM and application runtime, MySQL, Kafka and consumer groups, consumer logs, gateway and dependencies, and alerts. Correlate metrics, structured logs and traces. Verify provisioned boards against live demo telemetry when implementing phase 5b.
- After the local application phases, create a dedicated deployment branch for Floci running in Docker, Helm charts, and a locally emulated EKS cluster. Provide dev, qa, and prod configuration profiles and matching Kubernetes namespaces. Keep local production simulation distinct from a real AWS production deployment, and verify installation, upgrades, rollback, health, and namespace isolation on the local cluster.
- At phase close, publish HLD, LLD, request flows and sequence diagrams for the delivered scope. Keep C4-PlantUML and UML source plus readable ASCII companions. Cover service ownership, data and API contracts, failure and cancellation paths, operational evidence, and any deferred decisions. See [design handoff](docs/DESIGN-HANDOFF.md).
