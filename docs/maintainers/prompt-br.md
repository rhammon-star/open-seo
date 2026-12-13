# Fontes brasileiras para pesquisa de prompts

Status: levantamento, sem implementação. Data da pesquisa: 13/12/2026. Nenhum serviço foi contratado e nenhuma API paga foi chamada.

## Pergunta

A Pesquisa de prompts e o Prompt Explorer hoje consultam o DataForSEO AI Search (`mentionsSearch`) com `chat_gpt`, Brasil fora da cobertura e idioma `en` (`src/server/features/ai-visibility/services/aiPromptResearch.ts`). A documentação pública (`web/content/docs/ai-visibility.md`) diz que a pesquisa cobre apenas inglês dos EUA. Para o caso Jaleca (Brasil, português), precisamos saber se há uma fonte que cubra o Brasil e, se não houver, qual alternativa usar.

## Separação de conceitos

Antes de comparar fontes, três coisas diferentes que a feature costuma misturar:

- **Perguntas sugeridas:** perguntas que o Google ou outro provedor sugere ou mostra (People Also Ask, autocomplete). Indicam o que as pessoas perguntam sobre um tema, mas não mostram o que foi perguntado a uma IA.
- **Buscas observadas:** consultas reais que levaram usuários ao site, como o Search Console (GSC) registra. São dados do próprio site, sem estimativa de volume de IA.
- **Prompts reais:** perguntas feitas a assistentes de IA por usuários. Nenhuma fonte disponível para este projeto entrega isso; a documentação atual já diz que os dados do DataForSEO "não são prompts registrados do ChatGPT".

## Evidências por fonte

### 1. DataForSEO LLM Mentions (provedor atual)

- Página de localidades e idiomas (`docs.dataforseo.com/v3/ai_optimization/llm_mentions/locations_and_languages.md`, data de front-matter 12/12/2026): **Brasil** aparece com `location_code` 2076 e idioma `pt`, mas somente para a plataforma `google`. Portugal (2620) segue o mesmo padrão. O campo de plataformas da página lista apenas `google` e `chat_gpt`.
- Anúncio da DataForSEO de 10/12/2026 (`dataforseo.com/update/new-chatgpt-locations-in-llm-mentions-api`): ChatGPT ganhou 15 combinações de local e idioma (França, Alemanha, Itália, Países Baixos, Polônia, Espanha, Suécia, Reino Unido, Canadá, EUA em espanhol, Austrália, Índia, Japão). **Brasil e português não estão incluídos.**
- Conclusão: para ChatGPT, o Brasil não tem cobertura. Para `google`, o Brasil tem `pt`.
- Custo medido no código (`src/server/lib/dataforseo/pricing.ts`, com base na tabela da DataForSEO): US$ 0,10 por requisição + US$ 0,001 por linha, em todos os endpoints `llm_mentions`.

### 2. DataForSEO SERP (People Also Ask, Google Organic)

- A busca encontrou referências de que a SERP orgânica do Google devolve People Also Ask como itens próprios. Não consegui confirmar na documentação oficial a combinação exata `location 2076 + language pt` nem o preço específico dessa chamada.
- Preço de referência publicado na página de preços (`dataforseo.com/apis/serp-api/pricing`, sem data visível): a partir de US$ 0,0006 por SERP; "from $0.60 per 1K SERPs" no fila padrão. A página não detalha sobrecusto de People Also Ask nem variação por localidade. Os valores do código (`costPerSerpAtDepth`) são a referência de custo a usar, não estes números públicos.
- Conclusão provisória: é a fonte mais provável para "perguntas sugeridas no Brasil", mas precisa de validação com uma chamada de teste, que só deve ser feita com autorização (consumo pago).

### 3. Google Search Console API (buscas observadas)

