import { type NextRequest } from "next/server";
import { proxyServiceRequest } from "@/app/api/_lib/proxyServiceRequest";

export const dynamic = "force-dynamic";
export const revalidate = 0;
type Context = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, context: Context) {
  const { id } = await context.params;
  return proxyServiceRequest(request, ["provider-portal", "submissions", id]);
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params;
  return proxyServiceRequest(request, ["provider-portal", "submissions", id]);
}
