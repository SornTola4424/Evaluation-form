import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://localhost:8000/api/v1";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { username, password } = body;

    if (!username || !password) {
      return NextResponse.json(
        { success: false, error: { message: "Username and password are required" } },
        { status: 400 }
      );
    }

    const backendRes = await fetch(`${BACKEND_URL}/auth/login/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const rawText = await backendRes.text();
    let data: Record<string, unknown> = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = { detail: rawText || "Unexpected response from authentication server" };
    }

    if (!backendRes.ok) {
      const errMsg =
        typeof data?.error === "string"
          ? data.error
          : (data?.error as { message?: string } | undefined)?.message ||
            (typeof data?.detail === "string" ? data.detail : null) ||
            "Invalid login credentials";
      return NextResponse.json(
        {
          success: false,
          error: { message: errMsg },
        },
        { status: backendRes.status }
      );
    }

    const { access, refresh, user } = data as { access: string; refresh: string; user: unknown };

    const response = NextResponse.json({
      success: true,
      user,
    });

    const isProd = process.env.NODE_ENV === "production";

    // Set Access Token (1 hour)
    response.cookies.set("access_token", access, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60, // 1 hour
    });

    // Set Refresh Token (7 days)
    response.cookies.set("refresh_token", refresh, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return response;
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: { message: err instanceof Error ? err.message : "Internal login error" },
      },
      { status: 500 }
    );
  }
}
