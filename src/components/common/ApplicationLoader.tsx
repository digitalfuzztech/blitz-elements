import { useEffect, useState } from "react";
export function ApplicationLoader() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <>
      <div
        id="blitz-app-loader"
        data-ready={ready ? "true" : "false"}
        role="status"
        aria-label="Loading Blitz Elements"
      >
        <img
          src="/portfolio/brand/blitz-new-logo-icon.png"
          alt=""
          width={100}
          height={100}
        />
        <span className="sr-only">Loading Blitz Elements</span>
      </div>
      <noscript>
        <style>{"#blitz-app-loader{display:none}"}</style>
      </noscript>
    </>
  );
}
