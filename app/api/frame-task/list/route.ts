import { NextResponse } from "next/server";
import { listFrameTaskItems } from "@/lib/frame-task-cache";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    items: listFrameTaskItems(),
  });
}
