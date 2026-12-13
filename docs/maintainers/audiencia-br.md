# Fontes de audiência competitiva para domínios brasileiros

Status: avaliação de viabilidade. Nenhuma fonte foi contratada e nada foi implementado. Consultas em 2026-12-13.

## Resumo

- A única fonte já integrada ao OpenSEO é o DataForSEO Labs. Ela entrega uma **estimativa de tráfego orgânico** por domínio (`metrics.organic.etv`), calculada a partir de palavras-chave ranqueadas. Não entrega visitas totais.
- Para **visitas totais** por domínio no Brasil, as opções são fontes pagas de estimativa (Similarweb, Semrush). Os preços são sob consulta ou não estão documentados publicamente, e a cobertura específica do Brasil não foi confirmada nas páginas consultadas.
- Para **ranking de popularidade** (não volume de visitas), há opções gratuitas: Cloudflare Radar (top 100 por país, depois faixas) e CrUX (dados de Chrome, licença CC BY 4.0).
- Recomendação: usar DataForSEO Labs para estimativa orgânica, que já existe no código. Para visitas totais, fazer um piloto com uma fonte paga em amostra pequena antes de qualquer contratação.

## Comparativo

| Fonte | O que entrega | Granularidade | Cobertura BR | Licença / uso | Custo | Privacidade / origem dos dados |
|---|---|---|---|---|---|---|
| DataForSEO Labs (`domain_rank_overview`) | Estimativa de tráfego orgânico (`organic.etv`) e pago (`paid.etv`), mais contagem de palavras | Domínio, subdomínio ou página | Via `location_code` 2076 (Brasil, já mapeado em `src/shared/keyword-locations.ts`) | Contrato de API com termos do fornecedor | Por tarefa, pago. Preço oficial na página de preços (não confirmado aqui) | Modelo de CTR × volume de busca; sem dados de navegação de usuários identificados |
| DataForSEO Clickstream Data API | Volume de busca de palavras-chave, não visitas de domínio | Palavra-chave | Sim | Termos do fornecedor | Página de preços de dev indica $0,01 por tarefa + $0,0001 por item (valor a confirmar) | Painel de clickstream; a própria doc diz que não reporta visitas por domínio |
| Similarweb | Visitas estimadas, fontes de tráfego, ranking | Domínio, países selecionados, segmentos | Não confirmado. A página de pacotes cita "100+ países" e permite escolher países, mas não cita Brasil | Termos comerciais | Sob consulta. Não há preço público de API; a API é vendida à parte ou em pacotes Business | Estimativa; a própria empresa indica divergências em relação ao Google Analytics |
| Semrush (Traffic & Market) | Visitas mensais estimadas por domínio, rankings por categoria | Domínio, país, categoria | Páginas públicas com rankings mensais do Brasil (ex.: julho de 2026) | Termos comerciais | Plano pago; preço de API não verificado | Estimativa; metodologia não detalhada nas páginas consultadas |
| Cloudflare Radar (ranking de domínios) | Ranking ordenado do top 100 (global e por país); faixas de tamanho acima disso (top 200 mil, top 1 milhão etc.) | Domínio; país só no top 100 | Sim, para o top 100 do Brasil | Não declarada na página de ranking. Não é fonte de tráfego | Gratuita, com token de API | Baseada em consultas DNS para 1.1.1.1 |
| CrUX (Chrome UX Report) | Dados de experiência de usuários de Chrome por origem, incluindo métricas de performance; campo de popularidade coarse | Origem (site) e país | Datasets por país (`country_BR`) | CC BY 4.0 | Gratuita no limite do BigQuery | Só usuários de Chrome com sincronização e telemetria ativas; limiar mínimo de visitantes não divulgado |
| Google Ads Keyword Planner / Meta Ads Library | Volume de busca e anúncios, não audiência de sites | Palavra-chave ou anunciante | Sim | Termos das plataformas | Gratuito com conta | Não servem para visitas de domínio |

## Campos e viabilidade

Viabilidade por campo, para o caso de uso de comparar concorrentes no Brasil:

- **Estimativa orgânica (`organic.etv`, DataForSEO):** viável. Já existe em `fetchDomainRankOverview` (`src/server/lib/dataforseo/labs.ts`) e é lido na ferramenta `get-domain-overview`. Não é visita total.
- **Estimativa paga (`paid.etv`, DataForSEO):** viável pelo mesmo endpoint. Não é visita total.
- **Visitas totais mensais:** viável só com fonte paga (Similarweb ou Semrush). Não há campo gratuito equivalente.
- **Fontes de tráfego (direto, busca, social, referência):** disponível nas fontes pagas. Não verificado no DataForSEO.
- **Ranking de popularidade:** viável no Cloudflare Radar para top 100 por país; para o restante do Brasil só há faixas globais. O CrUX só tem sinal coarse.
- **Tendência mensal:** disponível no Semrush (páginas públicas) e no Similarweb. A variação entre meses é grande em alguns domínios, então não deve ser lida como sinal isolado.

## Tamanho mínimo de amostra

Nenhuma fonte documenta um número mínimo de amostra para um domínio brasileiro. Por isso, os limites abaixo são critérios de produto a validar com um piloto:

