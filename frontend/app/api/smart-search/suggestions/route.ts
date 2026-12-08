import { NextRequest, NextResponse } from "next/server";
import { getBackendApiUrl } from "@/app/api/admin/auth/_lib/backend";
import { sanitizeSuggestionText } from "@/app/lib/smartSearchClient";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

export async function GET(req: NextRequest) {
  try {
    const url=req.nextUrl;
    const q=sanitizeSuggestionText(url.searchParams.get("q")||"",200);
    const locale=sanitizeSuggestionText(url.searchParams.get("locale")||"es",5).toLowerCase();
    const destinationCountry=sanitizeSuggestionText(url.searchParams.get("destinationCountry")||"",60);
    const passportCountry=sanitizeSuggestionText(url.searchParams.get("passportCountry")||"",60);
    const backend=getBackendApiUrl();
    if(!backend)return NextResponse.json({ok:false,items:[]},{status:503});
    const params=new URLSearchParams({q,locale,destinationCountry,passportCountry,limit:q?"8":"16",rotate:"0"});
    const upstream=await fetch(backend+"/api/smart-search/suggestions?"+params.toString(),{cache:"no-store",signal:AbortSignal.timeout(10000),redirect:"error"});
    const data=await upstream.json().catch(()=>null);
    if(!upstream.ok||!data?.ok||!Array.isArray(data.items)){
      const headers=new Headers({"Cache-Control":"no-store"});
      const retry=upstream.headers.get("Retry-After");if(retry)headers.set("Retry-After",retry);
      return NextResponse.json({ok:false,items:[]},{status:upstream.ok?502:upstream.status,headers});
    }
    return NextResponse.json(data,{headers:{"Cache-Control":"no-store"}});
  } catch {
    // No random or local catalog fallback: the same eligibility and relevance
    // rules apply everywhere, even if the backend is temporarily unavailable.
    return NextResponse.json({ok:false,items:[]},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
