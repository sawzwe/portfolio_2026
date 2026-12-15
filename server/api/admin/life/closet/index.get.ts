// Every closet item with signed photo links, plus the latest body measurements for comparing.
import { defineEventHandler } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { latestBody, listItems } from "../../../../utils/closet-db";
import { today } from "../../../../utils/life-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const [items, body] = await Promise.all([listItems({ signed: true }), latestBody()]);
  return { items, body, today: today() };
});
