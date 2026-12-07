"use client";
import { useState } from "react";
import { asset } from "@/portfolio/lib/urls";
const tools = [
  ["react", "React"],
  ["nextjs", "Next.js"],
  ["typescript", "TypeScript"],
  ["laravel", "Laravel"],
  ["mysql", "MySQL"],
  ["figma", "Figma"],
  ["git", "Git"],
];
export default function ToolMarks() {
  const [paused, setPaused] = useState(false);
  return (
    <div className={"tool-marquee " + (paused ? "paused" : "")}>
      <div className="tool-marks" aria-label="Candidate technology platforms">
        <div className="tool-track">
          {[0, 1].map((copy) => (
            <div className="tool-set" key={copy} aria-hidden={copy === 1}>
              {tools.map(([slug, label]) => (
                <figure key={slug}>
                  <img src={asset("/tools/" + slug + ".svg")} alt="" />
                  <figcaption>{label}</figcaption>
                </figure>
              ))}
            </div>
          ))}
        </div>
      </div>
      <button
        className="marquee-toggle"
        onClick={() => setPaused(!paused)}
        aria-pressed={paused}
      >
        {paused ? "Play logo strip" : "Pause logo strip"}
      </button>
    </div>
  );
}
