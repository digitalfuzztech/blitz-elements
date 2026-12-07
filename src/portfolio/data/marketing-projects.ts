export type PortfolioEntry = {
  title: string;
  category: string;
  description: string;
  image?: string;
  videoUrl?: string;
  brand?: string;
  attribution: string;
  verifiedCredits: string[];
  verifiedResults: string[];
  published: boolean;
};
export const entries: PortfolioEntry[] = [];
