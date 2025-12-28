import "./globals.css"
import type { Metadata } from "next"
import { Space_Grotesk, Manrope } from "next/font/google"
import { Toaster } from "sonner"

import OfflineBanner from "@/components/offline-banner"

const displayFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display"
})

const bodyFont = Manrope({
  subsets: ["latin"],
  variable: "--font-body"
})

export const metadata: Metadata = {
  title: "Offline Wallet Demo",
  description: "Partition-tolerant wallet payments prototype"
}

export default function RootLayout({
  children
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={`${displayFont.variable} ${bodyFont.variable} font-sans surface-grid`}>
        {children}
        <OfflineBanner />
        <Toaster richColors position="top-right" />
      </body>
    </html>
  )
}
