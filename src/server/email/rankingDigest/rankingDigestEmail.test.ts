import { describe, expect, it } from "vitest";
import {
  buildRankingDigestEmail,
  type RankingDigestEmailInput,
} from "@/server/email/rankingDigest/rankingDigestEmail";
import {
  computeRankingMovements,
  type RankingMovementKind,
  type RankingMovementsResult,
} from "@/server/features/rankingDigest/services/rankingMovementsModel";

type Movement = RankingMovementsResult["groups"][number]["movements"][number];

const ZERO_COUNTS: Record<RankingMovementKind, number> = {
  improved: 0,
  declined: 0,
  unchanged: 0,
  entered: 0,
  left: 0,
  urlChanged: 0,
  firstObservation: 0,
};

function mv(over: Partial<Movement> = {}): Movement {
  return {
    keyword: "termo",
    kind: "improved",
    previousPosition: 10,
    currentPosition: 5,
    delta: 5,
    previousUrl: null,
    currentUrl: null,
    ...over,
  };
}

function buildInput(
  movements: Movement[],
  overrides: Partial<Omit<RankingDigestEmailInput, "movements">> & {
    url?: string | null;
    notChecked?: number;
  } = {},
): RankingDigestEmailInput {
  const { url = "https://ex.com/p", notChecked = 0, ...rest } = overrides;
  const counts = { ...ZERO_COUNTS };
  for (const m of movements) counts[m.kind] += 1;

  return {
    projectName: "Loja Exemplo",
    date: "2026-12-13",
    device: "mobile",
    country: "BR",
    period: "daily",
    reportUrl: "https://app.openseo.so/p/proj-1",
    preferencesUrl: "https://app.openseo.so/p/proj-1/settings",
    ...rest,
    movements: {
      status: "ok",
      positionSource: "rank_tracking",
      currentRunAt: "2026-12-13 10:00:00",
      previousRunAt: "2026-12-12 10:00:00",
      notChecked,
      counts,
      groups:
        movements.length > 0
          ? [{ url, movements, positionsGained: 0, positionsLost: 0 }]
          : [],
    },
  };
}

