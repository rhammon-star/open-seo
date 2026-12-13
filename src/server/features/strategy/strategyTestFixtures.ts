import type { Client } from "@libsql/client";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import {
  auditPages,
  audits,
  backlinkSnapshots,
  keywordMetrics,
  organization,
  projectContextSections,
  projectKeyPages,
  projects,
  rankCheckRuns,
  rankSnapshots,
  rankTrackingConfigs,
  rankTrackingKeywords,
  savedKeywords,
} from "@/db/schema";

export const STRATEGY_TEST_ORG_ID = "org-jaleca";
export const STRATEGY_TEST_PROJECT_A = "11111111-1111-4111-8111-111111111111";
export const STRATEGY_TEST_PROJECT_B = "22222222-2222-4222-8222-222222222222";

export const STRATEGY_CTX_A = {
  organizationId: STRATEGY_TEST_ORG_ID,
  projectId: STRATEGY_TEST_PROJECT_A,
  project: {
    name: "Jaleca",
    domain: "jaleca.com.br",
    locationCode: 2076,
    languageCode: "pt",
  },
};

export const STRATEGY_CTX_B = {
  organizationId: STRATEGY_TEST_ORG_ID,
  projectId: STRATEGY_TEST_PROJECT_B,
  project: {
    name: "Outro Projeto",
    domain: "outro.com.br",
    locationCode: 2076,
    languageCode: "pt",
  },
};

export async function seedStrategyTestData(
  client: Client,
  db: LibSQLDatabase,
): Promise<void> {
  await client.executeMultiple(`
    DELETE FROM strategy_group_keywords;
    DELETE FROM strategy_groups;
    DELETE FROM cannibalization_case_urls;
    DELETE FROM cannibalization_cases;
    DELETE FROM rank_snapshots;
    DELETE FROM rank_check_runs;
    DELETE FROM rank_tracking_keywords;
    DELETE FROM rank_tracking_configs;
    DELETE FROM audit_pages;
    DELETE FROM audits;
    DELETE FROM backlink_snapshots;
    DELETE FROM project_key_pages;
    DELETE FROM project_context_sections;
    DELETE FROM keyword_metrics;
    DELETE FROM saved_keywords;
    DELETE FROM projects;
    DELETE FROM organization;
  `);

  const now = new Date().toISOString();
  await db.insert(organization).values({
    id: STRATEGY_TEST_ORG_ID,
    name: "Jaleca Org",
    slug: "jaleca-org",
    createdAt: new Date(),
  });
  await db.insert(projects).values([
    {
      id: STRATEGY_TEST_PROJECT_A,
      organizationId: STRATEGY_TEST_ORG_ID,
      name: "Jaleca",
      domain: "jaleca.com.br",
      locationCode: 2076,
      languageCode: "pt",
    },
    {
      id: STRATEGY_TEST_PROJECT_B,
      organizationId: STRATEGY_TEST_ORG_ID,
      name: "Outro Projeto",
      domain: "outro.com.br",
      locationCode: 2076,
      languageCode: "pt",
    },
  ]);

  await db.insert(savedKeywords).values([
    {
      id: "kw-a1",
      projectId: STRATEGY_TEST_PROJECT_A,
      keyword: "jaleco feminino",
      locationCode: 2076,
      languageCode: "pt",
    },
    {
      id: "kw-a2",
      projectId: STRATEGY_TEST_PROJECT_A,
      keyword: "jaleco feminino acinturado",
      locationCode: 2076,
      languageCode: "pt",
    },
    {
      id: "kw-a3",
      projectId: STRATEGY_TEST_PROJECT_A,
      keyword: "como lavar jaleco branco",
      locationCode: 2076,
      languageCode: "pt",
    },
    {
      id: "kw-b1",
      projectId: STRATEGY_TEST_PROJECT_B,
      keyword: "software crm b2b",
      locationCode: 2076,
      languageCode: "pt",
    },
  ]);

  await db.insert(keywordMetrics).values([
    {
      projectId: STRATEGY_TEST_PROJECT_A,
      keyword: "jaleco feminino",
      locationCode: 2076,
      languageCode: "pt",
      searchVolume: 2400,
      keywordDifficulty: 42,
      intent: "commercial",
    },
    {
      projectId: STRATEGY_TEST_PROJECT_A,
      keyword: "jaleco feminino acinturado",
      locationCode: 2076,
      languageCode: "pt",
      searchVolume: 1100,
      keywordDifficulty: 36,
      intent: "commercial",
    },
    {
      projectId: STRATEGY_TEST_PROJECT_A,
      keyword: "como lavar jaleco branco",
      locationCode: 2076,
      languageCode: "pt",
      searchVolume: 900,
      keywordDifficulty: 22,
      intent: "informational",
    },
  ]);

  await db.insert(projectContextSections).values({
    projectId: STRATEGY_TEST_PROJECT_A,
    key: "business_overview",
    content: "E-commerce brasileiro de jalecos profissionais.",
    updatedAt: now,
    updatedBy: "user",
  });
  await db.insert(projectKeyPages).values({
    id: "kp-1",
    projectId: STRATEGY_TEST_PROJECT_A,
    url: "https://jaleca.com.br/categorias/jaleco-feminino",
    role: "hub",
    topic: "jaleco feminino profissional",
    updatedAt: now,
    updatedBy: "user",
  });
  await db.insert(backlinkSnapshots).values({
    projectId: STRATEGY_TEST_PROJECT_A,
    domain: "jaleca.com.br",
    referringDomains: 75,
    backlinks: 520,
    capturedAt: now,
  });
  await db.insert(audits).values({
    id: "aud-1",
    projectId: STRATEGY_TEST_PROJECT_A,
    startedByUserId: "user-1",
    startUrl: "https://jaleca.com.br",
    status: "completed",
    completedAt: now,
  });
  await db.insert(auditPages).values({
    id: "ap-1",
    auditId: "aud-1",
    url: "https://jaleca.com.br/categorias/jaleco-feminino",
    title: "Jaleco Feminino Acinturado | Jaleca",
    metaDescription: "Jaleco feminino profissional",
    isIndexable: true,
  });
  await db.insert(rankTrackingConfigs).values({
    id: "cfg-1",
    projectId: STRATEGY_TEST_PROJECT_A,
    domain: "jaleca.com.br",
    locationCode: 2076,
    languageCode: "pt",
    serpDepth: 100,
    isActive: true,
  });
  await db.insert(rankTrackingKeywords).values({
    id: "rtk-1",
    configId: "cfg-1",
    keyword: "jaleco feminino",
  });
  await db.insert(rankCheckRuns).values({
    id: "run-1",
    configId: "cfg-1",
    projectId: STRATEGY_TEST_PROJECT_A,
    status: "completed",
  });
  await db.insert(rankSnapshots).values({
    runId: "run-1",
    trackingKeywordId: "rtk-1",
    keyword: "jaleco feminino",
    device: "desktop",
    position: 6,
    url: "https://jaleca.com.br/categorias/jaleco-feminino",
    checkedAt: now,
  });
}
