import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { dbListProjects } from "../../utils/portfolio-db";

export default defineMcpTool({
  name: "list_projects",
  title: "List projects",
  description:
    "List every project on the portfolio in display order, with a short summary of each. Use get_project for full details.",
  annotations: { readOnlyHint: true },
  handler: async () => {
    const projects = await dbListProjects();
    return projects.map((p) => ({
      id: p.id,
      title: p.title,
      year: p.year,
      group: p.group,
      cats: p.cats,
      role: p.role,
      sortOrder: p.sortOrder,
      hasHeroImage: !!p.heroImage,
      detailImageCount: p.detailImages?.length ?? 0,
      hasVideo: !!p.videoUrl,
      url: `/projects/${p.id}`,
    }));
  },
});
