import { describe, expect, it } from "vitest";
import { writingBriefSchema } from "@/types/schemas/writing";
import { analyzeDraft } from "@/shared/writing";

const brief = (draft: string) =>
  writingBriefSchema.parse({
    term: "jaleco feminino",
    outline: "Tecidos\nComo escolher o tamanho",
    draft,
  });

const status = (draft: string, id: string) =>
  analyzeDraft(brief(draft)).find((s) => s.id === id)?.status;

describe("analyzeDraft", () => {
  it("updates suggestions as the draft is revised", () => {
    const first = "Um texto sem título.";
    const revised = [
      "# Jaleco feminino: como escolher o modelo ideal",
      "## Tecidos do jaleco feminino",
      "O jaleco feminino de gabardine é resistente.",
      "## Como escolher o tamanho",
      "Meça o busto e escolha o tamanho certo.",
    ].join("\n");
    expect(status(first, "titulo-ausente")).toBe("atencao");
    expect(status(first, "cobertura-tecidos")).toBe("atencao");
    expect(status(revised, "titulo-termo")).toBe("ok");
    expect(status(revised, "secoes-termo")).toBe("ok");
    expect(status(revised, "cobertura-tecidos")).toBe("ok");
    expect(status(revised, "cobertura-como escolher o tamanho")).toBe("ok");
  });

  it("flags long sentences for a general audience", () => {
    const long = Array.from({ length: 30 }, () => "palavra").join(" ") + ".";
    expect(status(long, "legibilidade-frases")).toBe("atencao");
  });
});
