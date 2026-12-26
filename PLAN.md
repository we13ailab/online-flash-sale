# Flash Sale implementation plan

Approved baseline · Phases 1 and 2 are complete. The storefront mock is approved and the local platform passed its startup and restart checks. Phase 3 covers catalog reads and inventory correctness. Scope decisions are recorded in [phase decisions](docs/PHASE-DECISIONS.md).

## Platform

| Area | Proposed choice |
| --- | --- |
| Backend | Java 21 LTS toolchain and runtime, Maven Wrapper, current compatible stable Spring Boot 4.x, Spring MVC, Spring JDBC, Flyway, Spring Security |
| Concurrency | Virtual threads via `spring.threads.virtual.enabled=true`, explicit admission limits and connection pools, JFR checks for pinning on Java 21 |
| Data | MySQL 8.4 LTS with per-service schemas/accounts locally, Redis for shared read cache and rate limiting |
| Messaging | Apache Kafka in KRaft mode for durable, replayable domain events and checkout commands. Run a single broker locally and document replicated production settings |
| Edge | Route only public APIs through the gateway, with authentication, request budgets, and rate limits. Use a Boot-compatible Spring Cloud Gateway line if supported by the chosen baseline |
| UI | Current prototype is dependency-free HTML, CSS, and JavaScript. Review the production UI framework when approving the implementation |
| Telemetry | Actuator and Micrometer, Prometheus metrics, OpenTelemetry via Grafana Alloy, Loki logs, Tempo traces, Grafana dashboards and Grafana-managed alerts |
| Tests and runtime | JUnit, Testcontainers, contract tests, browser tests, Apache JMeter CLI, Docker Compose, CI |

Pin concrete versions and image digests after checking Java 21 compatibility, Spring release-train alignment, and support at implementation kickoff. Keep MySQL on its LTS line. Use Kafka alone initially. Consider RabbitMQ for a separately justified work-queue or routing workload with distinct ownership and failure behavior.

