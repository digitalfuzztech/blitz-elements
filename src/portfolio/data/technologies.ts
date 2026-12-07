export type Technology = {
  category: string;
  tools: string[];
  status: "verified" | "proposed" | "hidden";
};
export const technologies: Technology[] = [
  {
    category: "Frontend",
    tools: [
      "HTML5",
      "CSS3",
      "JavaScript",
      "TypeScript",
      "React",
      "Next.js",
      "Tailwind CSS",
    ],
    status: "proposed",
  },
  {
    category: "Backend & data",
    tools: ["PHP", "Laravel", "Livewire", "Node.js", "MySQL"],
    status: "proposed",
  },
  {
    category: "AI & automation",
    tools: ["OpenAI", "AI APIs", "LLM integrations", "n8n", "Make", "Zapier"],
    status: "proposed",
  },
  {
    category: "Design & production",
    tools: [
      "Figma",
      "Photoshop",
      "Illustrator",
      "Premiere Pro",
      "After Effects",
      "DaVinci Resolve",
    ],
    status: "proposed",
  },
  {
    category: "Marketing",
    tools: [
      "Google Ads",
      "Meta Ads Manager",
      "Google Analytics",
      "Search Console",
    ],
    status: "proposed",
  },
  {
    category: "Delivery",
    tools: ["Git", "GitHub", "CI/CD"],
    status: "proposed",
  },
  { category: "Mobile", tools: ["Flutter"], status: "hidden" },
];
