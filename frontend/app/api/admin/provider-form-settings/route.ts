import { NextRequest } from "next/server";
import { proxyAdminRequest } from "@/app/api/_lib/proxyAdminRequest";
export const dynamic="force-dynamic";
export function GET(req:NextRequest){return proxyAdminRequest(req,["provider-form-settings"])}
export async function PUT(req:NextRequest){
  const tooLarge=()=>Response.json({ok:false,error:"Configuración demasiado grande."},{status:413});
  if(Number(req.headers.get("content-length")||0)>64000)return tooLarge();
  if(!req.body)return Response.json({ok:false,error:"Falta configuración."},{status:400});
  const reader=req.body.getReader();const decoder=new TextDecoder();let raw="",bytes=0;
  try{while(true){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>64000){await reader.cancel();return tooLarge()}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();}
  catch{return Response.json({ok:false,error:"Solicitud inválida."},{status:400})}
  const headers=new Headers(req.headers);headers.delete("content-length");headers.delete("transfer-encoding");
  return proxyAdminRequest(new NextRequest(req.url,{method:"PUT",headers,body:raw}),["provider-form-settings"]);
}