References. [Spring Boot requirements](https://docs.spring.io/spring-boot/system-requirements.html) · [Spring virtual-thread configuration](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html) · [MySQL InnoDB locking](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html) · [JMeter component reference](https://jmeter.apache.org/usermanual/component_reference) · [Grafana provisioning](https://grafana.com/docs/grafana/latest/alerting/set-up/provision-alerting-resources/file-provisioning/)

## Milestones

1. **Approve this draft.** Review one SKU per checkout, one unit per buyer and SKU, a five-minute hold, pre-confirmation cancellation, INR demo pricing, Kafka, and local performance targets.
2. **Build the local platform.** Add the gateway, service skeletons, Maven Wrapper, Compose profiles, schema migrations, deterministic seed/reset, authentication, health checks, and CI. Check independent builds and restarts.
3. **Prove inventory and contracts.** Implement catalog and inventory APIs, conditional stock allocation, durable reservation/expiry, single-buyer eligibility, and idempotency records. Use Testcontainers on real MySQL and assert invariant queries under contention.
4. **Build the checkout saga.** Add order orchestration, payment simulator, Kafka topics, transactional outbox and inbox tables, delivery retries, status queries, cancellation and reconciliation. Verify that state and outbox rows commit together, and that crash-before/after-publish, duplicate delivery, replay, and lost-provider-response paths converge before connecting the UI.
5. **Integrate storefront and operations.** Use server timestamps, secure identity, order polling with backoff, protected demo controls, provisioned dashboards and alert rules. Verify mobile and keyboard flows end to end.
6. **Exercise and document.** Run reproducible load and failure suites, record observed capacity, tune resources, and publish local operating, recovery, and replay procedures.
7. **Deploy to local EKS with Floci.** After phase 6, create a dedicated deployment branch. Run Floci in Docker with its local EKS implementation, package the five services and dependencies with Helm charts, and deploy dev, qa, and prod profiles into matching namespaces. Verify clean installs, upgrades, rollback, readiness, data and credential separation, and the checkout smoke path in each namespace. Record the pinned Floci, k3s, Helm, and image versions and document the local setup and teardown.

## Load and failure test matrix

| Exercise | Required observation |
| --- | --- |
| Smoke, ramp, synchronized 500/50 burst, and soak | Per-scenario outcomes, throughput, p50/p95/p99, well-defined sold-out versus overload, DB and injector saturation, inventory conservation |
| Same buyer with different keys, same key with duplicate payload, same key with different payload | One eligible hold, stable replay, payload conflict |
| Simultaneous cancellation, approval, reservation expiry and finalization | One durable decision. Cancellation or expiry winner converges to stock released and payment resolved. Confirmation winner remains confirmed |
| Duplicate, delayed, out-of-order events, worker restart and missed acknowledgment | Idempotent operation effects, monotonic state, bounded retries and reconciliation |
| Payment decline, timeout, late authorization/capture, failed void/refund | Recover provider state. Compensate late success, surface unresolved attempts and alert |
| MySQL contention or downtime, Redis flush/outage, Kafka pause or consumer loss | Bounded degradation, no oversell, backlog drain and state convergence after recovery |
| Crash at every saga boundary, including outbox commit and before/after publish | Replay or reconciliation completes missing steps without duplicate side effects |

Run JMeter in CLI mode with unique shoppers and generated keys, JSON extractors for status polling, finite deadlines, and a synchronization timer sized for each injector. Preserve raw results and HTML reports outside source control. Collect inventory/order/payment accounting across service APIs after quiescence and fail the test if any business invariant breaks.

## Telemetry and alerting

| Dashboard | Panels and proposed alerts |
| --- | --- |
| Traffic and capacity | Request rate, latency, 429/503/5xx, JDBC pool wait, InnoDB lock time, Redis hit ratio. Alert on unexpected 5xx above 1% for 5 minutes with a minimum traffic gate. Display sold-out separately |
| Sale funnel and inventory | Admission → hold → payment → confirmation, released/expired units, authoritative reconciliation drift. Alert on any confirmed drift or negative counter |
| Messaging and payments | Oldest outbox age, consumer lag, DLQ count, unresolved payments, stale compensations. Alert at outbox age above 60 seconds for 5 minutes, new DLQ records, or compensation older than 2 minutes for 5 minutes |
| Dependency health | Application readiness, MySQL, Redis, Kafka, metrics scrape health. Trigger and resolve a dependency alert through a local notification sink |

Version datasource, dashboard, alert, and notification provisioning. Use bounded route templates, service, decision, and outcome labels. Keep order and trace IDs in structured logs and trace context. Include an alert drill, first diagnostic query, prescribed operator action, and resolution signal in each runbook.

## Phase gates and minimum checks

Implement one numbered milestone per approved phase and verify its exit condition before moving to the next. Milestone 5 includes a separate dashboard phase after storefront integration. Start the following phase only after review. Keep automated cases focused on business invariants, phase exit criteria, and regressions. The failure matrix can combine multiple fault injections in the same integration fixture.

| Phase | Minimum verification |
| --- | --- |
| 1 · Review | Walk through the mock and agree defaults and boundaries |
| 2 · Platform | Compose readiness smoke and clean migration |
| 3 · Inventory | Real-MySQL contention test plus same-buyer and same-key replay checks |
| 4 · Saga | Parameterized happy, decline, expiry, and cancel flows, including a late capture and replay after restart |
| 5a · Storefront | Browser smoke covering reserve, resume, simulate payment, and cancel |
| 5b · Grafana | Provision the boards below, verify one real query per data source, and exercise one firing and resolved alert |
| 6 · Load and operations | One reproducible JMeter burst with invariant checks and one recovery drill initially. Add ramp/soak cases as the workload warrants |
| 7 · Local EKS deployment | On a dedicated branch, Helm lint and template checks, Floci EKS cluster startup, dev/qa/prod namespace installs, checkout smoke in each, upgrade and rollback, and namespace isolation checks |

### Grafana board deliverables for phase 5b

| Board | Question it answers | Panels and data sources |
| --- | --- | --- |
| Sale business metrics | Where are buyers dropping out, and did inventory balance? | Sale funnel, stock held/available/committed, declines, time to confirm, compensation outcomes, drift. Prometheus using Micrometer and the reconciliation job |
| JVM and app runtime | Is the service limited by CPU, memory, GC, or blocked calls? | Heap/nonheap, allocation and GC, process CPU, HTTP latency, connection pool usage/wait, executor saturation. Actuator and Micrometer. Validate virtual-thread pinning via JFR and label any JFR-derived panels explicitly |
| MySQL and inventory contention | Are transactions waiting on locks or running out of connections? | InnoDB row lock waits, deadlocks, connection utilization, transaction latency, slow-query rate. MySQL exporter, performance schema, and JDBC metrics |
| Kafka and consumer health | Which consumer group is behind and how old is the backlog? | Broker/partition health, group and partition lag, oldest outbox age, consume and retry rates, DLQ volume. Kafka JMX/client metrics and consumer group lag exporter |
| Consumer logs | Which message failed and can we trace its retries? | Loki error timeline, structured logs filtered by service, topic, group, outcome, and time. Open trace in Tempo by trace ID. Use order/message IDs as parsed fields |
| Gateway and dependencies | Is overload at admission, Redis, or downstream? | HTTP RED, rate limits, Redis operations/hit ratio/evictions, dependency errors and timeouts. Micrometer and Redis exporter |
| Alerts and response | What needs attention and which runbook applies? | Firing/resolved rules, scrape gaps, correlated incident panels, notification drill and runbook links. Grafana Alerting and Prometheus |

Provision stable dashboard UIDs, data-source UIDs, environment/service variables, links between boards, and explicit units. Compare JMeter spike timelines with Grafana across identical time ranges.

## Design deliverables at every phase close

Update the [design handoff](docs/DESIGN-HANDOFF.md) artifacts for the phase's implemented scope and report any deferred decisions. The planning phase has an initial HLD in [architecture](docs/ARCHITECTURE.md), a proposed C4 container view, an initial checkout sequence, and ASCII request flows. The implementation phases add the component, deployment, schema, contract, and test details as the design is realized. Treat documentation verification as a phase exit criterion.
