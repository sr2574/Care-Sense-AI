export type UserRole = "admin" | "doctor" | "receptionist" | "patient";
export type SupportedLocale = "en" | "hi" | "bn";

export interface UserProfile {
  id: string;
  hospital_id: string;
  email: string;
  full_name: string;
  preferred_locale: SupportedLocale;
  is_active: boolean;
  mfa_enabled: boolean;
  roles: UserRole[];
  created_at: string;
}

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    trace_id?: string;
  };
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  traceId?: string;

  constructor(status: number, code: string, message: string, traceId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.traceId = traceId;
  }
}

export function getApiBaseUrl(): string {
  // Server-side Vercel Functions / RSC: prefer runtime service binding API_URL.
  if (typeof window === "undefined") {
    if (process.env.API_URL) {
      const base = process.env.API_URL.endsWith("/")
        ? process.env.API_URL
        : `${process.env.API_URL}/`;
      return new URL("api/v1", base).toString().replace(/\/$/, "");
    }
    return (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1").replace(/\/$/, "");
  }

  // Browser: use explicit override when set, otherwise same-origin /api/v1 routed to `api` service.
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  }
  return "/api/v1";
}

export const API_BASE_URL = getApiBaseUrl();

export function inferActiveRoleFromBrowser(): UserRole {
  if (typeof window === "undefined") return "patient";
  const path = window.location.pathname;
  if (path.includes("/admin")) return "admin";
  if (path.includes("/doctor")) return "doctor";
  if (path.includes("/receptionist")) return "receptionist";
  return "patient";
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { role?: UserRole } = {}
): Promise<T> {
  const { role, headers, body, ...rest } = options;
  const activeRole = role ?? inferActiveRoleFromBrowser();
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...rest,
    body,
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      "X-CareSense-Role": activeRole,
      ...headers,
    },
  });

  if (!response.ok) {
    let payload: ApiErrorPayload = {};
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      // Preserve fallback HTTP status metadata.
    }
    throw new ApiClientError(
      response.status,
      payload.error?.code ?? `HTTP_${response.status}`,
      payload.error?.message ?? "Request failed.",
      payload.error?.trace_id
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function apiFetchBlobUrl(
  path: string,
  role: UserRole,
  signal?: AbortSignal
): Promise<string> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    signal,
    headers: { "X-CareSense-Role": role },
  });
  if (!response.ok) {
    throw new ApiClientError(response.status, `HTTP_${response.status}`, "Failed to load protected file.");
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export function getRoleDashboardPath(roles: UserRole[]): string {
  if (roles.includes("admin")) return "/admin";
  if (roles.includes("doctor")) return "/doctor";
  if (roles.includes("receptionist")) return "/receptionist";
  return "/patient";
}
