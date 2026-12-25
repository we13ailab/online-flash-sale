# Agent instructions

Read [Requirements](REQUIREMENTS.md), [Implementation plan](PLAN.md), and [Distributed checkout design](docs/ARCHITECTURE.md) before changing behavior. Planning and the browser mock are the active phase. Begin service implementation after the plan is approved.

- Use Java 21 and the approved Spring Boot 4 dependency set. Pin supported stable tools and images. Use the Boot BOM and compatible release trains. Keep local setup reproducible.
- Respect service ownership of databases and domain contracts. Keep business decisions inside their owning service. Do not read another service's tables.
- Preserve the inventory accounting and checkout state invariants. Treat retries, duplicate deliveries, restart, and late events as normal operation. Keep provider calls and event publishing outside SQL transactions. Commit domain state and outbox records together.
- Persist idempotency, saga progress, and compensation. Require evidence of provider settlement before marking ambiguous payments resolved. Exercise competing transitions against real MySQL.
- Keep Redis optional for correctness. Bound queues, connection pools, concurrency and retries. Carry trace and correlation context without emitting secrets or personal data.
- Verify changed paths through their normal entry points. Run scoped unit, integration and contract tests and update JMeter plans or observability files when affected. Record workload, environment, and results before making performance claims.
- Keep the storefront accessible and distinguish simulated flows from implemented integrations. Do not commit credentials, load test output, or generated build files.
- Close each phase with the applicable [design handoff](docs/DESIGN-HANDOFF.md). Keep PlantUML and ASCII views aligned with actual behavior and run the minimal checks in the phase plan.
