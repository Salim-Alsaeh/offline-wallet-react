# Offline Wallet React

Prototype offline wallet/agent payments with bounded offline spending, deterministic reconciliation, and observability.

## What is included
- Next.js app (Admin, Agent, Merchant dashboards)
- Sync API with idempotency and token-based bounded spending
- PostgreSQL + Prisma persistence
- Prometheus + Grafana metrics
- Experiment scripts that generate CSV summaries
- LaTeX paper with auto-generated plots

## Quickstart (Docker)
Start containers:
```powershell
docker compose up --build -d
```

Initialize database:
```powershell
docker compose exec app npx prisma migrate dev --name init
docker compose exec app npm run prisma:seed
```

Open UIs:
```powershell
start http://localhost:3001/login
start http://localhost:9091
start http://localhost:3002
```

Grafana login:
- user: `admin`
- pass: `admin`

## Experiments
Run all experiments:
```powershell
docker compose exec app npm run experiment:all
```

Outage test (N receipts, optional delay seconds):
```powershell
docker compose exec app npm run experiment -- outage --n 10 --delay 2 --base http://localhost:3001
```

Replay storm (K replays):
```powershell
docker compose exec app npm run experiment -- replay --n 5 --replays 5 --base http://localhost:3001
```

CSV outputs:
- `experiments/scenario.csv`
- `experiments/outage.csv`
- `experiments/replay.csv`

## Paper and plots
Generate plots from CSVs (requires Python packages):
```powershell
python -m pip install pandas matplotlib
python tools/make_plots.py
```

Build everything (plots + PDF):
```powershell
.\tools\build_all.ps1
```

Optional: run experiments too:
```powershell
.\tools\build_all.ps1 -RunExperiments
```

Paper source:
- `offline_wallet_paper_overleaf_clean.tex`

Figures:
- `figures/`

## Observability notes
Overspend attempts are counted when a receipt is rejected for:
- `token_unavailable`
- `allowance_insufficient`

Backlog gauge semantics:
- `reconciliation_backlog` is the number of receipts that remain rejected after a sync batch.
