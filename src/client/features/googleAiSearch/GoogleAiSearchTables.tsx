import { Badge } from "@/client/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import type { getGoogleAiSearchReport } from "@/serverFunctions/googleAiSearch";

export type Report = Extract<
  Awaited<ReturnType<typeof getGoogleAiSearchReport>>,
  { connected: true }
>;
export type Split = Report["totals"];
type PageRow = Report["pages"][number];

export const number = (value: number) =>
  Math.round(value).toLocaleString("pt-BR");
export const percent = (value: number) =>
  `${(value * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

function pathOf(url: string) {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

export function Empty({ children }: { children: string }) {
  return (
    <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>
  );
}

function PageCell({ page }: { page: PageRow }) {
  return (
    <TableCell className="max-w-80 truncate">
      <a
        href={page.key}
        target="_blank"
        rel="noreferrer"
        className="hover:underline"
      >
        {pathOf(page.key)}
      </a>
      {page.nonCommercial && (
        <Badge variant="outline" className="ml-2">
          não comercial
        </Badge>
      )}
    </TableCell>
  );
}

export function PagesTable({ pages }: { pages: PageRow[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Página</TableHead>
          <TableHead className="text-right">Cliques</TableHead>
          <TableHead className="text-right">Cliques IA</TableHead>
          <TableHead className="text-right">% IA</TableHead>
          <TableHead className="text-right">Impressões</TableHead>
          <TableHead className="text-right">CTR IA</TableHead>
          <TableHead className="text-right">CTR restante</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {pages.map((page) => (
          <TableRow key={page.key}>
            <PageCell page={page} />
            <TableCell className="text-right">{number(page.clicks)}</TableCell>
            <TableCell className="text-right">
              {number(page.aiClicks)}
            </TableCell>
            <TableCell className="text-right">
              {percent(page.aiClickShare)}
            </TableCell>
            <TableCell className="text-right">
              {number(page.impressions)}
            </TableCell>
            <TableCell className="text-right">{percent(page.aiCtr)}</TableCell>
            <TableCell className="text-right">
              {percent(page.restCtr)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function GapTable({ pages }: { pages: Report["lowCtrInAi"] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Página</TableHead>
          <TableHead className="text-right">Impressões IA</TableHead>
          <TableHead className="text-right">% impressões IA</TableHead>
          <TableHead className="text-right">CTR IA</TableHead>
          <TableHead className="text-right">CTR restante</TableHead>
          <TableHead className="text-right">Gap</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {pages.map((page) => (
          <TableRow key={page.key}>
            <PageCell page={page} />
            <TableCell className="text-right">
              {number(page.aiImpressions)}
            </TableCell>
            <TableCell className="text-right">
              {percent(page.aiImpressionShare)}
            </TableCell>
            <TableCell className="text-right">{percent(page.aiCtr)}</TableCell>
            <TableCell className="text-right">
              {percent(page.restCtr)}
            </TableCell>
            <TableCell className="text-right">
              {page.ctrGapPoints.toLocaleString("pt-BR", {
                maximumFractionDigits: 1,
              })}{" "}
              p.p.
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function SplitTable({
  label,
  rows,
}: {
  label: string;
  rows: Array<Split & { key: string }>;
}) {
  if (!rows.length) return <Empty>Sem dados no período.</Empty>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{label}</TableHead>
          <TableHead className="text-right">Cliques</TableHead>
          <TableHead className="text-right">Cliques IA</TableHead>
          <TableHead className="text-right">% IA</TableHead>
          <TableHead className="text-right">CTR IA</TableHead>
          <TableHead className="text-right">CTR restante</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.key}>
            <TableCell>{row.key}</TableCell>
            <TableCell className="text-right">{number(row.clicks)}</TableCell>
            <TableCell className="text-right">{number(row.aiClicks)}</TableCell>
            <TableCell className="text-right">
              {percent(row.aiClickShare)}
            </TableCell>
            <TableCell className="text-right">{percent(row.aiCtr)}</TableCell>
            <TableCell className="text-right">{percent(row.restCtr)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
