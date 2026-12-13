import { Badge } from "@/client/components/ui/badge";
import { LOCATIONS } from "@/shared/keyword-locations";
import {
  buildTrafficChannels,
  formatTrafficChannelDisplay,
  formatTrafficUpdatedAt,
  TRAFFIC_CHANNEL_LABELS,
  TRAFFIC_CHANNEL_STATUS_LABELS,
} from "@/shared/traffic";

type Props = {
  overview: {
    organicTraffic: number | null;
    organicKeywords: number | null;
    fetchedAt: string;
    hasData: boolean;
  };
  locationCode: number | undefined;
};

export function TrafficChannelsPanel({ overview, locationCode }: Props) {
  const channels = buildTrafficChannels(overview);
  const month = overview.fetchedAt.slice(0, 7);
  const country =
    locationCode != null
      ? (LOCATIONS[locationCode] ?? String(locationCode))
      : "—";

  return (
    <div className="w-full rounded-lg border border-border p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">Tráfego por canal</span>
        <Badge variant="outline">País: {country}</Badge>
        <Badge variant="outline">Mês: {month}</Badge>
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="py-1 pr-2 font-normal">Canal</th>
            <th className="py-1 pr-2 font-normal">Valor mensal</th>
            <th className="py-1 pr-2 font-normal">Fonte</th>
            <th className="py-1 pr-2 font-normal">Atualização</th>
            <th className="py-1 font-normal">Incerteza</th>
          </tr>
        </thead>
        <tbody>
          {channels.map((metric) => (
            <tr
              key={metric.channel}
              className="border-t border-border align-top"
            >
              <td className="py-1 pr-2">
                {TRAFFIC_CHANNEL_LABELS[metric.channel]}
              </td>
              <td className="py-1 pr-2 tabular-nums">
                <span title={TRAFFIC_CHANNEL_STATUS_LABELS[metric.status]}>
                  {formatTrafficChannelDisplay(metric)}
                </span>
              </td>
              <td className="py-1 pr-2">{metric.source}</td>
              <td className="py-1 pr-2">
                {formatTrafficUpdatedAt(metric.updatedAt)}
              </td>
              <td className="py-1 text-xs text-muted-foreground">
                {metric.uncertaintyNote}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
