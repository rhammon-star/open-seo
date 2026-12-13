import { AUDIENCE_METRICS } from "@/types/schemas/traffic";
import {
  AUDIENCE_CELL_STATUS_LABELS,
  AUDIENCE_METRIC_DEFINITIONS,
  AUDIENCE_METRIC_LABELS,
  AUDIENCE_UNAVAILABLE_NOTE,
  buildAudienceComparison,
  formatAudienceCell,
} from "@/shared/traffic";

type Props = { domain: string };

/** No licensed multichannel source is wired yet, so every domain renders as
 * unavailable; the comparison logic already guards missing data, zeros, small
 * samples and mismatched source/period once rows are supplied. */
export function AudienceComparisonPanel({ domain }: Props) {
  const rows = buildAudienceComparison([domain], []);

  return (
    <div className="w-full rounded-lg border border-border p-3 space-y-2">
      <span className="text-sm font-medium">
        Comportamento e sobreposição de audiência
      </span>
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="py-1 pr-2 font-normal">Métrica</th>
            {rows.map((row) => (
              <th key={row.domain} className="py-1 pr-2 font-normal">
                {row.domain}
              </th>
            ))}
            <th className="py-1 font-normal">Definição</th>
          </tr>
        </thead>
        <tbody>
          {AUDIENCE_METRICS.map((metric, i) => (
            <tr key={metric} className="border-t border-border align-top">
              <td className="py-1 pr-2">{AUDIENCE_METRIC_LABELS[metric]}</td>
              {rows.map((row) => (
                <td key={row.domain} className="py-1 pr-2 tabular-nums">
                  <span
                    title={AUDIENCE_CELL_STATUS_LABELS[row.cells[i].status]}
                  >
                    {formatAudienceCell(row.cells[i])}
                  </span>
                </td>
              ))}
              <td className="py-1 text-xs text-muted-foreground">
                {AUDIENCE_METRIC_DEFINITIONS[metric]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted-foreground">
        {AUDIENCE_UNAVAILABLE_NOTE}
      </p>
    </div>
  );
}
