import { CalendarClock } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/client/components/ui/alert";
import {
  formatCompetitorDate,
  getCompetitorCollectionState,
} from "@/shared/competitorHistory";

export function CompetitorEvolutionStatusNotice({
  dates,
}: {
  dates: readonly string[];
}) {
  const state = getCompetitorCollectionState(dates);
  if (state === "empty") {
    return (
      <Alert variant="info">
        <CalendarClock />
        <AlertTitle>Nenhuma coleta registrada ainda</AlertTitle>
        <AlertDescription className="text-foreground">
          Sincronize as coletas locais (cache de lacunas, GSC e histórico de
          rastreamento) para começar a comparar a evolução dos concorrentes sem
          nenhum custo no DataForSEO.
        </AlertDescription>
      </Alert>
    );
  }

  if (state === "single") {
    const onlyDate = dates[0] ?? "";
    return (
      <Alert variant="warning">
        <CalendarClock />
        <AlertTitle>
          Somente 1 coleta disponível ({formatCompetitorDate(onlyDate)})
        </AlertTitle>
        <AlertDescription className="text-foreground">
          São necessárias pelo menos duas datas de coleta para comparar ganhos,
          perdas, entradas, saídas confirmadas e trocas de URL. Faça uma nova
          sincronização em outra data ou após uma nova verificação de ranking.
        </AlertDescription>
      </Alert>
    );
  }

  return null;
}
