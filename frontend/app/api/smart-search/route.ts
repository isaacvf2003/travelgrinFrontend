import { NextRequest, NextResponse } from "next/server";
import {
  expandQueryWithAI,
  scrapeWebsiteMiniContext,
  type AIProviderConfig,
} from "@/app/lib/aiSmartSearch";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = String(body?.query ?? body?.q ?? "").trim();
    const websiteUrl = String(body?.websiteUrl ?? "").trim();

    const providerConfig: AIProviderConfig = {
      provider: (body?.provider as AIProviderConfig["provider"]) || undefined,
      apiKey: body?.apiKey ? String(body.apiKey) : undefined,
      model: body?.model ? String(body.model) : undefined,
      baseUrl: body?.baseUrl ? String(body.baseUrl) : undefined,
    };

    const [intent, scrapedWebsiteText] = await Promise.all([
      query ? expandQueryWithAI(query, providerConfig) : Promise.resolve(null),
      websiteUrl ? scrapeWebsiteMiniContext(websiteUrl) : Promise.resolve(""),
    ]);

    return NextResponse.json({
      ok: true,
      intent,
      scrapedWebsiteText: scrapedWebsiteText || undefined,
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message ?? "Error in smart-search agent" },
      { status: 500 }
    );
  }
}
