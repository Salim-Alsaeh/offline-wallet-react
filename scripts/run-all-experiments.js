const { spawnSync } = require("child_process")

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" })
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

function main() {
  const base = process.argv[2] || "http://app:3000"
  run("node", [
    "scripts/experiments.js",
    "scenario",
    "--batches",
    "12",
    "--batch",
    "25",
    "--interval",
    "20",
    "--jitter",
    "10",
    "--dup",
    "0.25",
    "--invalid",
    "0.1",
    "--overspend",
    "0.1",
    "--base",
    base
  ])
  run("node", ["scripts/experiments.js", "outage", "--n", "20", "--delay", "2", "--base", base])
  run("node", ["scripts/experiments.js", "replay", "--n", "10", "--replays", "6", "--base", base])

  console.log("Experiments complete.")
  console.log("Prometheus: http://localhost:9091")
  console.log("Grafana: http://localhost:3002 (admin/admin)")
}

main()
