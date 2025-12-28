const { PrismaClient, UserRole } = require("@prisma/client")
const bcrypt = require("bcryptjs")

const prisma = new PrismaClient()

async function main() {
  const password = await bcrypt.hash("password", 10)

  const users = [
    { email: "admin@example.com", role: UserRole.admin, name: "Admin" },
    { email: "agent@example.com", role: UserRole.agent, name: "Agent" },
    { email: "merchant@example.com", role: UserRole.merchant, name: "Merchant One" },
    { email: "merchant2@example.com", role: UserRole.merchant, name: "Merchant Two" }
  ]

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {
        role: user.role,
        name: user.name,
        passwordHash: password
      },
      create: {
        email: user.email,
        role: user.role,
        name: user.name,
        passwordHash: password
      }
    })
  }
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
