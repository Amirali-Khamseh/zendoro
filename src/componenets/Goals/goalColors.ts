export const GOAL_COLORS = [
  { value: "#60a5fa", name: "Blue" },
  { value: "#34d399", name: "Green" },
  { value: "#f59e0b", name: "Amber" },
  { value: "#f472b6", name: "Pink" },
  { value: "#a78bfa", name: "Violet" },
  { value: "#fb7185", name: "Rose" },
  { value: "#2dd4bf", name: "Teal" },
  { value: "#fb923c", name: "Orange" },
] as const;

export const DEFAULT_GOAL_COLOR = GOAL_COLORS[0].value;

/** The goal's color if it's a hex color, else the default. */
export function goalColor(goal: { color: string | null }): string {
  return goal.color && /^#[0-9a-f]{3,8}$/i.test(goal.color) ? goal.color : DEFAULT_GOAL_COLOR;
}
