# Conector Looker Studio (leitura)

Conector mínimo e somente leitura para consumir o relatório de posições de **um projeto** do OpenSEO no Looker Studio.

## Contrato (exportação intermediária)

O OpenSEO ainda não tem endpoint público de leitura. O conector assume uma exportação a ser publicada depois (fora deste escopo):

`GET {baseUrl}/export/rank-tracking?projectId=…&from=AAAA-MM-DD&to=AAAA-MM-DD`
com `Authorization: Bearer <chave>`, resposta `{ projectId, rows: [{ date, keyword, device, position, clicks, impressions }] }`.

- Dimensões: `date`, `keyword`, `device`. Métricas: `position` (média), `clicks`, `impressions` (soma).
- Isolamento: a chave vale para um projeto; o conector rejeita resposta cujo `projectId` difira do configurado.
- Credencial revogável: revogar a chave no OpenSEO faz a leitura falhar (401/403) com mensagem clara. Nenhum segredo fica no repositório; no Looker a chave é informada pelo usuário.

## Uso

1. Crie um projeto Apps Script, cole `Code.gs` e publique como Community Connector (manual, por você).
2. No Looker Studio, informe URL base, ID do projeto e a chave; o intervalo de datas vem do seletor do relatório.

`schema.ts` (Zod) e `reader.ts` são a mesma lógica em TypeScript, usada nos testes locais (o vitest do projeto não inclui esta pasta; copie `reader.test.ts` para `scripts/` ajustando o import para rodar).

## Limitações

Endpoint de exportação inexistente: validado apenas com dados simulados. `Code.gs` não foi executado no Apps Script.
