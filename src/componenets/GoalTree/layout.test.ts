import { describe, expect, it } from "vitest";
import { habit, task, todos, tree } from "@/test/goalBuilders";
import {
  ADD_NODE_ID,
  GOAL_NODE_ID,
  SIZES,
  buildGoalTree,
  facetNodeId,
  taskFacets,
  taskNodeId,
  type GoalFlowNode,
} from "./layout";

const today = new Date(2026, 11, 16, 15, 30);
const none = new Set<number>();

const byId = (nodes: GoalFlowNode[], id: string) => {
  const node = nodes.find((n) => n.id === id);
  if (!node) throw new Error(`no node ${id}`);
  return node;
};
const center = (node: GoalFlowNode) => node.position.x + (node.width ?? 0) / 2;
const ofType = (nodes: GoalFlowNode[], type: GoalFlowNode["type"]) => nodes.filter((n) => n.type === type);

/** A task with something in every facet. */
const planned = (id: number) =>
  task(id, {
    todos: todos(id, 1, 3),
    dueAt: new Date(2026, 11, 19, 10, 0),
    habit: habit(id, [0, 2, 4]),
    focus: { sessions: 2, minutes: 50 },
  });

describe("taskFacets", () => {
  it("lists only the parts a task has, in a fixed order", () => {
    expect(taskFacets(task(1))).toEqual([]);
    expect(taskFacets(planned(1))).toEqual(["checklist", "deadline", "habit", "focus"]);
    expect(taskFacets(task(1, { estimatedPomodoros: 3 }))).toEqual(["focus"]);
    expect(taskFacets(task(1, { dueAt: new Date(), todos: todos(1, 0, 1) }))).toEqual(["checklist", "deadline"]);
  });
});

describe("buildGoalTree", () => {
  it("shows a new goal with only the add card under it", () => {
    const { nodes, edges } = buildGoalTree(tree([]), none, today);
    expect(nodes.map((n) => n.id)).toEqual([GOAL_NODE_ID, ADD_NODE_ID]);
    expect(byId(nodes, ADD_NODE_ID).data).toEqual({ goalId: 1, first: true });
    expect(byId(nodes, ADD_NODE_ID).position.y).toBeGreaterThan(SIZES.goal.height);
    expect(edges).toHaveLength(1);
    expect(edges[0]).toMatchObject({ source: GOAL_NODE_ID, target: ADD_NODE_ID });
  });

  it("puts the tasks in one row in list order, then the add card", () => {
    const { nodes } = buildGoalTree(tree([task(3), task(1), task(2)]), none, today);
    const row = nodes.filter((n) => n.type === "task" || n.type === "add");
    expect(row.map((n) => n.id)).toEqual(["task-3", "task-1", "task-2", ADD_NODE_ID]);

    const xs = row.map((n) => n.position.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    for (let i = 1; i < row.length; i++) {
      expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(SIZES.task.width);
    }
    const tasks = ofType(nodes, "task");
    expect(new Set(tasks.map((n) => n.position.y)).size).toBe(1);
    expect(tasks[0].position.y).toBeGreaterThan(byId(nodes, GOAL_NODE_ID).position.y + SIZES.goal.height);
  });

  it("centers the goal over its row", () => {
    const { nodes } = buildGoalTree(tree([task(1), task(2), task(3)]), none, today);
    const row = nodes.filter((n) => n.type === "task" || n.type === "add");
    const middle = (center(row[0]) + center(row[row.length - 1])) / 2;
    expect(center(byId(nodes, GOAL_NODE_ID))).toBeCloseTo(middle, 0);
  });

  it("shows a task's cards only while it's expanded", () => {
    const goal = tree([planned(1), planned(2)]);
    expect(ofType(buildGoalTree(goal, none, today).nodes, "facet")).toHaveLength(0);

    const { nodes, edges } = buildGoalTree(goal, new Set([2]), today);
    const facets = ofType(nodes, "facet");
    expect(facets.map((n) => n.id)).toEqual(
      (["checklist", "deadline", "habit", "focus"] as const).map((f) => facetNodeId(2, f)),
    );
    for (const facet of facets) {
      expect(facet.position.y).toBeGreaterThan(byId(nodes, taskNodeId(2)).position.y + SIZES.task.height);
      expect(edges).toContainEqual(expect.objectContaining({ source: taskNodeId(2), target: facet.id }));
    }
    expect(byId(nodes, taskNodeId(2)).data).toMatchObject({ expanded: true });
    expect(byId(nodes, taskNodeId(1)).data).toMatchObject({ expanded: false });
  });

  it("keeps the cards of neighbouring expanded tasks apart", () => {
    const { nodes } = buildGoalTree(tree([planned(1), planned(2), task(3)]), new Set([1, 2]), today);
    const facets = ofType(nodes, "facet").sort((a, b) => a.position.x - b.position.x);
    expect(facets).toHaveLength(8);
    for (let i = 1; i < facets.length; i++) {
      expect(facets[i].position.x - facets[i - 1].position.x).toBeGreaterThanOrEqual(SIZES.facet.width);
    }
    // The expanded tasks' rows push their neighbours aside too.
    const tasks = ofType(nodes, "task");
    for (let i = 1; i < tasks.length; i++) {
      expect(tasks[i].position.x - tasks[i - 1].position.x).toBeGreaterThanOrEqual(SIZES.task.width);
    }
  });

  it("doesn't mark a task with nothing to show as expanded", () => {
    const { nodes } = buildGoalTree(tree([task(1)]), new Set([1]), today);
    expect(byId(nodes, taskNodeId(1)).data).toMatchObject({ expanded: false, facets: [] });
    expect(ofType(nodes, "facet")).toHaveLength(0);
  });

  it("animates the link to a task in progress and mutes closed ones", () => {
    const { edges } = buildGoalTree(
      tree([task(1, { status: "In Progress" }), task(2, { status: "Done" }), task(3)], { color: "#34d399" }),
      none,
      today,
    );
    const to = (id: number) => edges.find((e) => e.target === taskNodeId(id))!;
    expect(to(1).animated).toBe(true);
    expect(to(3).animated).toBe(false);
    expect(to(3).style?.stroke).toBe("#34d399");
    expect(to(2).style?.stroke).not.toBe("#34d399");
  });

  it("carries the goal's progress on the goal card", () => {
    const { nodes } = buildGoalTree(
      tree([task(1, { status: "Done" }), task(2, { todos: todos(2, 1, 2) }), task(3, { status: "Kill" })]),
      none,
      today,
    );
    expect(byId(nodes, GOAL_NODE_ID).data).toMatchObject({ percent: 75, done: 1, total: 2 });
  });
});
