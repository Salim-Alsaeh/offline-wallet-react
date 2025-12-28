import { NextResponse } from "next/server"

import { prisma } from "@/lib/prisma"
import { requireRole } from "@/lib/auth-server"

export async function GET() {
  const user = await requireRole(["agent"])
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const tokens = await prisma.offlineToken.findMany({
    where: { agentId: user.id, status: "available" },
    orderBy: { createdAt: "asc" }
  })

  const total = tokens.reduce((sum, token) => sum + token.amount, 0)

  return NextResponse.json({ tokens, total })
}
