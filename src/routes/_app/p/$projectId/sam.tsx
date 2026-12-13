import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SamChat } from "@/client/features/sam/SamChat";
import { WritingAssistant } from "@/client/features/writing/WritingAssistant";
import { WRITING_AUDIENCES } from "@/types/schemas/writing";

const samSearchSchema = z.object({
  // Active session id. Omitted until a session is selected/created.
  s: z.string().optional(),
  // Opens the writing assistant with a pauta briefing instead of the chat.
  escrita: z.literal(1).optional().catch(undefined),
  termo: z.string().max(200).optional().catch(undefined),
  audiencia: z.enum(WRITING_AUDIENCES).optional().catch(undefined),
  url: z.url().max(2048).optional().catch(undefined),
  estrutura: z.string().max(5000).optional().catch(undefined),
});

export const Route = createFileRoute("/_app/p/$projectId/sam")({
  validateSearch: samSearchSchema,
  component: SamRoute,
});

function SamRoute() {
  const { projectId } = Route.useParams();
  const { s, escrita, termo, audiencia, url, estrutura } = Route.useSearch();
  if (escrita) {
    return (
      <WritingAssistant
        key={projectId}
        projectId={projectId}
        initialBrief={{
          term: termo,
          audience: audiencia,
          url,
          outline: estrutura,
        }}
      />
    );
  }
  return <SamChat projectId={projectId} activeSessionId={s} />;
}
