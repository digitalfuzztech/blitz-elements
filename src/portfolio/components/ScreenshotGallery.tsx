"use client";
import { useRef, useState } from "react";
import { asset } from "@/portfolio/lib/urls";
export default function ScreenshotGallery({
  slug,
  name,
}: {
  slug: string;
  name: string;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <section className="screenshot-gallery" aria-label={name + " screenshots"}>
      <div className="preview-controls">
        <span>Explore the interface</span>
        <div>
          <button
            type="button"
            aria-pressed={device === "desktop"}
            onClick={() => setDevice("desktop")}
          >
            Desktop
          </button>
          <button
            type="button"
            aria-pressed={device === "mobile"}
            onClick={() => setDevice("mobile")}
          >
            Mobile
          </button>
        </div>
        <button type="button" onClick={() => dialog.current?.showModal()}>
          Expand screenshot
        </button>
      </div>
      <div className={"interactive-screen " + device}>
        <img
          key={device}
          src={asset("/projects/" + slug + "/" + device + ".webp")}
          alt={name + " " + device + " interface"}
        />
      </div>
      <dialog
        ref={dialog}
        className="screenshot-dialog"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <button autoFocus onClick={() => dialog.current?.close()}>
          Close preview
        </button>
        <img
          loading="lazy"
          decoding="async"
          src={asset("/projects/" + slug + "/" + device + ".webp")}
          alt={name + " expanded " + device + " interface"}
        />
      </dialog>
    </section>
  );
}
