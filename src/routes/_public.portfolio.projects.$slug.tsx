import Page from "@/portfolio/Project";
import MotionExperience from "@/portfolio/components/MotionExperience";
import css from "@/portfolio/portfolio.css?url";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { pageSeo } from "@/lib/seo";
import { projects } from "@/portfolio/data/projects";
export const Route = createFileRoute("/_public/portfolio/projects/$slug")({
  loader: ({ params }) => {
    const p = projects.find((p) => p.slug === params.slug);
    if (!p) throw notFound();
    return p;
  },
  head: ({ loaderData: p }) => ({
    ...pageSeo(
      p?.name || "Project",
      p?.description || "",
      "/portfolio/projects/" + p?.slug,
    ),
    links: [
      ...pageSeo(p?.name || "Project", "", "/portfolio/projects/" + p?.slug)
        .links,
      { rel: "stylesheet", href: css },
    ],
  }),
  component: function PortfolioProject() {
    return (
      <div className="portfolio-scope">
        <MotionExperience />
        <Page slug={Route.useParams().slug} />
      </div>
    );
  },
});
