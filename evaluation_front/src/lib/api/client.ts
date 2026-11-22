/**
 * Client-side and server-side API caller.
 * On client side, calls `/api/proxy/[path]` to ensure access token from httpOnly cookie is attached.
 */

export interface ApiError {
  code: string;
  status_code: number;
  message: string;
  details?: unknown;
}

export class ApiResponseError extends Error {
  error: ApiError;

  constructor(error: ApiError) {
    super(error.message);
    this.name = "ApiResponseError";
    this.error = error;
  }
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  // Normalize endpoint: strip leading slash
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint.slice(1) : endpoint;
  
  // Client requests route through BFF proxy: /api/proxy/[...path]
  const isServer = typeof window === "undefined";
  const baseUrl = isServer
    ? (process.env.BACKEND_INTERNAL_URL || "http://localhost:8000/api/v1")
    : "/api/proxy";

  const url = `${baseUrl}/${cleanEndpoint}`;

  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorData: ApiError = {
      code: "HttpError",
      status_code: response.status,
      message: response.statusText,
    };

    try {
      const data = await response.json();
      if (data?.error) {
        errorData = data.error;
      } else if (data?.detail) {
        errorData.message = data.detail;
      }
    } catch {
      // not JSON
    }

    throw new ApiResponseError(errorData);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}
