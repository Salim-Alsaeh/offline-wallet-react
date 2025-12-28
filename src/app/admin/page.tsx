import { redirect } from "next/navigation"

import { prisma } from "@/lib/prisma"
import { getSessionUser } from "@/lib/auth-server"
import AdminDashboard from "@/app/admin/admin-dashboard"

export default async function AdminPage() {
  const user = await getSessionUser()
  if (!user || user.role !== "admin") {
    redirect("/login")
  }

  const [agents, allowances] = await Promise.all([
    prisma.user.findMany({ where: { role: "agent" }, orderBy: { email: "asc" } }),
    prisma.offlineAllowance.findMany({
      orderBy: { createdAt: "desc" },
      include: { agent: true, _count: { select: { tokens: true } } }
    })
  ])

  return (
    <AdminDashboard
      agents={agents}
      initialAllowances={allowances}
      userEmail={user.email}
    />
  )
}
