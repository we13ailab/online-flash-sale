# Quickdrop · Flash Sale demo

The project is in the planning and mock UI phase. Review the [requirements](REQUIREMENTS.md), [implementation phases](PLAN.md), [distributed checkout design](docs/ARCHITECTURE.md), and [agent instructions](AGENTS.md).

## Local prototype

Run `npm start` with Node.js 21 or later, then open <http://127.0.0.1:4174>. No dependency installation is required. Set `QUICKDROP_PORT` to choose a different port.

Open a product to hold stock and choose a simulated approval, decline, timeout, or delayed approval. You can cancel a held or pending order and inspect past attempts via Orders. The demo controls can expire a hold, simulate sold-out stock, or reset local data. The Operations view contains illustrative panels with synthetic data. Stock and orders exist only in this browser's storage. Distributed behavior and live Grafana are planned in [PLAN.md](PLAN.md).
