import { asset, mainWebsite } from "@/portfolio/lib/urls";
export default function Brand() {
  return (
    <a
      className="brand"
      href={mainWebsite}
      aria-label="Blitz Elements main website"
    >
      <img src={asset("/brand/blitz-new-logo.png")} alt="Blitz Elements" />
    </a>
  );
}
