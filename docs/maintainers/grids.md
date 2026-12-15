# Grades do portal

Toda grade de dados usa o `DataTable` (`src/client/components/table/DataTable.tsx`). Ordenação e filtros rodam no cliente, sobre as linhas já carregadas.

## Ordenação

`useDataTable({ withSorting: true, ... })` ordena qualquer coluna com `accessorKey` ou `accessorFn`. O padrão (`autoNullsLast`) ordena números como número e o resto como texto em pt-BR, com vazios sempre no fim. Um cabeçalho em texto vira botão de ordenação com seta; um cabeçalho customizado usa `SortableHeader`. Tabelas com `manualSorting` (ordenação no servidor) não ganham o botão automático.

## Filtros

`useDataTable({ withFilters: true, ... })` liga o filtro de linhas. O `DataTable` então mostra o botão "Filtros", o painel gerado a partir das colunas, "N de M linhas" quando há filtro e "Limpar filtros". Passe `searchPlaceholder` ao `DataTable` para a busca geral.

Cada coluna declara o filtro em `meta.filter`:

- `{ kind: "text" }`: "contém", sem diferenciar caixa nem acento;
- `{ kind: "number" }`: mín./máx.; vazios saem quando há limite;
- `{ kind: "select", options? }`: seleção múltipla; sem `options`, usa os valores distintos.

Sem `meta.filter`, o tipo vem do primeiro valor não vazio (número, texto; booleano vira seleção). `meta.label` dá o nome no painel quando o cabeçalho não é texto. Para tirar uma coluna do painel, use `enableColumnFilter: false`.

```tsx
const columns: ColumnDef<Row>[] = [
  { accessorKey: "page", header: "Página" },
  {
    accessorKey: "clicks",
    header: "Cliques",
    meta: { filter: { kind: "number" } },
  },
  {
    accessorKey: "status",
    header: "Status",
    meta: {
      filter: { kind: "select", options: [{ value: "ok", label: "OK" }] },
    },
  },
];
const table = useDataTable({
  data,
  columns,
  withSorting: true,
  withFilters: true,
});
return (
  <DataTable
    table={table}
    searchPlaceholder="Buscar página"
    empty={{ title: "Sem dados" }}
  />
);
```
