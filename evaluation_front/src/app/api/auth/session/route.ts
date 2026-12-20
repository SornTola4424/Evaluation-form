import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://localhost:8000/api/v1";

export async function GET(request: NextRequest) {
  const accessToken = request.cookies.get("access_token")?.value;
  const refreshToken = request.cookies.get("refresh_token")?.value;

  if (!accessToken && !refreshToken) {
    return NextResponse.json({ isAuthenticated: false, user: null }, { status: 401 });
  }

  // Helper to fetch user profile with a given token
  async function fetchUser(token: string) {
    return fetch(`${BACKEND_URL}/users/me/`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });
  }

  let userRes = accessToken ? await fetchUser(accessToken) : null;
  let refreshedAccess: string | null = null;

  // If access token is expired/invalid, try refresh
  if ((!userRes || userRes.status === 401) && refreshToken) {
    try {
      const refreshRes = await fetch(`${BACKEND_URL}/auth/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh: refreshToken }),
      });

      if (refreshRes.ok) {
        const refreshData = await refreshRes.json();
        refreshedAccess = refreshData.access;
        userRes = await fetchUser(refreshedAccess!);
      }
    } catch {
      // refresh failed
    }
  }

  if (!userRes || !userRes.ok) {
    const errorRes = NextResponse.json({ isAuthenticated: false, user: null }, { status: 401 });
    errorRes.cookies.set("access_token", "", { maxAge: 0, path: "/" });
    errorRes.cookies.set("refresh_token", "", { maxAge: 0, path: "/" });
    return errorRes;
  }

  const user = await userRes.json();
  const response = NextResponse.json({ isAuthenticated: true, user });

  // If a new access token was minted during refresh, update cookie
  if (refreshedAccess) {
    response.cookies.set("access_token", refreshedAccess, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60,
    });
  }

  return response;
}
