// app/utils/goalLooks.ts — the icon and the color of a goal.
import type { GoalArt, GoalGroup } from "#shared/goals";

const ICONS: Record<GoalArt, string> = {
  run: "walk", hand: "handstand", body: "barbell", flip: "backflip", edit: "film", channel: "videocam", guitar: "musical-notes", ai: "bulb",
  climb: "mountain", badminton: "tennisball", football: "football", sprint: "flash", star: "star",
};
export const goalIcon = (art: GoalArt) => ICONS[art] ?? "star";
/** The same colors as the badges (utils/paper/badges.ts), set in life.css. */
export const goalColor = (grp: GoalGroup) => `var(--goal-${grp.toLowerCase()})`;
export const dueText = (day: string, long = false) =>
  new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: long ? "long" : "short", ...(long ? { year: "numeric" } : {}), timeZone: "UTC" });
