// shared/closet.ts — what the closet tracks, used by both the admin page and the server.
// Garment measurements are taken with the piece lying flat, in cm. "flat" fields are
// measured across one side (armpit to armpit), so the full way round is double.

export const CLOSET_CATEGORIES = [
  "T-shirt", "Tank top", "Shirt", "Knit", "Hoodie", "Jacket", "Blazer", "Vest",
  "Trousers", "Jeans", "Shorts", "Shoes", "Boots", "Accessory", "Other",
] as const;
export type ClosetCategory = (typeof CLOSET_CATEGORIES)[number];

export const FITS = ["slim", "regular", "relaxed", "oversized", "cropped"] as const;
export type Fit = (typeof FITS)[number];

/** How trousers, jeans and shorts are cut (leg shape). */
export const CUTS = ["straight", "wide", "bootcut", "tapered", "baggy", "slim"] as const;
export type Cut = (typeof CUTS)[number];
export const HAS_CUT: readonly string[] = ["Trousers", "Jeans", "Shorts"];

export const STATUSES = ["have", "returned", "sold", "given away"] as const;
export type ItemStatus = (typeof STATUSES)[number];

export const PHOTO_KINDS = ["front", "back", "tag", "worn", "other"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

/** Body measurements (Growth) a garment field can be compared with. */
export type BodyKey = "chest_cm" | "waist_cm" | "hips_cm" | "thigh_cm" | "shoulder_cm" | "sleeve_cm" | "inseam_cm" | "outseam_cm" | "neck_cm";

export interface GarmentField {
  key: string;
  label: string;
  /** How to measure it, shown in the form. */
  how: string;
  /** Measured across one side; the full way round is twice this. */
  flat?: boolean;
  /** Body measurement to compare with, if any. */
  body?: BodyKey;
  min: number;
  max: number;
}

const chest: GarmentField = { key: "chest", label: "Chest (flat)", how: "Button it up and lay it flat. Measure straight across from armpit seam to armpit seam.", flat: true, body: "chest_cm", min: 20, max: 100 };
const length: GarmentField = { key: "length", label: "Length", how: "From the highest point of the shoulder, next to the collar, straight down to the hem.", min: 30, max: 130 };
const shoulder: GarmentField = { key: "shoulder", label: "Shoulder", how: "Across the back, from one shoulder seam to the other.", body: "shoulder_cm", min: 25, max: 80 };
const sleeve: GarmentField = { key: "sleeve", label: "Sleeve", how: "From the shoulder seam down the outside of the sleeve to the end of the cuff.", body: "sleeve_cm", min: 5, max: 100 };
const neck: GarmentField = { key: "neck", label: "Collar", how: "Lay the collar flat and open. Measure from the middle of the button to the far end of the buttonhole.", body: "neck_cm", min: 25, max: 60 };
const jacketWaist: GarmentField = { key: "waist", label: "Waist (flat)", how: "Buttoned and flat. Straight across at the top button.", flat: true, body: "waist_cm", min: 20, max: 100 };

const TOP = [chest, length, shoulder, sleeve];
// Short sleeves can't be compared with arm length.
const TEE = [chest, length, shoulder, { ...sleeve, body: undefined, how: "From the shoulder seam to the end of the sleeve." }];
const BOTTOM: GarmentField[] = [
  { key: "waist", label: "Waist (flat)", how: "Buttoned and flat. Straight across the top of the waistband.", flat: true, body: "waist_cm", min: 20, max: 90 },
  { key: "hip", label: "Hip (flat)", how: "Flat, straight across the widest part, around the bottom of the zip.", flat: true, body: "hips_cm", min: 25, max: 100 },
  { key: "rise", label: "Front rise", how: "From the crotch seam up the front to the top of the waistband.", min: 10, max: 50 },
  { key: "thigh", label: "Thigh (flat)", how: "Across one leg, 2–3 cm below the crotch.", flat: true, body: "thigh_cm", min: 15, max: 60 },
  { key: "inseam", label: "Inseam", how: "From the crotch seam down the inside of the leg to the hem.", body: "inseam_cm", min: 5, max: 110 },
  { key: "length", label: "Length (total)", how: "From the top of the waistband straight down the outside side seam to the hem.", body: "outseam_cm", min: 20, max: 130 },
  { key: "knee", label: "Knee (flat)", how: "Across one leg at the knee, about halfway down the inseam, fold to fold.", flat: true, min: 10, max: 45 },
  { key: "opening", label: "Leg opening (flat)", how: "Straight across the hem of one leg.", min: 8, max: 40 },
];

const heel: GarmentField = { key: "heel", label: "Heel height", how: "From the floor to the top of the heel at the back, outside the shoe.", min: 0, max: 15 };
const insole: GarmentField = { key: "insole", label: "Insole length", how: "Take the insole out if you can and measure heel to toe.", min: 15, max: 35 };

export const GARMENT_FIELDS: Record<ClosetCategory, GarmentField[]> = {
  "T-shirt": TEE,
  "Tank top": [chest, length],
  Shirt: [neck, ...TOP],
  Knit: TOP,
  Hoodie: TOP,
  Jacket: [...TOP, jacketWaist],
  Blazer: [...TOP, jacketWaist],
  Vest: [
    chest,
    { ...jacketWaist, how: "Buttoned and flat. Straight across at the lowest button." },
    { key: "front_length", label: "Front length", how: "From the top of the shoulder, next to the neck, straight down the front to the bottom point.", min: 30, max: 90 },
    { key: "back_length", label: "Back length", how: "From the collar seam at the back straight down the middle to the hem.", min: 30, max: 90 },
  ],
  Trousers: BOTTOM,
  Jeans: BOTTOM,
  // Shorts: no knee (they stop above it).
  Shorts: BOTTOM.filter((f) => f.key !== "knee"),
  Shoes: [insole, heel],
  Boots: [insole, heel, { key: "shaft", label: "Shaft height", how: "From the bottom of the heel inside the boot up to the top of the boot at the back.", min: 5, max: 60 }],
  Accessory: [],
  Other: [],
};

/** Body measurements for tailoring, with how to take them (Growth). */
export const BODY_HOW: Record<string, string> = {
  chest_cm: "Around the fullest part of the chest, under the arms, arms relaxed.",
  waist_cm: "Around the navel, relaxed, not sucked in.",
  hips_cm: "Around the widest part of the seat, feet together.",
  neck_cm: "Around the neck where a shirt collar sits, one finger under the tape.",
  shoulder_cm: "Across the back, from the edge of one shoulder bone to the other.",
  sleeve_cm: "From the edge of the shoulder bone down the outside of a slightly bent arm to the wrist bone.",
  arm_cm: "Around the upper arm at its widest, flexed.",
  forearm_cm: "Around the forearm at its widest, fist closed.",
  wrist_cm: "Around the wrist, just above the wrist bone.",
  thigh_cm: "Around the top of one thigh, just below the crotch.",
  inseam_cm: "From the crotch straight down the inside of the leg to the floor (or where you want trousers to end), no shoes.",
  outseam_cm: "From the top of the hip bone, where trousers sit, down the outside of the leg to the floor.",
};

export const cm = (v: number) => Math.round(v * 10) / 10;

/** Measuring by hand is good to about ±1–2 cm, so differences this small count as the same. */
export const SAME_CM = 2;

/**
 * How much room over the body (full way round, in cm; lengths as garment minus body) a
 * piece should give to feel right. Below min = tight, above max = loose. Only fields with
 * a body measurement are checked.
 */
export interface RoomRule { min: number; max?: number; why: string }
const PANTS: Record<string, RoomRule> = {
  waist: { min: 0, max: 4, why: "0–4 cm over your waist, worn with a belt" },
  hip: { min: 4, why: "at least 4 cm over your hips to sit and move" },
  thigh: { min: 4, why: "at least 4 cm over your thigh" },
};
export const ROOM_RULES: Partial<Record<ClosetCategory, Record<string, RoomRule>>> = {
  "T-shirt": { chest: { min: 8, why: "at least 8 cm over your chest" }, shoulder: { min: -2, max: 6, why: "within -2 to +6 cm of your shoulders" } },
  "Tank top": { chest: { min: 4, why: "at least 4 cm over your chest" } },
  Shirt: { chest: { min: 10, why: "at least 10 cm over your chest to button without pulling" }, neck: { min: 1, max: 4, why: "1–4 cm over your neck" }, shoulder: { min: -1, max: 4, why: "within -1 to +4 cm of your shoulders" } },
  Knit: { chest: { min: 6, why: "at least 6 cm over your chest" } },
  Hoodie: { chest: { min: 12, why: "at least 12 cm over your chest" } },
  Jacket: { chest: { min: 12, why: "at least 12 cm over your chest, room for a layer" } },
  Blazer: { chest: { min: 8, max: 16, why: "8–16 cm over your chest" } },
  Trousers: PANTS,
  Jeans: PANTS,
  Shorts: PANTS,
};

export type Verdict = "tight" | "fine" | "loose";
/** tight / fine / loose for a room number, with the reason. Within SAME_CM of a limit counts as fine. */
export function verdict(category: ClosetCategory, key: string, room: number | null): { verdict: Verdict; why: string } | null {
  const rule = ROOM_RULES[category]?.[key];
  if (!rule || room == null) return null;
  // Lengths and fields without a rule aren't judged; the margin covers hand-measuring.
  if (room < rule.min - SAME_CM / 2) return { verdict: "tight", why: rule.why };
  if (rule.max != null && room > rule.max + SAME_CM / 2) return { verdict: "loose", why: rule.why };
  return { verdict: "fine", why: rule.why };
}

/**
 * Room a garment gives over the body for one field ("ease"), in cm.
 * Flat fields are doubled first so both are the full way round.
 */
export function ease(field: GarmentField, garment?: number | null, body?: number | null) {
  if (garment == null || body == null) return null;
  return cm((field.flat ? garment * 2 : garment) - body);
}

/** Difference per field between two sets of garment measurements (b minus a), in cm. */
export function diff(fields: GarmentField[], a: Record<string, number>, b: Record<string, number>) {
  const out: { key: string; label: string; a: number; b: number; diff: number; same: boolean }[] = [];
  for (const f of fields) {
    const x = a[f.key], y = b[f.key];
    if (typeof x === "number" && typeof y === "number") out.push({ key: f.key, label: f.label, a: x, b: y, diff: cm(y - x), same: Math.abs(y - x) <= SAME_CM });
  }
  return out;
}
