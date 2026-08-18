"use client"

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid } from "recharts"
import { formatCurrency } from "@/lib/constants"
import type { MonthlyHistoryPoint } from "@/types"

interface MonthlyHistoryChartProps {
  data: MonthlyHistoryPoint[]
  visible?: boolean
}

export function MonthlyHistoryChart({ data, visible = true }: MonthlyHistoryChartProps) {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        Nenhum dado disponível
      </div>
    )
  }

  const chartData = data.map((d) => ({
    name: `${d.month.toString().padStart(2, "0")}/${d.year}`,
    Receitas: d.income,
    Despesas: d.expense,
  }))

  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" />
        <YAxis
          tickFormatter={(v) =>
            visible
              ? new Intl.NumberFormat("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                  notation: "compact",
                }).format(Number(v))
              : ""
          }
        />
        <Tooltip
          formatter={(value) => (visible ? formatCurrency(Number(value)) : "R$ ••••")}
        />
        <Legend />
        <Bar dataKey="Receitas" fill="#22c55e" radius={[4, 4, 0, 0]} />
        <Bar dataKey="Despesas" fill="#ef4444" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}
