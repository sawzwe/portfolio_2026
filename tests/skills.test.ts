import { describe, expect, it } from "vitest";
import { askFor, blocks, matches, slugify, type Skill } from "../shared/skills";

const skill = (o: Partial<Skill>): Skill => ({
  id: o.slug ?? "x", slug: "x", name: "X", group: "Photo", job: "", does: "", best_for: "", how: "", catch: "", link: "", license: "", cost: "", needs: "",
  status: "not_tested", note: "", suggested: false, chosen: false, sort: 0, samples: [], ...o,
});

describe("skill sheet", () => {
  it("makes a short name he can say", () => {
    expect(slugify("Paper cutout!")).toBe("paper-cutout");
    expect(slugify("  3D  Voxel & art ")).toBe("3d-voxel-art");
    expect(slugify("紙")).toBe("");
    expect(askFor({ slug: "clay" })).toBe('Use "clay" from my skill sheet.');
  });
  it("keeps tools that do the same job together, his pick first", () => {
    const rows = [
      skill({ slug: "a", job: "Cut", sort: 10 }), skill({ slug: "b", sort: 20 }), skill({ slug: "c", job: "Cut", sort: 30, suggested: true }),
      skill({ slug: "d", job: "Cut", sort: 40, chosen: true }),
    ];
    const out = blocks(rows);
    expect(out.map((b) => b.skills.map((s) => s.slug))).toEqual([["d", "c", "a"], ["b"]]);
    expect(out.map((b) => b.rivals)).toEqual([true, false]);
  });
  it("rows without a job never count as the same", () => {
    expect(blocks([skill({ slug: "a" }), skill({ slug: "b" })]).every((b) => !b.rivals && b.skills.length === 1)).toBe(true);
  });
  it("a dropped tool is no rival, and a search doesn't hide that there is one", () => {
    expect(blocks([skill({ slug: "a", job: "Cut" }), skill({ slug: "b", job: "Cut", status: "dropped" })])[0]!.rivals).toBe(false);
    const all = [skill({ slug: "a", job: "Cut" }), skill({ slug: "b", job: "Cut" })];
    expect(blocks([all[0]!], all)[0]!.rivals).toBe(true);
  });
  it("finds by every word", () => {
    const s = skill({ name: "Wood block print", does: "Black lines on cream paper" });
    expect(matches(s, "paper WOOD")).toBe(true);
    expect(matches(s, "paper clay")).toBe(false);
  });
});
