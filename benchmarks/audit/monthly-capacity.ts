/**
 * Synthetic monthly capacity run for site audits. Local only: no network,
 * no paid APIs, no hosted services.
 *
 *   npx tsx benchmarks/audit/monthly-capacity.ts --lotes 10
 *   npx tsx benchmarks/audit/monthly-capacity.ts --lotes 30 --crash-at 120
 *
 * One lote is one audit of PAID_MAX_AUDIT_PAGES (10k) pages. Measured values
 * come from this machine (CPU work and node:sqlite writes). Crawl and
 * Lighthouse durations are a PROJECTION from a synthetic latency model. Nothing
 * here validates a real site or the hosted D1/Postgres backends.
 */
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import {
  AUDIT_LIMITS,
  getEstimatedAuditCapacity,
} from "@/server/features/audit/services/audit-capacity";
import { PAID_MAX_AUDIT_PAGES } from "@/shared/audit-limits";

// Mirrors of constants in src/server/workflows/siteAuditWorkflowCrawl.ts. They
// are not exported there, so keep these in sync by hand if the workflow changes.
const CHUNK_PAGES = 200; // CHUNK_TARGET_PAGES
const PERSIST_BATCH = 25; // PERSIST_BATCH_SIZE
const FETCH_WINDOW = 2; // CRAWL_WINDOW.max
const RETRY_WINDOW = 1; // RETRY_CRAWL_WINDOW.max
const CHUNK_SOFT_DEADLINE_MS = 90_000; // CHUNK_SOFT_DEADLINE_MS

const CHUNKS_PER_LOTE = PAID_MAX_AUDIT_PAGES / CHUNK_PAGES;
// Model assumption: Lighthouse checks take 25 s each, run one by one.
const LIGHTHOUSE_CHECK_MS = 25_000;

const argsSchema = z.object({
  lotes: z.number().int().min(1).max(30),
  failureRate: z.number().min(0).max(0.5),
  seed: z.number().int(),
  crashAt: z.number().int().min(0).optional(),
});
type Args = z.infer<typeof argsSchema>;

interface Stats {
  realCrawlMs: number;
  realPersistMs: number;
  realLighthouseMs: number;
  virtualCrawlMs: number;
  virtualLighthouseMs: number;
  chunkAttempts: number;
  failedChunkAttempts: number;
  deadlineHits: number;
  chunksSkipped: number;
  lighthouseErrors: number;
  crashed: boolean;
}

class SimulatedCrash extends Error {}

function parseCliArgs(): Args {
  const { values } = parseArgs({
    options: {
      lotes: { type: "string", default: "10" },
      "failure-rate": { type: "string", default: "0.02" },
      seed: { type: "string", default: "49" },
      "crash-at": { type: "string" },
    },
  });
  const result = argsSchema.safeParse({
    lotes: Number(values.lotes),
    failureRate: Number(values["failure-rate"]),
    seed: Number(values.seed),
    crashAt:
      values["crash-at"] === undefined ? undefined : Number(values["crash-at"]),
  });
  if (!result.success) {
    throw new Error(`Argumentos inválidos: ${result.error.message}`);
  }
  return result.data;
}

// Small seeded PRNG so every run of the same scenario gives the same numbers.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pageUrl(pageNo: number) {
  return `https://synthetic.example/p/${pageNo}`;
}

