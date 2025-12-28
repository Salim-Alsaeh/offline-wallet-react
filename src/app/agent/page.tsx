import { redirect } from "next/navigation"

import { prisma } from "@/lib/prisma"
import { getSessionUser } from "@/lib/auth-server"
import AgentDashboard from "@/app/agent/agent-dashboard"

export default async function AgentPage() {
  const user = await getSessionUser()
  if (!user || user.role !== "agent") {
    redirect("/login")
  }

  const [tokens, merchants] = await Promise.all([
    prisma.offlineToken.findMany({
      where: { agentId: user.id, status: "available" },
      orderBy: { createdAt: "asc" }
    }),
    prisma.user.findMany({ where: { role: "merchant" }, orderBy: { email: "asc" } })
  ])

  return (
    <AgentDashboard
      userEmail={user.email}
      initialTokens={tokens}
      merchants={merchants}
    />
  )
}
