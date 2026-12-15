import {
  nonCommercialPathsQueryOptions,
  projectsQueryOptions,
} from "@/client/features/projects/projectQueries";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { revalidateLogic } from "@tanstack/react-form";
import { useState } from "react";
import { useAppForm } from "@/client/components/form/useAppForm";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { InlineConfirm } from "@/client/components/InlineConfirm";
import { SectionHeader } from "@/client/components/PageHeader";
import { QueryError, QueryState } from "@/client/components/QueryState";
import { ProjectMarketFields } from "@/client/features/projects/ProjectMarketFields";
import {
  clearLastProjectId,
  getLastProjectId,
} from "@/client/lib/active-project";
import { toastInitialAudit } from "@/client/features/projects/initialAuditToast";
import {
  archiveProject,
  setNonCommercialPaths,
  updateProject,
} from "@/serverFunctions/projects";
import { isEveryAppClientAuthMode } from "@/lib/auth-mode";
import type { ProjectSummary } from "./types";

export function ProjectGeneralSettings({ projectId }: { projectId: string }) {
  const projectsQuery = useQuery(projectsQueryOptions());

  return (
    <QueryState
      query={projectsQuery}
      errorFallback="Não foi possível carregar o projeto"
    >
      {(projects) => {
        const project = projects.find((entry) => entry.id === projectId);
        if (!project) {
          return <QueryError fallback="Este projeto não foi encontrado." />;
        }
        return (
          <div className="space-y-8">
            {/* key resets the form's local state when switching between projects */}
            <GeneralSection key={project.id} project={project} />
            <NonCommercialPathsSection
              key={`paths-${project.id}`}
              projectId={project.id}
            />
            <DangerSection project={project} canArchive={projects.length > 1} />
          </div>
        );
      }}
    </QueryState>
  );
}

const generalSchema = z.object({
  name: z.string().trim().min(1, "Insira um nome para o projeto."),
  domain: z.string(),
  market: z.object({ locationCode: z.number(), languageCode: z.string() }),
});

