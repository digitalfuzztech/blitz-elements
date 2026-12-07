import type { FileRoutesByTo } from "@/routeTree.gen";

/** Checked against the generated route tree; never edit that tree manually. */
export const routes = {
  home: "/",
  login: "/login",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  authComplete: "/auth/complete",
  portal: "/portal",
  setup: "/app/task-manager/setup",
  dashboard: "/app/task-manager",
  projects: "/app/task-manager/projects",
  tasks: "/app/task-manager/tasks",
  reports: "/app/task-manager/reports",
  settings: "/app/task-manager/settings",
  whatsappDashboard: "/app/whatsapp-ai-chatbot",
  admin: "/admin",
} as const satisfies Record<string, keyof FileRoutesByTo>;

export type AppPath = (typeof routes)[keyof typeof routes];

export function privatePageHead(title: string) {
  return {
    meta: [
      {
        title: title.endsWith("Blitz Elements")
          ? title
          : `${title} | Blitz Elements`,
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  };
}
