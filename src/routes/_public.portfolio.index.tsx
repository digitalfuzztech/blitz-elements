import Page from "@/portfolio/Home";
import MotionExperience from "@/portfolio/components/MotionExperience";
import css from "@/portfolio/portfolio.css?url";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { pageSeo } from "@/lib/seo";
import { projects } from "@/portfolio/data/projects";
export const Route = createFileRoute("/_public/portfolio/")({
  head: () => ({
    ...pageSeo(
      "Portfolio",
      "Technology. Creativity. Growth. Explore eight digital experiences.",
      "/portfolio",
    ),
    links: [
      ...pageSeo("Portfolio", "", "/portfolio").links,
      { rel: "stylesheet", href: css },
    ],
  }),
  component: () => (
    <div className="portfolio-scope">
      <MotionExperience />
      <Page />
    </div>
  ),
});
