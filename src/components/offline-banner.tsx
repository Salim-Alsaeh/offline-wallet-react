"use client"

import { useEffect, useState } from "react"

import { Badge } from "@/components/ui/badge"

const offlineKey = "offline_wallet_offline"

export default function OfflineBanner() {
  const [offlineMode, setOfflineMode] = useState(false)
  const [networkDown, setNetworkDown] = useState(false)

  useEffect(() => {
    const syncState = () => {
      setOfflineMode(window.localStorage.getItem(offlineKey) === "true")
      setNetworkDown(!navigator.onLine)
    }

    syncState()

    const onStorage = (event: StorageEvent) => {
      if (event.key === offlineKey) syncState()
    }

    window.addEventListener("storage", onStorage)
    window.addEventListener("online", syncState)
    window.addEventListener("offline", syncState)

    return () => {
      window.removeEventListener("storage", onStorage)
      window.removeEventListener("online", syncState)
      window.removeEventListener("offline", syncState)
    }
  }, [])

  if (!offlineMode && !networkDown) return null

  return (
    <div className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full border bg-card/90 px-4 py-2 shadow-soft backdrop-blur">
      <div className="flex items-center gap-2 text-sm">
        <Badge variant="warning">Offline</Badge>
        <span className="text-muted-foreground">
          {offlineMode
            ? "Offline mode is enabled. API calls are paused."
            : "Network is offline."}
        </span>
      </div>
    </div>
  )
}
