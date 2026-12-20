import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://localhost:8000/api/v1";

async function handleProxy(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  const rawPath = path.join("/").replace(/^\/+|\/+$/g, "");
  // If the path already has a leading 'v1/', strip it since BACKEND_URL includes /api/v1
  const cleanPath = rawPath.startsWith("v1/") ? rawPath.slice(3) : (rawPath === "v1" ? "" : rawPath);
  const searchParams = request.nextUrl.searchParams.toString();
  const targetUrl = `${BACKEND_URL}/${cleanPath}/${searchParams ? `?${searchParams}` : ""}`;

  const accessToken = request.cookies.get("access_token")?.value;
  const refreshToken = request.cookies.get("refresh_token")?.value;

  const reqHeaders = new Headers(request.headers);
  reqHeaders.delete("host");

  if (accessToken) {
    reqHeaders.set("Authorization", `Bearer ${accessToken}`);
  }

  const reqBody = request.method !== "GET" && request.method !== "HEAD"
    ? await request.blob()
    : undefined;

  let backendResponse = await fetch(targetUrl, {
    method: request.method,
    headers: reqHeaders,
    body: reqBody,
  });

  let newAccessToken: string | null = null;

  // Auto-refresh token if 401 Unauthorized
  if (backendResponse.status === 401 && refreshToken) {
    try {
      const refreshRes = await fetch(`${BACKEND_URL}/auth/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh: refreshToken }),
      });

      if (refreshRes.ok) {
        const refreshData = await refreshRes.json();
        newAccessToken = refreshData.access;

        reqHeaders.set("Authorization", `Bearer ${newAccessToken}`);
        backendResponse = await fetch(targetUrl, {
          method: request.method,
          headers: reqHeaders,
          body: reqBody,
        });
      }
    } catch {
      // Refresh failed
    }
  }

  // Create response with same body and status
  const responseData = await backendResponse.blob();
  const hasBody = backendResponse.status !== 204 && backendResponse.status !== 304;
  const clientResponse = new NextResponse(hasBody ? responseData : null, {
    status: backendResponse.status,
    statusText: backendResponse.statusText,
    headers: backendResponse.headers,
  });

  // If access token was refreshed, update the client cookie
  if (newAccessToken) {
    clientResponse.cookies.set("access_token", newAccessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60,
    });
  }

  return clientResponse;
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
