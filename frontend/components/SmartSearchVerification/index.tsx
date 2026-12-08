"use client";

import Link from "next/link";
import { CheckCircle2, Globe, Loader2, MapPin } from "lucide-react";
import { publicationPath } from "@/app/lib/publicationSlug";
import type { SmartSearchPreviewState } from "@/app/hooks/useSmartSearchPreview";

const copy = {
 es: {heading:"Verificación rápida en publicaciones y web oficial",loading:"Analizando...",summary:"Lo que entendí que buscas:",verified:"Confirmado en web oficial",unconfirmed:"Web oficial sin mención directa",address:"Sede/Dir",addressAvailable:"Sede/dirección disponible",addressMissing:"Sin dirección o sede especificada",empty:"No encontramos coincidencias respaldadas para esta búsqueda.",error:"No se pudo completar la verificación. Intenta nuevamente."},
 en: {heading:"Quick verification in listings and official websites",loading:"Analyzing...",summary:"What I understood you are looking for:",verified:"Confirmed on official website",unconfirmed:"No direct mention on official website",address:"Campus/address",addressAvailable:"Address available",addressMissing:"No address specified",empty:"No supported matches found for this search.",error:"Verification could not be completed. Please try again."},
 pt: {heading:"Verificação rápida em publicações e sites oficiais",loading:"Analisando...",summary:"Entendi que você procura:",verified:"Confirmado no site oficial",unconfirmed:"Sem menção direta no site oficial",address:"Sede/endereço",addressAvailable:"Endereço disponível",addressMissing:"Sem endereço especificado",empty:"Nenhuma correspondência comprovada encontrada.",error:"Não foi possível concluir a verificação. Tente novamente."},
 it: {heading:"Verifica rapida negli annunci e siti ufficiali",loading:"Analisi in corso...",summary:"Ho capito che cerchi:",verified:"Confermato sul sito ufficiale",unconfirmed:"Nessuna menzione diretta sul sito ufficiale",address:"Sede/indirizzo",addressAvailable:"Indirizzo disponibile",addressMissing:"Nessun indirizzo specificato",empty:"Nessuna corrispondenza supportata trovata.",error:"Impossibile completare la verifica. Riprova."}
};

export default function SmartSearchVerification({preview,locale,onSelect}:{preview:SmartSearchPreviewState;locale:string;onSelect:()=>void}) {
  const {items:livePreviewItems,wantsAddressOrHq,userGoalSummary,status}=preview;
  if(status==="idle")return null;
  const isLoadingPreview=status==="loading";
  const labels=copy[locale as keyof typeof copy] || copy.es;
  return (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <div className="mb-2 flex items-center justify-between px-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                <span className="flex items-center gap-1.5">
                  {isLoadingPreview ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#14A7B8]" />
                  ) : (
                    <Globe className="h-3.5 w-3.5 text-[#14A7B8]" />
                  )}
                  {labels.heading}
                </span>
                {isLoadingPreview ? (
                  <span className="text-[10px] font-normal normal-case text-slate-400">{labels.loading}</span>
                ) : null}
              </div>

              {status === "error" ? (
                <p className="px-1 text-xs text-slate-500">{labels.error}</p>
              ) : status === "ready" && livePreviewItems.length === 0 ? (
                <p className="px-1 text-xs text-slate-500">{labels.empty}</p>
              ) : null}
              {userGoalSummary ? (
                <div className="mb-2 rounded-lg border border-[#14A7B8]/25 bg-[#F3FCFD] px-2.5 py-1.5 text-[11px] text-[#0E7A89]">
                  <span className="font-semibold">{labels.summary} </span>
                  <span>{userGoalSummary}</span>
                </div>
              ) : null}

              {livePreviewItems.length > 0 ? (
                <div className="space-y-1.5">
                  {livePreviewItems.map((pub) => {
                    const href = publicationPath(
                      pub.id,
                      pub.title,
                      pub.primaryGroupKey === "prestacion" ? "prestaciones" : "publicacion"
                    );
                    const locationLabel = [pub.city, pub.country].filter(Boolean).join(", ");
                    return (
                      <Link
                        key={`prev-${pub.id}`}
                        href={href}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={onSelect}
                        className="flex flex-col gap-1 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 transition hover:border-[#14A7B8]/50 hover:bg-[#F3FCFD]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 line-clamp-1">
                            {pub.title}
                          </span>
                          {locationLabel ? (
                            <span className="shrink-0 text-[10px] font-medium text-slate-500">
                              {locationLabel}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {pub.officialWebStatus === "verified" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200/70">
                              <CheckCircle2 className="h-3 w-3" />
                              {pub.officialWebEvidence || labels.verified}
                            </span>
                          ) : pub.officialWebStatus === "not_confirmed" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 border border-amber-200/70">
                              <Globe className="h-3 w-3" />
                              {pub.officialWebEvidence || labels.unconfirmed}
                            </span>
                          ) : null}

                          {wantsAddressOrHq ? (
                            pub.addressStatus === "verified_in_pub" || pub.addressStatus === "verified_in_web" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF9FB] px-2 py-0.5 text-[10px] font-medium text-[#0E7A89] border border-[#14A7B8]/30">
                                <MapPin className="h-3 w-3" />
                                {pub.addressSummary[0]
                                  ? `${labels.address}: ${pub.addressSummary[0]}`
                                  : labels.addressAvailable}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                <MapPin className="h-3 w-3" />
                                {labels.addressMissing}
                              </span>
                            )
                          ) : null}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
  );
}
