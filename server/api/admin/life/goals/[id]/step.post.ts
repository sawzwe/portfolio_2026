// Finish a step (1-5) of a goal, or take the last one back with { done: false }.
import { z } from "zod";
import { createError, defineEventHandler, getRouterParam, readBody } from "h3";
import { STEPS } from "#shared/goals";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { setStep } from "../../../../../utils/goals-db";

const Body = z.object({ step: z.number().int().min(1).max(STEPS), done: z.boolean() });

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = z.string().uuid().safeParse(getRouterParam(event, "id"));
  const b = Body.safeParse(await readBody(event));
  if (!id.success || !b.success) throw createError({ statusCode: 400, message: "Bad request." });
  return setStep(id.data, b.data.step, b.data.done);
});
