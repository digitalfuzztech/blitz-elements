import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import { realpath, writeFile, unlink, readFile, stat } from "node:fs/promises";
import { relative, isAbsolute, join, basename } from "node:path";
import { fileTypeFromBuffer } from "file-type";
import { Platform } from "./platform.ts";
import { type DomainIdentity, requireRole } from "./domain-policy.ts";
import { rows, transaction, text, type Values } from "./admin-common.ts";
import { ApiError } from "./http.ts";
import { randomHex } from "./crypto.ts";
export function taskDate(data: Record<string, unknown>, key: string) {
  const value = data[key];
  if (value === undefined || value === null || value === "") return null;
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value + "T00:00:00Z")) ||
    new Date(value + "T00:00:00Z").toISOString().slice(0, 10) !== value
  )
    throw new ApiError(422, "validation_failed", "Invalid date.");
  return value;
}
function choice(data: Record<string, unknown>, key: string, allowed: string[]) {
  const value = text(data, key, 40);
  if (!allowed.includes(value))
    throw new ApiError(422, "validation_failed", "Invalid " + key + ".");
  return value;
}
function integer(data: Record<string, unknown>, key: string, max: number) {
  const value = data[key];
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > max
  )
    throw new ApiError(422, "validation_failed", "Invalid " + key + ".");
  return value;
}
async function privateStorage(path: string) {
  const dir = await realpath(path);
  const within = relative(await realpath(process.cwd()), dir);
  if (!within.startsWith("..") && !isAbsolute(within))
    throw new ApiError(
      503,
      "storage_unavailable",
      "Private upload storage is unavailable.",
    );
  return dir;
}
export async function attachmentMime(bytes: Uint8Array) {
  const prefix = Buffer.from(bytes.subarray(0, 16));
  let binary = false;
  if (
    prefix.subarray(0, 5).toString() === "%PDF-" ||
    prefix
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255)
  )
    binary = true;
  if (binary) {
    try {
      const type = await fileTypeFromBuffer(bytes.subarray(0, 4100));
      if (
        type &&
        ["application/pdf", "image/png", "image/jpeg"].includes(type.mime)
      )
        return type.mime;
    } catch {
      // A malformed binary header is rejected below, never treated as text.
    }
    throw new ApiError(422, "invalid_upload", "Invalid attachment.");
  }
  try {
    if (await fileTypeFromBuffer(bytes.subarray(0, 4100))) throw Error();
    let content: string;
    if (prefix[0] === 255 && prefix[1] === 254)
      content = new TextDecoder("utf-16le", { fatal: true }).decode(bytes);
    else if (prefix[0] === 254 && prefix[1] === 255)
      content = new TextDecoder("utf-16be", { fatal: true }).decode(bytes);
    else {
      try {
        content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        content = new TextDecoder("windows-1252", { fatal: true }).decode(
          bytes,
        );
      }
    }
    if (
      [...content].some((char) => {
        const n = char.charCodeAt(0);
        return (
          n <= 8 ||
          n === 11 ||
          n === 12 ||
          (n >= 14 && n <= 31) ||
          (n >= 127 && n <= 159)
        );
      }) ||
      /<\s*(?:!doctype|\?xml|html|script|svg)\b/i.test(content) ||
      /^\s*(?:#!|<\?php)/.test(content)
    )
      throw Error();
    return "text/plain";
  } catch {
    throw new ApiError(
      422,
      "invalid_upload",
      "Only PDF, PNG, JPEG and plain text attachments are allowed.",
    );
  }
}
// Domain reference port only. The public product release boundary remains closed.
export class TaskManager {
  constructor(
    private c: PoolConnection,
    private platform: Pick<Platform, "authorize">,
    private identity: DomainIdentity,
    private uploadPath: string,
  ) {}
  private async project(business: string, id: string, write = false) {
    const a = await this.platform.authorize("task-manager", business),
      project = (
        await rows(
          this.c,
          "SELECT * FROM be_projects WHERE id=? AND business_id=?",
          [id, business],
        )
      )[0];
    if (!project) throw new ApiError(404, "not_found", "Project not found.");
    if (
      !["owner", "manager"].includes(a.role) &&
      !(
        await rows(
          this.c,
          "SELECT project_id FROM be_project_members WHERE project_id=? AND user_id=?",
          [id, a.user["id"]],
        )
      ).length
    )
      throw new ApiError(
        403,
        "project_access_denied",
        "Project access is not permitted.",
      );
    if (write) requireRole(a.role, ["owner", "manager", "member"]);
    return { ...a, project };
  }
  private async task(business: string, id: string, write = false) {
    await this.platform.authorize("task-manager", business);
    const task = (
      await rows(
        this.c,
        "SELECT * FROM be_tasks WHERE id=? AND business_id=?",
        [id, business],
      )
    )[0];
    if (!task) throw new ApiError(404, "not_found", "Task not found.");
    return {
      ...(await this.project(business, String(task["project_id"]), write)),
      task,
    };
  }
  async projects(business: string, url = new URL("http://localhost/")) {
    const a = await this.platform.authorize("task-manager", business),
      page = Math.max(
        1,
        Math.min(
          10000,
          Number.parseInt(url.searchParams.get("page") ?? "1") || 1,
        ),
      ),
      params: Values = [business];
    let filter = "";
    if (!["owner", "manager"].includes(a.role)) {
      filter =
        " AND EXISTS (SELECT 1 FROM be_project_members pm WHERE pm.project_id=p.id AND pm.user_id=?)";
      params.push(a.user["id"]);
    }
    return {
      projects: await rows(
        this.c,
        "SELECT p.* FROM be_projects p WHERE p.business_id=?" +
          filter +
          " ORDER BY p.id DESC LIMIT 50 OFFSET " +
          (page - 1) * 50,
        params,
      ),
      page,
    };
  }
  async saveProject(
    business: string,
    data: Record<string, unknown>,
    id: string | null = null,
  ) {
    const a = await this.platform.authorize("task-manager", business, [
      "owner",
      "manager",
    ]);
    if (id) await this.project(business, id, true);
    const name = text(data, "name", 160),
      description = text(data, "description", 10000, false),
      status = choice(data, "status", ["active", "completed", "archived"]),
      start = taskDate(data, "startDate"),
      due = taskDate(data, "dueDate");
    if (start && due && start > due)
      throw new ApiError(
        422,
        "validation_failed",
        "Start date must precede due date.",
      );
    return transaction(this.c, async () => {
      if (id)
        await this.c.execute(
          "UPDATE be_projects SET name=?,description=?,status=?,start_date=?,due_date=? WHERE id=? AND business_id=?",
          [name, description, status, start, due, id, business],
        );
      else {
        const [created] = await this.c.execute<ResultSetHeader>(
          "INSERT INTO be_projects(business_id,name,description,status,start_date,due_date,created_by) VALUES (?,?,?,?,?,?,?)",
          [business, name, description, status, start, due, a.user["id"]],
        );
        id = String(created.insertId);
        await this.c.execute(
          "INSERT INTO be_project_members(project_id,user_id) VALUES (?,?)",
          [id, a.user["id"]],
        );
      }
      await this.identity.audit(
        "project_saved",
        String(a.user["id"]),
        business,
        "task-manager",
        id,
      );
      return { id };
    });
  }
  async projectMember(
    business: string,
    project: string,
    data: Record<string, unknown>,
  ) {
    const a = await this.project(business, project, true);
    requireRole(a.role, ["owner", "manager"]);
    const user = text(data, "userId", 20);
    if (
      !(
        await rows(
          this.c,
          "SELECT id FROM be_product_memberships WHERE user_id=? AND business_id=? AND product_code='task-manager' AND status='active'",
          [user, business],
        )
      ).length
    )
      throw new ApiError(
        422,
        "invalid_assignee",
        "Select an active product member.",
      );
    await this.c.execute(
      "INSERT IGNORE INTO be_project_members(project_id,user_id) VALUES (?,?)",
      [project, user],
    );
    await this.identity.audit(
      "project_member_added",
      String(a.user["id"]),
      business,
      "task-manager",
      project,
    );
    return { message: "Project member added." };
  }
  async tasks(business: string, url = new URL("http://localhost/")) {
    const a = await this.platform.authorize("task-manager", business),
      params: Values = [business];
    let where = "t.business_id=?";
    if (!["owner", "manager"].includes(a.role)) {
      where +=
        " AND EXISTS (SELECT 1 FROM be_project_members pm WHERE pm.project_id=t.project_id AND pm.user_id=?)";
      params.push(a.user["id"]);
    }
    for (const [key, column] of Object.entries({
      projectId: "project_id",
      status: "status",
      priority: "priority",
      assigneeId: "assignee_id",
    })) {
      const value = url.searchParams.get(key);
      if (value) {
        where += " AND t." + column + "=?";
        params.push(value.slice(0, 40));
      }
    }
    if (url.searchParams.get("search")) {
      where += " AND t.title LIKE ?";
      params.push("%" + url.searchParams.get("search")!.slice(0, 100) + "%");
    }
    const sort =
        url.searchParams.get("sort") === "due"
          ? "t.due_date ASC,t.id DESC"
          : url.searchParams.get("sort") === "priority"
            ? "t.priority ASC,t.id DESC"
            : "t.id DESC",
      page = Math.max(
        1,
        Math.min(
          10000,
          Number.parseInt(url.searchParams.get("page") ?? "1") || 1,
        ),
      );
    return {
      tasks: await rows(
        this.c,
        "SELECT t.*,p.name AS project_name,u.name AS assignee_name FROM be_tasks t JOIN be_projects p ON p.id=t.project_id LEFT JOIN be_users u ON u.id=t.assignee_id WHERE " +
          where +
          " ORDER BY " +
          sort +
          " LIMIT 50 OFFSET " +
          (page - 1) * 50,
        params,
      ),
      page,
    };
  }
  async detail(business: string, id: string) {
    const a = await this.task(business, id);
    return {
      task: a.task,
      comments: await rows(
        this.c,
        "SELECT c.id,c.body,c.created_at,u.name FROM be_comments c JOIN be_users u ON u.id=c.user_id WHERE c.task_id=? ORDER BY c.id LIMIT 200",
        [id],
      ),
      attachments: await rows(
        this.c,
        "SELECT id,original_name,mime_type,size_bytes FROM be_attachments WHERE task_id=?",
        [id],
      ),
      activity: await rows(
        this.c,
        "SELECT event,created_at FROM be_audit_events WHERE resource_id=? AND business_id=? AND product_code='task-manager' AND event LIKE 'task_%' ORDER BY id DESC LIMIT 100",
        [id, business],
      ),
      dependencies: await rows(
        this.c,
        "SELECT depends_on_id FROM be_task_dependencies WHERE task_id=?",
        [id],
      ),
    };
  }
  async saveTask(
    business: string,
    data: Record<string, unknown>,
    id: string | null = null,
  ) {
    const existing = id ? await this.task(business, id, true) : null,
      project = existing
        ? String(existing.task["project_id"])
        : text(data, "projectId", 20),
      a = await this.project(business, project, true);
    if (
      existing &&
      !["owner", "manager"].includes(a.role) &&
      String(existing.task["assignee_id"]) !== String(a.user["id"]) &&
      String(existing.task["created_by"]) !== String(a.user["id"])
    )
      throw new ApiError(
        403,
        "task_write_denied",
        "Only assigned members or task creators may update this task.",
      );
    const title = text(data, "title", 200),
      description = text(data, "description", 10000, false),
      status = choice(data, "status", [
        "todo",
        "in_progress",
        "blocked",
        "done",
      ]),
      priority = choice(data, "priority", ["low", "normal", "high", "urgent"]),
      assignee = text(data, "assigneeId", 20, false) || null,
      parent = text(data, "parentId", 20, false) || null,
      hours = integer(data, "estimateHours", 100000),
      start = taskDate(data, "startDate"),
      due = taskDate(data, "dueDate");
    if (start && due && start > due)
      throw new ApiError(
        422,
        "validation_failed",
        "Start date must precede due date.",
      );
    if (
      assignee &&
      !(
        await rows(
          this.c,
          "SELECT pm.user_id FROM be_project_members pm JOIN be_product_memberships m ON m.user_id=pm.user_id WHERE pm.project_id=? AND pm.user_id=? AND m.business_id=? AND m.product_code='task-manager' AND m.status='active'",
          [project, assignee, business],
        )
      ).length
    )
      throw new ApiError(
        422,
        "invalid_assignee",
        "Assignee must be an active project and product member.",
      );
    if (
      (!existing &&
        assignee &&
        !["owner", "manager"].includes(a.role) &&
        assignee !== String(a.user["id"])) ||
      (existing &&
        !["owner", "manager"].includes(a.role) &&
        assignee !==
          (existing.task["assignee_id"] === null
            ? null
            : String(existing.task["assignee_id"])))
    )
      throw new ApiError(
        403,
        "task_assignment_denied",
        "Managers assign tasks.",
      );
    if (
      parent &&
      (parent === id ||
        !(
          await rows(
            this.c,
            "SELECT id FROM be_tasks WHERE id=? AND project_id=? AND business_id=? AND parent_id IS NULL",
            [parent, project, business],
          )
        ).length)
    )
      throw new ApiError(
        422,
        "invalid_parent",
        "Select a root task in the same project.",
      );
    if (
      id &&
      parent &&
      (
        await rows(
          this.c,
          "SELECT id FROM be_tasks WHERE parent_id=? LIMIT 1",
          [id],
        )
      ).length
    )
      throw new ApiError(
        422,
        "invalid_parent",
        "A parent task cannot become a subtask.",
      );
    return transaction(this.c, async () => {
      if (id)
        await this.c.execute(
          "UPDATE be_tasks SET parent_id=?,title=?,description=?,status=?,priority=?,assignee_id=?,start_date=?,due_date=?,estimate_hours=?,updated_at=UTC_TIMESTAMP() WHERE id=? AND business_id=?",
          [
            parent,
            title,
            description,
            status,
            priority,
            assignee,
            start,
            due,
            hours,
            id,
            business,
          ],
        );
      else {
        const [created] = await this.c.execute<ResultSetHeader>(
          "INSERT INTO be_tasks(project_id,business_id,parent_id,title,description,status,priority,assignee_id,start_date,due_date,estimate_hours,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
          [
            project,
            business,
            parent,
            title,
            description,
            status,
            priority,
            assignee,
            start,
            due,
            hours,
            a.user["id"],
          ],
        );
        id = String(created.insertId);
      }
      await this.identity.audit(
        "task_saved",
        String(a.user["id"]),
        business,
        "task-manager",
        id,
      );
      if (assignee)
        await this.c.execute(
          "INSERT INTO be_notifications(user_id,business_id,product_code,message) VALUES (?,?,'task-manager',?)",
          [assignee, business, "A task assigned to you was updated."],
        );
      return { id };
    });
  }
  async comment(business: string, id: string, data: Record<string, unknown>) {
    const a = await this.task(business, id, true);
    await this.c.execute(
      "INSERT INTO be_comments(task_id,user_id,body) VALUES (?,?,?)",
      [id, a.user["id"], text(data, "body", 5000)],
    );
    await this.identity.audit(
      "task_commented",
      String(a.user["id"]),
      business,
      "task-manager",
      id,
    );
    return { message: "Comment added." };
  }
  async summary(business: string) {
    const a = await this.platform.authorize("task-manager", business),
      params: Values = [business];
    let scope = "";
    if (!["owner", "manager"].includes(a.role)) {
      scope =
        " AND EXISTS (SELECT 1 FROM be_project_members pm WHERE pm.project_id=t.project_id AND pm.user_id=?)";
      params.push(a.user["id"]);
    }
    return {
      statuses: await rows(
        this.c,
        "SELECT t.status,COUNT(*) AS count FROM be_tasks t WHERE t.business_id=?" +
          scope +
          " GROUP BY t.status",
        params,
      ),
      workload: await rows(
        this.c,
        "SELECT u.name,COUNT(*) AS tasks,SUM(t.estimate_hours) AS hours FROM be_tasks t LEFT JOIN be_users u ON u.id=t.assignee_id WHERE t.business_id=? AND t.status<>'done'" +
          scope +
          " GROUP BY t.assignee_id,u.name",
        params,
      ),
      timeline: await rows(
        this.c,
        "SELECT t.id,t.title,t.start_date,t.due_date,t.status FROM be_tasks t WHERE t.business_id=?" +
          scope +
          " ORDER BY t.due_date LIMIT 200",
        params,
      ),
      notifications: await rows(
        this.c,
        "SELECT id,message,read_at,created_at FROM be_notifications WHERE user_id=? AND business_id=? AND product_code='task-manager' ORDER BY id DESC LIMIT 50",
        [a.user["id"], business],
      ),
    };
  }
  async upload(business: string, id: string, file: File) {
    const a = await this.task(business, id, true);
    await this.identity.throttle("upload");
    if (!(file instanceof File) || file.size > 5 * 1024 * 1024)
      throw new ApiError(
        422,
        "invalid_upload",
        "Upload a file no larger than 5 MB.",
      );
    const bytes = new Uint8Array(await file.arrayBuffer()),
      mime = await attachmentMime(bytes),
      dir = await privateStorage(this.uploadPath),
      storage = randomHex();
    let name = basename(file.name.replaceAll("\\", "/")).replace(
      /[^\p{L}\p{N} ._-]/gu,
      "_",
    );
    while (Buffer.byteLength(name) > 160)
      name = Array.from(name).slice(0, -1).join("");
    name ||= "attachment";
    const path = join(dir, storage);
    await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
    try {
      await this.c.execute(
        "INSERT INTO be_attachments(task_id,user_id,original_name,storage_name,mime_type,size_bytes) VALUES (?,?,?,?,?,?)",
        [id, a.user["id"], name, storage, mime, file.size],
      );
    } catch (e) {
      await unlink(path);
      throw e;
    }
    return { message: "Attachment uploaded." };
  }
  async dependency(
    business: string,
    id: string,
    data: Record<string, unknown>,
  ) {
    const a = await this.task(business, id, true);
    requireRole(a.role, ["owner", "manager"]);
    const target = text(data, "dependsOnId", 20),
      b = await this.task(business, target);
    if (
      id === target ||
      String(b.task["project_id"]) !== String(a.task["project_id"])
    )
      throw new ApiError(
        422,
        "invalid_dependency",
        "Choose another task in the same project.",
      );
    return transaction(this.c, async () => {
      await rows(this.c, "SELECT id FROM be_projects WHERE id=? FOR UPDATE", [
        a.task["project_id"],
      ]);
      const edges = await rows(
        this.c,
        "SELECT d.task_id,d.depends_on_id FROM be_task_dependencies d JOIN be_tasks t ON t.id=d.task_id WHERE t.project_id=? LIMIT 2001",
        [a.task["project_id"]],
      );
      if (edges.length > 2000)
        throw new ApiError(
          422,
          "dependency_limit",
          "Project dependency limit reached.",
        );
      const queue = [target],
        seen = new Set<string>();
      while (queue.length) {
        const current = queue.pop()!;
        if (current === id)
          throw new ApiError(
            422,
            "dependency_cycle",
            "This dependency would create a cycle.",
          );
        if (seen.has(current)) continue;
        seen.add(current);
        for (const edge of edges)
          if (String(edge["task_id"]) === current)
            queue.push(String(edge["depends_on_id"]));
      }
      await this.c.execute(
        "INSERT IGNORE INTO be_task_dependencies(task_id,depends_on_id) VALUES (?,?)",
        [id, target],
      );
      await this.identity.audit(
        "task_dependency_added",
        String(a.user["id"]),
        business,
        "task-manager",
        id,
      );
      return { message: "Dependency added." };
    });
  }
  async download(business: string, id: string) {
    await this.platform.authorize("task-manager", business);
    const file = (
      await rows(this.c, "SELECT * FROM be_attachments WHERE id=?", [id])
    )[0];
    if (!file) throw new ApiError(404, "not_found", "Attachment not found.");
    await this.task(business, String(file["task_id"]));
    if (!/^[a-f0-9]{64}$/.test(String(file["storage_name"])))
      throw new ApiError(404, "not_found", "Attachment unavailable.");
    const dir = await privateStorage(this.uploadPath),
      path = await realpath(join(dir, String(file["storage_name"]))),
      within = relative(dir, path);
    if (within.startsWith("..") || isAbsolute(within))
      throw new ApiError(404, "not_found", "Attachment unavailable.");
    const info = await stat(path);
    if (!info.isFile())
      throw new ApiError(404, "not_found", "Attachment unavailable.");
    return new Response(await readFile(path), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition":
          "attachment; filename*=UTF-8''" +
          encodeURIComponent(String(file["original_name"])),
        "Content-Length": String(info.size),
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
}
