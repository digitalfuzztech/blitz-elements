import ScreenshotGallery from "./components/ScreenshotGallery";
import { asset } from "./lib/urls";
import { Link as RouterLink } from "@tanstack/react-router";
import { projects } from "./data/projects";
import type { ComponentProps } from "react";
function Link({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <RouterLink to={href} className={className || ""}>
      {children}
    </RouterLink>
  );
}
export default function Project({ slug }: { slug: string }) {
  const p = projects.find((x) => x.slug === slug)!;
  return (
    <>
      <div className="case section">
        <Link className="text-link" href="/portfolio#selected-work">
          All selected work
        </Link>
        <span className="eyebrow">{p.category}</span>
        {p.logo && (
          <img
            className="case-logo"
            src={asset(p.logo)}
            alt={p.name + " logo"}
          />
        )}
        <h1>{p.name}</h1>
        <p className="large-copy">{p.description}</p>
        <p>{p.attribution}</p>
        <a className="button" href={p.url} target="_blank" rel="noreferrer">
          Visit live website
        </a>
        <ScreenshotGallery slug={slug} name={p.name} />
        <h2>Digital experience</h2>
        <ul className="features">
          {p.features.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="caption">
          {p.note} Public interface review only; transactions and production
          integrations were not tested.
        </p>
        <div className="next-projects">
          <h3>Keep exploring.</h3>
          {[
            projects[
              (projects.indexOf(p) + projects.length - 1) % projects.length
            ],
            projects[(projects.indexOf(p) + 1) % projects.length],
          ].map(
            (x) =>
              x && (
                <Link key={x.slug} href={"/portfolio/projects/" + x.slug}>
                  {x === projects[(projects.indexOf(p) + 1) % projects.length]
                    ? "Next: "
                    : "Previous: "}
                  {x.name}
                </Link>
              ),
          )}
        </div>
      </div>
    </>
  );
}
