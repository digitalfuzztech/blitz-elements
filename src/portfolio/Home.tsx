import { asset } from "@/portfolio/lib/urls";
import ToolMarks from "@/portfolio/components/ToolMarks";
import { Code2, AudioLines, PenTool, Workflow, TrendingUp } from "lucide-react";
import { company, download } from "@/portfolio/data/company";
import {
  services,
  pillars,
  approach,
  approachText,
} from "@/portfolio/data/services";
import { projects } from "@/portfolio/data/projects";
import { team } from "@/portfolio/data/team";
import { technologies } from "@/portfolio/data/technologies";
export default function Home() {
  return (
    <>
      <div>
        <section className="hero">
          <div className="eyebrow">
            Independent thinking. Connected execution.
          </div>
          <h1>
            Technology.
            <br />
            Creativity.
            <br />
            <span>Growth.</span>
          </h1>
          <div className="hero-symbol" aria-hidden="true">
            <img src={asset("/brand/blitz-new-logo-icon.png")} alt="" />
          </div>
          <div className="hero-bottom">
            <span className="edition">
              COMPANY PORTFOLIO
              <br />
              BLITZ ELEMENTS PVT. LTD.
            </span>
            <div>
              <p>{company.description}</p>
              <a className="button light" href="#selected-work">
                Explore our work
              </a>
              <a className="text-link" download href={download}>
                Download company portfolio
              </a>
            </div>
          </div>
        </section>
        <section id="about" className="about section">
          <div className="eyebrow">The connected perspective</div>
          <h2>
            Different disciplines.
            <br />
            <span>One shared ambition.</span>
          </h2>
          <div className="offset">
            <p className="large-copy">
              We bring development, design, content and marketing into the same
              conversation.
            </p>
            <p>
              Blitz Elements is an integrated technology, creative media and
              digital growth company. We combine technical thinking with
              creative execution to help brands establish their presence,
              communicate clearly and build for what comes next.
            </p>
          </div>
        </section>
        <section id="capabilities" className="section capabilities">
          <div className="section-heading">
            <span className="eyebrow">Our capabilities</span>
            <h2>Built to connect.</h2>
          </div>
          <div className="ecosystem-core" aria-hidden="true">
            <img src={asset("/brand/blitz-new-logo-icon.png")} alt="" />
            <span>Connected disciplines. Shared energy.</span>
          </div>
          <div className="pillars">
            {pillars.map((p, i) => (
              <article key={p.name}>
                <span className="index">0{i + 1} /</span>
                <h3>{p.name}</h3>
                <h4>{p.line}</h4>
                <p>{p.text}</p>
              </article>
            ))}
          </div>
          <p className="caption">
            A service framework shaped around your brief. Scope and specialist
            availability are agreed at discovery.
          </p>
        </section>
        <section className="section services">
          <div className="eyebrow">From thinking to making</div>
          <h2>
            Ideas deserve
            <br />
            great execution.
          </h2>
          {services.map((s, i) => (
            <article className="service" key={s.title}>
              <div className="service-title">
                <span className="index">0{i + 1}</span>
                <h3>
                  {[TrendingUp, AudioLines, PenTool, Code2, Workflow].map(
                    (Icon, j) =>
                      j === i ? (
                        <Icon key={j} size={26} aria-hidden="true" />
                      ) : null,
                  )}
                  {s.title}
                </h3>
                <p>{s.intro}</p>
              </div>
              <ul>
                {s.items.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              {i === 4 && (
                <div
                  className="workflow"
                  aria-label="Illustrative workflow, not a product demonstration"
                >
                  <span>Customer interaction</span>
                  <b>—</b>
                  <span>Intelligence</span>
                  <b>—</b>
                  <span>Connected systems</span>
                  <b>—</b>
                  <span>Useful action</span>
                  <b>—</b>
                  <span>Human oversight</span>
                </div>
              )}
            </article>
          ))}
        </section>
        <section id="selected-work" className="section work">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Selected digital projects</span>
              <h2>
                Made for
                <br />
                the real world.
              </h2>
            </div>
            <p>
              Eight digital experiences across travel, commerce, mobility and
              social impact. Selected work supplied by the portfolio owner;
              engagement relationships are not implied.
            </p>
          </div>
          <div className="project-grid">
            {projects.map((p, i) => (
              <article className={"project project-" + i} key={p.slug}>
                <a
                  className="project-image"
                  href={asset("/projects/" + p.slug)}
                >
                  {p.captured ? (
                    <img
                      loading="lazy"
                      src={asset("/projects/" + p.slug + "/desktop.webp")}
                      alt={p.name + " website desktop interface"}
                    />
                  ) : (
                    <div className="logo-presentation">
                      {p.logo ? (
                        <img src={asset(p.logo)} alt={p.name} />
                      ) : (
                        <strong>{p.name}</strong>
                      )}
                    </div>
                  )}
                  <img
                    className="project-mobile"
                    loading="lazy"
                    src={asset("/projects/" + p.slug + "/mobile.webp")}
                    alt={p.name + " mobile interface"}
                  />
                  <span className="project-view">View project</span>
                </a>
                <div className="project-meta">
                  <div>
                    <span className="eyebrow">{p.category}</span>
                    <h3>
                      <a href={asset("/projects/" + p.slug)}>{p.name}</a>
                    </h3>
                  </div>
                  <span className="index">0{i + 1}</span>
                </div>
                <p>{p.description}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="section ecosystem">
          <span className="eyebrow">A considered technology ecosystem</span>
          <h2>
            The right tools.
            <br />
            For the right problem.
          </h2>
          <p className="large-copy">
            Our approach starts with the brief, then selects the technology.
          </p>
          <p>
            Candidate tools for project planning, subject to technical scope and
            team confirmation.
          </p>
          <ToolMarks />
          <div className="tools">
            {technologies
              .filter((t) => t.status !== "hidden")
              .map((t) => (
                <div key={t.category}>
                  <h3>{t.category}</h3>
                  <p>{t.tools.join(" / ")}</p>
                </div>
              ))}
          </div>
        </section>
        <section id="team" className="section team">
          <span className="eyebrow">Expertise, connected</span>
          <h2>
            Many perspectives.
            <br />A cohesive direction.
          </h2>
          <p className="large-copy">
            A collaboration model that brings creative, technical and strategic
            thinking together.
          </p>
          <div className="departments">
            {team.departments.map((d) => (
              <div key={d.name}>
                <h3>{d.name}</h3>
                <p>{d.roles.join(" / ")}</p>
              </div>
            ))}
          </div>
          <p className="caption">
            Proposed specialist structure. Team composition is confirmed for
            each engagement.
          </p>
        </section>
        <section className="section approach">
          <span className="eyebrow">Our working approach</span>
          <h2>Clarity at every step.</h2>
          <div className="steps">
            {approach.map((x, i) => (
              <article key={x}>
                <span>0{i + 1}</span>
                <h3>{x}</h3>
                <p>{approachText[i]}</p>
              </article>
            ))}
          </div>
          <div className="why">
            <h3>Why bring it all together?</h3>
            <p>
              Fewer disconnected decisions. A shared creative and technical
              direction. Custom solutions built around practical business needs,
              with attention to design and the people using them.
            </p>
          </div>
        </section>
        <section id="contact" className="section contact">
          <span className="eyebrow">The next conversation</span>
          <h2>
            Let&apos;s build
            <br />
            what&apos;s next.
          </h2>
          <div className="contact-bottom">
            <p>
              Technology. Creativity. Growth.
              <br />
              {company.name}
            </p>
            <div>
              <a className="button light" href={company.website}>
                Get in touch Â· Official website
              </a>
              <a className="text-link" download href={download}>
                Download portfolio
              </a>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
