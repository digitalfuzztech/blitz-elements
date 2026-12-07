export type Project = {
  slug: string;
  url: string;
  name: string;
  category: string;
  description: string;
  features: string[];
  logo: string | null;
  captured: boolean;
  attribution: string;
  note: string;
  brandColors?: string[];
  capabilities?: string[];
};
export const projects: Project[] = [
  {
    slug: "nepal-heaven",
    url: "https://nepalheaven.com/",
    name: "Nepal Heaven",
    category: "Travel & tourism",
    description:
      "A Himalayan travel website with destination discovery, journey search and curated travel packages.",
    features: ["Destination browsing", "Journey search", "Travel packages"],
    logo: "/logos/nepalheaven-logo.png",
    captured: true,
    attribution: "Selected digital project supplied by the portfolio owner.",
    note: "Visible homepage reviewed after a successful browser retry.",
  },
  {
    slug: "easyev-nepal",
    url: "https://easyevnepal.com/",
    name: "EasyEV Nepal",
    category: "Automotive & EV technology",
    description:
      "An electric vehicle discovery platform with category and budget filters, model information and comparison pathways.",
    features: [
      "Category & budget filters",
      "Vehicle specifications",
      "Model discovery",
    ],
    logo: "/logos/easyevnepal-logo.png",
    captured: true,
    attribution: "Selected digital project supplied by the portfolio owner.",
    note: "Visible homepage reviewed after a successful browser retry.",
  },
  {
    slug: "umanga-nepal",
    url: "https://umanganepal.org/",
    name: "Umanga Nepal",
    category: "Nonprofit & social impact",
    description:
      "A community-focused platform bringing mental health awareness, resources and participation into one accessible experience.",
    features: [
      "Mental wellbeing resources",
      "Program discovery",
      "Volunteer & partnership pathways",
    ],
    logo: "/logos/umanga-png-2.png",
    captured: true,
    attribution: "Selected digital project supplied by the portfolio owner.",
    note: "Visible interface reviewed in December 2026. ",
  },
  {
    slug: "gamepills",
    url: "https://gamepills.vercel.app/",
    name: "Gamepills",
    category: "Gaming & e-commerce",
    description:
      "A demonstration gaming storefront for digital top-ups, gift cards and gaming products.",
    features: [
      "Game categories",
      "Top-up product browsing",
      "Demo commerce interface",
    ],
    logo: null,
    captured: true,
    attribution: "Selected digital project supplied by the portfolio owner.",
    note: "Visible interface reviewed in December 2026. Demonstration experience; no live fulfilment verified.",
  },
  {
    slug: "aarogya",
    url: "https://aarogya-health-ecom.vercel.app/",
    name: "Aarogya",
    category: "Health & wellness commerce",
    description:
      "A health and wellness shopping interface with product categories, curated collections and service discovery.",
    features: ["Wellness categories", "Product catalog", "Service discovery"],
    logo: null,
    captured: true,
    attribution: "Selected digital project supplied by the portfolio owner.",
    note: "Visible interface reviewed in December 2026. ",
  },
  {
    slug: "flybidesh",
    url: "https://flybidesh-site.vercel.app/",
    name: "FlyBidesh",
    category: "Travel & flight technology",
    description:
      "A flight discovery interface built around route exploration and a human-assisted booking-request journey.",
    features: [
      "Route & date selection",
      "Traveller controls",
      "Request-first booking journey",
    ],
    logo: null,
    captured: true,
    attribution: "Selected digital project supplied by the portfolio owner.",
    note: "Visible interface reviewed in December 2026. ",
  },
  {
    slug: "flash-flights",
    url: "https://flightsfuzz-nepal-38fi.vercel.app/",
    name: "Flash Flights",
    category: "Travel & flight technology",
    description:
      "A Nepal-focused flight discovery demonstration with route search and booking-request interfaces.",
    features: [
      "Demo flight search",
      "Popular routes",
      "Human-reviewed request flow",
    ],
    logo: "/logos/flash-flights-logo.png",
    captured: true,
    attribution: "Selected digital project supplied by the portfolio owner.",
    note: "Visible interface reviewed in December 2026. Demonstration experience; no live fulfilment verified.",
  },
  {
    slug: "dreamworld-tour",
    url: "https://dreamworldtour.com/",
    name: "Dreamworld Tour",
    category: "International travel & tours",
    description:
      "A travel discovery website presenting destinations, holiday categories and tour listings through an editorial, image-led interface.",
    features: [
      "Destination browsing",
      "Tour listings & comparison controls",
      "Destination, date & traveller search controls",
    ],
    logo: "/logos/dreamworldtour-logo.png",
    captured: true,
    attribution: "Selected digital project supplied by the portfolio owner.",
    note: "Homepage reviewed in Chromium. The /tours link returned a missing-page screen; bookings, payments and live inventory are not verified.",
    brandColors: ["#0b2236", "#ce9c35"],
    capabilities: [
      "Travel interface design",
      "Responsive presentation",
      "Catalog discovery",
    ],
  },
];
