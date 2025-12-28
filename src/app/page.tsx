import { redirect } from "next/navigation"

import { getSessionUser } from "@/lib/auth-server"

export default async function HomePage() {
  const user = await getSessionUser()
  if (!user) {
    redirect("/login")
  }

  if (user.role === "admin") {
    redirect("/admin")
  }
  if (user.role === "agent") {
    redirect("/agent")
  }
  if (user.role === "merchant") {
    redirect("/merchant")
  }

  redirect("/login")
}
