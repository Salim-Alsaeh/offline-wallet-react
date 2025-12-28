import { describe, expect, it, beforeAll } from "vitest"

import { signSession, verifySession } from "@/lib/auth"

beforeAll(() => {
  process.env.AUTH_SECRET = "unit-test-secret"
})

describe("auth session", () => {
  it("signs and verifies a session token", async () => {
    const token = await signSession({
      id: "user-1",
      email: "agent@example.com",
      role: "agent",
      name: "Agent"
    })

    const session = await verifySession(token)

    expect(session).toEqual({
      id: "user-1",
      email: "agent@example.com",
      role: "agent",
      name: "Agent"
    })
  })
})
