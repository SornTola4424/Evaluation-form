import { NextResponse } from "next/server";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://localhost:8000/api/v1";

// The backend serves its health check at /api/health/, outside the versioned API.
const HEALTH_URL = BACKEND_URL.replace(/\/v1\/?$/, "") + "/health/";

export async function GET() {
  try {
    const res = await fetch(HEALTH_URL, { cache: "no-store" });
    return NextResponse.json(await res.json(), { status: res.status });
  } catch {
    return NextResponse.json({ success: false, status: "UNREACHABLE" }, { status: 503 });
  }
}
