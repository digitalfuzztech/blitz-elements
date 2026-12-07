/** Public definitions, never customer purchases or access grants.
 * Stable entitlement IDs are independent of marketing page slugs.
 */
export const productCatalog = [
  {
    id: "task-manager",
    name: "Task Manager",
    icon: "FolderKanban",
    description:
      "Plan projects, organize tasks, and understand your team's delivery.",
  },
  {
    id: "whatsapp-ai-chatbot",
    name: "WhatsApp AI Chatbot",
    icon: "Bot",
    description:
      "Bring AI-assisted customer conversations to your WhatsApp workflow.",
  },
] as const;

export type ProductId = (typeof productCatalog)[number]["id"];
