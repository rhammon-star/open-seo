# Alertas de resumo de ranking: configuração e operação

Este documento descreve como o agendamento e o envio por e-mail dos resumos de posições monitoradas (`rankingDelivery`) se integram ao provedor de e-mail e aos modos de hospedagem reais do OpenSEO.

## 1. Provedor e agendador usados no OpenSEO

### Provedor de e-mail: Loops (transacional)

O OpenSEO já utiliza o **Loops** (`https://app.loops.so/api/v1/*`) em `src/server/email/loops.ts` (e-mails transacionais de verificação, redefinição de senha, convite e exclusão de conta) e em `src/server/email/loops-client.ts` (contatos e eventos com cabeçalho `Idempotency-Key`).

O transporte de alertas de ranking (`src/server/email/rankingTransport.ts`) usa o endpoint transacional:

- **Endpoint:** `POST https://app.loops.so/api/v1/transactional`
- **Audiência:** `addToAudience: false` (envio estritamente transacional, independente de listas de marketing).
- **Idempotência no provedor:** cabeçalho `Idempotency-Key` no formato determinístico `rd:{d|w}:{periodKey}:{sha256_32}` (máximo de 48 caracteres ASCII, abaixo do limite de 100 caracteres do Loops). O Loops deduplica por 24 horas e retorna `HTTP 409` em replays, que o transporte trata como entrega já enfileirada (`status: "sent", duplicate: true`).

### Agendador (cron)

O envio roda no mesmo cron de 5 minutos (`*/5 * * * *`) que já executa coletas agendadas de ranking, visibilidade em IA e e-mails do primeiro diagnóstico:

- **Cloudflare Workers / hosted / preview:** `src/server.ts` (`default.scheduled`) com `triggers.crons` em `wrangler.jsonc` e `deploy/alchemy/alchemy.run.ts`.
- **Docker standalone (`celld`):** `src/standalone-server.ts` reexporta `default` de `src/server.ts`, herdando automaticamente `scheduled` com os mesmos triggers em `wrangler.standalone.json`.

## 2. Variáveis de ambiente necessárias

| Variável                                | Obrigatória para envio | Origem no projeto                                                             | Uso                                                                                                                                     |
| --------------------------------------- | ---------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `LOOPS_API_KEY`                         | Sim                    | Já provisionada em hospedagem (`deploy/alchemy/alchemy.run.ts` / `.dev.vars`) | Autenticação Bearer na API do Loops.                                                                                                    |
| `LOOPS_TRANSACTIONAL_RANKING_DIGEST_ID` | Sim                    | Nova variável (criar template no Loops e expor no deploy)                     | ID do template transacional de resumo de ranking no Loops.                                                                              |
| `BETTER_AUTH_URL`                       | Sim                    | Já exigida em hosted, preview e standalone                                    | Origem pública `http(s)` usada para montar `reportUrl` (`/p/:id?...#movimentos`) e `preferencesUrl` (`/p/:id#movimentos-preferencias`). |

> **Nota sobre `deploy/alchemy/alchemy.run.ts` e `src/env.d.ts`:** `LOOPS_API_KEY` e `BETTER_AUTH_URL` já estão declaradas no deploy hospedado. Para ativar o envio real em produção, crie o template abaixo no painel do Loops e adicione `LOOPS_TRANSACTIONAL_RANKING_DIGEST_ID` ao stage correspondente (ou `.dev.vars` em testes manuais autorizados).

## 3. Modelo (template transacional) necessário no Loops

Crie um **Transactional Email** no painel do Loops para o resumo de posições e configure as variáveis abaixo (enviadas em `dataVariables`):

| Variável (`dataVariables`) | Tipo   | Descrição                                                                                                                        |
| -------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `subject`                  | string | Assunto pronto em pt-BR com nome do projeto, data `DD/MM/AAAA` e totais reais (ex.: `Jaleca: 13/12/2026 · 3 subiram, 1 caíram`). |
| `html`                     | string | Corpo HTML responsivo já escapado e com suporte a tema escuro, gerado por `buildRankingDigestEmail` (056).                       |
| `text`                     | string | Versão texto puro correspondente (fallback de leitura).                                                                          |
| `projectName`              | string | Nome do projeto.                                                                                                                 |
| `date`                     | string | Data local do resumo (`YYYY-MM-DD`).                                                                                             |
| `period`                   | string | `"daily"` ou `"weekly"`.                                                                                                         |
| `periodLabel`              | string | `"diário"` ou `"semanal"`.                                                                                                       |
| `reportUrl`                | string | Link autenticado para a seção `#movimentos` com filtros de período, dispositivo e configuração.                                  |
| `preferencesUrl`           | string | Link autenticado para `#movimentos-preferencias` (edição e cancelamento).                                                        |

