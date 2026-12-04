import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { SUPPORT_EMAIL } from "@/client/lib/support";

// Checkout can't sell the yearly plans yet, so /subscribe sends people who
// pick one to support, or lets them start monthly and switch later.
export function AnnualPlanDialog({
  open,
  onOpenChange,
  planName,
  annualPriceUsd,
  onSubscribeMonthly,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  planName: string;
  annualPriceUsd: number;
  onSubscribeMonthly: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Planos anuais são configurados por e-mail por enquanto
          </DialogTitle>
          <DialogDescription>
            Envie um e-mail para {SUPPORT_EMAIL} e mudaremos você para o{" "}
            {planName} por ${annualPriceUsd.toLocaleString("pt-BR")}/ano. O
            pagamento anual direto no aplicativo estará disponível em breve.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Quer começar hoje? Assine o plano mensal agora e, quando mudar,
          creditaremos o restante do seu mês no plano anual.
        </p>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
              onSubscribeMonthly();
            }}
          >
            Assinar plano mensal
          </Button>
          <Button
            nativeButton={false}
            render={
              <a
                href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
                  `Yearly ${planName}`,
                )}`}
              />
            }
          >
            Enviar e-mail
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
