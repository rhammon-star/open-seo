# Tradução pt-BR do OpenSEO

Este fork mantém a interface do OpenSEO traduzida para português do Brasil (**pt-BR**) diretamente na branch `pt-br`.

## Abordagem

- **Tradução no lugar (*in-place*):** as strings visíveis em inglês são substituídas diretamente por pt-BR nos arquivos JSX/TSX/TS, sem camada adicional de i18n.
- **Padronização:** todas as traduções seguem o vocabulário definido em [`docs/GLOSSARIO-PT-BR.md`](./GLOSSARIO-PT-BR.md).
- **Localidade:** a tag raiz `<html lang="pt-BR">` está configurada em `src/routes/__root.tsx` sem bloqueio de tradução, e chamadas `toLocaleString()` / `Intl` sem locale explícito recebem `"pt-BR"`.

## Como atualizar a partir do upstream

Para incorporar atualizações do repositório original mantendo a tradução em pt-BR:

```bash
git checkout pt-br
git fetch upstream
git merge upstream/main
```

Ao resolver conflitos de merge:

1. **Preserve integralmente** a lógica, tipos, rotas, esquemas e correções vindos do `upstream/main`.
2. **Reaplique apenas o texto em pt-BR** nas strings visíveis modificadas ou adicionadas, consultando [`docs/GLOSSARIO-PT-BR.md`](./GLOSSARIO-PT-BR.md).
3. Rode `pnpm build` e `pnpm test` antes de publicar a nova versão.
