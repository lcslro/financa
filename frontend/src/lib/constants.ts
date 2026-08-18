export const ACCOUNT_TYPES = [
  { value: "CHECKING", label: "Conta Corrente" },
  { value: "SAVINGS", label: "Poupança" },
  { value: "CREDIT_CARD", label: "Cartão de Crédito" },
  { value: "INVESTMENT", label: "Investimento" },
] as const

export const CATEGORY_TYPES = [
  { value: "INCOME", label: "Receita" },
  { value: "EXPENSE", label: "Despesa" },
] as const

export const TRANSACTION_TYPES = [
  { value: "INCOME", label: "Receita" },
  { value: "EXPENSE", label: "Despesa" },
  { value: "TRANSFER", label: "Transferência" },
] as const

export const COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e",
  "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899",
  "#64748b", "#78716c", "#f43f5e", "#a855f7",
] as const

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value)
}

export function formatDate(date: string): string {
  return new Date(date + "T00:00:00").toLocaleDateString("pt-BR")
}

export function formatDateTime(date: string): string {
  return new Date(date).toLocaleString("pt-BR")
}
