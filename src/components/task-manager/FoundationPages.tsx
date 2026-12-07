import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  FolderKanban,
  ListTodo,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "./PageStates";
import { routes } from "@/lib/routes";
import { useAccount } from "@/components/platform/useAccount";
import { ConnectedWorkPage } from "./ConnectedPages";

export function OverviewPage() {
  const account = useAccount();
  if (account.data?.available) return <ConnectedWorkPage mode="overview" />;
  return (
    <>
      <PageHeader
        title="Overview"
        description="Your team’s projects, priorities, and upcoming work in one place."
        actions={
          <Button asChild variant="outline">
            <Link to={routes.setup}>
              Business setup
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          {
            title: "Projects",
            text: "Project progress and ownership",
            icon: FolderKanban,
            to: routes.projects,
          },
          {
            title: "My tasks",
            text: "Assignments and priorities",
            icon: ListTodo,
            to: routes.tasks,
          },
          {
            title: "Reports",
            text: "Delivery and team insights",
            icon: ChartNoAxesCombined,
            to: routes.reports,
          },
        ].map(({ title, text, icon: Icon, to }) => (
          <Link
            key={to}
            to={to}
            className="rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
          >
            <Icon aria-hidden className="h-5 w-5 text-primary" />
            <h2 className="mt-3 text-sm font-semibold">{title}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{text}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary">
              Open view
              <ArrowRight aria-hidden className="h-3 w-3" />
            </span>
          </Link>
        ))}
      </div>
      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <CalendarDays aria-hidden className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold">Upcoming work</h2>
        </div>
        <EmptyState
          title="Connect your business to get started"
          description="Once accounts and storage are available, this overview will show your authorized projects and tasks."
        />
      </section>
    </>
  );
}

export function ProjectsPage() {
  const account = useAccount();
  if (account.data?.available) return <ConnectedWorkPage mode="projects" />;
  return (
    <>
      <PageHeader
        title="Projects"
        description="Organize delivery around projects, owners, and schedules."
        actions={
          <Button disabled>
            <Plus aria-hidden />
            New project
          </Button>
        }
      />
      <p className="mb-4 text-xs text-muted-foreground">
        Project creation will be available when storage and permissions are
        connected.
      </p>
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold">Project portfolio</h2>
        </div>
        <EmptyState
          title="Projects are not connected"
          description="Your business’s project portfolio will appear here. No sample projects or production records are displayed."
        />
      </section>
    </>
  );
}

export function TasksPage() {
  const account = useAccount();
  if (account.data?.available) return <ConnectedWorkPage mode="tasks" />;
  return (
    <>
      <PageHeader
        title="My tasks"
        description="Review assigned work, due dates, and progress across your projects."
        actions={
          <Button disabled>
            <Plus aria-hidden />
            New task
          </Button>
        }
      />
      <p className="mb-4 text-xs text-muted-foreground">
        Task creation, filtering, and assignment will be available after the
        task service is connected.
      </p>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <caption className="sr-only">
              Task list — storage is not connected
            </caption>
            <thead className="border-b border-border bg-surface text-xs text-muted-foreground">
              <tr>
                {[
                  "Task",
                  "Project",
                  "Assignee",
                  "Status",
                  "Priority",
                  "Due date",
                ].map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className="px-5 py-3 font-medium"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={6}>
                  <EmptyState
                    title="Tasks are not connected"
                    description="This table will contain your authorized tasks. No tasks have been fetched, and new tasks cannot be saved yet."
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function ReportsPage() {
  const account = useAccount();
  if (account.data?.available) return <ConnectedWorkPage mode="reports" />;
  return (
    <>
      <PageHeader
        title="Reports"
        description="Understand project delivery and team capacity using consistent metrics."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {[
          {
            title: "Delivery reports",
            description:
              "Progress, overdue work, and completion trends will use persisted project and task data.",
          },
          {
            title: "Workload",
            description:
              "Capacity views will use member assignments, effort estimates, and agreed allocation rules.",
          },
        ].map((report) => (
          <section
            key={report.title}
            className="rounded-xl border border-border bg-card"
          >
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-sm font-semibold">{report.title}</h2>
            </div>
            <EmptyState
              title="Reporting is not connected"
              description={report.description}
            />
          </section>
        ))}
      </div>
    </>
  );
}

export function SettingsPage() {
  const account = useAccount();
  if (account.data?.available) return <ConnectedWorkPage mode="settings" />;
  return (
    <>
      <PageHeader
        title="Settings"
        description="Manage your business, membership, and personal preferences."
      />
      <div className="rounded-xl border border-border bg-card divide-y divide-border">
        {[
          {
            title: "Business profile",
            description:
              "Business name, timezone, and workspace configuration.",
          },
          {
            title: "Members and invitations",
            description:
              "Membership and role management require verified account permissions.",
          },
          {
            title: "Account preferences",
            description:
              "Personal settings will be available once account authentication is connected.",
          },
        ].map((item) => (
          <section
            key={item.title}
            className="flex flex-wrap items-center justify-between gap-4 p-5"
          >
            <div>
              <h2 className="text-sm font-semibold">{item.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {item.description}
              </p>
            </div>
            <span className="rounded-md bg-surface px-2 py-1 text-xs text-muted-foreground">
              Not connected
            </span>
          </section>
        ))}
      </div>
    </>
  );
}
