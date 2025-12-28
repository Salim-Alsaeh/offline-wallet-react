import { redirect } from "next/navigation"

import { prisma } from "@/lib/prisma"
import { getSessionUser } from "@/lib/auth-server"
import MerchantDashboard from "@/app/merchant/merchant-dashboard"

export default async function MerchantPage() {
  const user = await getSessionUser()
  if (!user || user.role !== "merchant") {
    redirect("/login")
  }

  const events = await prisma.paymentEvent.findMany({
    where: { merchantId: user.id, status: "accepted" },
    orderBy: { receivedAt: "desc" },
    include: { agent: true }
  })

  const totalAccepted = events.reduce((sum, event) => sum + event.amount, 0)

  return (
    <MerchantDashboard
      userEmail={user.email}
      initialEvents={events}
      initialTotal={totalAccepted}
    />
  )
}
