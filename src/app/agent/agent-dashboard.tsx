"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { RefreshCcw, Send } from "lucide-react"
import { z } from "zod"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

import AppHeader from "@/components/app-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"

const storageKey = "offline_wallet_queue"
const offlineKey = "offline_wallet_offline"

type Token = {
  id: string
  token: string
  amount: number
}

type Merchant = {
  id: string
  email: string
}

type QueueItem = {
  client_event_id: string
  token: string
  merchant_id: string
  amount: number
  occurred_at: string
  status?: "rejected"
  reason?: string
}

const formSchema = z.object({
  merchantId: z.string().min(1)
})

type FormValues = z.infer<typeof formSchema>

function loadQueue(): QueueItem[] {
  if (typeof window === "undefined") return []
  const raw = window.localStorage.getItem(storageKey)
  if (!raw) return []
  try {
    return JSON.parse(raw) as QueueItem[]
  } catch {
    return []
  }
}

function saveQueue(queue: QueueItem[]) {
  if (typeof window === "undefined") return
  window.localStorage.setItem(storageKey, JSON.stringify(queue))
}

export default function AgentDashboard({
  userEmail,
  initialTokens,
  merchants
}: {
  userEmail: string
  initialTokens: Token[]
  merchants: Merchant[]
}) {
  const [tokens, setTokens] = useState<Token[]>(initialTokens)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [loading, setLoading] = useState(false)
  const [offlineMode, setOfflineMode] = useState(false)
  const [selectedTokens, setSelectedTokens] = useState<string[]>([])
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      merchantId: merchants[0]?.id ?? ""
    }
  })

  useEffect(() => {
    const existing = loadQueue()
    setQueue(existing)
    const offlineFlag = window.localStorage.getItem(offlineKey)
    setOfflineMode(offlineFlag === "true")
  }, [])

  const queuedTokenSet = useMemo(
    () => new Set(queue.map((item) => item.token)),
    [queue]
  )

  const availableTokens = useMemo(
    () => tokens.filter((token) => !queuedTokenSet.has(token.token)),
    [tokens, queuedTokenSet]
  )

  const totalAvailable = useMemo(
    () => availableTokens.reduce((sum, token) => sum + token.amount, 0),
    [availableTokens]
  )

  const queuePayment = form.handleSubmit((values) => {
    if (selectedTokens.length === 0) {
      toast.message("Select at least one token")
      return
    }

    const tokenMap = new Map(tokens.map((token) => [token.token, token]))
    const nextItems: QueueItem[] = []

    for (const tokenId of selectedTokens) {
      if (queuedTokenSet.has(tokenId)) continue
      const tokenRecord = tokenMap.get(tokenId)
      if (!tokenRecord) continue
      nextItems.push({
        client_event_id: crypto.randomUUID(),
        token: tokenRecord.token,
        merchant_id: values.merchantId,
        amount: tokenRecord.amount,
        occurred_at: new Date().toISOString()
      })
    }

    if (nextItems.length === 0) {
      toast.message("No valid tokens selected")
      return
    }

    const nextQueue = [...nextItems, ...queue]
    setQueue(nextQueue)
    saveQueue(nextQueue)
    setSelectedTokens([])
    toast.success(`Queued ${nextItems.length} payment(s)`)
  })

  const refreshTokens = async () => {
    if (offlineMode) {
      toast.message("Offline mode is on. Disable it to refresh tokens.")
      return
    }
    const res = await fetch("/api/agent/tokens")
    if (!res.ok) {
      toast.error("Failed to refresh tokens")
      return
    }
    const data = await res.json()
    setTokens(data.tokens)
    if (data.tokens?.length) {
      setSelectedTokens([])
    }
  }

  const syncNow = async () => {
    if (queue.length === 0) {
      toast.message("Queue is empty")
      return
    }
    if (offlineMode) {
      toast.message("Offline mode is on. Disable it to sync.")
      return
    }

    setLoading(true)
    try {
      const res = await fetch("/api/agent/offline/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events: queue, backlog_size: queue.length })
      })

      if (!res.ok) {
        toast.error("Sync failed")
        return
      }

      const data = await res.json()
      const results: Array<{
        client_event_id: string
        status: "accepted" | "rejected" | "duplicate"
        reason?: string
      }> = data.results ?? []

      const nextQueue = queue
        .map((item) => {
          const result = results.find(
            (entry) => entry.client_event_id === item.client_event_id
          )
          if (!result) return item
          if (
            result.status === "rejected" &&
            (result.reason === "token_unavailable" ||
              result.reason === "token_not_found")
          ) {
            return null
          }
          if (result.status === "rejected") {
            return { ...item, status: "rejected", reason: result.reason }
          }
          return null
        })
        .filter(Boolean) as QueueItem[]

      setQueue(nextQueue)
      saveQueue(nextQueue)

      const accepted = results.filter((r) => r.status === "accepted").length
      const dupes = results.filter((r) => r.status === "duplicate").length
      const rejected = results.filter((r) => r.status === "rejected").length

      if (accepted) toast.success(`Accepted ${accepted} payments`)
      if (dupes) toast.message(`Ignored ${dupes} duplicates`)
      if (rejected) toast.error(`${rejected} rejected payments`)

      const dropped = results.filter(
        (r) =>
          r.status === "rejected" &&
          (r.reason === "token_unavailable" || r.reason === "token_not_found")
      ).length
      if (dropped) {
        toast.message("Removed invalid token events. Refresh tokens.")
      }

      await refreshTokens()
    } catch (error) {
      toast.error("Sync failed")
    } finally {
      setLoading(false)
    }
  }

  const removeQueueItem = (clientEventId: string) => {
    const nextQueue = queue.filter((item) => item.client_event_id !== clientEventId)
    setQueue(nextQueue)
    saveQueue(nextQueue)
  }

  return (
    <div className="min-h-screen px-6 py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <div className="space-y-4">
          <AppHeader
            title="Agent Offline Spend Queue"
            subtitle="Agent Operations"
            userEmail={userEmail}
          />
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-5 py-3 shadow-soft">
            <Badge variant={offlineMode ? "warning" : "success"}>
              {offlineMode ? "Offline Mode" : "Online"}
            </Badge>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch
                checked={offlineMode}
                onCheckedChange={(checked) => {
                  setOfflineMode(checked)
                  window.localStorage.setItem(offlineKey, String(checked))
                }}
              />
              <span>Toggle offline mode (disables API calls)</span>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_1.9fr]">
          <Card>
            <CardHeader>
              <CardTitle>Available tokens</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-2xl border border-dashed bg-muted/40 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                  Available balance
                </p>
                <p className="text-2xl font-display font-semibold">
                  ${totalAvailable}
                </p>
                <p className="text-sm text-muted-foreground">
                  {availableTokens.length} tokens ready to spend
                </p>
              </div>
              <Button variant="outline" onClick={refreshTokens}>
                <RefreshCcw className="h-4 w-4" />
                Refresh tokens
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Queue offline payment</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={queuePayment} className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Merchant</Label>
                  <Select
                    value={form.watch("merchantId")}
                    onValueChange={(value) => form.setValue("merchantId", value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select merchant" />
                    </SelectTrigger>
                    <SelectContent>
                      {merchants.map((merchant) => (
                        <SelectItem key={merchant.id} value={merchant.id}>
                          {merchant.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label>Available tokens</Label>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        Selected: {selectedTokens.length}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={availableTokens.length === 0}
                        onClick={() =>
                          setSelectedTokens(
                            availableTokens.map((token) => token.token)
                          )
                        }
                      >
                        Select all
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={selectedTokens.length === 0}
                        onClick={() => setSelectedTokens([])}
                      >
                        Clear
                      </Button>
                    </div>
                  </div>
                  <div className="grid max-h-48 gap-2 overflow-y-auto rounded-2xl border bg-muted/30 p-3 sm:grid-cols-2">
                    {availableTokens.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No tokens left. Refresh or ask admin for more.
                      </p>
                    ) : (
                      availableTokens.map((token) => (
                        <label
                          key={token.id}
                          className="flex items-center gap-2 rounded-xl border bg-background px-3 py-2 text-sm shadow-sm"
                        >
                          <Checkbox
                            checked={selectedTokens.includes(token.token)}
                            onCheckedChange={(checked) => {
                              setSelectedTokens((prev) => {
                                const next = new Set(prev)
                                if (checked) {
                                  next.add(token.token)
                                } else {
                                  next.delete(token.token)
                                }
                                return Array.from(next)
                              })
                            }}
                          />
                          <span className="font-mono text-xs">
                            {token.token.slice(0, 8)}...
                          </span>
                          <span className="ml-auto text-muted-foreground">
                            ${token.amount}
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tokens already queued are removed from this list.
                  </p>
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <Button type="submit" disabled={availableTokens.length === 0}>
                    <Send className="h-4 w-4" />
                    Queue selected
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle>Offline queue</CardTitle>
              <Button onClick={syncNow} disabled={loading}>
                {loading ? "Syncing..." : "Sync now"}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Client event</TableHead>
                  <TableHead>Merchant</TableHead>
                  <TableHead>Token</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {queue.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-muted-foreground">
                      Queue is empty. Simulate offline payments here.
                    </TableCell>
                  </TableRow>
                ) : (
                  queue.map((item) => (
                    <TableRow key={item.client_event_id}>
                      <TableCell className="font-mono text-xs">
                        {item.client_event_id.slice(0, 8)}...
                      </TableCell>
                      <TableCell>
                        {merchants.find((m) => m.id === item.merchant_id)?.email ??
                          "Unknown"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {item.token.slice(0, 8)}...
                      </TableCell>
                      <TableCell>${item.amount}</TableCell>
                      <TableCell>
                        {item.status === "rejected" ? (
                          <Badge variant="destructive">Rejected</Badge>
                        ) : (
                          <Badge variant="secondary">Queued</Badge>
                        )}
                        {item.reason && (
                          <p className="text-xs text-muted-foreground">
                            {item.reason}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeQueueItem(item.client_event_id)}
                        >
                          Remove
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
