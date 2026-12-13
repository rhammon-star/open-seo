import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  LogIn,
  LogOut,
  Trophy,
} from "lucide-react";
import type { MovementsSummary, MovementsTab } from "./MovementsModel";

export function MovementsSummaryStrip({
  summary,
  activeTab,
  onSelectTab,
}: {
  summary: MovementsSummary;
  activeTab: MovementsTab;
  onSelectTab: (tab: MovementsTab) => void;
}) {
  const tiles: {
    tab: MovementsTab;
    label: string;
    count: number;
    subtext: string;
    icon: React.ReactNode;
    accent: string;
  }[] = [
    {
      tab: "improved",
      label: "Subiram",
      count: summary.counts.improved,
      subtext: `+${summary.positionsGained} posições`,
      icon: <ArrowUpRight className="size-3.5 text-success" />,
      accent: "text-indigo-600 dark:text-indigo-400",
    },
    {
      tab: "declined",
      label: "Caíram",
      count: summary.counts.declined,
      subtext: `−${summary.positionsLost} posições`,
      icon: <ArrowDownRight className="size-3.5 text-destructive" />,
      accent: "text-destructive",
    },
    {
      tab: "entered",
      label: "Entraram",
      count: summary.counts.entered,
      subtext: "no alcance monitorado",
      icon: <LogIn className="size-3.5 text-indigo-500 dark:text-indigo-300" />,
      accent: "text-indigo-600 dark:text-indigo-400",
    },
    {
      tab: "left",
      label: "Saíram",
      count: summary.counts.left,
      subtext: "do alcance monitorado",
      icon: <LogOut className="size-3.5 text-amber-600 dark:text-amber-400" />,
      accent: "text-foreground",
    },
    {
      tab: "urlChanged",
      label: "Trocas de URL",
      count: summary.counts.urlChanged,
      subtext: "página substituída",
      icon: (
        <ArrowLeftRight className="size-3.5 text-violet-600 dark:text-violet-300" />
      ),
      accent: "text-violet-600 dark:text-violet-300",
    },
  ];

  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
      {tiles.map((tile) => {
        const selected = activeTab === tile.tab;
        return (
          <button
            key={tile.tab}
            type="button"
            onClick={() => onSelectTab(tile.tab)}
            className={
              selected
                ? "flex flex-col items-start gap-1 rounded-xl border border-indigo-400/70 bg-indigo-50/50 p-3 text-left transition-colors dark:border-indigo-500/60 dark:bg-indigo-950/30"
                : "flex flex-col items-start gap-1 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-muted/40"
            }
          >
            <span className="flex w-full items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
              <span>{tile.label}</span>
              {tile.icon}
            </span>
            <span className={`text-2xl font-semibold tabular-nums ${tile.accent}`}>
              {tile.count}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {tile.subtext}
            </span>
          </button>
        );
      })}
      <div className="flex flex-col justify-between gap-1.5 rounded-xl border border-border bg-muted/25 p-3">
        <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
          <span>Transições Top 3 / 10</span>
          <Trophy className="size-3.5 text-violet-600 dark:text-violet-300" />
        </span>
        <div className="space-y-1 text-xs tabular-nums">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Top 3</span>
            <span className="font-medium">
              <span className="text-indigo-600 dark:text-indigo-400">
                +{summary.top3.entered}
              </span>
              <span className="mx-1 text-muted-foreground">/</span>
              <span className="text-destructive">−{summary.top3.left}</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Top 10</span>
            <span className="font-medium">
              <span className="text-success">+{summary.top10.entered}</span>
              <span className="mx-1 text-muted-foreground">/</span>
              <span className="text-destructive">−{summary.top10.left}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
