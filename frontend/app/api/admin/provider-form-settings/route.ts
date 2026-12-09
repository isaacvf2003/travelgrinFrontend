import { type NextRequest } from "next/server";
import { proxyAdminRequest } from "@/app/api/_lib/proxyAdminRequest";
export const dynamic="force-dynamic";
export function GET(req:NextRequest){return proxyAdminRequest(req,["provider-form-settings"])}
export function PUT(req:NextRequest){if(Number(req.headers.get("content-length")||0)>64000)return Response.json({ok:false,error:"Configuración demasiado grande."},{status:413});return proxyAdminRequest(req,["provider-form-settings"])}
