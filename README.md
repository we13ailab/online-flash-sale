# Quickdrop · Flash Sale demo

The browser prototype and the Phase 2 local platform are available. Review the [requirements](REQUIREMENTS.md), [implementation phases](PLAN.md), [distributed checkout design](docs/ARCHITECTURE.md), and [agent instructions](AGENTS.md).

## Local prototype

Run `npm start` with Node.js 21 or later, then open <http://127.0.0.1:4174>. No dependency installation is required. Set `QUICKDROP_PORT` to choose a different port.

Open **View deal** for product specs, related deals, and a delivery estimate. Try pincode `560001` for a metro estimate or `900001` for the unavailable demo case. **Buy now** opens a separate payment screen during a live sale and holds one unit for five minutes. Choose a simulated approval, decline, timeout, or delayed approval. You can cancel a held or pending order and resume payment after refreshing.

After approval, use **Track order** on the confirmation page or open **Orders**. **Demo controls** can schedule a sale in 30 seconds, expire holds, simulate sold-out stock, advance shipment statuses, or reset local data. The Operations view contains illustrative panels. Stock, payment outcomes, delivery estimates, and order tracking are browser simulations.

## Fast development loop

Use `npm start` for storefront work. For backend changes, use Java 21 and run `./mvnw -pl services/<service> verify` to build and check the service you changed. Run its packaged JAR directly when you need HTTP checks. Set `SERVER_PORT` for each service you run side by side. Database services accept `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` for an existing MySQL 8.4 instance with a schema and account for that service.

Keep MySQL running between edits. Inventory transaction and contention checks use real MySQL. If you run the gateway directly, provide the generated `SHOPPER_PASSWORD` and point `CATALOG_URL` and `ORDERS_URL` at the locally running services. Use the Compose smoke check when changing deployment wiring, before closing a phase, and in CI.

## Local platform

Use Docker with Compose, Bash, OpenSSL, and curl. Generate local credentials once and start the stack.

```sh
scripts/local-env
docker compose --profile dependencies up --build --wait
curl http://127.0.0.1:8080/actuator/health/readiness
```

The gateway binds to loopback. Set `GATEWAY_PORT` to choose another port. For the demo identity, call `GET /api/session` with HTTP Basic username `demo-shopper` and the generated `SHOPPER_PASSWORD` in `.env`. Add `--profile observability` to enable Prometheus on 9090 and Grafana on 3000. Grafana uses username `admin` and the generated `GRAFANA_ADMIN_PASSWORD`.

Use `docker compose --profile '*' down` to stop the local stack and retain data. To reset the demo after stopping it, `docker compose --profile '*' down --volumes` deletes its local volumes. The next start recreates the four schemas and baseline service metadata. Reuse the same `.env` with an existing MySQL volume. Existing volumes from the early shared-account skeleton need a fresh volume or manual account migration before startup.

Run `scripts/platform-smoke` for an isolated clean build, startup, migration, authentication, and restart check. For a JVM-only build, select a Java 21 JDK and run `./mvnw verify` or `./mvnw -f services/catalog/pom.xml verify` for an individual service.
