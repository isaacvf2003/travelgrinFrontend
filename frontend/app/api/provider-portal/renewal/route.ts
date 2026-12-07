import { type NextRequest } from "next/server";
import { proxyServiceRequest } from "@/app/api/_lib/proxyServiceRequest";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  return proxyServiceRequest(request, ["provider-portal", "renewal"]);
}

export async function POST(request: NextRequest) {
  return proxyServiceRequest(request, ["provider-portal", "renewal"]);
}
