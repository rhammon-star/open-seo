import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { GateCard } from "@/client/components/GateCard";
import { Button } from "@/client/components/ui/button";

/**
 * Shown on the chat route until the user opts into Sam. Sam is the OpenSEO
 * MCP plus skills wrapped in an in-app chat; the agents people already use
 * run that same toolset with a more mature harness, so the primary action
 * points there and Sam is the explicit fallback.
 */
export function SamBetaGate({ onContinue }: { onContinue: () => void }) {
  return (
    <GateCard
      icon={Sparkles}
      title="Sam está em beta"
      description={
        <>
          <p>
            O Sam é o MCP e as skills do OpenSEO dentro de uma janela de chat. O
            agente que você já usa, como Claude Code, ChatGPT, Grok Bot ou
            Hermes, executa esse mesmo conjunto de ferramentas em um ambiente
            muito mais completo. Recomendamos usar o OpenSEO por lá.
          </p>
          <p>
            Você ainda pode usar o Sam, mas ele está em fase inicial e tem
            limitações.
          </p>
        </>
      }
      actions={
        <>
          <Button size="lg" nativeButton={false} render={<Link to="/ai" />}>
            Configurar seu agente
          </Button>
          <Button size="lg" variant="ghost" onClick={onContinue}>
            Usar o Sam mesmo assim
          </Button>
        </>
      }
    />
  );
}
