import { type NextRequest } from "next/server";
import { proxyAdminRequest } from "@/app/api/_lib/proxyAdminRequest";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return proxyAdminRequest(request, ["publications"]);
}

export async function POST(request: NextRequest) {
  return proxyAdminRequest(request, ["publications"]);
}

export async function PUT(request: NextRequest) {
  return proxyAdminRequest(request, ["publications"]);
}

export async function PATCH(request: NextRequest) {
  return proxyAdminRequest(request, ["publications"]);
}

export async function DELETE(request: NextRequest) {
  return proxyAdminRequest(request, ["publications"]);
}