function openDb(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE chunks (
      chunk_no INTEGER PRIMARY KEY,
      lote INTEGER NOT NULL,
      done INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE pages (
      url TEXT PRIMARY KEY,
      lote INTEGER NOT NULL,
      chunk_no INTEGER NOT NULL,
      status_code INTEGER NOT NULL,
      title TEXT NOT NULL,
      word_count INTEGER NOT NULL,
      response_ms INTEGER NOT NULL
    );
    CREATE TABLE issues (
      page_url TEXT NOT NULL,
      code TEXT NOT NULL,
      PRIMARY KEY (page_url, code)
    );
    CREATE TABLE lighthouse (
      lote INTEGER NOT NULL,
      page_url TEXT NOT NULL,
      strategy TEXT NOT NULL,
      ok INTEGER NOT NULL,
      PRIMARY KEY (lote, page_url, strategy)
    );
  `);
  return db;
}

function makePage(rng: () => number, pageNo: number) {
  const wordCount = 150 + Math.floor(rng() * 1500);
  const issues: string[] = [];
  if (rng() < 0.15) issues.push("missing-meta-description");
  if (rng() < 0.05) issues.push("missing-h1");
  if (wordCount < 300) issues.push("thin-content");
  return {
    url: pageUrl(pageNo),
    statusCode: rng() < 0.01 ? 404 : 200,
    title: `Página sintética ${pageNo}`,
    wordCount,
    // Synthetic latency: 200 to 800 ms per fetch.
    responseMs: 200 + Math.floor(rng() * 600),
    issues,
  };
}

interface Run {
  db: DatabaseSync;
  rng: () => number;
  args: Args;
  stats: Stats;
}

function runChunk(run: Run, lote: number, chunkNo: number) {
  const { db, rng, args, stats } = run;
  const done = Number(
    db.prepare("SELECT done FROM chunks WHERE chunk_no = ?").get(chunkNo)?.done,
  );
  if (done === 1) {
    stats.chunksSkipped++;
    return;
  }

  const firstPage =
    lote * PAID_MAX_AUDIT_PAGES + (chunkNo % CHUNKS_PER_LOTE) * CHUNK_PAGES;
  const crawlStart = performance.now();
  const pages = Array.from({ length: CHUNK_PAGES }, (_, i) =>
    makePage(rng, firstPage + i),
  );
  stats.realCrawlMs += performance.now() - crawlStart;

  // Crawl time model: a chunk's fetches share the window, so time is the sum
  // of latencies divided by the window. A failed attempt wastes half the chunk
  // and is retried once with the smaller retry window. Assumption: the retry
  // always succeeds.
  const latencySum = pages.reduce((sum, p) => sum + p.responseMs, 0);
  const normalMs = latencySum / FETCH_WINDOW;
  stats.chunkAttempts++;
  if (normalMs > CHUNK_SOFT_DEADLINE_MS) stats.deadlineHits++;
  if (rng() < args.failureRate) {
    stats.failedChunkAttempts++;
    stats.chunkAttempts++;
    stats.virtualCrawlMs += normalMs / 2 + latencySum / RETRY_WINDOW;
  } else {
    stats.virtualCrawlMs += normalMs;
  }

  // Persist in sub-batches, like the workflow does. INSERT OR IGNORE plus the
  // done flag at the end make a re-run of a chunk after a crash idempotent.
  const persistStart = performance.now();
  const insertPage = db.prepare(
    "INSERT OR IGNORE INTO pages (url, lote, chunk_no, status_code, title, word_count, response_ms) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  const insertIssue = db.prepare(
    "INSERT OR IGNORE INTO issues (page_url, code) VALUES (?, ?)",
  );
  for (let i = 0; i < pages.length; i += PERSIST_BATCH) {
    db.exec("BEGIN");
    for (const p of pages.slice(i, i + PERSIST_BATCH)) {
      insertPage.run(
        p.url,
        lote,
        chunkNo,
        p.statusCode,
        p.title,
        p.wordCount,
        p.responseMs,
      );
      for (const code of p.issues) insertIssue.run(p.url, code);
    }
    db.exec("COMMIT");
  }
  db.prepare(
    "INSERT OR REPLACE INTO chunks (chunk_no, lote, done) VALUES (?, ?, 1)",
  ).run(chunkNo, lote);
  stats.realPersistMs += performance.now() - persistStart;
}

function runLighthouse(run: Run, lote: number) {
  const { db, rng, args, stats } = run;
  if (
    queryCount(
      db,
      "SELECT COUNT(*) AS n FROM lighthouse WHERE lote = ?",
      lote,
    ) > 0
  ) {
    return;
  }

  // "auto" strategy: 20 checks, 10 pages each on mobile and desktop.
  const { lighthouseTotal } = getEstimatedAuditCapacity({
    maxPages: PAID_MAX_AUDIT_PAGES,
    lighthouseStrategy: "auto",
  });
  const perStrategy = lighthouseTotal / 2;
  const start = performance.now();
  db.exec("BEGIN");
  const insert = db.prepare(
    "INSERT INTO lighthouse (lote, page_url, strategy, ok) VALUES (?, ?, ?, ?)",
  );
  for (const strategy of ["mobile", "desktop"]) {
    for (let i = 0; i < perStrategy; i++) {
      const ok = rng() >= args.failureRate ? 1 : 0;
      if (!ok) stats.lighthouseErrors++;
      insert.run(lote, pageUrl(lote * PAID_MAX_AUDIT_PAGES + i), strategy, ok);
      stats.virtualLighthouseMs += LIGHTHOUSE_CHECK_MS;
    }
  }
  db.exec("COMMIT");
  stats.realLighthouseMs += performance.now() - start;
}

function runMonth(run: Run) {
  const { args, stats } = run;
  for (let lote = 0; lote < args.lotes; lote++) {
    for (let c = 0; c < CHUNKS_PER_LOTE; c++) {
      const chunkNo = lote * CHUNKS_PER_LOTE + c;
      if (!stats.crashed && args.crashAt === chunkNo) {
        stats.crashed = true;
        throw new SimulatedCrash(`crash simulado antes do chunk ${chunkNo}`);
      }
      runChunk(run, lote, chunkNo);
    }
    runLighthouse(run, lote);
  }
}

function emptyStats(): Stats {
  return {
    realCrawlMs: 0,
    realPersistMs: 0,
    realLighthouseMs: 0,
    virtualCrawlMs: 0,
    virtualLighthouseMs: 0,
    chunkAttempts: 0,
    failedChunkAttempts: 0,
    deadlineHits: 0,
    chunksSkipped: 0,
    lighthouseErrors: 0,
    crashed: false,
  };
}

const sec = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const hours = (ms: number) => `${(ms / 3_600_000).toFixed(2)} h`;
const count = (n: number) => n.toLocaleString("pt-BR");

function queryCount(db: DatabaseSync, sql: string, ...params: number[]) {
  return Number(db.prepare(sql).get(...params)?.n);
}

function verify(db: DatabaseSync, lotes: number) {
  const expectedPages = lotes * PAID_MAX_AUDIT_PAGES;
  const checks = [
    [
      "páginas",
      queryCount(db, "SELECT COUNT(*) AS n FROM pages"),
      expectedPages,
    ],
    [
      "chunks concluídos",
      queryCount(db, "SELECT COUNT(*) AS n FROM chunks WHERE done = 1"),
      lotes * CHUNKS_PER_LOTE,
    ],
    [
      "checks Lighthouse",
      queryCount(db, "SELECT COUNT(*) AS n FROM lighthouse"),
      lotes *
        getEstimatedAuditCapacity({
          maxPages: PAID_MAX_AUDIT_PAGES,
          lighthouseStrategy: "auto",
        }).lighthouseTotal,
    ],
  ] as const;
  return checks.map(([name, actual, expected]) => ({
    name,
    actual,
    expected,
    ok: actual === expected,
  }));
}

function printCapacity(lotes: number) {
  const perAudit = getEstimatedAuditCapacity({
    maxPages: PAID_MAX_AUDIT_PAGES,
    lighthouseStrategy: "auto",
  }).total;
  const cap = AUDIT_LIMITS.paid.maxCapacityUnits;
  // The paid cap is checked after each insert, cumulative per organization
  // with no time window. An audit is accepted while usage is <= cap.
  let used = 0;
  let accepted = 0;
  for (let i = 0; i < lotes; i++) {
    used += perAudit;
    if (used > cap) break;
    accepted++;
  }
  console.log("\nCotas (capacityUnits = páginas + checks Lighthouse):");
  console.log(`  unidades por auditoria de 10 mil: ${count(perAudit)}`);
  console.log(
    `  plano pago (acumulado por organização, sem janela de tempo, teto ${count(cap)}): ${accepted} de ${lotes} auditorias aceitas`,
  );
  console.log("  self-hosted: sem teto (AUDIT_LIMITS.self_hosted)");
}

function main() {
  const args = parseCliArgs();
  const dir = mkdtempSync(join(tmpdir(), "audit-capacity-"));
  const dbPath = join(dir, "audit.sqlite");
  const db = openDb(dbPath);
  const rng = mulberry32(args.seed);
  const stats = emptyStats();
  const run: Run = { db, rng, args, stats };
  const totalStart = performance.now();

  try {
    try {
      runMonth(run);
    } catch (error) {
      if (!(error instanceof SimulatedCrash)) throw error;
      console.log(`${error.message}: retomando pelo banco`);
      runMonth(run);
    }
    const totalRealMs = performance.now() - totalStart;

    db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    const dbMb = statSync(dbPath).size / 1024 / 1024;
    const pages = args.lotes * PAID_MAX_AUDIT_PAGES;
    const virtualTotal = stats.virtualCrawlMs + stats.virtualLighthouseMs;
    const perLote = virtualTotal / args.lotes;

    console.log(
      `Cenário: ${args.lotes} lotes × ${count(PAID_MAX_AUDIT_PAGES)} páginas = ${count(pages)} páginas`,
    );
    console.log(
      `Semente ${args.seed}, falha por chunk ${args.failureRate}, crash ${args.crashAt ?? "nenhum"}`,
    );

    console.log("\nMedido nesta máquina (CPU e node:sqlite local):");
    console.log(`  tempo real total: ${sec(totalRealMs)}`);
    console.log(`  geração das páginas: ${sec(stats.realCrawlMs)}`);
    console.log(`  persistência em SQLite: ${sec(stats.realPersistMs)}`);
    console.log(
      `  Lighthouse (só escrita no banco): ${sec(stats.realLighthouseMs)}`,
    );
    console.log(`  banco: ${dbMb.toFixed(1)} MB para ${count(pages)} páginas`);

    console.log("\nProjeção (modelo de latência sintética, não medido):");
    console.log(`  crawl: ${hours(stats.virtualCrawlMs)}`);
    console.log(`  Lighthouse: ${hours(stats.virtualLighthouseMs)}`);
    console.log(
      `  por lote de 10 mil: ${sec(perLote)} (${(perLote / 60_000).toFixed(1)} min)`,
    );
    console.log(`  mês inteiro: ${hours(virtualTotal)}`);
    const crawlShare = (stats.virtualCrawlMs / virtualTotal) * 100;
    console.log(
      `  gargalo projetado: crawl (${crawlShare.toFixed(0)}% do tempo). Persistência local ocupou ${((stats.realPersistMs / totalRealMs) * 100).toFixed(0)}% do tempo real, e D1/Postgres remoto não entra aqui.`,
    );

    console.log("\nFalhas e retomada:");
    console.log(
      `  tentativas de chunk: ${count(stats.chunkAttempts)} (falhas: ${count(stats.failedChunkAttempts)})`,
    );
    console.log(
      `  chunks acima do soft deadline de ${sec(CHUNK_SOFT_DEADLINE_MS)}: ${count(stats.deadlineHits)}`,
    );
    console.log(
      `  checks Lighthouse com erro: ${count(stats.lighthouseErrors)}`,
    );
    console.log(`  chunks pulados por retomada: ${count(stats.chunksSkipped)}`);

    const checks = verify(db, args.lotes);
    console.log("\nVerificação no banco:");
    for (const c of checks) {
      console.log(
        `  ${c.name}: ${count(c.actual)} de ${count(c.expected)} ${c.ok ? "OK" : "FALHOU"}`,
      );
    }
    printCapacity(args.lotes);

    if (checks.some((c) => !c.ok)) process.exitCode = 1;
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

main();