- **CrUX:** limiar de visitantes existe, mas não é divulgado. Domínios pequenos ficam fora do dataset. Tratar "sem dado" como ausência, não como zero.
- **Cloudflare Radar:** só o top 100 tem posição exata. Acima disso, mostrar faixa ("top 200 mil"), nunca posição numérica.
- **DataForSEO `organic.etv`:** depende de quantas palavras-chave o domínio ranqueia. Não há mínimo documentado. Sugestão de regra: se `count` de palavras-chave for baixo ou `etv` vier nulo, exibir "sem estimativa" em vez de número. Validar o limite com uma amostra de domínios brasileiros pequenos.
- **Fontes pagas:** a doc de cada uma não foi verificada quanto a mínimos. Confirmar no piloto.

## Estimativa orgânica versus visitas totais

- Estimativa orgânica (DataForSEO `organic.etv`): visitas mensais estimadas vindas só de busca orgânica, calculadas como CTR × volume de busca das palavras-chave ranqueadas. Não inclui tráfego direto, social, e-mail ou anúncios.
- Visitas totais (Similarweb, Semrush): estimativa de todas as fontes de tráfego. Não são comparáveis diretamente com `organic.etv`.
- Regra de produto: nunca exibir as duas métricas com o mesmo rótulo. Se forem mostradas juntas, rotular como "orgânico (estimado)" e "visitas totais (estimado por fornecedor)".

## Incertezas

- Os preços da DataForSEO Clickstream e da Historical Bulk Traffic vieram de uma página de desenvolvimento (`dev_wp.dataforseo.com`) e não foram confirmados na página oficial.
- O custo por tarefa do `domain_rank_overview` não foi confirmado: a doc mostra um exemplo de 0,0101 USD, mas não uma tabela. `src/server/lib/dataforseo/pricing.ts` não tem entrada para esse endpoint.
- A cobertura do Similarweb e do Semrush para domínios brasileiros não foi confirmada com dados concretos. Só há evidência de que as páginas publicam rankings do Brasil.
- Não foi encontrado o texto da licença de dados do Cloudflare Radar; a página só aponta para um blog post.
- Semrush e Similarweb não divulgam publicamente como as estimativas são construídas. Os números devem ser tratados como estimativas de fornecedor.

## Contrato de integração (proposta, sem implementar)

Para o caso de uso, seguir o padrão existente: TanStack server function → service → repository, com o adaptador do fornecedor em `src/server/lib/dataforseo/`.

- Entrada: domínio normalizado, `location_code` (2076 para Brasil), `language_code` ("pt").
- Saída normalizada e explícita, por domínio e mês: `organicEtv`, `paidEtv`, `organicKeywordsCount`, `source` (fornecedor), `fetchedAt`, e `estimateKind` ("organic" ou "total_visits"). Não gravar esses dados em JSON livre.
- Cache por domínio e mês para evitar cobrança repetida. Quem consulta paga, então deve haver limite por projeto.
- Fontes gratuitas (Cloudflare Radar, CrUX) entram como campos de ranking separados, não misturados com visitas.
- Para visitas totais, adicionar um adaptador só depois do piloto e de uma cotação aprovada. Sem contratação nesta etapa.

## Próximos passos (sem consumo pago sem aprovação)

1. Confirmar com DataForSEO o custo de `domain_rank_overview` para Brasil na página oficial de preços.
2. Rodar um piloto com 20 a 30 domínios brasileiros de tamanhos variados e comparar `organic.etv` com um dado pago de referência, em conta de teste aprovada.
3. Pedir cotação ao Similarweb e ao Semrush com foco no Brasil e em visitas por domínio.
4. Decidir o limiar de "sem estimativa" com base nos resultados do piloto.

## Fontes consultadas (2026-12-13)

- Cloudflare Radar, domain ranking datasets: https://developers.cloudflare.com/radar/investigate/domain-ranking-datasets/
- Cloudflare Radar API, ranking top domains: https://developers.cloudflare.com/api/operations/radar-get-ranking-top-domains
- Cloudflare blog, Radar domain rankings: https://blog.cloudflare.com/radar-domain-rankings/
- DataForSEO Labs, domain rank overview: https://docs.dataforseo.com/v3/dataforseo_labs-google-domain_rank_overview-live/
- DataForSEO, clickstream data API overview: https://docs.dataforseo.com/v3/keywords_data-clickstream_data-overview
- DataForSEO, clickstream API pricing (página de desenvolvimento): https://dev_wp.dataforseo.com/pricing/keywords-data/clickstream-api-pricing
- DataForSEO, clickstream metrics: https://dataforseo.com/help-center/what-are-clickstream-based-metrics-and-how-do-we-calculate-them/amp
- Chrome for Developers, CrUX methodology: https://developer.chrome.com/docs/crux/methodology
- Chrome for Developers, CrUX on BigQuery: https://developer.chrome.com/docs/crux/bigquery
- Similarweb, pricing: https://www.similarweb.com/corp/pricing
- Semrush, top websites Brasil: https://www.semrush.com/trending-websites/br/all
- Código do repositório: `src/server/lib/dataforseo/labs.ts`, `src/shared/keyword-locations.ts`, `src/server/lib/dataforseo/pricing.ts`