function GeneralSection({ project }: { project: ProjectSummary }) {
  const queryClient = useQueryClient();

  const updateMutation = useMutation({
    mutationFn: (values: z.infer<typeof generalSchema>) =>
      updateProject({
        data: {
          projectId: project.id,
          name: values.name.trim(),
          domain: values.domain.trim() || undefined,
          ...values.market,
        },
      }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({
        queryKey: projectsQueryOptions().queryKey,
      });
      await queryClient.invalidateQueries({
        queryKey: ["dashboardActivation", project.id],
      });
      await queryClient.invalidateQueries({
        queryKey: ["dashboardOverview", project.id],
      });
      toast.success("Projeto atualizado");
      toastInitialAudit(saved.initialAudit);
    },
  });

  const form = useAppForm({
    defaultValues: {
      name: project.name,
      domain: project.domain ?? "",
      market: {
        locationCode: project.locationCode,
        languageCode: project.languageCode,
      },
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: generalSchema },
    onSubmit: async ({ value, formApi }) => {
      await updateMutation.mutateAsync(value);
      // The saved values are the new baseline, so Save disables again. An edit
      // made while the save ran replaces the values object, and then the form
      // keeps that edit and Save stays on.
      if (formApi.state.values === value) formApi.reset(value);
    },
  });

  return (
    <section className="space-y-3">
      <SectionHeader title="Geral" />
      <form.AppForm>
        <form.Form className="flex flex-col gap-4">
          <form.AppField name="name">
            {(field) => (
              <field.TextField label="Nome" maxLength={120} required />
            )}
          </form.AppField>

          <p className="text-sm text-muted-foreground">
            {isEveryAppClientAuthMode()
              ? "Adicionar seu site inicia uma auditoria de 50 páginas."
              : "Adicionar seu site inicia uma análise de 50 páginas com renderização de JavaScript. A renderização consome seus créditos."}
          </p>
          <form.AppField name="domain">
            {(field) => (
              <field.TextField
                label={
                  <>
                    Domínio{" "}
                    <span className="font-normal text-muted-foreground">
                      (opcional)
                    </span>
                  </>
                }
                placeholder="exemplo.com.br"
                maxLength={255}
              />
            )}
          </form.AppField>

          <div className="flex flex-col gap-1.5">
            <form.Field name="market">
              {(field) => (
                <ProjectMarketFields
                  value={field.state.value}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
            <span className="text-xs text-muted-foreground">
              Os dados de palavras-chave, SERP e domínio usam este país e
              idioma, a menos que uma chamada solicite outro.
            </span>
          </div>

          <div className="flex justify-end">
            <form.Subscribe selector={(state) => state.isDefaultValue}>
              {(isDefaultValue) => (
                <form.SubmitButton disabled={isDefaultValue}>
                  Salvar alterações
                </form.SubmitButton>
              )}
            </form.Subscribe>
          </div>
        </form.Form>
      </form.AppForm>
    </section>
  );
}

function NonCommercialPathsSection({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const query = useQuery(nonCommercialPathsQueryOptions(projectId));
  const [draft, setDraft] = useState("");
  const save = useMutation({
    mutationFn: (prefixes: string[]) =>
      setNonCommercialPaths({ data: { projectId, prefixes } }),
    onSuccess: (saved) => {
      queryClient.setQueryData(
        nonCommercialPathsQueryOptions(projectId).queryKey,
        saved,
      );
      setDraft("");
    },
  });
  const prefixes = query.data ?? [];

  return (
    <section className="space-y-3">
      <SectionHeader title="Páginas não comerciais" />
      <p className="text-sm text-muted-foreground">
        Páginas sob estes caminhos nunca contam como comerciais em Ações da
        semana. Use * dentro de um trecho do caminho, por exemplo /blog/ ou
        /cid-*/.
      </p>
      <ul className="space-y-1">
        {prefixes.map((prefix) => (
          <li key={prefix} className="flex items-center justify-between gap-2">
            <code className="text-sm">{prefix}</code>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={save.isPending}
              onClick={() => save.mutate(prefixes.filter((p) => p !== prefix))}
            >
              Remover
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) save.mutate([...prefixes, draft]);
        }}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="/blog/"
          maxLength={200}
          aria-label="Prefixo de caminho"
        />
        <Button type="submit" disabled={save.isPending || !draft.trim()}>
          Adicionar
        </Button>
      </form>
    </section>
  );
}

function DangerSection({
  project,
  canArchive,
}: {
  project: ProjectSummary;
  canArchive: boolean;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const archiveMutation = useMutation({
    mutationFn: () => archiveProject({ data: { projectId: project.id } }),
    onSuccess: async () => {
      if (getLastProjectId() === project.id) clearLastProjectId();
      await queryClient.invalidateQueries({
        queryKey: projectsQueryOptions().queryKey,
      });
      toast.success("Projeto arquivado");
      // Re-resolve to a remaining project via the landing redirect.
      void navigate({ to: "/" });
    },
  });

  return (
    <section className="space-y-3 border-t border-border pt-8">
      <SectionHeader title="Arquivar projeto" />
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          {canArchive
            ? "Arquivar remove o projeto do seu espaço de trabalho e interrompe o monitoramento de posições agendado. Você pode restaurá-lo depois na página Projetos."
            : "Você não pode arquivar seu único projeto."}
        </p>
        <div className="flex shrink-0 gap-2">
          <InlineConfirm
            label={`Arquivar ${project.name}`}
            triggerLabel="Arquivar projeto"
            confirmLabel="Sim, arquivar projeto"
            pending={archiveMutation.isPending}
            disabled={!canArchive}
            onConfirm={() => archiveMutation.mutate()}
          />
        </div>
      </div>
    </section>
  );
}
