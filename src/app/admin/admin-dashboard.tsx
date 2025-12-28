"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { PlusCircle } from "lucide-react"

import AppHeader from "@/components/app-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table"

const schema = z.object({
  agentId: z.string().min(1, "Select an agent"),
  totalAmount: z.coerce.number().int().positive(),
  tokenSize: z.coerce.number().int().positive()
})

type Agent = {
  id: string
  email: string
}

type Allowance = {
  id: string
  agent: Agent
  totalAmount: number
  tokenSize: number
  remainingAmount: number
  _count: { tokens: number }
  createdAt: string | Date
}

type FormValues = z.infer<typeof schema>

export default function AdminDashboard({
  agents,
  initialAllowances,
  userEmail
}: {
  agents: Agent[]
  initialAllowances: Allowance[]
  userEmail: string
}) {
  const [allowances, setAllowances] = useState<Allowance[]>(initialAllowances)
  const [loading, setLoading] = useState(false)
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      agentId: agents[0]?.id ?? "",
      totalAmount: 1000,
      tokenSize: 100
    }
  })

  const refresh = async () => {
    const res = await fetch("/api/admin/allowances")
    if (res.ok) {
      const data = await res.json()
      setAllowances(data.allowances)
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setLoading(true)
    try {
      const res = await fetch("/api/admin/allowances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: "Failed" }))
        toast.error(data.error ?? "Failed to create allowance")
        return
      }

      toast.success("Allowance minted")
      await refresh()
    } catch (error) {
      toast.error("Failed to create allowance")
    } finally {
      setLoading(false)
    }
  })

  return (
    <div className="min-h-screen px-6 py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <AppHeader
          title="Allowances & Token Minting"
          subtitle="Admin Console"
          userEmail={userEmail}
        />

        <div className="grid gap-6 lg:grid-cols-[1.2fr_2fr]">
          <Card>
            <CardHeader>
              <CardTitle>Create allowance</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={onSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label>Agent</Label>
                  <Select
                    value={form.watch("agentId")}
                    onValueChange={(value) => form.setValue("agentId", value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select agent" />
                    </SelectTrigger>
                    <SelectContent>
                      {agents.map((agent) => (
                        <SelectItem key={agent.id} value={agent.id}>
                          {agent.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="totalAmount">Total amount</Label>
                  <Input id="totalAmount" type="number" {...form.register("totalAmount")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tokenSize">Token size</Label>
                  <Input id="tokenSize" type="number" {...form.register("tokenSize")} />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  <PlusCircle className="h-4 w-4" />
                  {loading ? "Minting..." : "Mint allowance"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Active allowances</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Remaining</TableHead>
                    <TableHead>Token size</TableHead>
                    <TableHead>Minted</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {allowances.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-muted-foreground">
                        No allowances yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    allowances.map((allowance) => (
                      <TableRow key={allowance.id}>
                        <TableCell>{allowance.agent?.email}</TableCell>
                        <TableCell>${allowance.totalAmount}</TableCell>
                        <TableCell>${allowance.remainingAmount}</TableCell>
                        <TableCell>${allowance.tokenSize}</TableCell>
                        <TableCell>{allowance._count.tokens}</TableCell>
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
