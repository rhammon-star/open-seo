# Google AI Mode: coleta separada de AI Overviews

Status: pesquisa, nenhuma implementação. Última verificação das fontes: 2026-12-13.

## Estado atual no OpenSEO

- `src/shared/ai-visibility.ts` define o motor `google_ai_overview` (rótulo "Google AI Overviews"). Não existe motor para AI Mode.
- `src/server/lib/dataforseo/ai-tracking.ts` coleta AI Overviews pelo endpoint de SERP orgânica `/v3/serp/google/organic`, com `depth: 10` e `load_async_ai_overview: true`. O custo registrado é `AI_RECORD_COST_USD = 0.0012` (padrão) e `AI_LIVE_RECORD_COST_USD = 0.004` (ao vivo).
- `web/content/docs/ai-visibility.md` documenta apenas ChatGPT, Gemini, Google AI Overviews, Claude e Perplexity.
- AI Mode é um produto de SERP separado, com endpoints próprios. Não reaproveitar o caminho de AI Overviews: a resposta, a família de endpoints e o custo são diferentes.

## Contrato DataForSEO (fonte principal)

Fontes: [Overview](https://docs.dataforseo.com/v3/serp/google/ai_mode/overview/), [Languages](https://docs.dataforseo.com/v3/serp/google/ai_mode/languages/), [Preços](https://dataforseo.com/pricing/serp/google-ai-mode-serp-api), [Anúncio](https://dataforseo.com/update/track-ai-mode-with-google-serp-api).

Endpoints (mesma família de SERP Google já usada pelo projeto):
- `POST /v3/serp/google/ai_mode/task_post` (fila padrão ou prioritária; até 100 tarefas por POST)
- `GET /v3/serp/google/ai_mode/tasks_ready`
- `GET /v3/serp/google/ai_mode/task_get/advanced` e `/task_get/html`
- `POST /v3/serp/google/ai_mode/live/advanced` e `/live/html`
- `GET /v3/serp/google/ai_mode/languages`

Autenticação: login e senha da conta DataForSEO (o mesmo `DATAFORSEO_API_KEY` usado hoje). Limite declarado: 10.000 chamadas POST e GET por minuto no total.

Preços (página de preços, por SERP; uma tarefa retorna uma página de AI Mode):

| Modo | Forma | Por SERP | Por 1.000 | Latência média |
|---|---|---|---|---|
| Standard | POST + GET | $0,0012 | $1,20 | ~5 min (meta 45 min) |
| Priority | POST + GET | $0,0024 | $2,40 | até 1 min |
| Live | POST único | $0,004 | $4,00 | até 6 s |

- `calculate_rectangles` dobra o custo.
- `depth` acima do padrão aumenta o custo: desktop cobra por 20 resultados, mobile por 10.
- A página de preços não informa pedido mínimo.

Observação sobre o custo: os valores de Standard e Live coincidem com os de AI Overviews já usados no código (`0.0012` e `0.004`). Isso é coincidência de tabela, não prova de que AI Mode custa o mesmo por resposta; confirmar na fatura antes de fixar constantes.

## Mercados, idiomas e limitações

- **Localização:** a documentação não lista países suportados. O anúncio de julho de 2025 diz que o produto "works with all Google locations", mas a página de idiomas não traz cobertura geográfica. A cobertura por país permanece incerta; testar com um pequeno número de chamadas pagas só com autorização.
- **Idiomas:** a lista tem 43 códigos. Português aparece apenas como `pt-BR` (sem `pt`). Inglês aparece como `en`. Para o projeto, o mapeamento `pt` para `pt-BR` precisaria ser explícito, diferente do tratamento atual de Gemini.
- **Conflito de cobertura:** uma página da documentação afirma que só EUA, Reino Unido e Índia são suportados; o anúncio diz "all Google locations, but only in English language". A fonte atual e oficial deve ser reconferida antes de qualquer implementação.
- **Personalização:** a DataForSEO afirma ignorar preferências e histórico do usuário.
- **Nenhuma menção a AI Overviews** na página de AI Mode: a relação entre os dois produtos não está documentada pelo fornecedor.

## Alternativa avaliada: SerpApi

Fonte: [documentação google_ai_mode da SerpApi](https://serpapi.com/google-ai-mode-api).

- Chamada GET com `engine=google_ai_mode` e `q`; suporta token de acompanhamento (`subsequent_request_token`) e `image_url`.
- Não foi possível confirmar preços: a página de preços (`serpapi.com/pricing`) não foi lida com sucesso nesta pesquisa.
- Não foi verificada a cobertura de mercados nem os limites de taxa.
- Não há integração existente; adotar exigiria um segundo provedor e nova credencial.

## Critérios de disponibilidade para implementar

Antes de criar um motor `google_ai_mode`:
1. Confirmar com a DataForSEO, por escrito ou em teste pago aprovado, os países e idiomas de fato retornados para os mercados do projeto (incluindo Brasil, `pt-BR`).
2. Confirmar o custo real por tarefa na fatura, comparando com a tabela acima.
3. Validar com uma amostra pequena (anonimizada, sem dados de clientes) que a resposta do `live/advanced` traz texto de AI Mode e referências citadas, e medir o tamanho do JSON.
4. Decidir se AI Mode substitui ou complementa AI Overviews; hoje o código não tem o conceito.

## Lacunas e incertezas

- Cobertura geográfica e de idiomas em conflito entre fontes (ver acima).
- Preço de AI Mode em volume real não verificado.
- Estrutura da resposta (`items` de texto, referências) não foi inspecionada com chamada real; o contrato atual de AI Overviews em `src/server/features/ai-visibility/providers/dataforseoEvidence.ts` não serve de modelo direto.
- SerpApi: sem preço e sem cobertura confirmados.
- Nenhuma consulta paga foi executada nesta pesquisa.

## Amostra paga (2026-12-13, autorizada)

Duas chamadas `POST /v3/serp/google/ai_mode/live/advanced`, sem dados de clientes:

| Mercado | Parâmetros | Resultado | Custo | JSON |
|---|---|---|---|---|
| Brasil | `location_name: Brazil`, `language_code: pt-BR` | `20000 Ok`, `location_code 2076`, resposta em português | $0,004 | ~34 KB |
| EUA | `location_name: United States`, `language_code: en` | `20000 Ok`, `location_code 2840` | $0,004 | ~27 KB |

- Brasil/`pt-BR` é suportado (resolve o conflito de cobertura acima). Custo live confirmado em $0,004 por tarefa.
- Formato: `result[0].items` traz um item `type: "ai_overview"` (mesmo tipo de AI Overviews) com `markdown` (texto completo), `references[]` (`domain`, `url`, `title`, `source`, `text`) e `items[]` com subtipos `ai_overview_element` e `ai_overview_shopping`.
