// app/utils/wants.ts — a want in words, for the Goals page and the dashboard.
import { baht } from "#shared/spending";
import type { Want, WantState } from "#shared/today";

export const wantPrice = (w: Pick<Want, "price" | "costs_money">) => (w.costs_money ? baht(w.price) : `${w.price.toLocaleString("en-US")} points`);
export const wantText = (s: WantState) =>
  s.ok ? "Ready" : { points: `${s.short.toLocaleString("en-US")} more points`, budget: "Waiting for your budget", money: "Not enough in your accounts" }[s.why];
/** Not bought yet: ready ones first, then the cheapest. */
export const wantsToShow = (wants: Want[], stateOf: (w: Want) => WantState) =>
  wants.filter((w) => !w.bought_on).sort((a, b) => Number(stateOf(b).ok) - Number(stateOf(a).ok) || a.price - b.price);
