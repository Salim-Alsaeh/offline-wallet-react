-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('admin', 'agent', 'merchant');

-- CreateEnum
CREATE TYPE "TokenStatus" AS ENUM ('available', 'spent', 'void');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('accepted', 'rejected', 'duplicate');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfflineAllowance" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "totalAmount" INTEGER NOT NULL,
    "tokenSize" INTEGER NOT NULL,
    "remainingAmount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfflineAllowance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfflineToken" (
    "id" TEXT NOT NULL,
    "token" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "TokenStatus" NOT NULL DEFAULT 'available',
    "allowanceId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "spentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfflineToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentEvent" (
    "id" TEXT NOT NULL,
    "clientEventId" UUID NOT NULL,
    "token" UUID NOT NULL,
    "tokenId" TEXT,
    "agentId" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "PaymentStatus" NOT NULL,
    "reason" TEXT,
    "rawPayload" JSONB NOT NULL,

    CONSTRAINT "PaymentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "OfflineToken_token_key" ON "OfflineToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentEvent_clientEventId_key" ON "PaymentEvent"("clientEventId");

-- AddForeignKey
ALTER TABLE "OfflineAllowance" ADD CONSTRAINT "OfflineAllowance_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfflineToken" ADD CONSTRAINT "OfflineToken_allowanceId_fkey" FOREIGN KEY ("allowanceId") REFERENCES "OfflineAllowance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfflineToken" ADD CONSTRAINT "OfflineToken_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "OfflineToken"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
