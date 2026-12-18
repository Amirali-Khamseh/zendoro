import { useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import type { GoalTask, GoalTree } from "@/zustand/goalTreeStore";
import {
  ADD_NODE_ID,
  GOAL_NODE_ID,
  buildGoalTree,
  facetNodeId,
  taskFacets,
  taskNodeId,
  type GoalFlowNode,
} from "./layout";
import { AddTaskNode, FacetNode, GoalNode, TaskNode } from "./nodes";
import { TreeActionsContext, type TreeActions } from "./treeActions";

const nodeTypes: NodeTypes = { goal: GoalNode, task: TaskNode, facet: FacetNode, add: AddTaskNode };

/** Room around the tree when it's fitted to the canvas. */
const FIT_ALL = { padding: "40px", maxZoom: 1 } as const;

/** Show the minimap once the tree is bigger than a screen or so. */
const MINIMAP_FROM_NODES = 14;

const MINIMAP_COLORS: Record<string, string> = {
  goal: "#38bdf8",
  task: "rgba(255,255,255,0.35)",
  facet: "rgba(255,255,255,0.15)",
  add: "rgba(255,255,255,0.08)",
};

type Props = {
  tree: GoalTree;
  /** The task whose panel is open: it's expanded and highlighted. */
  openTaskId: number | null;
  onOpen: (task: GoalTask) => void;
  onEditGoal: () => void;
};

/** What to bring into view once the next layout has rendered. */
type PendingView =
  | { kind: "all" }
  | { kind: "nodes"; ids: string[]; zoomIn: boolean };

function Canvas({ tree, openTaskId, onOpen, onEditGoal }: Props) {
  const { fitView, getZoom } = useReactFlow<GoalFlowNode>();
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set(openTaskId ? [openTaskId] : []));

  // Opening a task's panel expands it here too. Adjusting state while
  // rendering is React's pattern for following a prop without an effect.
  const [followedTask, setFollowedTask] = useState(openTaskId);
  if (openTaskId !== followedTask) {
    setFollowedTask(openTaskId);
    if (openTaskId && !expanded.has(openTaskId)) setExpanded(new Set(expanded).add(openTaskId));
  }

  const { nodes, edges } = useMemo(() => buildGoalTree(tree, expanded), [tree, expanded]);

  // A view change waits for the render that lays out its nodes. The tick
  // makes sure that render happens even when the data changed first.
  const pendingView = useRef<PendingView | null>(null);
  const [viewTick, setViewTick] = useState(0);
  const requestView = (view: PendingView) => {
    pendingView.current = view;
    setViewTick((n) => n + 1);
  };
  useEffect(() => {
    const view = pendingView.current;
    if (!view) return;
    pendingView.current = null;
    if (view.kind === "all") {
      fitView({ ...FIT_ALL, duration: 300 });
      return;
    }
    const zoom = getZoom();
    fitView({
      nodes: view.ids.map((id) => ({ id })),
      padding: "56px",
      duration: 300,
      // Expanding may zoom in to a readable size; adding only pans.
      maxZoom: view.zoomIn ? Math.max(zoom, 0.8) : zoom,
      minZoom: view.zoomIn ? undefined : zoom,
    });
  }, [nodes, viewTick, fitView, getZoom]);

  const expandable = tree.tasks.filter((t) => taskFacets(t).length > 0);
  const allOpen = expandable.length > 0 && expandable.every((t) => expanded.has(t.id));

  const actions: TreeActions = {
    openTask: onOpen,
    editGoal: onEditGoal,
    openTaskId,
    toggleTask: (taskId) => {
      const task = tree.tasks.find((t) => t.id === taskId);
      if (!task) return;
      const next = new Set(expanded);
      if (next.has(taskId)) {
        next.delete(taskId);
      } else {
        next.add(taskId);
        requestView({
          kind: "nodes",
          // The goal stays in view for context, above the task and its cards.
          ids: [GOAL_NODE_ID, taskNodeId(taskId), ...taskFacets(task).map((f) => facetNodeId(taskId, f))],
          zoomIn: true,
        });
      }
      setExpanded(next);
    },
    onTaskAdded: (task) => {
      // The add card moves one slot right with each new task: follow it.
      requestView({ kind: "nodes", ids: [taskNodeId(task.id), ADD_NODE_ID], zoomIn: false });
    },
  };

  const toggleAll = () => {
    setExpanded(allOpen ? new Set() : new Set(expandable.map((t) => t.id)));
    requestView({ kind: "all" });
  };

  return (
    <TreeActionsContext.Provider value={actions}>
      <ReactFlow<GoalFlowNode>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        forceColorMode="dark"
        style={{ backgroundColor: "transparent" }}
        fitView
        fitViewOptions={FIT_ALL}
        minZoom={0.2}
        maxZoom={1.5}
        // A view of the goal, not an editor: nothing moves, links or deletes.
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        deleteKeyCode={null}
        // The wheel scrolls the page; pinch or Ctrl + wheel zooms.
        zoomOnScroll={false}
        zoomOnPinch
        zoomOnDoubleClick={false}
        preventScrolling={false}
        attributionPosition="top-right"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1}
          color="rgba(255,255,255,0.08)"
          bgColor="transparent"
        />
        <Controls position="bottom-left" showInteractive={false} fitViewOptions={FIT_ALL} />
        {nodes.length >= MINIMAP_FROM_NODES && (
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            bgColor="#0b1324"
            maskColor="rgba(0, 9, 29, 0.6)"
            nodeColor={(n) => MINIMAP_COLORS[n.type ?? "task"] ?? MINIMAP_COLORS.task}
            nodeBorderRadius={6}
          />
        )}
        <Panel position="top-left">
          {expandable.length > 0 && (
            <button
              type="button"
              onClick={toggleAll}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0b1324]/90 px-2.5 text-xs font-medium text-white/75 transition-colors hover:border-white/20 hover:text-white"
            >
              {allOpen ? <ChevronsDownUp className="h-3.5 w-3.5" /> : <ChevronsUpDown className="h-3.5 w-3.5" />}
              {allOpen ? "Collapse all" : "Expand all"}
            </button>
          )}
        </Panel>
        <Panel position="bottom-center" className="pointer-events-none hidden lg:block">
          <span className="rounded-full bg-[#0b1324]/80 px-2.5 py-1 text-[11px] text-white/40">
            Drag to move · Ctrl + scroll to zoom
          </span>
        </Panel>
      </ReactFlow>
    </TreeActionsContext.Provider>
  );
}

/**
 * The goal as a top-down tree on a canvas you can pan and zoom: the goal, its
 * tasks, and each expanded task's checklist, deadline, habit and focus.
 */
export function GoalTreeCanvas(props: Props) {
  return (
    <div className="h-[min(72vh,760px)] min-h-[440px] overflow-hidden rounded-xl border border-white/10 bg-[#050b1a]/70">
      <ReactFlowProvider>
        <Canvas {...props} />
      </ReactFlowProvider>
    </div>
  );
}
