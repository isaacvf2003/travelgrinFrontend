import { forwardAdminPost } from "@/app/api/admin/_lib/aiProxy";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return forwardAdminPost(req, "/api/admin/ai-scrape-publications");
}
