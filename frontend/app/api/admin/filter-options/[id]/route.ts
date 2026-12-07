import { type NextRequest } from "next/server";
import { proxyAdminRequest } from "@/app/api/_lib/proxyAdminRequest";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params;
  return proxyAdminRequest(request, ["filter-options", id]);
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params;
  return proxyAdminRequest(request, ["filter-options", id]);
}
