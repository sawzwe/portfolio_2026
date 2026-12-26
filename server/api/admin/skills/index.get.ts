import { defineEventHandler } from "h3";
import { requireAdmin } from "../../../utils/admin-auth";
import { listSkills } from "../../../utils/skills-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return { skills: await listSkills() };
});
