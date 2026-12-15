import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  listActionPlanTool,
  setActionPlanStatusTool,
} from "./action-plan-tools";
import { makeToolContext } from "./tool-test-support";

const mocks = vi.hoisted(() => ({
  getProjectForOrganization: vi.fn(),
  list: vi.fn(),
  setStatus: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/server/features/projects/services/ProjectService", () => ({
  ProjectService: {
    getProjectForOrganization: mocks.getProjectForOrganization,
  },
}));
vi.mock("@/server/features/actionPlan/actionPlanService", () => ({
  ActionPlanService: {
    listActionPlan: mocks.list,
    setActionPlanItemStatus: mocks.setStatus,
    refreshActionPlan: mocks.refresh,
  },
}));

const context = makeToolContext();
const item = {
  id: "item_1",
  number: 1,
  kind: "search_ctr",
  title: "Improve title",
  action: "Rewrite the title",
  targetUrl: "https://example.com/a",
  evidence: "CTR below curve",
  score: 10,
  status: "queued",
  queuedRef: "task_9",
};

beforeEach(() => {
  mocks.getProjectForOrganization.mockResolvedValue({
    id: "project_1",
    domain: "example.com",
    locationCode: 2076,
    languageCode: "pt",
  });
  mocks.list.mockResolvedValue({
    items: [item],
    totalCount: 1,
    nextCursor: null,
    counts: {},
  });
  mocks.setStatus.mockResolvedValue({ items: [item], updated: 1 });
  mocks.refresh.mockResolvedValue({ notes: [] });
});

describe("action plan tools", () => {
  it("lists filtered by status and refreshes with the project market first", async () => {
    const result = await listActionPlanTool.handler(
      {
        projectId: "project_1",
        status: ["todo"],
        limit: 20,
        cursor: 0,
        refresh: true,
      },
      context,
    );
    expect(mocks.refresh).toHaveBeenCalledWith({
      projectId: "project_1",
      domain: "example.com",
      locationCode: 2076,
      languageCode: "pt",
    });
    expect(mocks.list).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "project_1", status: ["todo"] }),
    );
    expect(result.structuredContent.items).toHaveLength(1);
  });

  it("persists status with queuedRef through the service", async () => {
    await setActionPlanStatusTool.handler(
      {
        projectId: "project_1",
        itemIds: ["item_1"],
        status: "queued",
        queuedRef: "task_9",
      },
      context,
    );
    expect(mocks.setStatus).toHaveBeenCalledWith({
      projectId: "project_1",
      itemIds: ["item_1"],
      status: "queued",
      queuedRef: "task_9",
    });
  });

  it("accepts item numbers instead of ids", async () => {
    await setActionPlanStatusTool.handler(
      { projectId: "project_1", numbers: [12], status: "queued" },
      context,
    );
    expect(mocks.setStatus).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "project_1", numbers: [12] }),
    );
  });

  it("rejects a project outside the caller's organization before touching the plan", async () => {
    mocks.getProjectForOrganization.mockResolvedValue(null);
    await expect(
      setActionPlanStatusTool.handler(
        { projectId: "other", itemIds: ["item_1"], status: "done" },
        context,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.setStatus).not.toHaveBeenCalled();
  });
});
