# Phase decisions

## Phase 1 · Scope and plan review

Status · Complete. The user approved the storefront mock and authorized starting the first phase. The following planning defaults are accepted for the implementation baseline.

- Build an independently deployable Spring microservices demo using Java 21, stable Spring Boot 4, MySQL, Redis, Kafka, virtual threads, Micrometer, Grafana stack, and JMeter.
- Use one SKU and one unit per shopper per checkout, a five-minute inventory hold, INR demo prices, and pre-confirmation cancellation.
- Persist a durable saga decision. Cancellation and expiry compensate stock and payment, including late capture with refund. Treat unknown provider outcomes as unresolved until reconciled.
- Use Kafka initially. Keep RabbitMQ as an option for a separately justified workload.
- Implement distinct Grafana boards and close phases with HLD, LLD, C4-PlantUML, UML sequence, ASCII, and request flow documentation.
- Work phase by phase with minimum tests for invariants and phase exit criteria.
- The user approved the visual direction of the current mock. Backend service implementation remains in later planned phases.

The five-minute hold, one SKU per checkout, local performance targets, service boundaries, and Kafka selection remain design defaults subject to evidence from phase 2 platform compatibility and phase 3/4 correctness. This does not defer or remove any stated requirement.

## Phase 2 · Platform

Status · Complete. The platform pins Java 21, Maven Wrapper 3.9.16, and Spring Boot 4.2.1 with Spring Cloud 2026.0.1. The five service packages build with Java 21. [Spring Cloud release train](https://docs.spring.io/spring-cloud-release/reference/)

The isolated Compose smoke check passed from a fresh MySQL volume and after restart on Docker Engine 29.9.3. It verified the synthetic shopper identity, schema access boundaries and one metadata row per owning schema. The [phase handoff](DESIGN-HANDOFF.md#phase-2-platform) records the checks.

## Phase 3 · Catalog and inventory

Status · Complete. The catalog read API combines its own product content with Inventory's effective price, schedule, stock estimate and server time. Inventory owns the counters, five-minute reservations, operation replay, commit, release and overdue-hold report. MySQL 8.4 checks verified 30 holds and 10 sold-out results under 40 competing buyers, same-key replay and conflict, buyer refill, and competing commit and release. Inventory waits for an Orders decision before releasing overdue holds. The [handoff](DESIGN-HANDOFF.md#phase-3-catalog-and-inventory) records the contract and verification.

## Phase 4 · Checkout saga

Status · In progress. Orders will own the durable decision and first outbox command. Inventory and Payments will consume idempotent commands, record their effects and inbox entries in one transaction, and publish replies through local outboxes. Resolve uncertain provider results before marking cancellation or expiry terminal.

## Phase 7 · Local EKS deployment

The user added a final deployment phase after the local application, observability and load phases. Create a dedicated branch at that phase start for Floci in Docker, Helm charts, and Floci's Docker-backed local EKS implementation. Use dev, qa and prod application profiles with matching Kubernetes namespaces. Pin images and tools when the phase begins, and keep all three environments isolated on the local cluster. The phase acceptance gate includes install, upgrade, rollback, checkout smoke and namespace separation. [Floci project](https://github.com/floci-io/floci)
