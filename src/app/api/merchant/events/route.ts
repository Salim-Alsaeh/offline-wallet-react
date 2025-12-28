import { NextResponse } from "next/server"

import { prisma } from "@/lib/prisma"
import { requireRole } from "@/lib/auth-server"

export async function GET() {
  const user = await requireRole(["merchant"])
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const events = await prisma.paymentEvent.findMany({
    where: { merchantId: user.id, status: "accepted" },
    orderBy: { receivedAt: "desc" },
    include: { agent: true }
  })

  const totalAccepted = events.reduce((sum, event) => sum + event.amount, 0)

  return NextResponse.json({ events, totalAccepted })
}
