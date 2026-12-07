import Page from "@/portfolio/Print";
import MotionExperience from "@/portfolio/components/MotionExperience";
import css from "@/portfolio/portfolio.css?url";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { pageSeo } from "@/lib/seo";
import { projects } from "@/portfolio/data/projects";
import printCss from "@/portfolio/print.css?url";
export const Route = createFileRoute("/portfolio/print")({
  head: () => ({
    meta: [
      { title: "Company Portfolio | Blitz Elements" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [
      { rel: "stylesheet", href: css },
      { rel: "stylesheet", href: printCss },
    ],
  }),
  component: () => (
    <div className="portfolio-scope">
      <MotionExperience />
      <Page />
    </div>
  ),
});
