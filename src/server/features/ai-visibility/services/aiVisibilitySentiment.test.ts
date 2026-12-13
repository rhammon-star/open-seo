import { describe, expect, it } from "vitest";
import { aiMentionSpans } from "./aiVisibilityMatching";
import { aiMentionSentiment } from "./aiVisibilitySentiment";

function judge(text: string, brand = "Jaleca", others = ["Dra Cherie"]) {
  return aiMentionSentiment(
    text,
    aiMentionSpans(text, [brand]),
    aiMentionSpans(text, others),
  ).polarity;
}

describe("aiMentionSentiment", () => {
  it("distinguishes the five polarities", () => {
    expect(judge("A Jaleca tem jalecos excelentes e confortáveis.")).toBe(
      "positive",
    );
    expect(judge("A Jaleca vende jalecos femininos.")).toBe("neutral");
    expect(judge("A Jaleca não é boa e tem atrasos.")).toBe("negative");
    expect(judge("A Jaleca é ótima. Mas a Jaleca é cara.")).toBe("mixed");
    expect(judge("Jaleca e Dra Cherie: uma é ótima, outra é ruim.")).toBe(
      "indeterminate",
    );
  });

  it("does not score a brand without mentions as neutral", () => {
    expect(judge("Dra Cherie vende jalecos.")).toBe("indeterminate");
  });
});
