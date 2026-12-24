import { z } from "zod";
import { createError } from "h3";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { isDay } from "../../../../utils/life-db";
import { deleteTask, saveTask } from "../../../../utils/today-db";

export default defineMcpTool({
  name: "save_task",
  title: "Add or change a task",
  description: [
    "Add a one-off task to Saw's Today list, or change one by id (list_today has the ids). It shows from its day until it's done.",
    "Something he wants to do again and again is a habit (save_habit). Mark a task done only when he says he did it.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    id: z.string().uuid().optional().describe("Leave out to add a new task."),
    title: z.string().min(1).max(120).optional().describe("Short, starting with a verb, e.g. 'Send the visa form'."),
    day: z.string().refine(isDay, "YYYY-MM-DD").optional().describe("The day to do it, default today (Bangkok)."),
    done: z.boolean().optional(),
    remove: z.boolean().optional().describe("true deletes the task. Only when he asks."),
  },
  handler: async ({ remove, ...task }) => {
    if (!remove) return saveTask(task);
    if (!task.id) throw createError({ statusCode: 400, message: "Give the id of the task to delete." });
    return deleteTask(task.id);
  },
});