O remetente e o assunto do template devem apontar para `{{subject}}` e o corpo para o bloco dinâmico `{{html}}` (e texto alternativo `{{text}}`), sem inserir dados fictícios.

## 4. Comportamento quando o provedor está ausente

Em ambientes sem provedor configurado — **self-host sem Loops**, **desenvolvimento local**, **Every App** (`everyapp.config.ts` não declara credenciais Loops) ou deploys com `LOOPS_API_KEY`, `LOOPS_TRANSACTIONAL_RANKING_DIGEST_ID` ou `BETTER_AUTH_URL` ausentes/inválidos:

1. `runScheduledRankingDeliveries()` detecta a ausência antes de reivindicar qualquer entrega.
2. Nenhuma requisição externa é feita.
3. Nenhum registro em `ranking_alert_deliveries` é gravado como `sent` (nunca declara entrega falsa).
4. É emitido um aviso estruturado `ranking_delivery_unconfigured` com o motivo exato.
5. As preferências opt-in continuam salvas normalmente; se o provedor for configurado depois, o próximo ciclo dentro da janela horária faz a entrega.

## 5. Regras de entrega, resiliência e limitações

### Regras implementadas

- **Janela local e fuso horário:** usa `Intl.DateTimeFormat` no fuso IANA da assinatura (055).
  - **Diário:** elegível a partir de `sendHour` até a meia-noite local (`periodKey = YYYY-MM-DD`). Só envia quando há movimentos acima do limiar `minPositionChange`.
  - **Semanal:** elegível no dia ISO da semana (`weeklyDay`, 1=segunda .. 7=domingo) a partir de `sendHour` até a meia-noite local (`periodKey = YYYY-Www`). Também nunca envia relatório vazio.
  - **Mudança de dia:** após a meia-noite local, o `periodKey` muda e entregas falhas do período anterior não são disparadas fora do horário.
- **Revalidação imediata antes do envio:** após reivindicar a tentativa (`sending`), o serviço reconsulta o banco para confirmar assinatura ativa (`enabled = true`), mesma frequência, e-mail verificado da conta (`user.email_verified = true`), acesso vigente ao projeto e janela ainda no mesmo `periodKey`. Se qualquer condição falhar, marca `cancelled` e não chama o provedor.
- **Consolidação por projeto e não repetição de coleta antiga:** leituras de runs/snapshots são reaproveitadas por `(projectId, frequency)` entre todos os assinantes do projeto. Coletas já enviadas (`rank_check_run_id` ou `started_at <= última coleta enviada`) e coletas fora da janela de frescor (48h para diário, 8 dias para semanal) não são reenviadas. Se não houver coleta nova ainda no dia, o período fica em aberto para o próximo tick; se houver coleta nova sem movimentos qualificados, grava `skipped`.
- **Falhas transitórias, permanentes e recuperação:**
  - `408`, `429`, `5xx` e falhas de rede/timeout marcam `failed` (`transient:*`) e são retentadas até 3 vezes dentro da mesma janela local com a mesma `Idempotency-Key`.
  - Outros `4xx` marcam `failed` (`permanent:*`) sem retentativa automática.
  - Entregas presas em `sending` há mais de 10 minutos (queda de Worker) são recuperadas para `failed` e retentadas com a mesma `Idempotency-Key`.
  - Cancelamentos ou revogações ocorridos entre tentativas transitam entregas abertas (`pending`/`failed`) para `cancelled`.

### Limitações conhecidas

1. **Múltiplas configurações ou `devices: "both"` no mesmo projeto:** para manter um único e-mail consolidado por projeto com rótulos corretos de dispositivo e país em cada linha (contrato de 056), o agendador escolhe a combinação `(configuração, dispositivo)` com mais movimentos qualificados e gera `reportUrl` apontando diretamente para ela no painel, onde o usuário pode alternar entre os demais mercados/dispositivos.
2. **Workspaces sem tabela `member`:** em modos autorizados externamente (Cloudflare Access, Every App, `local_noauth`), não há linhas em `member`; a revalidação de acesso usa a organização do projeto como fronteira (mesma regra de 055).
3. **Janela de 24h de idempotência no Loops:** a deduplicação do lado do provedor dura 24 horas; a proteção permanente contra reenvio no mesmo período vem do índice único `(user_id, project_id, period_key, frequency)` em `ranking_alert_deliveries` e do controle de `rank_check_run_id` já enviado.
4. **Provisionamento pendente em produção:** a variável `LOOPS_TRANSACTIONAL_RANKING_DIGEST_ID` precisa ser criada no Loops e configurada no Alchemy antes de habilitar entregas reais em produção.
