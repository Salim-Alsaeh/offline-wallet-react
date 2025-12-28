import { cookies } from "next/headers"
import { SESSION_COOKIE, verifySession, type SessionUser } from "@/lib/auth"

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (!token) return null

  try {
    return await verifySession(token)
  } catch {
    return null
  }
}

export async function requireRole(roles: SessionUser["role"][]) {
  const user = await getSessionUser()
  if (!user || !roles.includes(user.role)) return null
  return user
}
