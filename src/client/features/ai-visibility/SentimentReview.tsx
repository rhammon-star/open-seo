import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/client/components/ui/accordion";
import { Badge } from "@/client/components/ui/badge";
import type {
  AiMentionSentiment,
  AiSentimentPolarity,
} from "@/shared/ai-visibility";

const POLARITY_PT: Record<AiSentimentPolarity, string> = {
  positive: "Positivo",
  neutral: "Neutro",
  negative: "Negativo",
  mixed: "Misto",
  indeterminate: "Indeterminado",
};

export function SentimentReview({
  sentiment,
  text,
}: {
  sentiment: AiMentionSentiment;
  text: string;
}) {
  return (
    <Accordion>
      <AccordionItem value="sentiment">
        <AccordionTrigger className="py-1 text-xs">
          Sentimento: {POLARITY_PT[sentiment.polarity]}
        </AccordionTrigger>
        <AccordionContent
          className="space-y-2 pt-2 text-xs text-muted-foreground"
          data-ph-mask
        >
          <p>
            Método: léxico (palavras-chave ao redor da menção) · Confiança:{" "}
            {Math.round(sentiment.confidence * 100)}%. Revise os trechos antes
            de usar.
          </p>
          {sentiment.excerpts.map((excerpt, index) => (
            <p key={`${excerpt.start}-${index}`}>
              <Badge variant="outline" size="sm">
                {POLARITY_PT[excerpt.polarity]}
              </Badge>{" "}
              “{text.slice(excerpt.start, excerpt.end).trim()}”
            </p>
          ))}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
