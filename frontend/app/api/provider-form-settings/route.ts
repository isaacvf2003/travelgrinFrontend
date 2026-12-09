import { forwardApiRequest, missingBackendResponse } from "@/app/api/admin/auth/_lib/backend";
export const dynamic="force-dynamic";
export async function GET(){
  try{const res=await forwardApiRequest("/api/provider-form-settings",{method:"GET",redirect:"manual"});if(!res)return missingBackendResponse();return new Response(await res.text(),{status:res.status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
  catch{return Response.json({ok:false},{status:503})}
}
