import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { expect, it, vi } from "vitest";
import { EditableListSection } from "./EditableListSection";

vi.mock("./shared", () => ({
  RowActions: ({ children }: { children: ReactNode }) => children,
  listClass: "",
}));

type Item = { id: string; label: string };

it("keeps context list drafts in place while a save is pending", () => {
  const html = renderToStaticMarkup(
    createElement(EditableListSection<Item>, {
      title: "Concorrentes",
      hint: "Sites concorrentes",
      addLabel: "Adicionar concorrente",
      emptyTitle: "Nenhum concorrente",
      emptyDescription: "Adicione um",
      items: [{ id: "a", label: "alpha.com" }],
      getId: (item) => item.id,
      getLabel: (item) => item.label,
      renderItem: (item) => item.label,
      renderForm: () => null,
      onRemove: vi.fn(),
      pending: true,
    }),
  );
  const $ = load(html);

  expect($("button:contains('Adicionar concorrente')").is(":disabled")).toBe(
    true,
  );
  expect($("button[aria-label='Editar alpha.com']").is(":disabled")).toBe(true);
});
