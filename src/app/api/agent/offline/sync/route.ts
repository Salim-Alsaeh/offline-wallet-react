import { NextResponse } from "next/server"
import { z } from "zod"

import { Prisma } from "@prisma/client"

import { prisma } from "@/lib/prisma"
import { counters, gauges, histograms } from "@/lib/metrics"
import { requireRole } from "@/lib/auth-server"

const eventSchema = z.object({
  client_event_id: z.string().uuid(),
  token: z.string().uuid(),
  merchant_id: z.string().min(1),
  amount: z.number().int().positive(),
  occurred_at: z.string().datetime()
})

const payloadSchema = z.object({
  events: z.array(eventSchema).min(1),
  backlog_size: z.number().int().nonnegative().optional()
})

type EventInput = z.infer<typeof eventSchema>

export async function POST(req: Request) {
  const user = await requireRole(["agent"])
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const parsed = payloadSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 })
  }

  const start = process.hrtime.bigint()
  counters.receipts_submitted_total.inc(parsed.data.events.length)
  histograms.sync_batch_size.observe(parsed.data.events.length)

  const results = [] as Array<{
    client_event_id: string
    status: "accepted" | "rejected" | "duplicate"
    reason?: string
  }>

  for (const event of parsed.data.events) {
    const result = await reconcileEvent(event, user.id)
    results.push(result)
  }

  const durationSeconds = Number(process.hrtime.bigint() - start) / 1_000_000_000
  histograms.reconciliation_duration_seconds.observe(durationSeconds)

  const duplicates = results.filter((r) => r.status === "duplicate").length
  const accepted = results.filter((r) => r.status === "accepted").length
  const rejected = results.filter((r) => r.status === "rejected").length
  const overspendReasons = new Set(["token_unavailable", "allowance_insufficient"])
  const overspendAttempts = results.filter(
    (r) => r.status === "rejected" && r.reason && overspendReasons.has(r.reason)
  ).length

  if (accepted) counters.receipts_accepted_total.inc(accepted)
  if (duplicates) counters.receipts_rejected_duplicates_total.inc(duplicates)
  if (rejected) counters.receipts_rejected_invalid_total.inc(rejected)
  if (overspendAttempts) counters.overspend_attempts_total.inc(overspendAttempts)

  if (typeof parsed.data.backlog_size === "number") {
    const backlogAfter = rejected
    gauges.reconciliation_backlog.set(backlogAfter)
  }

  return NextResponse.json({ results })
}

async function reconcileEvent(event: EventInput, agentId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.paymentEvent.findUnique({
      where: { clientEventId: event.client_event_id }
    })

    if (existing) {
      return {
        client_event_id: event.client_event_id,
        status: "duplicate" as const,
        reason: "duplicate"
      }
    }

    const merchant = await tx.user.findUnique({
      where: { id: event.merchant_id }
    })

    if (!merchant || merchant.role !== "merchant") {
      return {
        client_event_id: event.client_event_id,
        status: "rejected" as const,
        reason: "invalid_merchant"
      }
    }

    const tokenRecord = await tx.offlineToken.findUnique({
      where: { token: event.token }
    })

    if (!tokenRecord) {
      await createRejectedEvent(tx, event, agentId, "token_not_found")
      return {
        client_event_id: event.client_event_id,
        status: "rejected" as const,
        reason: "token_not_found"
      }
    }

    if (tokenRecord.agentId !== agentId) {
      await createRejectedEvent(tx, event, agentId, "token_wrong_agent", tokenRecord.id)
      return {
        client_event_id: event.client_event_id,
        status: "rejected" as const,
        reason: "token_wrong_agent"
      }
    }

    if (tokenRecord.amount !== event.amount) {
      await createRejectedEvent(tx, event, agentId, "amount_mismatch", tokenRecord.id)
      return {
        client_event_id: event.client_event_id,
        status: "rejected" as const,
        reason: "amount_mismatch"
      }
    }

    if (tokenRecord.status !== "available") {
      await createRejectedEvent(tx, event, agentId, "token_unavailable", tokenRecord.id)
      return {
        client_event_id: event.client_event_id,
        status: "rejected" as const,
        reason: "token_unavailable"
      }
    }

    const allowance = await tx.offlineAllowance.findUnique({
      where: { id: tokenRecord.allowanceId }
    })

    if (!allowance || allowance.status !== "active") {
      await createRejectedEvent(tx, event, agentId, "allowance_inactive", tokenRecord.id)
      return {
        client_event_id: event.client_event_id,
        status: "rejected" as const,
        reason: "allowance_inactive"
      }
    }

    if (allowance.remainingAmount < tokenRecord.amount) {
      await createRejectedEvent(
        tx,
        event,
        agentId,
        "allowance_insufficient",
        tokenRecord.id
      )
      return {
        client_event_id: event.client_event_id,
        status: "rejected" as const,
        reason: "allowance_insufficient"
      }
    }

    const spent = await tx.offlineToken.updateMany({
      where: { token: event.token, status: "available" },
      data: { status: "spent", spentAt: new Date() }
    })

    if (spent.count === 0) {
      await createRejectedEvent(tx, event, agentId, "token_unavailable", tokenRecord.id)
      return {
        client_event_id: event.client_event_id,
        status: "rejected" as const,
        reason: "token_unavailable"
      }
    }

    await tx.offlineAllowance.update({
      where: { id: allowance.id },
      data: { remainingAmount: { decrement: tokenRecord.amount } }
    })

    await tx.paymentEvent.create({
      data: {
        clientEventId: event.client_event_id,
        token: event.token,
        tokenId: tokenRecord.id,
        agentId,
        merchantId: event.merchant_id,
        amount: event.amount,
        occurredAt: new Date(event.occurred_at),
        status: "accepted",
        rawPayload: event
      }
    })

    return {
      client_event_id: event.client_event_id,
      status: "accepted" as const
    }
  })
}

async function createRejectedEvent(
  tx: Prisma.TransactionClient,
  event: EventInput,
  agentId: string,
  reason: string,
  tokenId?: string
) {
  await tx.paymentEvent.create({
    data: {
      clientEventId: event.client_event_id,
      token: event.token,
      tokenId,
      agentId,
      merchantId: event.merchant_id,
      amount: event.amount,
      occurredAt: new Date(event.occurred_at),
      status: "rejected",
      reason,
      rawPayload: event
    }
  })
}
