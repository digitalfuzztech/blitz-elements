import { asset } from "@/portfolio/lib/urls";
import ToolMarks from "@/portfolio/components/ToolMarks";
import { Code2, AudioLines, PenTool, Workflow, TrendingUp } from "lucide-react";
import { company } from "@/portfolio/data/company";
import {
  services,
  pillars,
  approach,
  approachText,
} from "@/portfolio/data/services";
import { projects } from "@/portfolio/data/projects";
import { team } from "@/portfolio/data/team";
import { technologies } from "@/portfolio/data/technologies";
import Brand from "@/portfolio/components/Brand";
function Sheet({
  n,
  title,
  children,
  dark = false,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
  dark?: boolean;
}) {
  return (
    <section className={"sheet " + (dark ? "dark" : "") + " sheet-" + n}>
      <div className="pub-top">
        <span>BLITZ ELEMENTS</span>
        <span>{title}</span>
        <img
          className="pub-mark"
          src={asset("/brand/blitz-new-logo-icon.png")}
          alt=""
        />
      </div>
      {children}
      <div className="pub-bottom">
        <span>TECHNOLOGY. CREATIVITY. GROWTH.</span>
        <span>{String(n).padStart(2, "0")}</span>
      </div>
    </section>
  );
}
export default function Print() {
  return (
    <main className="publication">
      <Sheet n={1} title="Company portfolio" dark>
        <Brand />
        <span className="cover-name">BLITZ ELEMENTS</span>
        <h1>
          Technology.
          <br />
          Creativity.
          <br />
          <em>Growth.</em>
        </h1>
        <div className="pub-cover-bottom">
          <p>{company.name}</p>
          <p>
            Company Portfolio
            <br />
            Technology / Media / Digital Growth
          </p>
        </div>
        <img
          className="cover-symbol"
          src={asset("/brand/blitz-new-logo-icon.png")}
          alt=""
        />
      </Sheet>
      <Sheet n={2} title="About Blitz">
        <span className="pub-kicker">The connected perspective</span>
        <h2>
          Different disciplines.
          <br />
          One shared ambition.
        </h2>
        <div className="pub-columns">
          <p className="pub-lead">
            Development, design, content and marketing. In the same
            conversation.
          </p>
          <div>
            <p>
              Blitz Elements is an integrated technology, creative media and
              digital growth company helping businesses build, connect and scale
              in the digital world.
            </p>
            <p>
              We combine technical thinking with creative execution to help
              brands establish their presence, communicate clearly and create
              connected digital experiences.
            </p>
            <p>
              Our perspective connects the product, the story and the audience.
            </p>
          </div>
        </div>
      </Sheet>
      <Sheet n={3} title="Capabilities" dark>
        <h2>Built to connect.</h2>
        <div className="pub-pillars">
          {pillars.map((p) => (
            <div key={p.name}>
              <h3>{p.name}</h3>
              <p className="pub-lead">{p.line}</p>
              <p>{p.text}</p>
            </div>
          ))}
        </div>
        <p className="pub-note">
          A proposed service framework. Scope and specialist availability are
          agreed at discovery.
        </p>
      </Sheet>
      {services.map((s, i) => (
        <Sheet
          key={s.title}
          n={i + 4}
          title="Service capabilities"
          dark={i === 4}
        >
          <span className="pub-kicker">
            {pillars[i < 3 ? (i === 0 ? 2 : 1) : 0]!.name}
          </span>
          <h2>
            {[TrendingUp, AudioLines, PenTool, Code2, Workflow].map(
              (Icon, j) =>
                j === i ? <Icon key={j} size={32} aria-hidden="true" /> : null,
            )}
            {s.title}
          </h2>
          <div className="pub-columns">
            <p className="pub-lead">{s.intro}</p>
            <ul className="pub-list">
              {s.items.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
          {i === 4 && (
            <div className="pub-flow">
              Enquiry / Intelligence / Human review / Useful action
            </div>
          )}
          <p className="pub-note">
            Proposed capabilities. Project scope is tailored to business needs;
            no performance outcomes are guaranteed.
          </p>
        </Sheet>
      ))}
      <Sheet n={9} title="Technology ecosystem">
        <h2>
          The right tools.
          <br />
          For the right problem.
        </h2>
        <p>
          Candidate ecosystem for project planning. Tool selection and team
          expertise are confirmed during discovery.
        </p>
        <ToolMarks />
        <div className="pub-tools">
          {technologies
            .filter((t) => t.status !== "hidden")
            .map((t) => (
              <div key={t.category}>
                <h3>{t.category}</h3>
                <p>{t.tools.join(" / ")}</p>
              </div>
            ))}
        </div>
      </Sheet>
      {[0, 2, 4, 6].map((start, i) => (
        <Sheet key={start} n={10 + i} title="Selected digital projects">
          <h2 className="work-title">Selected work.</h2>
          <div className="pub-projects">
            {projects.slice(start, start + 2).map((p) => (
              <article key={p.slug}>
                <div className="pub-screen">
                  <img
                    className="pub-mobile"
                    src={asset("/projects/" + p.slug + "/mobile.webp")}
                    alt={p.name + " mobile"}
                  />
                  <img
                    src={asset("/projects/" + p.slug + "/desktop.webp")}
                    alt={p.name + " website"}
                  />
                </div>
                <div className="pub-project-heading">
                  {p.logo && (
                    <img
                      className="pub-project-logo"
                      src={asset(p.logo)}
                      alt={p.name + " logo"}
                    />
                  )}
                  <h3>{p.name}</h3>
                  <span>{p.category}</span>
                </div>
                <p>{p.description}</p>
                <p className="pub-features">{p.features.join(" / ")}</p>
                <a href={p.url}>{p.url.replace("https://", "")}</a>
              </article>
            ))}
          </div>
          <p className="pub-note">
            Selected projects supplied by the portfolio owner. Engagement
            relationships are not implied.{" "}
            {start === 2
              ? "Gamepills is a demonstration storefront."
              : start === 4
                ? "Flight interfaces support requests; ticket issuance and integrations are not verified."
                : start === 6
                  ? "Flash Flights uses demo search. Dreamworld Tour is presented from publicly reviewed interface evidence."
                  : "Public interface review; no transactions tested."}
          </p>
        </Sheet>
      ))}
      <Sheet n={14} title="Team & expertise">
        <h2>
          Many perspectives.
          <br />A cohesive direction.
        </h2>
        <p className="pub-lead">
          A collaboration model spanning creative, technical and strategic
          disciplines.
        </p>
        <div className="pub-tools">
          {team.departments.map((d) => (
            <div key={d.name}>
              <h3>{d.name}</h3>
              <p>{d.roles.join(" / ")}</p>
            </div>
          ))}
        </div>
        <p className="pub-note">
          Proposed specialist structure. Staffing and final role allocations
          require confirmation.
        </p>
      </Sheet>
      <Sheet n={15} title="Approach & perspective">
        <h2>Clarity at every step.</h2>
        <div className="pub-steps">
          {approach.map((x, i) => (
            <div key={x}>
              <span>0{i + 1}</span>
              <h3>{x}</h3>
              <p>{approachText[i]}</p>
            </div>
          ))}
        </div>
        <div className="pub-why">
          <h3>Why Blitz?</h3>
          <p>
            Integrated creative and technical thinking. Custom solutions shaped
            around practical business needs. A shared direction, modern
            workflows and close attention to design and user experience.
          </p>
        </div>
      </Sheet>
      <Sheet n={16} title="Let's connect" dark>
        <Brand />
        <h2 className="closing">
          Let&apos;s build
          <br />
          what&apos;s next.
        </h2>
        <div className="pub-columns">
          <p>
            {company.name}
            <br />
            Technology. Creativity. Growth.
          </p>
          <div>
            <p>Start a conversation through our official website.</p>
            <a className="pub-url" href={company.website}>
              blitzelement.com
            </a>
          </div>
        </div>
      </Sheet>
    </main>
  );
}
