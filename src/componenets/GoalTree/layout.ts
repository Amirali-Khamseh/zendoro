import { hierarchy, tree as tidyTree } from "d3-hierarchy";
import type { Edge, Node } from "@xyflow/react";
import { computeGoalProgress } from "@/lib/goalProgress";
import type { GoalTask, GoalTree } from "@/zustand/goalTreeStore";
import { goalColor } from "@/componenets/Goals/goalColors";

/** The parts of a task shown as its own small cards when the task is expanded. */
export type FacetKind = "checklist" | "deadline" | "habit" | "focus";

export type GoalNodeData = {
  goal: GoalTree;
  percent: number;
  done: number;
  total: number;
};
export type TaskNodeData = { task: GoalTask; expanded: boolean; facets: FacetKind[] };
export type FacetNodeData = { task: GoalTask; facet: FacetKind };
export type AddNodeData = { goalId: number; first: boolean };

export type GoalFlowNode =
  | Node<GoalNodeData, "goal">
  | Node<TaskNodeData, "task">
  | Node<FacetNodeData, "facet">
  | Node<AddNodeData, "add">;

/** Card widths, and the heights the rows are spaced for. */
export const SIZES = {
  goal: { width: 300, height: 104 },
  task: { width: 236, height: 132 },
  facet: { width: 236 },
  add: { width: 236, height: 64 },
} as const;

const COLUMN = SIZES.task.width + 28; // one task's slot in the row
const GAP_Y = 64; // between a card's bottom and the row below
const ROW_Y = [0, SIZES.goal.height + GAP_Y, SIZES.goal.height + GAP_Y + SIZES.task.height + GAP_Y];

/** What an expanded task shows below it, in a fixed order. */
export function taskFacets(task: GoalTask): FacetKind[] {
  const facets: FacetKind[] = [];
  if (task.todos.length > 0) facets.push("checklist");
  if (task.dueAt) facets.push("deadline");
  if (task.habit) facets.push("habit");
  if (task.focus.sessions > 0 || task.estimatedPomodoros != null) facets.push("focus");
  return facets;
}

export const taskNodeId = (taskId: number) => `task-${taskId}`;
export const facetNodeId = (taskId: number, facet: FacetKind) => `facet-${taskId}-${facet}`;
export const GOAL_NODE_ID = "goal";
export const ADD_NODE_ID = "add";

type Slot = { id: string; children?: Slot[] };

const EDGE_MUTED = "rgba(255,255,255,0.16)";

/**
 * Lays a goal out as a top-down tree for React Flow: the goal on top, its
 * tasks in a row below in list order, and under each expanded task its
 * checklist, deadline, habit and focus cards. An "add a task" card closes the
 * task row. Pure, so the layout can be tested without a browser.
 */
export function buildGoalTree(
  tree: GoalTree,
  expanded: ReadonlySet<number>,
  today = new Date(),
): { nodes: GoalFlowNode[]; edges: Edge[] } {
  const facetsByTask = new Map(tree.tasks.map((t) => [t.id, taskFacets(t)]));

  const root: Slot = {
    id: GOAL_NODE_ID,
    children: [
      ...tree.tasks.map((task) => ({
        id: taskNodeId(task.id),
        children: expanded.has(task.id)
          ? facetsByTask.get(task.id)!.map((facet) => ({ id: facetNodeId(task.id, facet) }))
          : undefined,
      })),
      { id: ADD_NODE_ID },
    ],
  };

  // The tidy tree spaces siblings one column apart and pushes neighbours
  // aside to make room for an expanded task's cards.
  const laidOut = tidyTree<Slot>()
    .nodeSize([COLUMN, 1])
    .separation((a, b) => (a.parent === b.parent ? 1 : 1.15))(hierarchy(root));
  const centerX = new Map<string, number>();
  laidOut.each((n) => centerX.set(n.data.id, n.x));

  const left = (id: string, width: number) => Math.round(centerX.get(id)! - width / 2);
  const color = goalColor(tree);
  const progress = computeGoalProgress(tree, today);

  const nodes: GoalFlowNode[] = [
    {
      id: GOAL_NODE_ID,
      type: "goal",
      position: { x: left(GOAL_NODE_ID, SIZES.goal.width), y: ROW_Y[0] },
      width: SIZES.goal.width,
      data: { goal: tree, percent: progress.percent, done: progress.tasks.done, total: progress.tasks.total },
    },
  ];
  const edges: Edge[] = [];

  for (const task of tree.tasks) {
    const id = taskNodeId(task.id);
    const facets = facetsByTask.get(task.id)!;
    const isOpen = expanded.has(task.id) && facets.length > 0;
    const closed = task.status === "Done" || task.status === "Kill";

    nodes.push({
      id,
      type: "task",
      position: { x: left(id, SIZES.task.width), y: ROW_Y[1] },
      width: SIZES.task.width,
      data: { task, expanded: isOpen, facets },
    });
    edges.push({
      id: `${GOAL_NODE_ID}->${id}`,
      source: GOAL_NODE_ID,
      target: id,
      type: "smoothstep",
      animated: task.status === "In Progress",
      style: { stroke: closed ? EDGE_MUTED : color, strokeOpacity: closed ? 1 : 0.55, strokeWidth: 1.5 },
    });

    if (!isOpen) continue;
    for (const facet of facets) {
      const facetId = facetNodeId(task.id, facet);
      nodes.push({
        id: facetId,
        type: "facet",
        position: { x: left(facetId, SIZES.facet.width), y: ROW_Y[2] },
        width: SIZES.facet.width,
        data: { task, facet },
      });
      edges.push({
        id: `${id}->${facetId}`,
        source: id,
        target: facetId,
        type: "smoothstep",
        style: { stroke: EDGE_MUTED, strokeWidth: 1.25 },
      });
    }
  }

  nodes.push({
    id: ADD_NODE_ID,
    type: "add",
    position: {
      x: left(ADD_NODE_ID, SIZES.add.width),
      y: ROW_Y[1] + (SIZES.task.height - SIZES.add.height) / 2,
    },
    width: SIZES.add.width,
    data: { goalId: tree.id, first: tree.tasks.length === 0 },
  });
  edges.push({
    id: `${GOAL_NODE_ID}->${ADD_NODE_ID}`,
    source: GOAL_NODE_ID,
    target: ADD_NODE_ID,
    type: "smoothstep",
    style: { stroke: EDGE_MUTED, strokeOpacity: 0.6, strokeWidth: 1.25 },
  });

  return { nodes, edges };
}
