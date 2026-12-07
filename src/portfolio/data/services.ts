export type Service = {
  title: string;
  intro: string;
  items: string[];
  status: "proposed" | "verified";
};
export const services: Service[] = [
  {
    title: "Digital marketing & growth",
    intro:
      "Connect the right message with the right audience. Build a clear path from discovery to action.",
    status: "proposed",
    items: [
      "SEO · technical & on-page optimization",
      "SEM · Google Ads · PPC",
      "Meta advertising · performance marketing",
      "Social strategy · community & content planning",
      "Lead generation · conversion optimization",
      "Email · customer journeys · reporting & analytics",
    ],
  },
  {
    title: "Music, entertainment & creators",
    intro:
      "Give every release a direction. Bring content, community and distribution into one coordinated campaign.",
    status: "proposed",
    items: [
      "Release planning · artist positioning",
      "Music video & YouTube promotion",
      "Spotify promotional strategy",
      "Influencer identification & creator outreach",
      "Instagram · TikTok · Reels campaigns",
      "Audience development · campaign analysis",
    ],
  },
  {
    title: "Creative media & production",
    intro:
      "Ideas made tangible. A consistent visual language, from the first frame to the final campaign.",
    status: "proposed",
    items: [
      "Creative direction · brand identity · logo design",
      "Commercial & music video production",
      "Photography · videography",
      "Graphic design · campaign creatives",
      "Motion graphics · video editing",
      "Post-production · social content",
    ],
  },
  {
    title: "Technology & software",
    intro:
      "Thoughtful interfaces. Reliable foundations. Digital products designed around the people who use them.",
    status: "proposed",
    items: [
      "Website design · responsive web applications",
      "Custom software · SaaS · e-commerce",
      "CRM · ERP · business management systems",
      "API development · third-party integrations",
      "Database architecture · UI/UX design",
      "Maintenance · performance optimization",
    ],
  },
  {
    title: "AI & automation",
    intro:
      "Intelligent solutions designed to simplify workflows, reduce repetitive tasks and connect digital experiences.",
    status: "proposed",
    items: [
      "AI chatbots · virtual assistants",
      "Customer support automation",
      "AI APIs · large language model integrations",
      "Intelligent workflows · business processes",
      "AI-assisted content · marketing automation",
      "Data processing · workflow optimization",
    ],
  },
];
export const pillars = [
  {
    name: "Technology",
    line: "Build the foundation.",
    text: "Web experiences, software, digital products and practical automation.",
  },
  {
    name: "Media",
    line: "Make it resonate.",
    text: "Creative direction, visual storytelling, music and compelling content.",
  },
  {
    name: "Growth",
    line: "Move things forward.",
    text: "Digital strategy, audience development and coordinated campaigns.",
  },
];
export const approach = [
  "Discover",
  "Strategize",
  "Create",
  "Execute",
  "Optimize",
];
export const approachText = [
  "Understand the business, audience and opportunity.",
  "Connect the creative, technical and marketing direction.",
  "Design, develop and produce with a shared purpose.",
  "Launch and coordinate delivery across disciplines.",
  "Review, refine and identify the next opportunity.",
];
