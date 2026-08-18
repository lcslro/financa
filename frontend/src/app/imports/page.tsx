"use client"

import { useState } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { api } from "@/services/api"
import type { Account } from "@/types"
import { formatDateTime } from "@/lib/constants"
import { PageHeader } from "@/components/shared/PageHeader"
import { EmptyState } from "@/components/shared/EmptyState"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Upload,
  FileText,
  Landmark,
  CreditCard,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  Eye,
  FileUp,
} from "lucide-react"
import { toast } from "sonner"
import { Skeleton } from "@/components/ui/skeleton"

interface ImportRecord {
  id: string
  account_id: string
  filename: string
  file_type: string
  status: string
  total_rows: number
  processed_rows: number
  error_rows: number
  summary: string | null
  created_at: string
  completed_at: string | null
  transaction_count: number
}

interface ImportDetail extends ImportRecord {
  error_log: Record<string, unknown> | null
  original_filename: string
}

interface PdfPreviewItem {
  transaction_date: string
  description: string
  amount: string
  installment_number: number | null
  total_installments: number | null
  is_fee: boolean
  is_payment: boolean
  is_reversal: boolean
  category_hint: string | null
}

interface PdfPreview {
  bank: string
  card_last_four: string | null
  closing_date: string | null
  due_date: string | null
  total_amount: string | null
  items_count: number
  items_sum: string
  items: PdfPreviewItem[]
  warnings: string[]
  is_valid: boolean
}

interface PdfPreviewResponse {
  file_path: string
  preview: PdfPreview
}

interface PdfConfirmResponse {
  import_id: string
  status: string
  summary: {
    saved: number
    duplicates: number
    errors: string[]
  }
}

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  uploaded: { label: "Enviado", variant: "outline" },
  processing: { label: "Processando", variant: "secondary" },
  completed: { label: "Concluído", variant: "default" },
  error: { label: "Erro", variant: "destructive" },
}

