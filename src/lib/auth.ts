import { SignJWT, jwtVerify } from "jose"

const SESSION_COOKIE = "offline_wallet_session"

const encoder = new TextEncoder()

export type SessionUser = {
  id: string
  email: string
  role: "admin" | "agent" | "merchant"
  name?: string | null
}

export function getAuthSecret() {
  const secret = process.env.AUTH_SECRET
  if (!secret) {
    throw new Error("AUTH_SECRET is not set")
  }
  return encoder.encode(secret)
}

export async function signSession(user: SessionUser) {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.name ?? null
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getAuthSecret())
}

export async function verifySession(token: string) {
  const { payload } = await jwtVerify(token, getAuthSecret())
  return {
    id: payload.sub as string,
    email: payload.email as string,
    role: payload.role as SessionUser["role"],
    name: (payload.name as string | null) ?? null
  }
}

export function sessionCookieOptions() {
  return {
    name: SESSION_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production"
  }
}

export { SESSION_COOKIE }
