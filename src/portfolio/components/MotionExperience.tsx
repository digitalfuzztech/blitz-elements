"use client";
import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
export default function MotionExperience() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    if (path.includes("/print")) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - innerHeight;
      document.documentElement.style.setProperty(
        "--scroll-progress",
        String(max > 0 ? scrollY / max : 0),
      );
      document
        .querySelector<HTMLElement>(".portfolio-scope")
        ?.style.setProperty(
          "--scroll-progress",
          String(max > 0 ? scrollY / max : 0),
        );
    };
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    addEventListener("scroll", scroll, { passive: true });
    update();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          el.classList.add("in-view");
          if (!reduced.matches) {
            const image = el.classList.contains("project");
            el.animate(
              image
                ? [
                    { opacity: 0.65, clipPath: "inset(0 0 12% 0)" },
                    { opacity: 1, clipPath: "inset(0 0 0 0)" },
                  ]
                : [
                    { opacity: 0.5, transform: "translateY(18px)" },
                    { opacity: 1, transform: "translateY(0)" },
                  ],
              {
                duration: image ? 700 : 550,
                easing: "cubic-bezier(.2,.7,.2,1)",
                fill: "none",
              },
            );
          }
          observer.unobserve(el);
        }
      },
      { threshold: 0.12 },
    );
    document
      .querySelectorAll(
        ".portfolio-scope section h2,.portfolio-scope .service,.portfolio-scope .project,.portfolio-scope .departments>div,.portfolio-scope .steps article,.portfolio-scope .case-images,.portfolio-scope .next-projects",
      )
      .forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      removeEventListener("scroll", scroll);
      cancelAnimationFrame(frame);
    };
  }, [path]);
  return null;
}
