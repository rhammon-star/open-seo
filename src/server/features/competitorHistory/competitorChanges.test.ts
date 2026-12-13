import { describe, expect, it } from "vitest";
import {
  diffSeriesPoints,
  type SeriesPoint,
} from "@/server/features/competitorHistory/competitorChanges";

function point(overrides: Partial<SeriesPoint> = {}): SeriesPoint {
  return {
    domain: "jaleca.com.br",
    keyword: "jaleco feminino",
    normalizedKeyword: "jaleco feminino",
    status: "ranked",
    position: 5,
    url: "https://jaleca.com.br/jalecos",
    source: "dataforseo_ranked_keywords",
    ...overrides,
  };
}

const kinds = (from: SeriesPoint[], to: SeriesPoint[]) =>
  diffSeriesPoints(from, to).map((c) => c.kind);

describe("diffSeriesPoints", () => {
  it("reports position and URL moves while skipping unchanged series", () => {
    expect(kinds([point()], [point()])).toEqual([]);
    // Trailing slash difference alone is not a URL change.
    expect(
      kinds([point()], [point({ url: "https://jaleca.com.br/jalecos/" })]),
    ).toEqual([]);

    const [moved] = diffSeriesPoints([point()], [point({ position: 2 })]);
    expect(moved).toMatchObject({ kind: "moved", positionDelta: -3 });

    const [urlMoved] = diffSeriesPoints(
      [point()],
      [point({ position: 2, url: "https://jaleca.com.br/jalecos-femininos" })],
    );
    expect(urlMoved).toMatchObject({
      kind: "url_changed",
      positionDelta: -3,
      fromUrl: "https://jaleca.com.br/jalecos",
      toUrl: "https://jaleca.com.br/jalecos-femininos",
    });

    // Missing URL on one side does not fabricate url_changed.
    expect(kinds([point({ url: null })], [point({ position: 3 })])).toEqual([
      "moved",
    ]);
  });

  it("separates leaving the ranking from a failed or missing collection", () => {
    const absent = point({ status: "not_ranked", position: null, url: null });
    const failed = point({
      status: "collection_failed",
      position: null,
      url: null,
    });

    expect(kinds([absent], [absent])).toEqual([]);
    expect(kinds([point()], [absent])).toEqual(["exited"]);
    expect(kinds([absent], [point()])).toEqual(["entered"]);
    expect(kinds([point()], [failed])).toEqual(["collection_failed"]);
    expect(kinds([failed], [point()])).toEqual(["collection_failed"]);
    expect(kinds([point()], [])).toEqual(["collection_failed"]);
    expect(kinds([], [point()])).toEqual(["unknown"]);
    expect(kinds([], [absent])).toEqual([]);
  });
});
