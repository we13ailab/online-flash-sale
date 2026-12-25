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

Status · In progress. Local environment checks found Java 25, Maven 3.9.12, Docker CLI 29.9.3, and no access to Docker's Unix socket. Current Spring Boot documentation reports 4.2.0 stable and supports Java 17 through 27. Boot virtual thread execution requires Java 21 or later and `spring.threads.virtual.enabled=true`. Sources: [Spring Boot system requirements](https://docs.spring.io/spring-boot/system-requirements.html), [task execution and scheduling](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html).

Phase exit criteria remain a clean local Compose startup, service readiness, clean migrations and deterministic seed/reset. Docker-dependent checks remain blocked until the environment provides a working Docker daemon. Use the Java 21 toolchain regardless of the host's Java 25 runtime.
