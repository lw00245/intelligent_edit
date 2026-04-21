import { NextResponse } from "next/server";
import { listRoleTaskItems } from "@/lib/role-task-cache";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    items: listRoleTaskItems(),
  });
}