- Documentação de `searchanalytics/query` (`developers.google.com/webmaster-tools/v1/searchanalytics/query`): filtro `country` usa código ISO 3166-1 alpha-3, então o Brasil é `BRA`. Dimensão `query` aceita operador `contains`, o que permite filtrar perguntas (por exemplo, "como", "o que", "qual").
- `rowLimit` vai de 1 a 25.000 (padrão 1.000). A própria documentação diz que a API "não garante retornar todas as linhas, mas sim as principais". Também avisa que dados recentes podem estar incompletos.
- Limite de histórico: a página remete a uma seção "limits to the amount of data available", que não consegui ler. **O valor de 16 meses é conhecimento prévio e não foi confirmado nesta pesquisa.**
- Custo: sem cobrança por chamada. Requer que o cliente tenha a propriedade verificada no GSC. O OpenSEO já tem integração (`src/server/features/gsc/`).
- Limitação: mostra só o que foi clicado ou exibido no site do cliente, não o que foi perguntado a IAs.

### 4. Prompts reais de assistentes (ChatGPT, Gemini, etc.)

- Não há fonte pública e autorizada com perguntas feitas por usuários brasileiros. Dados de terceiros que dizem ter "prompts reais" devem ser tratados como não verificados.

## Contrato, custo e restrições

| Fonte | Cobre Brasil? | Idioma | Custo | Tipo de dado |
|---|---|---|---|---|
| DataForSEO LLM Mentions, `chat_gpt` (atual) | Não | en (US) | US$ 0,10 + 0,001/linha | Perguntas sugeridas (PAA), não prompts reais |
| DataForSEO LLM Mentions, `google` | Sim (2076) | pt | Mesmo modelo de preço; não verificado para essa combinação | Perguntas sugeridas (AI Overview) |
| DataForSEO SERP Organic (PAA) | Provável (2076 + pt) | pt | Por SERP, medido no código; a confirmar | Perguntas sugeridas |
| GSC API | Sim (BRA) | pt (dados do site) | Sem custo além da conta | Buscas observadas |
| Prompts reais | Não há fonte | - | - | - |

## Plano de contingência

1. **Não bloquear a feature para Brasil.** Quando o Brasil não tiver `chat_gpt`, a pesquisa deve avisar que não há dados para a localidade, em vez de devolver resultado de EUA em inglês como se fosse o mesmo mercado.
2. **Curto prazo:** testar `platform: google` com `location 2076` e `language pt` no LLM Mentions, com uma amostra pequena e autorizada, e comparar com a lista de perguntas do GSC do próprio cliente.
3. **Médio prazo:** se o `google` não servir, usar SERP Organic com People Also Ask (2076, pt) como fonte de perguntas sugeridas, reaproveitando o custo já modelado em `shared/rank-tracking`.
4. **Sempre:** usar GSC para "buscas observadas" quando o cliente conectou o Search Console, sem misturar com perguntas sugeridas na mesma métrica.
5. **Não prometer prompts reais** para o Brasil. A UI e a documentação devem continuar dizendo que os dados são perguntas sugeridas.

## Incertezas

- Não confirmei se `platform: google` do LLM Mentions retorna as mesmas perguntas que o ChatGPT no Brasil. Os dados podem ser de AI Overview, não de ChatGPT.
- Preço do SERP com People Also Ask em pt-BR não confirmado na documentação oficial.
- Limite de 16 meses do GSC não confirmado.
- A página de localidades do LLM Mentions tem data de 12/12/2026 e a de anúncio é de 10/12/2026; ambas são recentes, mas podem mudar antes de qualquer implementação.
- O código do repositório ainda fixa `CHATGPT_LOCATION_CODE = 2840` e `CHATGPT_LANGUAGE_CODE = "en"`; qualquer mudança exige decisão de produto e nova rodada de custo.

## Fontes

- DataForSEO, locations and languages (LLM Mentions): https://docs.dataforseo.com/v3/ai_optimization/llm_mentions/locations_and_languages.md (front-matter 12/12/2026)
- DataForSEO, anúncio de novas localidades ChatGPT: https://dataforseo.com/update/new-chatgpt-locations-in-llm-mentions-api (10/12/2026)
- DataForSEO, preços SERP API: https://dataforseo.com/apis/serp-api/pricing (sem data)
- Google Search Console API, searchanalytics/query: https://developers.google.com/webmaster-tools/v1/searchanalytics/query (sem data)
- Código: `src/server/lib/dataforseo/shared.ts`, `src/server/lib/dataforseo/pricing.ts`, `src/server/features/ai-visibility/services/aiPromptResearch.ts`, `src/shared/rank-tracking.ts`
