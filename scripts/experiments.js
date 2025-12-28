const fs = require("fs")
const path = require("path")

const DEFAULT_BASE = "http://localhost:3001"

function parseArgs() {
  const args = process.argv.slice(2)
  const command = args[0]
  const options = {}
  for (let i = 1; i < args.length; i += 2) {
    const key = args[i]
    const value = args[i + 1]
    if (!key || !value) continue
    options[key.replace(/^--/, "")] = value
  }
  return { command, options }
}

async function login(baseUrl, email, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  })
  if (!res.ok) {
    throw new Error(`Login failed: ${res.status}`)
  }
  const cookie = res.headers.get("set-cookie")
  if (!cookie) {
    throw new Error("Missing session cookie")
  }
  return cookie.split(";")[0]
}

async function authedFetch(baseUrl, cookie, pathName, options = {}) {
  const res = await fetch(`${baseUrl}${pathName}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
      cookie
    }
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Request failed ${pathName}: ${res.status} ${text}`)
  }
  return res.json()
}

function ensureCsv(filePath, header) {
  if (!fs.existsSync(filePath)) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, `${header}\n`)
  }
}

function appendCsv(filePath, row) {
  fs.appendFileSync(filePath, `${row}\n`)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function countResults(results) {
  const accepted = results.filter((r) => r.status === "accepted").length
  const duplicates = results.filter((r) => r.status === "duplicate").length
  const rejectedInvalid = results.filter((r) => r.status === "rejected").length
  const overspendAttempts = results.filter(
    (r) =>
      r.status === "rejected" &&
      (r.reason === "token_unavailable" || r.reason === "allowance_insufficient")
  ).length
  return { accepted, duplicates, rejectedInvalid, overspendAttempts }
}

async function ensureAllowance(baseUrl, tokenCount) {
  const adminCookie = await login(baseUrl, "admin@example.com", "password")
  const agentCookie = await login(baseUrl, "agent@example.com", "password")
  const agentMe = await authedFetch(baseUrl, agentCookie, "/api/me")
  const targetAgentId = agentMe.user?.id
  if (!targetAgentId) throw new Error("Could not resolve agent id")
  const tokenSize = 100
  const totalAmount = tokenCount * tokenSize
  await authedFetch(baseUrl, adminCookie, "/api/admin/allowances", {
    method: "POST",
    body: JSON.stringify({
      agentId: targetAgentId,
      totalAmount,
      tokenSize
    })
  })
}

async function runOutage(baseUrl, n, delaySeconds, output) {
  const cookie = await login(baseUrl, "agent@example.com", "password")
  let tokens = await authedFetch(baseUrl, cookie, "/api/agent/tokens")
  const merchants = await authedFetch(baseUrl, cookie, "/api/agent/merchants")

  const merchantId = merchants.merchants?.[0]?.id
  if (!merchantId) {
    throw new Error("No merchants found")
  }

  if (tokens.tokens.length < n) {
    await ensureAllowance(baseUrl, n)
    tokens = await authedFetch(baseUrl, cookie, "/api/agent/tokens")
  }
  if (tokens.tokens.length < n) {
    throw new Error(`Not enough tokens. Have ${tokens.tokens.length}, need ${n}`)
  }

  const events = tokens.tokens.slice(0, n).map((token) => ({
    client_event_id: crypto.randomUUID(),
    token: token.token,
    merchant_id: merchantId,
    amount: token.amount,
    occurred_at: new Date().toISOString()
  }))

  if (delaySeconds > 0) {
    await sleep(delaySeconds * 1000)
  }

  const start = Date.now()
  const response = await authedFetch(baseUrl, cookie, "/api/agent/offline/sync", {
    method: "POST",
    body: JSON.stringify({ events, backlog_size: events.length })
  })
  const durationSeconds = (Date.now() - start) / 1000

  const results = response.results || []
  const { accepted, duplicates, rejectedInvalid } = countResults(results)
  const backlogBefore = events.length
  const backlogAfter = rejectedInvalid

  const header =
    "time_iso,batch_size,backlog_before,backlog_after,accepted,duplicates,rejected_invalid,duration_seconds"
  ensureCsv(output, header)
  appendCsv(
    output,
    `${new Date().toISOString()},${events.length},${backlogBefore},${backlogAfter},${accepted},${duplicates},${rejectedInvalid},${durationSeconds.toFixed(3)}`
  )

  console.log("Outage test complete", {
    accepted,
    duplicates,
    rejectedInvalid,
    durationSeconds
  })
}

async function runReplay(baseUrl, n, replays, output) {
  const cookie = await login(baseUrl, "agent@example.com", "password")
  let tokens = await authedFetch(baseUrl, cookie, "/api/agent/tokens")
  const merchants = await authedFetch(baseUrl, cookie, "/api/agent/merchants")

  const merchantId = merchants.merchants?.[0]?.id
  if (!merchantId) {
    throw new Error("No merchants found")
  }

  if (tokens.tokens.length < n) {
    await ensureAllowance(baseUrl, n)
    tokens = await authedFetch(baseUrl, cookie, "/api/agent/tokens")
  }
  if (tokens.tokens.length < n) {
    throw new Error(`Not enough tokens. Have ${tokens.tokens.length}, need ${n}`)
  }

  const events = tokens.tokens.slice(0, n).map((token) => ({
    client_event_id: crypto.randomUUID(),
    token: token.token,
    merchant_id: merchantId,
    amount: token.amount,
    occurred_at: new Date().toISOString()
  }))

  await authedFetch(baseUrl, cookie, "/api/agent/offline/sync", {
    method: "POST",
    body: JSON.stringify({ events, backlog_size: events.length })
  })

  const start = Date.now()
  let acceptedDelta = 0
  let duplicateDelta = 0

  for (let i = 0; i < replays; i += 1) {
    const response = await authedFetch(baseUrl, cookie, "/api/agent/offline/sync", {
      method: "POST",
      body: JSON.stringify({ events, backlog_size: 0 })
    })

    const results = response.results || []
    acceptedDelta += results.filter((r) => r.status === "accepted").length
    duplicateDelta += results.filter((r) => r.status === "duplicate").length
  }

  const durationSeconds = (Date.now() - start) / 1000

  const header =
    "time_iso,replays,submitted_total,accepted_total_delta,duplicates_total_delta,duration_seconds"
  ensureCsv(output, header)
  appendCsv(
    output,
    `${new Date().toISOString()},${replays},${n * replays},${acceptedDelta},${duplicateDelta},${durationSeconds.toFixed(3)}`
  )

  console.log("Replay storm complete", {
    acceptedDelta,
    duplicateDelta,
    durationSeconds
  })
}

async function runScenario(baseUrl, options) {
  const batches = Number(options.batches || 12)
  const batchSize = Number(options.batch || 25)
  const interval = Number(options.interval || 20)
  const jitter = Number(options.jitter || 10)
  const duplicateRate = Number(options.dup || 0.2)
  const invalidRate = Number(options.invalid || 0.1)
  const overspendRate = Number(options.overspend || 0.1)
  const output = options.out || path.join("experiments", "scenario.csv")

  const cookie = await login(baseUrl, "agent@example.com", "password")
  let tokens = await authedFetch(baseUrl, cookie, "/api/agent/tokens")
  const merchants = await authedFetch(baseUrl, cookie, "/api/agent/merchants")
  const merchantId = merchants.merchants?.[0]?.id
  if (!merchantId) throw new Error("No merchants found")

  const totalNeeded = batches * batchSize
  if (tokens.tokens.length < totalNeeded) {
    await ensureAllowance(baseUrl, totalNeeded)
    tokens = await authedFetch(baseUrl, cookie, "/api/agent/tokens")
  }

  const tokenPool = tokens.tokens.slice()
  let tokenCursor = 0
  let previousAccepted = []
  const usedTokens = []

  const header =
    "time_iso,batch_index,batch_size,accepted,duplicates,rejected_invalid,overspend_attempts,duration_seconds"
  ensureCsv(output, header)

  for (let i = 0; i < batches; i += 1) {
    const duplicatesCount =
      i === 0 ? 0 : Math.min(previousAccepted.length, Math.floor(batchSize * duplicateRate))
    const invalidCount = Math.floor(batchSize * invalidRate)
    let overspendCount = Math.floor(batchSize * overspendRate)
    if (usedTokens.length === 0) overspendCount = 0
    if (overspendCount > usedTokens.length) overspendCount = usedTokens.length

    const remaining = batchSize - duplicatesCount - invalidCount - overspendCount
    const batchEvents = []

    for (let d = 0; d < duplicatesCount; d += 1) {
      batchEvents.push(previousAccepted[d])
    }

    for (let o = 0; o < overspendCount; o += 1) {
      const spentToken = usedTokens[o]
      batchEvents.push({
        client_event_id: crypto.randomUUID(),
        token: spentToken.token,
        merchant_id: merchantId,
        amount: spentToken.amount,
        occurred_at: new Date().toISOString()
      })
    }

    for (let inv = 0; inv < invalidCount; inv += 1) {
      const token = tokenPool[tokenCursor++]
      if (!token) break
      batchEvents.push({
        client_event_id: crypto.randomUUID(),
        token: token.token,
        merchant_id: merchantId,
        amount: token.amount + 1,
        occurred_at: new Date().toISOString()
      })
    }

    for (let v = 0; v < remaining; v += 1) {
      const token = tokenPool[tokenCursor++]
      if (!token) break
      const event = {
        client_event_id: crypto.randomUUID(),
        token: token.token,
        merchant_id: merchantId,
        amount: token.amount,
        occurred_at: new Date().toISOString()
      }
      batchEvents.push(event)
      usedTokens.push(token)
    }

    const start = Date.now()
    const response = await authedFetch(baseUrl, cookie, "/api/agent/offline/sync", {
      method: "POST",
      body: JSON.stringify({ events: batchEvents, backlog_size: batchEvents.length })
    })
    const durationSeconds = (Date.now() - start) / 1000

    const results = response.results || []
    const { accepted, duplicates, rejectedInvalid, overspendAttempts } = countResults(results)

    const resultMap = new Map(results.map((r) => [r.client_event_id, r.status]))
    previousAccepted = batchEvents.filter(
      (event) => resultMap.get(event.client_event_id) === "accepted"
    )

    appendCsv(
      output,
      `${new Date().toISOString()},${i + 1},${batchEvents.length},${accepted},${duplicates},${rejectedInvalid},${overspendAttempts},${durationSeconds.toFixed(3)}`
    )

    if (i < batches - 1) {
      const waitSeconds = Math.max(2, interval + randomInt(-jitter, jitter))
      await sleep(waitSeconds * 1000)
    }
  }

  console.log("Scenario load complete", {
    batches,
    batchSize,
    interval
  })
}

async function main() {
  const { command, options } = parseArgs()
  const base = options.base || DEFAULT_BASE

  if (command === "outage") {
    const n = Number(options.n || 10)
    const delay = Number(options.delay || 0)
    const out = options.out || path.join("experiments", "outage.csv")
    await runOutage(base, n, delay, out)
    return
  }

  if (command === "replay") {
    const n = Number(options.n || 5)
    const replays = Number(options.replays || 5)
    const out = options.out || path.join("experiments", "replay.csv")
    await runReplay(base, n, replays, out)
    return
  }

  if (command === "scenario") {
    await runScenario(base, options)
    return
  }

  console.log("Usage:")
  console.log("  node scripts/experiments.js outage --n 10 --delay 2 --base http://localhost:3001")
  console.log("  node scripts/experiments.js replay --n 5 --replays 5 --base http://localhost:3001")
  console.log(
    "  node scripts/experiments.js scenario --batches 6 --batch 20 --interval 10 --dup 0.2 --invalid 0.1 --overspend 0.1"
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
