import { NextResponse } from "next/server"
import { z } from "zod"
import crypto from "crypto"

import { prisma } from "@/lib/prisma"
import { requireRole } from "@/lib/auth-server"

const createSchema = z.object({
  agentId: z.string().min(1),
  totalAmount: z.number().int().positive(),
  tokenSize: z.number().int().positive()
})

export async function POST(req: Request) {
  const user = await requireRole(["admin"])
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 })
  }

  const { agentId, totalAmount, tokenSize } = parsed.data
  if (totalAmount % tokenSize !== 0) {
    return NextResponse.json(
      { error: "Total amount must be divisible by token size" },
      { status: 400 }
    )
  }

  const agent = await prisma.user.findUnique({ where: { id: agentId } })
  if (!agent || agent.role !== "agent") {
    return NextResponse.json({ error: "Invalid agent" }, { status: 400 })
  }

  const tokenCount = totalAmount / tokenSize

  const allowance = await prisma.$transaction(async (tx) => {
    const created = await tx.offlineAllowance.create({
      data: {
        agentId,
        totalAmount,
        tokenSize,
        remainingAmount: totalAmount,
        status: "active"
      }
    })

    const tokens = Array.from({ length: tokenCount }).map(() => ({
      token: crypto.randomUUID(),
      amount: tokenSize,
      allowanceId: created.id,
      agentId
    }))

    await tx.offlineToken.createMany({ data: tokens })

    return created
  })

  return NextResponse.json({ allowance })
}

export async function GET() {
  const user = await requireRole(["admin"])
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const allowances = await prisma.offlineAllowance.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      agent: true,
      _count: { select: { tokens: true } }
    }
  })

  return NextResponse.json({ allowances })
}
