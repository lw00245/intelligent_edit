const DEFAULT_UPSTREAM = "http://localhost:8000";

function getUpstreamBase() {
  return process.env.ANIMATE_TASK_API_BASE?.trim() || DEFAULT_UPSTREAM;
}

function deepGet(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== "object") return undefined;
  return path.split(".").reduce<unknown>((acc, key) => {
    if (!acc || typeof acc !== "object") return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

function pickTaskId(data: unknown): string | null {
  const candidates = [
    deepGet(data, "task_id"),
    deepGet(data, "taskId"),
    deepGet(data, "id"),
    deepGet(data, "data.task_id"),
    deepGet(data, "data.taskId"),
    deepGet(data, "data.id"),
  ];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export async function submitToPython(payload: unknown) {
  const resp = await fetch(`${getUpstreamBase()}/api/v1/tasks/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  let data: unknown = null;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }

  if (!resp.ok) {
    const detail = typeof data === "object" ? data : { detail: "upstream submit failed" };
    throw new Error(JSON.stringify(detail));
  }

  return {
    upstream: data,
    upstreamTaskId: pickTaskId(data),
  };
}

export async function fetchPythonTaskStatus(taskId: string) {
  const resp = await fetch(`${getUpstreamBase()}/api/v1/tasks/${encodeURIComponent(taskId)}`, {
    method: "GET",
    cache: "no-store",
  });

  let data: unknown = null;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }

  if (!resp.ok) {
    const detail = typeof data === "object" ? data : { detail: "upstream status failed" };
    throw new Error(JSON.stringify(detail));
  }

  return data;
}
