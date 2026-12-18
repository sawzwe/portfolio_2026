import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { CLOSET_CATEGORIES, CUTS, FITS, GARMENT_FIELDS, STATUSES } from "#shared/closet";
import { saveItem } from "../../../../utils/closet-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const fieldsHelp = Object.entries(GARMENT_FIELDS)
  .map(([c, f]) => `${c}: ${f.map((x) => x.key).join(", ") || "none"}`)
  .join("; ");

export default defineMcpTool({
  name: "save_closet_item",
  title: "Add or change a closet item",
  description: [
    "Add a piece of clothing (no id) or change one (id from list_closet). Fields left out stay as they were.",
    "Confirm with Saw before adding a new item. Measurements are flat garment measurements in cm (convert inches and say so).",
    "Widths are measured fold to fold (half the way round); lengths along the seams. Trousers/jeans: length is the total down the side seam, knee is flat across the knee.",
    `Measurement keys per category: ${fieldsHelp}. Passing measurements replaces the whole set, so include the ones to keep.`,
    "Photos can only be added in the admin page.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    id: z.string().uuid().optional(),
    name: z.string().min(1).max(120).optional(),
    category: z.enum(CLOSET_CATEGORIES).optional(),
    brand: z.string().max(80).optional(),
    sizeLabel: z.string().max(40).optional().describe("What the tag says"),
    color: z.string().max(40).optional(),
    fit: z.enum(FITS).nullable().optional(),
    cut: z.enum(CUTS).nullable().optional().describe("Leg shape, trousers/jeans/shorts only"),
    foldToFold: z.boolean().optional().describe("Widths measured flat fold to fold (default true)"),
    price: z.number().min(0).nullable().optional(),
    currency: z.string().length(3).optional().describe("Default THB"),
    boughtFrom: z.string().max(120).optional(),
    boughtOn: DATE.nullable().optional(),
    returnBy: DATE.nullable().optional(),
    status: z.enum(STATUSES).optional(),
    favorite: z.boolean().optional().describe("A fit he loves, used as the reference when comparing sizes"),
    notes: z.string().max(1000).optional(),
    measurements: z.record(z.string(), z.number()).optional(),
  },
  handler: async (a) =>
    saveItem({
      id: a.id, name: a.name, category: a.category, brand: a.brand, size_label: a.sizeLabel, color: a.color, fit: a.fit, cut: a.cut, fold_to_fold: a.foldToFold,
      price: a.price, currency: a.currency, bought_from: a.boughtFrom, bought_on: a.boughtOn, return_by: a.returnBy,
      status: a.status, favorite: a.favorite, notes: a.notes, measurements: a.measurements,
    }),
});
