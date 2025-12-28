# Demo & Test Guide

## Quick recovery if app is not running
1) Ensure containers are up:
   - `docker compose up --build -d`
   - `docker compose ps`
2) If `app` is missing, check the build logs:
   - `docker compose logs app`
3) Rebuild just the app:
   - `docker compose up --build app`
4) If ports are busy:
   - App now binds to `http://localhost:3001`
   - Postgres now binds to `localhost:5433`

## Full demo (UI)
1) Start services:
   - `docker compose up --build -d`
2) Run migrations + seed in the container:
   - `docker compose exec app npx prisma migrate dev --name init`
   - `docker compose exec app npm run prisma:seed`
3) Open the app:
   - `http://localhost:3001/login`
4) Observability:
   - Prometheus: `http://localhost:9091`
   - Grafana: `http://localhost:3002` (admin/admin)

## Demo flow
### 1) Admin: Mint allowance
- Login: `admin@example.com` / `password`
- Create allowance:
  - Agent: `agent@example.com`
  - Total amount: `1000`
  - Token size: `100`
- Verify the allowance list shows:
  - Total = 1000, Remaining = 1000, Minted = 10

### 2) Agent: Queue offline payments
- Login: `agent@example.com` / `password`
- Toggle **Offline mode** ON (banner under the header)
- Queue 2 payments (choose merchant + token)
- Optional: Turn off your network (or in Chrome DevTools -> Network -> Offline) to make it more real
- Leave Offline mode ON while queuing (no API calls will be made)
- Toggle **Offline mode** OFF
- Click **Sync now**
- Expected: accepted toasts, queue cleared, available balance reduced

### 3) Agent: Rejection case (amount mismatch)
- Queue 1 payment
- In DevTools -> Application -> Local Storage -> `offline_wallet_queue`
- Edit the queued item `amount` to a different number
- Click **Sync now**
- Expected: rejected item remains with reason `amount_mismatch`

### 4) Merchant: Verify settlement
- Login: `merchant@example.com` / `password`
- See accepted events and total amount

## Unit tests
Run from the host:
- `npm install`
- `npm test`

Or inside container:
- `docker compose exec app npm test`

Expected: tests in `tests/` pass.

## Experiments
If `npm` is not installed on your host, run experiments inside the container.

Outage test:
- `docker compose exec app npm run experiment -- outage --n 10 --delay 2 --base http://app:3000`
- Output: `experiments/outage.csv`

Replay storm:
- `docker compose exec app npm run experiment -- replay --n 5 --replays 5 --base http://app:3000`
- Output: `experiments/replay.csv`

Run all experiments (outage + replay):
- `docker compose exec app npm run experiment:all`
- Output: `experiments/outage.csv` and `experiments/replay.csv`

Scenario load (more realistic time series):
- `docker compose exec app npm run experiment -- scenario --batches 12 --batch 25 --interval 20 --jitter 10 --dup 0.25 --invalid 0.1 --overspend 0.1 --base http://app:3000`
- Output: `experiments/scenario.csv`

## Real offline simulation tips
- Chrome/Edge DevTools: Network tab -> select **Offline**
- Windows: disable Wi-Fi temporarily
- Ensure you re-enable network before clicking **Sync now**
