import { NextResponse } from "next/server"

import { prisma } from "@/lib/prisma"
import { requireRole } from "@/lib/auth-server"

export async function GET() {
  const user = await requireRole(["agent"])
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const merchants = await prisma.user.findMany({
    where: { role: "merchant" },
    orderBy: { email: "asc" }
  })

  return NextResponse.json({ merchants })
}