export default function ImportsPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState("bank")
  const [selectedAccount, setSelectedAccount] = useState("")
  const [selectedCard, setSelectedCard] = useState("")
  const [selectedPdfCard, setSelectedPdfCard] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [pdfPassword, setPdfPassword] = useState("")
  const [detailOpen, setDetailOpen] = useState(false)
  const [selectedImport, setSelectedImport] = useState<ImportDetail | null>(null)
  const [pdfPreview, setPdfPreview] = useState<PdfPreviewResponse | null>(null)
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false)
  const [pdfConfirming, setPdfConfirming] = useState(false)

  const { data: importsData, isLoading } = useQuery<{ data: ImportRecord[]; total: number }>({
    queryKey: ["imports"],
    queryFn: () => api.get("/api/v1/imports"),
  })

  const { data: accounts } = useQuery<Account[]>({
    queryKey: ["accounts"],
    queryFn: () => api.get("/api/v1/accounts"),
  })

  const bankAccounts = accounts?.filter((a) => a.type === "CHECKING" || a.type === "SAVINGS") ?? []
  const creditCards = accounts?.filter((a) => a.type === "CREDIT_CARD") ?? []

  const bankUploadMutation = useMutation({
    mutationFn: (formData: FormData) => api.upload("/api/v1/imports/bank-statement", formData),
    onSuccess: () => {
      invalidateAll()
      toast.success("Extrato importado com sucesso")
      setFile(null)
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao importar"),
  })

  const cardUploadMutation = useMutation({
    mutationFn: (formData: FormData) => api.upload("/api/v1/imports/credit-card", formData),
    onSuccess: () => {
      invalidateAll()
      toast.success("Fatura importada com sucesso")
      setFile(null)
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao importar"),
  })

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: ["imports"] })
    queryClient.invalidateQueries({ queryKey: ["transactions"] })
    queryClient.invalidateQueries({ queryKey: ["dashboard"] })
  }

  function handleUpload(e: React.FormEvent) {
    e.preventDefault()
    if (!file) { toast.error("Selecione um arquivo"); return }

    if (tab === "bank") {
      if (!selectedAccount) { toast.error("Selecione uma conta"); return }
      const fd = new FormData()
      fd.append("file", file)
      fd.append("account_id", selectedAccount)
      bankUploadMutation.mutate(fd)
    } else {
      if (!selectedCard) { toast.error("Selecione um cartão"); return }
      const fd = new FormData()
      fd.append("file", file)
      fd.append("account_id", selectedCard)
      cardUploadMutation.mutate(fd)
    }
  }

  async function handlePdfPreview() {
    if (!pdfFile) { toast.error("Selecione um arquivo PDF"); return }
    if (!selectedPdfCard) { toast.error("Selecione um cartão"); return }

    const fd = new FormData()
    fd.append("file", pdfFile)
    if (pdfPassword) fd.append("password", pdfPassword)

    try {
      const result = await api.upload<PdfPreviewResponse>("/api/v1/imports/credit-card/pdf/preview", fd)
      setPdfPreview(result)
      setPdfPreviewOpen(true)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao processar PDF"
      toast.error(msg)
    }
  }

  async function handlePdfConfirm() {
    if (!pdfPreview) return
    setPdfConfirming(true)

    const fd = new FormData()
    fd.append("file_path", pdfPreview.file_path)
    fd.append("account_id", selectedPdfCard)
    if (pdfPassword) fd.append("password", pdfPassword)

    try {
      const result = await api.upload<PdfConfirmResponse>("/api/v1/imports/credit-card/pdf/confirm", fd)
      invalidateAll()
      toast.success(`${result.summary.saved} transações importadas!`)
      setPdfPreviewOpen(false)
      setPdfPreview(null)
      setPdfFile(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao confirmar importação"
      toast.error(msg)
    } finally {
      setPdfConfirming(false)
    }
  }

  async function handleViewDetail(importId: string) {
    try {
      const detail = await api.get<ImportDetail>(`/api/v1/imports/${importId}`)
      setSelectedImport(detail)
      setDetailOpen(true)
    } catch {
      toast.error("Erro ao carregar detalhes")
    }
  }

  const isPending = bankUploadMutation.isPending || cardUploadMutation.isPending
  const imports = importsData?.data ?? []

  function formatLabel(item: PdfPreviewItem) {
    if (item.is_reversal) return "Estorno"
    if (item.is_fee) return "Tarifa"
    if (item.is_payment) return "Pagamento"
    return "Compra"
  }

  function formatInstallment(item: PdfPreviewItem) {
    if (item.installment_number && item.total_installments) {
      return `${item.installment_number}/${item.total_installments}`
    }
    return "-"
  }

  return (
    <div>
      <PageHeader title="Importar" description="Importe extratos bancários e faturas de cartão" />

      <Card className="mb-8">
        <CardContent className="pt-6">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="bank"><Landmark className="h-4 w-4 mr-2" /> Extrato Bancário</TabsTrigger>
              <TabsTrigger value="card"><FileText className="h-4 w-4 mr-2" /> Fatura CSV</TabsTrigger>
              <TabsTrigger value="pdf"><FileUp className="h-4 w-4 mr-2" /> Fatura PDF</TabsTrigger>
            </TabsList>

            <TabsContent value="bank">
              <form onSubmit={handleUpload} className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className="text-sm font-medium mb-1 block">Conta</label>
                    <Select value={selectedAccount} onValueChange={(v) => setSelectedAccount(v || "")}>
                      <SelectTrigger><SelectValue placeholder="Selecione a conta" /></SelectTrigger>
                      <SelectContent>
                        {bankAccounts.map((a) => (
                          <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                        ))}
                        {bankAccounts.length === 0 && (
                          <SelectItem value="_none" disabled>Nenhuma conta corrente</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium mb-1 block">Arquivo (CSV ou XLSX)</label>
                    <input
                      type="file"
                      accept=".csv,.xlsx,.xls"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground hover:file:opacity-90"
                    />
                  </div>
                </div>
                <Button type="submit" disabled={!file || isPending || !selectedAccount}>
                  {isPending ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Importando...</>
                  ) : (
                    <><Upload className="h-4 w-4 mr-2" /> Importar</>
                  )}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="card">
              <form onSubmit={handleUpload} className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className="text-sm font-medium mb-1 block">Cartão</label>
                    <Select value={selectedCard} onValueChange={(v) => setSelectedCard(v || "")}>
                      <SelectTrigger><SelectValue placeholder="Selecione o cartão" /></SelectTrigger>
                      <SelectContent>
                        {creditCards.map((a) => (
                          <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                        ))}
                        {creditCards.length === 0 && (
                          <SelectItem value="_none" disabled>Nenhum cartão de crédito</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium mb-1 block">Arquivo (CSV)</label>
                    <input
                      type="file"
                      accept=".csv"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground hover:file:opacity-90"
                    />
                  </div>
                </div>
                <Button type="submit" disabled={!file || isPending || !selectedCard}>
                  {isPending ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Importando...</>
                  ) : (
                    <><Upload className="h-4 w-4 mr-2" /> Importar</>
                  )}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="pdf">
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className="text-sm font-medium mb-1 block">Cartão</label>
                    <Select value={selectedPdfCard} onValueChange={(v) => setSelectedPdfCard(v || "")}>
                      <SelectTrigger><SelectValue placeholder="Selecione o cartão" /></SelectTrigger>
                      <SelectContent>
                        {creditCards.map((a) => (
                          <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                        ))}
                        {creditCards.length === 0 && (
                          <SelectItem value="_none" disabled>Nenhum cartão de crédito</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium mb-1 block">Fatura em PDF</label>
                    <input
                      type="file"
                      accept=".pdf"
                      onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                      className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground hover:file:opacity-90"
                    />
                    <div className="mt-2">
                      <input
                        type="password"
                        placeholder="Senha do PDF (se protegido)"
                        value={pdfPassword}
                        onChange={(e) => setPdfPassword(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      />
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={handlePdfPreview}
                  disabled={!pdfFile || !selectedPdfCard}
                >
                  <Upload className="h-4 w-4 mr-2" /> Visualizar Fatura
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Histórico de Importações</h2>
        {imports.length > 0 && (
          <Badge variant="outline">{importsData?.total ?? 0} registro(s)</Badge>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : imports.length === 0 ? (
        <EmptyState message="Nenhuma importação realizada" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Arquivo</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Transações</TableHead>
              <TableHead>Resumo</TableHead>
              <TableHead>Data</TableHead>
              <TableHead className="w-12"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {imports.map((imp) => {
              const status = statusConfig[imp.status] || statusConfig.error
              return (
                <TableRow key={imp.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span className="truncate max-w-[200px]">{imp.filename}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{imp.file_type.toUpperCase()}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={status.variant}>{status.label}</Badge>
                  </TableCell>
                  <TableCell>
                    <span className="font-medium">{imp.transaction_count}</span>
                    {imp.status === "completed" && imp.transaction_count > 0 && (
                      <CheckCircle2 className="h-4 w-4 text-green-500 inline ml-1" />
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">
                    {imp.summary || "-"}
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {formatDateTime(imp.created_at)}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon-sm" onClick={() => handleViewDetail(imp.id)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Detalhes da Importação</DialogTitle>
          </DialogHeader>
          {selectedImport ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-muted-foreground">Arquivo</p>
                  <p className="font-medium">{selectedImport.original_filename || selectedImport.filename}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Tipo</p>
                  <p className="font-medium">{selectedImport.file_type.toUpperCase()}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Status</p>
                  <Badge variant={statusConfig[selectedImport.status]?.variant || "outline"}>
                    {statusConfig[selectedImport.status]?.label || selectedImport.status}
                  </Badge>
                </div>
                <div>
                  <p className="text-muted-foreground">Transações</p>
                  <p className="font-medium">{selectedImport.transaction_count}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Linhas Processadas</p>
                  <p className="font-medium">{selectedImport.processed_rows}/{selectedImport.total_rows}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Erros</p>
                  <p className="font-medium">{selectedImport.error_rows}</p>
                </div>
              </div>
              {selectedImport.summary && (
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Resumo</p>
                  <pre className="text-sm bg-muted rounded-lg p-3 whitespace-pre-wrap font-mono">
                    {selectedImport.summary}
                  </pre>
                </div>
              )}
              {selectedImport.error_log && (
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Log de Erros</p>
                  <pre className="text-sm bg-destructive/10 rounded-lg p-3 whitespace-pre-wrap font-mono text-destructive">
                    {JSON.stringify(selectedImport.error_log, null, 2)}
                  </pre>
                </div>
              )}
              <div className="text-xs text-muted-foreground">
                Criado em: {formatDateTime(selectedImport.created_at)}
                {selectedImport.completed_at && <> | Concluído em: {formatDateTime(selectedImport.completed_at)}</>}
              </div>
            </div>
          ) : (
            <Skeleton className="h-40" />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={pdfPreviewOpen} onOpenChange={(open) => { if (!pdfConfirming) { setPdfPreviewOpen(open); if (!open) setPdfPreview(null) } }}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Pré-visualização da Fatura</DialogTitle>
          </DialogHeader>

          {pdfPreview && (
            <div className="flex-1 overflow-y-auto space-y-4 min-h-0">
              <div className="flex flex-wrap gap-4 text-sm bg-muted/30 rounded-lg p-4">
                <div>
                  <p className="text-muted-foreground text-xs">Banco</p>
                  <p className="font-medium">{pdfPreview.preview.bank}</p>
                </div>
                {pdfPreview.preview.card_last_four && (
                  <div>
                    <p className="text-muted-foreground text-xs">Cartão Final</p>
                    <p className="font-medium">{pdfPreview.preview.card_last_four}</p>
                  </div>
                )}
                {pdfPreview.preview.closing_date && (
                  <div>
                    <p className="text-muted-foreground text-xs">Fechamento</p>
                    <p className="font-medium">{pdfPreview.preview.closing_date}</p>
                  </div>
                )}
                {pdfPreview.preview.due_date && (
                  <div>
                    <p className="text-muted-foreground text-xs">Vencimento</p>
                    <p className="font-medium">{pdfPreview.preview.due_date}</p>
                  </div>
                )}
                {pdfPreview.preview.total_amount && (
                  <div>
                    <p className="text-muted-foreground text-xs">Total</p>
                    <p className="font-medium">R$ {pdfPreview.preview.total_amount}</p>
                  </div>
                )}
                <div>
                  <p className="text-muted-foreground text-xs">Itens</p>
                  <p className="font-medium">{pdfPreview.preview.items_count}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Soma</p>
                  <p className="font-medium">R$ {pdfPreview.preview.items_sum}</p>
                </div>
              </div>

              {pdfPreview.preview.warnings.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
                  {pdfPreview.preview.warnings.map((w, i) => (
                    <p key={i} className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}

              <div className="max-h-64 overflow-y-auto border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead>Valor</TableHead>
                      <TableHead>Parcela</TableHead>
                      <TableHead>Tipo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pdfPreview.preview.items.map((item, i) => (
                      <TableRow key={i}>
                        <TableCell className="whitespace-nowrap">{item.transaction_date}</TableCell>
                        <TableCell className="max-w-[240px] truncate">{item.description}</TableCell>
                        <TableCell className="font-mono text-right">R$ {item.amount}</TableCell>
                        <TableCell>{formatInstallment(item)}</TableCell>
                        <TableCell>
                          <Badge variant={item.is_reversal ? "secondary" : item.is_fee ? "outline" : "default"}>
                            {formatLabel(item)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          <DialogFooter className="mt-4 pt-4 border-t gap-2">
            <Button variant="outline" onClick={() => { setPdfPreviewOpen(false); setPdfPreview(null) }} disabled={pdfConfirming}>
              Cancelar
            </Button>
            <Button onClick={handlePdfConfirm} disabled={pdfConfirming}>
              {pdfConfirming ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Importando...</>
              ) : (
                <><CheckCircle2 className="h-4 w-4 mr-2" /> Confirmar Importação</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
