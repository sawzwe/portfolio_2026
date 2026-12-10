import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { HABIT_ICONS, saveHabit } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "save_habit",
  title: "Add or change a habit",
  description: [
    "Create a habit, or change one (matched by id, or by name case-insensitively).",
    "Set active=false to archive a habit without losing its history.",
  ].join(" "),
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: {
    id: z.string().uuid().optional(),
    name: z.string().min(1).max(60).optional().describe("Short name, e.g. 'Sunscreen', 'Brush teeth'."),
    icon: z.enum(HABIT_ICONS).optional().describe("Icon for the habit. No emojis."),
    targetPerDay: z.number().int().min(1).max(10).optional().describe("Times per day that counts as done (default 1)."),
    active: z.boolean().optional(),
    sort: z.number().int().optional().describe("Order in the list, lowest first."),
  },
  handler: async (a) =>
    saveHabit({ id: a.id, name: a.name, icon: a.icon, target_per_day: a.targetPerDay, active: a.active, sort: a.sort }),
});
