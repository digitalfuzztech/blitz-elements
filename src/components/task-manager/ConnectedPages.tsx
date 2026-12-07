import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiBase, productPath } from "@/lib/api";
import { useAccount } from "@/components/platform/useAccount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "./PageStates";

type Project = {
  id: string;
  name: string;
  status: string;
  description: string;
  start_date: string | null;
  due_date: string | null;
};
type Task = {
  id: string;
  project_id: string;
  parent_id: string | null;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee_id: string | null;
  assignee_name: string | null;
  due_date: string | null;
  start_date: string | null;
  estimate_hours: number;
  project_name: string;
};
type Member = {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: string;
  status: string;
};
type Settings = {
  name: string;
  business_type: string;
  staff_count: number;
  annual_amount_minor: number;
  currency: string;
  role: string;
  members: Member[];
  invitations?: {
    id: string;
    email: string;
    role: string;
    expires_at: string;
    accepted_at: string | null;
    revoked_at: string | null;
  }[];
};
type Summary = {
  statuses: { status: string; count: number }[];
  workload: { name: string | null; tasks: number; hours: number }[];
  timeline: {
    id: string;
    title: string;
    start_date: string | null;
    due_date: string | null;
    status: string;
  }[];
  notifications: { id: string; message: string; created_at: string }[];
};
type Detail = {
  task: Task;
  comments: { id: string; name: string; body: string; created_at: string }[];
  attachments: { id: string; original_name: string }[];
  activity: { event: string; created_at: string }[];
  dependencies: { depends_on_id: string }[];
};
type Field = [string, string, string, string?, string[]?];
function Editor({
  title,
  fields,
  submit,
  disabled = false,
}: {
  title: string;
  fields: Field[];
  submit: (data: Record<string, string>) => Promise<void>;
  disabled?: boolean;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await submit(
        Object.fromEntries(new FormData(event.currentTarget)) as Record<
          string,
          string
        >,
      );
      setMessage("Saved.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-4 rounded-xl border bg-card p-5">
      <h2 className="font-semibold">{title}</h2>
      <fieldset
        disabled={busy || disabled}
        className="grid gap-4 sm:grid-cols-2"
      >
        {fields.map(([name, label, type, value, options]) => (
          <div key={name}>
            <Label htmlFor={`${title}-${name}`}>{label}</Label>
            {options ? (
              <select
                id={`${title}-${name}`}
                name={name}
                defaultValue={value}
                className="mt-2 w-full rounded-md border bg-background p-2"
              >
                {options.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id={`${title}-${name}`}
                name={name}
                type={type}
                defaultValue={value ?? ""}
                className="mt-2"
                required={
                  !name.toLowerCase().includes("date") &&
                  !["description", "assigneeId", "parentId"].includes(name)
                }
                maxLength={name === "description" ? 10000 : 255}
              />
            )}
          </div>
        ))}
        <Button type="submit" className="sm:col-span-2">
          {busy ? "Saving…" : "Save"}
        </Button>
      </fieldset>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </form>
  );
}
const projectFields = (p?: Project): Field[] => [
  ["name", "Project name", "text", p?.name ?? ""],
  ["description", "Description", "text", p?.description ?? ""],
  [
    "status",
    "Status",
    "text",
    p?.status ?? "active",
    ["active", "completed", "archived"],
  ],
  ["startDate", "Start date", "date", p?.start_date ?? ""],
  ["dueDate", "Due date", "date", p?.due_date ?? ""],
];
const taskFields = (t?: Task): Field[] => [
  ["title", "Title", "text", t?.title ?? ""],
  ["description", "Description", "text", t?.description ?? ""],
  ["projectId", "Project ID", "number", String(t?.project_id ?? "")],
  [
    "parentId",
    "Parent task ID (optional)",
    "number",
    String(t?.parent_id ?? ""),
  ],
  [
    "status",
    "Status",
    "text",
    t?.status ?? "todo",
    ["todo", "in_progress", "blocked", "done"],
  ],
  [
    "priority",
    "Priority",
    "text",
    t?.priority ?? "normal",
    ["low", "normal", "high", "urgent"],
  ],
  [
    "assigneeId",
    "Assignee user ID (optional)",
    "number",
    String(t?.assignee_id ?? ""),
  ],
  [
    "estimateHours",
    "Estimated hours",
    "number",
    String(t?.estimate_hours ?? 0),
  ],
  ["startDate", "Start date", "date", t?.start_date ?? ""],
  ["dueDate", "Due date", "date", t?.due_date ?? ""],
];

export function ConnectedWorkPage({
  mode,
}: {
  mode: "overview" | "projects" | "tasks" | "reports" | "settings";
}) {
  const account = useAccount();
  const access = account.data?.access;
  const business =
    access?.status === "authenticated"
      ? access.selectedBusinesses["task-manager"]
      : undefined;
  const base = productPath("task-manager", business ?? "0");
  const client = useQueryClient();
  const [selected, setSelected] = useState<string>();
  const [editingProject, setEditingProject] = useState<Project>();
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const settings = useQuery({
    queryKey: ["settings", business],
    queryFn: () => api<Settings>(base + "/settings"),
    enabled: !!business,
  });
  const projects = useQuery({
    queryKey: ["projects", business],
    queryFn: () => api<{ projects: Project[] }>(base + "/projects"),
    enabled: !!business && (mode === "projects" || mode === "tasks"),
  });
  const tasks = useQuery({
    queryKey: ["tasks", business, filter, status, page],
    queryFn: () =>
      api<{ tasks: Task[] }>(
        base +
          `/tasks?search=${encodeURIComponent(filter)}&status=${encodeURIComponent(status)}&page=${page}`,
      ),
    enabled: !!business && mode === "tasks",
  });
  const summary = useQuery({
    queryKey: ["summary", business],
    queryFn: () => api<Summary>(base + "/summary"),
    enabled: !!business && (mode === "overview" || mode === "reports"),
  });
  const detail = useQuery({
    queryKey: ["task", business, selected],
    queryFn: () => api<Detail>(base + `/tasks/${selected}`),
    enabled: !!business && !!selected,
  });
  const manager = ["owner", "manager"].includes(settings.data?.role ?? "");
  const writer = ["owner", "manager", "member"].includes(
    settings.data?.role ?? "",
  );
  async function mutate(path: string, data: unknown, method = "POST") {
    await api(path, { method, data });
    await client.invalidateQueries();
  }
  if (!business)
    return <p role="alert">Select an authorized business in My Products.</p>;
  const error =
    settings.error ??
    projects.error ??
    tasks.error ??
    summary.error ??
    detail.error;
  return (
    <div className="space-y-6">
      <PageHeader
        title={
          {
            overview: "Overview",
            projects: "Projects",
            tasks: "My tasks",
            reports: "Reports, timeline and workload",
            settings: "Business and team settings",
          }[mode]
        }
        description={`Business ${business} · Task Manager`}
      />
      {error && (
        <div role="alert" className="rounded-lg border bg-card p-4">
          {error.message}
          <Button
            variant="outline"
            className="ml-4"
            onClick={() => void client.invalidateQueries()}
          >
            Retry
          </Button>
        </div>
      )}
      {settings.isPending && <p role="status">Loading authorized workspace…</p>}
      {(mode === "overview" || mode === "reports") && summary.data && (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            {summary.data.statuses.map((s) => (
              <article key={s.status} className="rounded-xl border bg-card p-5">
                <h2>{s.status}</h2>
                <p className="mt-3 text-3xl font-semibold">{s.count}</p>
              </article>
            ))}
          </div>
          <section className="rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Workload</h2>
            {!summary.data.workload.length && (
              <p className="mt-3 text-sm">No assigned work.</p>
            )}
            <div className="overflow-x-auto">
              <table className="mt-4 w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>Assignee</th>
                    <th>Open tasks</th>
                    <th>Estimated hours</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.data.workload.map((w, i) => (
                    <tr key={i} className="border-t">
                      <td className="py-3">{w.name ?? "Unassigned"}</td>
                      <td>{w.tasks}</td>
                      <td>{w.hours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Timeline</h2>
            <p className="mt-2 text-xs text-muted-foreground">
              Tasks with planned dates; estimates do not imply actual time
              tracking.
            </p>
            <ul className="mt-4 space-y-3">
              {summary.data.timeline.map((t) => (
                <li
                  key={t.id}
                  className="grid gap-2 rounded border p-3 sm:grid-cols-[1fr_1fr]"
                >
                  <span>
                    {t.title} · {t.status}
                  </span>
                  <span className="text-sm">
                    {t.start_date ?? "No start"} → {t.due_date ?? "No due date"}
                  </span>
                </li>
              ))}
            </ul>
            <Timeline tasks={summary.data.timeline} />
          </section>
          <section className="rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Notifications</h2>
            {summary.data.notifications.length ? (
              summary.data.notifications.map((n) => (
                <p key={n.id} className="mt-3 text-sm">
                  {n.message} · {n.created_at}
                </p>
              ))
            ) : (
              <p className="mt-3">No notifications.</p>
            )}
          </section>
        </>
      )}
      {mode === "projects" && (
        <>
          <section className="rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Project portfolio</h2>
            {projects.data?.projects.length === 0 && (
              <p className="mt-3">No projects yet.</p>
            )}
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {projects.data?.projects.map((p) => (
                <article key={p.id} className="rounded-lg border p-4">
                  <h3 className="font-semibold">{p.name}</h3>
                  <p className="mt-2 text-sm">
                    Project ID {p.id} · {p.status}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {p.description}
                  </p>
                  {manager && (
                    <Button
                      variant="outline"
                      className="mt-3"
                      onClick={() => setEditingProject(p)}
                    >
                      Edit project
                    </Button>
                  )}
                </article>
              ))}
            </div>
          </section>
          {manager && (
            <>
              <Editor
                key={editingProject?.id ?? "new"}
                title={editingProject ? "Edit project" : "New project"}
                fields={projectFields(editingProject)}
                submit={(data) =>
                  mutate(
                    base +
                      `/projects${editingProject ? `/${editingProject.id}` : ""}`,
                    data,
                    editingProject ? "PATCH" : "POST",
                  )
                }
              />
              <Button
                variant="outline"
                onClick={() => setEditingProject(undefined)}
              >
                Create another project
              </Button>
              <Editor
                title="Add project member"
                fields={[
                  ["projectId", "Project ID", "number"],
                  ["userId", "Active product user ID", "number"],
                ]}
                submit={(d) =>
                  mutate(base + `/projects/${d["projectId"]}/members`, {
                    userId: d["userId"],
                  })
                }
              />
            </>
          )}
        </>
      )}
      {mode === "tasks" && (
        <>
          <div className="flex flex-wrap gap-3">
            <Input
              aria-label="Search tasks"
              placeholder="Search tasks"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(1);
              }}
              className="max-w-sm"
            />
            <select
              aria-label="Filter status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="rounded-md border bg-card p-2"
            >
              {["", "todo", "in_progress", "blocked", "done"].map((s) => (
                <option key={s} value={s}>
                  {s || "All statuses"}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full min-w-[680px] text-left text-sm">
              <caption className="sr-only">Authorized task list</caption>
              <thead>
                <tr>
                  {[
                    "Task",
                    "Project",
                    "Status",
                    "Priority",
                    "Assignee",
                    "Due date",
                  ].map((h) => (
                    <th key={h} className="p-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tasks.data?.tasks.map((t) => (
                  <tr key={t.id} className="border-t">
                    <td className="p-3">
                      <button
                        className="text-primary underline"
                        onClick={() => setSelected(String(t.id))}
                      >
                        {t.title}
                      </button>
                    </td>
                    <td>{t.project_name}</td>
                    <td>{t.status}</td>
                    <td>{t.priority}</td>
                    <td>{t.assignee_name ?? "Unassigned"}</td>
                    <td>{t.due_date ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {tasks.data?.tasks.length === 0 && (
              <p className="p-5">No matching tasks.</p>
            )}
          </div>
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span>Page {page}</span>
            <Button
              variant="outline"
              disabled={(tasks.data?.tasks.length ?? 0) < 50}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Project IDs:{" "}
            {projects.data?.projects
              .map((p) => `${p.id}: ${p.name}`)
              .join(" · ") || "No accessible projects"}
            . Team user IDs are listed in Settings.
          </p>
          {writer && (
            <Editor
              title="New task"
              fields={taskFields()}
              submit={(d) =>
                mutate(base + "/tasks", {
                  ...d,
                  estimateHours: Number(d["estimateHours"]),
                })
              }
            />
          )}
        </>
      )}
      {selected && detail.data && (
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <div className="flex justify-between">
            <h2 className="text-xl font-semibold">
              Task detail · {detail.data.task.title}
            </h2>
            <Button variant="outline" onClick={() => setSelected(undefined)}>
              Close
            </Button>
          </div>
          <p>{detail.data.task.description}</p>
          {writer && (
            <Editor
              key={selected}
              title="Update task"
              fields={taskFields(detail.data.task)}
              submit={(d) =>
                mutate(
                  base + `/tasks/${selected}`,
                  { ...d, estimateHours: Number(d["estimateHours"]) },
                  "PATCH",
                )
              }
            />
          )}
          <h3 className="font-semibold">Comments</h3>
          {detail.data.comments.map((c) => (
            <article key={c.id} className="rounded border p-3">
              <p className="text-xs text-muted-foreground">
                {c.name} · {c.created_at}
              </p>
              <p className="mt-2 whitespace-pre-wrap">{c.body}</p>
            </article>
          ))}
          {writer && (
            <Editor
              title="Add comment"
              fields={[["body", "Comment", "text"]]}
              submit={(d) => mutate(base + `/tasks/${selected}/comments`, d)}
            />
          )}
          <h3 className="font-semibold">Attachments</h3>
          {detail.data.attachments.map((f) => (
            <a
              key={f.id}
              className="mr-4 text-primary underline"
              href={apiBase() + base + `/attachments/${f.id}`}
            >
              {f.original_name}
            </a>
          ))}
          {writer && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const file = new FormData(e.currentTarget).get("file");
                if (file instanceof File)
                  void api(base + `/tasks/${selected}/attachments`, {
                    method: "POST",
                    file,
                  })
                    .then(() => client.invalidateQueries())
                    .catch((error: Error) => window.alert(error.message));
              }}
            >
              <Label htmlFor="attachment">
                Attach PDF, PNG, JPEG or text (5 MB maximum)
              </Label>
              <input
                id="attachment"
                name="file"
                type="file"
                required
                accept=".pdf,.png,.jpg,.jpeg,.txt"
                className="my-3 block text-sm"
              />
              <Button type="submit">Upload attachment</Button>
            </form>
          )}
          <h3 className="font-semibold">Activity</h3>
          <h3 className="font-semibold">Dependencies</h3>
          <p className="text-sm">
            {detail.data.dependencies
              .map((d) => `Task ${d.depends_on_id}`)
              .join(", ") || "No dependencies."}
          </p>
          {manager && (
            <Editor
              title="Add dependency"
              fields={[
                ["dependsOnId", "Dependency task ID in this project", "number"],
              ]}
              submit={(d) =>
                mutate(base + `/tasks/${selected}/dependencies`, d)
              }
            />
          )}
          {detail.data.activity.map((a, i) => (
            <p key={i} className="text-sm">
              {a.event} · {a.created_at}
            </p>
          ))}
        </section>
      )}
      {mode === "settings" && settings.data && (
        <>
          <p className="text-sm">
            Business type: {settings.data.business_type} (locked). Your role:{" "}
            {settings.data.role}.
          </p>
          {manager && (
            <Editor
              title="Business settings"
              fields={[
                ["name", "Business name", "text", settings.data.name],
                [
                  "staffCount",
                  "Staff count",
                  "number",
                  String(settings.data.staff_count),
                ],
                [
                  "annualAmountMinor",
                  "Annual amount in minor units",
                  "number",
                  String(settings.data.annual_amount_minor),
                ],
                ["currency", "Currency code", "text", settings.data.currency],
              ]}
              submit={(d) =>
                mutate(
                  base + "/settings",
                  {
                    ...d,
                    staffCount: Number(d["staffCount"]),
                    annualAmountMinor: Number(d["annualAmountMinor"]),
                  },
                  "PATCH",
                )
              }
            />
          )}
          <section className="overflow-x-auto rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Product team</h2>
            <table className="mt-4 w-full text-left text-sm">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>User ID</th>
                  <th>Membership ID</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {settings.data.members.map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="py-3">{m.name}</td>
                    <td>{m.email}</td>
                    <td>{m.user_id}</td>
                    <td>{m.id}</td>
                    <td>{m.role}</td>
                    <td>{m.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {manager && (
            <>
              <Editor
                title="Invite product team member"
                fields={[
                  ["email", "Email", "email"],
                  [
                    "role",
                    "Role",
                    "text",
                    "member",
                    settings.data.role === "owner"
                      ? ["member", "viewer", "manager"]
                      : ["member", "viewer"],
                  ],
                ]}
                submit={(d) => mutate(base + "/invitations", d)}
              />
              <section className="rounded-xl border bg-card p-5">
                <h2 className="font-semibold">Invitations</h2>
                {settings.data.invitations?.map((i) => (
                  <div
                    key={i.id}
                    className="flex flex-wrap justify-between gap-3 py-3"
                  >
                    <span>
                      {i.email} · {i.role} ·{" "}
                      {i.accepted_at
                        ? "Accepted"
                        : i.revoked_at
                          ? "Revoked"
                          : `Expires ${i.expires_at}`}
                    </span>
                    {!i.accepted_at && !i.revoked_at && (
                      <Button
                        variant="outline"
                        onClick={() =>
                          void mutate(
                            base + `/invitations/${i.id}`,
                            {},
                            "DELETE",
                          ).catch((e: Error) => window.alert(e.message))
                        }
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ))}
              </section>
            </>
          )}
          {settings.data.role === "owner" && (
            <>
              <Editor
                title="Update membership"
                fields={[
                  ["membershipId", "Membership ID", "number"],
                  [
                    "role",
                    "Role",
                    "text",
                    "member",
                    ["member", "viewer", "manager"],
                  ],
                  [
                    "status",
                    "Status",
                    "text",
                    "active",
                    ["active", "disabled"],
                  ],
                ]}
                submit={(d) =>
                  mutate(base + `/members/${d["membershipId"]}`, d, "PATCH")
                }
              />
              <Editor
                title="Transfer ownership"
                fields={[["membershipId", "New owner membership ID", "number"]]}
                submit={(d) => mutate(base + "/transfer-owner", d)}
              />
              <Editor
                title="Request business type change"
                fields={[["businessType", "Requested business type", "text"]]}
                submit={(d) => mutate(base + "/type-request", d)}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}

function Timeline({ tasks }: { tasks: Summary["timeline"] }) {
  const dated = tasks.filter((t) => t.start_date && t.due_date);
  if (!dated.length)
    return (
      <p className="mt-4 text-sm">
        Add start and due dates to see the Gantt timeline.
      </p>
    );
  const stamp = (date: string) => Date.parse(date + "T00:00:00Z");
  const first = Math.min(...dated.map((t) => stamp(t.start_date!)));
  const last = Math.max(...dated.map((t) => stamp(t.due_date!)));
  const duration = Math.max(86400000, last - first + 86400000);
  return (
    <div className="mt-5 overflow-x-auto" aria-label="Gantt timeline">
      <div className="min-w-[620px] space-y-3">
        <p className="text-right text-xs text-muted-foreground">
          {new Date(first).toISOString().slice(0, 10)} to{" "}
          {new Date(last).toISOString().slice(0, 10)}
        </p>
        {dated.map((t) => (
          <div
            key={t.id}
            className="grid grid-cols-[220px_1fr] items-center gap-4"
          >
            <span className="truncate text-sm" title={t.title}>
              {t.title}
            </span>
            <div className="h-6 rounded bg-muted">
              <div
                className="h-6 min-w-1 rounded bg-primary"
                role="img"
                aria-label={`${t.title}: ${t.start_date} to ${t.due_date}, ${t.status}`}
                style={{
                  marginLeft: `${(100 * (stamp(t.start_date!) - first)) / duration}%`,
                  width: `${(100 * (stamp(t.due_date!) - stamp(t.start_date!) + 86400000)) / duration}%`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
