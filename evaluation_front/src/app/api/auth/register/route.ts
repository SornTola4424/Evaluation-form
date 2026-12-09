import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://localhost:8000/api/v1";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { username, email, password, first_name, last_name, phone, user_type } = body;

    if (!username || !email || !password) {
      return NextResponse.json(
        { success: false, error: { message: "Username, email, and password are required" } },
        { status: 400 }
      );
    }

    const backendRes = await fetch(`${BACKEND_URL}/auth/register/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username,
        email,
        password,
        first_name: first_name || "",
        last_name: last_name || "",
        phone: phone || "",
        user_type: user_type || "STAFF",
      }),
    });

    const rawText = await backendRes.text();
    let data: Record<string, unknown> = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = { detail: rawText || "Unexpected response from registration server" };
    }

    if (!backendRes.ok) {
      let errMessage = "Registration failed";
      if (typeof data.error === "string") {
        errMessage = data.error;
      } else if (typeof data.detail === "string") {
        errMessage = data.detail;
      } else if (data.details && typeof data.details === "object") {
        const detailsObj = data.details as Record<string, unknown>;
        const firstKey = Object.keys(detailsObj)[0];
        const val = detailsObj[firstKey];
        errMessage = Array.isArray(val) ? `${firstKey}: ${val[0]}` : String(val);
      } else if (Object.keys(data).length > 0) {
        const firstKey = Object.keys(data)[0];
        const val = data[firstKey];
        errMessage = Array.isArray(val) ? `${firstKey}: ${val[0]}` : String(val);
      }
      return NextResponse.json(
        {
          success: false,
          error: { message: errMessage },
        },
        { status: backendRes.status }
      );
    }

    const { access, refresh, user } = data as { access?: string; refresh?: string; user?: unknown };

    const response = NextResponse.json({
      success: true,
      user,
    });

    const isProd = process.env.NODE_ENV === "production";

    if (access) {
      response.cookies.set("access_token", access, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60, // 1 hour
      });
    }

    if (refresh) {
      response.cookies.set("refresh_token", refresh, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7, // 7 days
      });
    }

    return response;
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: { message: err instanceof Error ? err.message : "Internal registration error" },
      },
      { status: 500 }
    );
  }
}
