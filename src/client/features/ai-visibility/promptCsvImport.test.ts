import { describe, expect, it } from "vitest";
import { parsePromptCsv } from "./promptCsvImport";

const parse = (csv: string, room = 100, existing: string[] = []) =>
  parsePromptCsv(csv, { existing, room });

describe("parsePromptCsv", () => {
  it("reads `;` files after the header, keeping each row's topic", () => {
    expect(parse("Tema;Pergunta\nJalecos;Onde comprar jaleco?\n\n").prompts).toEqual([
      { topic: "Jalecos", text: "Onde comprar jaleco?" },
    ]);
  });

  it("reads `,` files with quoted cells holding commas", () => {
    const csv = 'Tema,Pergunta\nScrubs,"Scrub, qual tecido é melhor?"';
    expect(parse(csv).prompts).toEqual([
      { topic: "Scrubs", text: "Scrub, qual tecido é melhor?" },
    ]);
  });

  it("skips empty, too long, duplicate and over-limit rows and counts them", () => {
    const csv = [
      "Tema;Pergunta",
      "Jalecos;",
      `Jalecos;${"x".repeat(2001)}`,
      `${"t".repeat(101)};Pergunta longa no tema`,
      "Jalecos;Jaleco  BRANCO?",
      "Jalecos;jaleco branco?",
      "Jalecos;Já monitorado",
      "Jalecos;Nova 1",
      "Jalecos;Nova 2",
    ].join("\n");
    const result = parse(csv, 2, ["já monitorado"]);
    expect(result.prompts.map((p) => p.text)).toEqual([
      "Jaleco  BRANCO?",
      "Nova 1",
    ]);
    expect(result.skipped).toEqual({
      empty: 1,
      tooLong: 2,
      duplicate: 2,
      overLimit: 1,
    });
  });
});
