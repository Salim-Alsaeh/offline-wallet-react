"use client"

import { useState } from "react"
import { RefreshCcw } from "lucide-react"
import { toast } from "sonner"

import AppHeader from "@/components/app-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"

const formatDate = (value: string) =>
  new Date(value).toLocaleString("en-US", { hour12: false })

type Event = {
  id: string
  amount: number
  token: string
  receivedAt: string
  agent: { email: string }
}

export default function MerchantDashboard({
  userEmail,
  initialEvents,
  initialTotal
}: {
  userEmail: string
  initialEvents: Event[]
  initialTotal: number
}) {
  const [events, setEvents] = useState<Event[]>(initialEvents)
  const [total, setTotal] = useState(initialTotal)

  const refresh = async () => {
    const res = await fetch("/api/merchant/events")
    if (!res.ok) {
      toast.error("Failed to refresh events")
      return
    }
    const data = await res.json()
    setEvents(data.events)
    setTotal(data.totalAccepted)
  }

  return (
    <div className="min-h-screen px-6 py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <AppHeader
          title="Merchant Settlement"
          subtitle="Merchant Console"
          userEmail={userEmail}
        />

        <div className="grid gap-6 md:grid-cols-[1fr_2fr]">
          <Card>
            <CardHeader>
              <CardTitle>Total accepted</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-3xl font-display font-semibold">${total}</p>
              <p className="text-sm text-muted-foreground">
                Net accepted amount for this merchant.
              </p>
              <Button variant="outline" onClick={refresh}>
                <RefreshCcw className="h-4 w-4" />
                Refresh
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Latest accepted events</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>Token</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Received</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-muted-foreground">
                        No accepted payments yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    events.map((event) => (
                      <TableRow key={event.id}>
                        <TableCell>{event.agent?.email ?? "Unknown"}</TableCell>
                        <TableCell className="font-mono text-xs">
                          {event.token.slice(0, 8)}...
                        </TableCell>
                        <TableCell>${event.amount}</TableCell>
                        <TableCell>{formatDate(event.receivedAt)}</TableCell>
                        <TableCell>
                          <Badge variant="success">Accepted</Badge>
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
    </div>
  )
}
