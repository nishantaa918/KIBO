/**
 * Input validation and HTTP error helpers for KIBO 2.0 API routes.
 * Dependency-free on purpose: every route validates its own payload.
 */

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export function requireString(value: unknown, field: string, max = 120): string {
  if (typeof value !== "string") {
    throw new HttpError(400, `${field} must be text.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new HttpError(400, `${field} is required.`);
  }
  if (trimmed.length > max) {
    throw new HttpError(400, `${field} must be ${max} characters or fewer.`);
  }
  return trimmed;
}

export function requireInt(value: unknown, field: string, min: number, max: number): number {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
      ? Number(value)
      : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new HttpError(400, `${field} must be an integer between ${min} and ${max}.`);
  }
  return parsed;
}

export function requireEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[]
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    throw new HttpError(400, `${field} must be one of: ${allowed.join(", ")}.`);
  }
  return value as T;
}

export async function readJsonObject(req: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

/** Known business errors keep their message; unexpected errors are logged and generalised. */
export function errorResponse(err: unknown, fallbackMessage: string): Response {
  if (err instanceof HttpError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error(fallbackMessage, err);
  return Response.json({ error: fallbackMessage }, { status: 500 });
}
