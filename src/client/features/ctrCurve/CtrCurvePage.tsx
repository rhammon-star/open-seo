import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useState } from "react";
import { Bar, ComposedChart, Line } from "recharts";
import {
  ChartGrid,
  ChartXAxis,
  ChartYAxis,
} from "@/client/components/ChartAxes";
import { CardShell } from "@/client/components/CardShell";
import { QueryState } from "@/client/components/QueryState";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/client/components/ui/chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { getCtrCurve } from "@/serverFunctions/ctrCurve";
import type { CtrCurveInput } from "@/types/schemas/ctrCurve";

const CHART_CONFIG: ChartConfig = {
  real: { label: "CTR real", color: "#2563eb" },
  expected: { label: "CTR esperado", color: "#dc2626" },
};

const CURVE_OPTIONS: { value: CtrCurveInput["curve"]; label: string }[] = [
  { value: "reference", label: "Curva de referência" },
  { value: "own", label: "Curva própria do site" },
];

const percent = (value: number | null, digits = 1) =>
  value === null
    ? "-"
    : `${(value * 100).toLocaleString("pt-BR", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })}%`;
const integer = (value: number) => Math.round(value).toLocaleString("pt-BR");

/** CTR real por posição contra a curva esperada e páginas abaixo do esperado. */
export function CtrCurvePage({ projectId }: { projectId: string }) {
  const [curve, setCurve] = useState<CtrCurveInput["curve"]>("reference");
  const query = useQuery({
    queryKey: ["ctrCurve", projectId, curve],
    queryFn: () => getCtrCurve({ data: { projectId, curve } }),
    placeholderData: keepPreviousData,
    retry: false,
  });

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Curva de CTR</h1>
          <p className="text-sm text-muted-foreground">
            Últimos 28 dias no Brasil, sem consultas de marca. Mostra onde o CTR
            está abaixo do esperado para a posição.
          </p>
        </div>
        <Select
          value={curve}
          onValueChange={(value) => value && setCurve(value)}
        >
          <SelectTrigger className="w-56" aria-label="Curva de comparação">
            <SelectValue>
              {CURVE_OPTIONS.find((o) => o.value === curve)?.label}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {CURVE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <QueryState
        query={query}
        loading={<SkeletonTableRows rows={6} columns={7} />}
        errorFallback="Não foi possível carregar a curva de CTR"
      >
        {(report) => (
          <>
            {report.status !== "ready" && (
              <Alert variant="info">
                <Info />
                <AlertDescription className="text-foreground">
                  {report.status === "not_connected"
                    ? "Search Console não conectado: conecte para ver o CTR por posição."
                    : "Não foi possível consultar o Search Console agora."}
                </AlertDescription>
              </Alert>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric
                label="Consultas analisadas"
                value={integer(report.summary.queries)}
              />
              <Metric
                label="Impressões"
                value={integer(report.summary.impressions)}
              />
              <Metric label="Cliques" value={integer(report.summary.clicks)} />
              <Metric label="CTR médio" value={percent(report.summary.ctr)} />
            </div>
            <CardShell title="CTR real por posição">
              <ChartContainer config={CHART_CONFIG} className="h-72 w-full">
                <ComposedChart
                  data={report.points.map((p) => ({
                    position: p.position,
                    real: p.ctr === null ? 0 : p.ctr * 100,
                    expected: p.expected * 100,
                  }))}
                  margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                >
                  <ChartGrid />
                  <ChartXAxis dataKey="position" />
                  <ChartYAxis width={40} unit="%" />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar
                    dataKey="real"
                    fill="var(--color-real)"
                    radius={[2, 2, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Line
                    dataKey="expected"
                    stroke="var(--color-expected)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ChartContainer>
            </CardShell>
            <CardShell title="Abaixo do esperado">
              {report.underperformers.length ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Página</TableHead>
                      <TableHead>Consulta principal</TableHead>
                      <TableHead className="text-right">Posição</TableHead>
                      <TableHead className="text-right">Impressões</TableHead>
                      <TableHead className="text-right">CTR real</TableHead>
                      <TableHead className="text-right">CTR esperado</TableHead>
                      <TableHead className="text-right">
                        Cliques perdidos
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.underperformers.map((row) => (
                      <TableRow key={row.url}>
                        <TableCell className="max-w-72 truncate">
                          <a
                            href={row.url}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:underline"
                          >
                            {row.url}
                          </a>
                          {row.nonCommercial && (
                            <Badge variant="outline" className="ml-2">
                              Não comercial
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>{row.topQuery}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.position.toLocaleString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {integer(row.impressions)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {percent(row.ctr)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {percent(row.expectedCtr)}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {integer(row.lostClicks)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhuma página com CTR bem abaixo do esperado.
                </p>
              )}
            </CardShell>
          </>
        )}
      </QueryState>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <CardShell title={label}>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
    </CardShell>
  );
}