describe("buildRankingDigestEmail", () => {
  it("returns null when there are no reportable changes or insufficient data", () => {
    expect(buildRankingDigestEmail(buildInput([]))).toBeNull();
    expect(
      buildRankingDigestEmail(
        buildInput([
          mv({ kind: "unchanged", delta: 0, currentPosition: 10 }),
          mv({
            kind: "firstObservation",
            previousPosition: null,
            currentPosition: 8,
            delta: null,
          }),
        ]),
      ),
    ).toBeNull();
    expect(
      buildRankingDigestEmail({
        ...buildInput([]),
        movements: { status: "insufficient_data" },
      }),
    ).toBeNull();
  });

  it("renders highs and lows ordered by magnitude with full metadata and #movimentos link", () => {
    const email = buildRankingDigestEmail(
      buildInput(
        [
          mv({
            keyword: "bota couro",
            kind: "improved",
            previousPosition: 10,
            currentPosition: 7,
            delta: 3,
          }),
          mv({
            keyword: "tenis corrida",
            kind: "improved",
            previousPosition: 18,
            currentPosition: 4,
            delta: 14,
          }),
          mv({
            keyword: "sandalia",
            kind: "declined",
            previousPosition: 2,
            currentPosition: 6,
            delta: -4,
          }),
          mv({
            keyword: "chinelo",
            kind: "declined",
            previousPosition: 5,
            currentPosition: 15,
            delta: -10,
          }),
        ],
        {
          device: "desktop",
          country: "BR",
          period: "weekly",
          notChecked: 2,
          reportUrl: "https://app.openseo.so/p/proj-1?tab=crescimento",
          preferencesUrl: "https://app.openseo.so/p/proj-1/settings#alertas",
        },
      ),
    )!;

    expect(email.subject).toBe(
      "Loja Exemplo: 13/12/2026 · 2 subiram, 2 caíram",
    );
    expect(email.text).toContain("Desktop · BR");
    expect(email.text).toContain("Coletas comparadas: 12/12/2026 → 13/12/2026");
    expect(email.text).toContain("não é a posição média do Search Console");
    expect(email.text).toContain("2 termo(s) sem verificação");

    // Magnitude ordering in both sections
    expect(email.text.indexOf("tenis corrida")).toBeLessThan(
      email.text.indexOf("bota couro"),
    );
    expect(email.text.indexOf("chinelo")).toBeLessThan(
      email.text.indexOf("sandalia"),
    );
    expect(email.text).toContain("18º -> 4º (+14)");
    expect(email.text).toContain("5º -> 15º (-10)");

    // Authenticated links & responsive/dark-mode HTML markers
    expect(email.text).toContain(
      "https://app.openseo.so/p/proj-1?tab=crescimento#movimentos",
    );
    expect(email.text).toContain(
      "https://app.openseo.so/p/proj-1/settings#alertas",
    );
    expect(email.html).toContain(
      'href="https://app.openseo.so/p/proj-1?tab=crescimento#movimentos"',
    );
    expect(email.html).toContain(
      'href="https://app.openseo.so/p/proj-1/settings#alertas"',
    );
    expect(email.html).toContain('href="https://ex.com/p"');
    expect(email.html).toContain("prefers-color-scheme:dark");
  });

  it("keeps mixed movements on the same page in both sections without cancelling out", () => {
    const computed = computeRankingMovements(
      [
        {
          keyword: "jaleco feminino",
          position: 12,
          url: "https://ex.com/jaleco",
        },
        { keyword: "jaleco branco", position: 3, url: "https://ex.com/jaleco" },
      ],
      [
        {
          keyword: "jaleco feminino",
          position: 7,
          url: "https://ex.com/jaleco",
        },
        { keyword: "jaleco branco", position: 9, url: "https://ex.com/jaleco" },
      ],
    );

    const email = buildRankingDigestEmail({
      projectName: "Clínica",
      date: "2026-12-13",
      device: "mobile",
      country: "BR",
      period: "daily",
      reportUrl: "https://app.openseo.so/p/c1#movimentos",
      preferencesUrl: "https://app.openseo.so/p/c1/settings",
      movements: {
        ...computed,
        currentRunAt: "",
        previousRunAt: "",
      },
    })!;

    expect(email.subject).toBe("Clínica: 13/12/2026 · 1 subiram, 1 caíram");
    expect(email.text).toContain("Páginas que subiram (1)");
    expect(email.text).toContain("Páginas que caíram (1)");
    expect(email.text).toContain(
      '"jaleco feminino" · Celular · BR · 12º -> 7º (+5)',
    );
    expect(email.text).toContain(
      '"jaleco branco" · Celular · BR · 3º -> 9º (-6)',
    );
    expect(email.text).not.toContain("Coletas comparadas");
    expect(email.html).toContain("https://ex.com/jaleco");
  });

  it("caps each direction at ten highlights while keeping the real total", () => {
    const ups = Array.from({ length: 12 }, (_, i) =>
      mv({
        keyword: `alta-${i}`,
        kind: "improved",
        previousPosition: 30,
        currentPosition: 30 - (i + 1),
        delta: i + 1,
      }),
    );
    const downs = Array.from({ length: 11 }, (_, i) =>
      mv({
        keyword: `queda-${i}`,
        kind: "declined",
        previousPosition: 1,
        currentPosition: 1 + (i + 1),
        delta: -(i + 1),
      }),
    );

    const email = buildRankingDigestEmail(buildInput([...ups, ...downs]))!;

    expect(email.subject).toBe(
      "Loja Exemplo: 13/12/2026 · 12 subiram, 11 caíram",
    );
    expect(email.text).toContain("Páginas que subiram (mostrando 10 de 12)");
    expect(email.text).toContain("Páginas que caíram (mostrando 10 de 11)");
    expect(email.text).toContain('"alta-11"');
    expect(email.text).not.toContain('"alta-0"');
    expect(email.text).not.toContain('"alta-1"');
    expect(email.text).toContain('"queda-10"');
    expect(email.text).not.toContain('"queda-0"');
  });

  it("shows entries, exits and URL swaps in separate sections", () => {
    const email = buildRankingDigestEmail(
      buildInput([
        mv({
          keyword: "novo termo",
          kind: "entered",
          previousPosition: null,
          currentPosition: 14,
          delta: null,
        }),
        mv({
          keyword: "saiu termo",
          kind: "left",
          previousPosition: 4,
          currentPosition: null,
          delta: null,
        }),
        mv({
          keyword: "trocou termo",
          kind: "urlChanged",
          previousPosition: 6,
          currentPosition: 6,
          delta: 0,
          previousUrl: "https://ex.com/antiga",
          currentUrl: "https://ex.com/nova",
        }),
      ]),
    )!;

    expect(email.subject).toBe(
      "Loja Exemplo: 13/12/2026 · 0 subiram, 0 caíram, 1 entraram, 1 saíram, 1 trocaram",
    );
    expect(email.text).toContain("Entraram no ranking (1)");
    expect(email.text).toContain("Saíram do ranking (1)");
    expect(email.text).toContain("Trocaram de URL (1)");
    expect(email.text).toContain(
      "https://ex.com/antiga -> https://ex.com/nova",
    );
    expect(email.html).toContain('href="https://ex.com/antiga"');
    expect(email.html).toContain('href="https://ex.com/nova"');
  });

  it("escapes HTML/XSS across user-controlled fields and strips subject newlines", () => {
    const email = buildRankingDigestEmail(
      buildInput(
        [
          mv({
            keyword: '<script>alert("kw")</script>',
            kind: "urlChanged",
            previousUrl: 'https://ex.com/?q="><img src=x onerror=alert(1)>',
            currentUrl: "https://ex.com/safe",
          }),
        ],
        {
          projectName: "Loja <b>\r\nBcc: evil@attacker.test",
          country: "<svg onload=alert(1)>",
          url: "https://ex.com/safe",
        },
      ),
    )!;

    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.html).toContain("Loja &lt;b&gt;");
    expect(email.html).toContain(
      "&lt;script&gt;alert(&quot;kw&quot;)&lt;/script&gt;",
    );
    expect(email.html).toContain("&lt;svg onload=alert(1)&gt;");
    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<svg ");
    expect(email.html).not.toContain("<img ");
  });

  it("does not link unsafe item URLs and rejects unsafe report or preferences links", () => {
    const withJsUrl = buildRankingDigestEmail(
      buildInput([mv()], { url: "javascript:alert(1)" }),
    )!;
    expect(withJsUrl.html).not.toContain('href="javascript');

    const withDataUrl = buildRankingDigestEmail(
      buildInput([mv()], { url: "data:text/html,<script>alert(1)</script>" }),
    )!;
    expect(withDataUrl.html).not.toContain('href="data:');

    for (const badLinks of [
      { reportUrl: "javascript:alert(1)", preferencesUrl: "https://app/p" },
      { reportUrl: "https://app/r", preferencesUrl: "data:text/html,x" },
      { reportUrl: "/relative/path", preferencesUrl: "https://app/p" },
      { reportUrl: "https://user:pass@app/r", preferencesUrl: "https://app/p" },
    ]) {
      expect(() =>
        buildRankingDigestEmail(buildInput([mv()], badLinks)),
      ).toThrow();
    }
  });
});
