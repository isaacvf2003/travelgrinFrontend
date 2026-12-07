import { type NextRequest } from "next/server";
import { proxyAdminRequest } from "@/app/api/_lib/proxyAdminRequest";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return proxyAdminRequest(request, ["filter-options"]);
}

export async function DELETE(request: NextRequest) {
  return proxyAdminRequest(request, ["filter-options"]);
}
