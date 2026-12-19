import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { BrandImage } from "@/components/layout/Logo";
export function ApplicationLoader() {
  const print = useRouterState({
    select: (s) => s.location.pathname === "/portfolio/print",
  });
  const [ready, setReady] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  if (print) return null;
  return (
    <>
      <div
        id="blitz-app-loader"
        data-ready={ready ? "true" : "false"}
        role="status"
        aria-label="Loading Blitz Elements"
        aria-busy={!ready}
        aria-hidden={ready}
      >
        <BrandImage
          variant="icon"
          alt=""
          aria-hidden="true"
          width={900}
          height={900}
          className="blitz-loader-watermark"
          decoding="async"
        />
        <div className="blitz-loader-composition">
          <BrandImage
            variant="icon"
            alt=""
            width={180}
            height={180}
            className="blitz-loader-mark"
            fetchPriority="high"
            decoding="async"
            hidden={imageFailed}
            onError={() => setImageFailed(true)}
          />
          <p className="blitz-loader-name">Blitz Elements</p>
          <div
            className="blitz-energy"
            role="progressbar"
            aria-label="Preparing page"
          >
            <span className="blitz-energy-pulse" />
          </div>
          <span className="sr-only">Preparing your page</span>
        </div>
      </div>
      <noscript>
        <style>
          {
            "#blitz-app-loader{display:none}html,body{overflow:auto!important;animation:none!important}"
          }
        </style>
      </noscript>
    </>
  );
}
