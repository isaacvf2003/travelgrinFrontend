"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import toast from "react-hot-toast";
import { Check, CheckCircle2, ChevronDown, FileText, Globe2, ImagePlus, Languages, Link as LinkIcon, Loader2, MapPin, Tag, Upload, UserRound, XCircle } from "lucide-react";
import { useTranslation } from "@/app/hooks/useTranslation";
import { useCountry } from "@/app/context/CountryProvider";
import { RoundedCheckbox } from "../MaterialCheckbox";
import DestinationSelect from "../DestinationSelect";
import MaterialTextarea from "../MaterialTextarea";
import MaterialInputs from "../MaterialInput";
import FloatingAIButton from "../FloatingAIButton";
import ModalAI from "../ModalAI";
import CountryMultiSelect from "../CountryMultiSelect";
import TurnstileWidget from "@/components/TurnstileWidget";
import ProviderWebsiteImport, {type ImportKey} from "./ProviderWebsiteImport";
import ProviderRewrite from "./ProviderRewrite";
import ProviderDescriptionEditor from "./ProviderDescriptionEditor";
import { normalizeProviderLink } from "@/app/lib/providerLinks";
import { canonicalTaxonomy, configuredQuestions, emptyFormConfig, sanitizeFormConfig, providerQuestions, type ProviderFormConfig } from "@/app/lib/providerFormConfig";
import ProviderClassificationAssistant, { type ClassificationSuggestion, type PublicationDraft } from "./ProviderClassificationAssistant";
import PublicationGallery from "@/app/publicacion/[id]/_components/PublicationGallery";
import PublicationSidebarCard from "@/app/publicacion/[id]/_components/PublicationSidebarCard";
import ProviderInfo from "@/app/publicacion/[id]/_components/ProviderInfo";
import RichText from "@/components/RichText";
import { passportDescription, completeDraftDetails, providerExtraNotes } from "@/app/lib/providerDraftPresentation";
import { PlanProvider } from "@/app/buscar/_components/PlanStore";
import PreviewViewport from "./PreviewViewport";
import { uploadImageAsset, type ImageAsset } from "@/app/lib/cloudinaryUpload";

type Props = {
  onClose: () => void;
  preview?: { stage: "intro" | "basic" | "confirm" | "featured" | "review"; config: ProviderFormConfig; mobile?: boolean; device?: "desktop"|"tablet"|"mobile"; onConfigure?: (blockId:string)=>void };
  initialEmail?: string;
  lockEmail?: boolean;
  showMonthlyPlanOption?: boolean;
  visiblePlans?: Array<"basic_free" | "featured" | "monthly">;
  fixedCountry?: string;
  initialPlan?: "basic_free" | "featured" | "monthly";
  preferredPaidPlanType?: "featured_120d" | "featured_monthly";
  requestKind?: "new_publication" | "renew_free" | "renew_featured_120d" | "renew_featured_monthly" | "upgrade_featured_120d" | "upgrade_featured_monthly" | "downgrade_free" | "edit_publication";
  previousPlan?: "basic_free" | "featured" | "monthly";
  sourceServiceId?: string;
  sourcePublicationId?: string;
  publicationChangeMode?: boolean;
  initialData?: Record<string, any> | null;
  resumeMode?: boolean;
  resumeSubmissionId?: string;
  resumePaymentState?: string;
  resumeStatusReason?: string;
  compactPlanCards?: boolean;
  onSubmitted?: (info: { serviceId: string; plan: "basic_free" | "featured" | "monthly" }) => void;
  onPaymentResolved?: (info: { serviceId: string; plan: "featured" | "monthly"; status: "success" | "cancel" | "pending" }) => void;
};
type Category = { id: string; description: string; descriptionI18n?: Record<string,string>|null; blockId?:string|null; taxonomyType: string; isPrimaryCategory?: boolean; visibleInCard?: boolean; isPublicVisible?: boolean; parentId?: string | null };
type FilterOptionLite = { value?: string; label?: string; labelI18n?: Record<string, string> | null };
type FilterGroupLite = { id?:string;key?: string; label?: string; labelI18n?:Record<string,string>|null;type?:string; taxonomyType?: string | null; options?: FilterOptionLite[] };
type SelectOption = { value: string; label: string };
type SelectOptionGroup = { value: string; label: string; children: SelectOption[] };
type Step = "basic" | "featured" | "review";
type ReviewSection = "identity" | "title" | "description" | "included" | "notIncluded" | "classification" | "contact" | "price" | "venue" | "images" | "details";
type PromoValidationState = {
  applied: boolean;
  code: string;
  discountPercent: number;
  customPrice?: number | null;
  durationDays?: number | null;
  scope?: string | null;
  originalAmount: number | null;
  discountedAmount: number | null;
  message: string;
  error: boolean;
};
type PriceBreakdown = {
  baseLabel: string;
  finalLabel: string;
  showStrikethrough: boolean;
};
type FeaturedPricingOption = "featured_120d" | "featured_alternate";
type FeaturedPlanPricing = {
  country: string | null;
  planType?: FeaturedPricingOption | "featured_monthly";
  currency: "ARS" | "USD";
  amount: number;
  durationDays?: number;
};

const FEATURED_PLAN_AMOUNT = Number(process.env.NEXT_PUBLIC_FEATURED_MONTHLY_PRICE ?? 0);

function formatMoneyLabel(amount: number | null, currency: "ARS" | "USD" = "USD") {
  if (amount === 0) return currency === "ARS" ? "$ 0,00" : "US$ 0,00";
  if (!Number.isFinite(Number(amount)) || Number(amount) < 0) return "$ XX";
  return new Intl.NumberFormat("es-AR", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(amount));
}

const OFERENTE_MODAL_TEXT = {
  es: {
    oferente_titulo_publicacion: "* Título de la publicación",
    oferente_toast_titulo: "Completá el título de la publicación",
    oferente_nombre_perfil: "* Nombre de tu perfil o marca",
    oferente_categoria_placeholder: "* ¿En qué categoría encaja tu propuesta?",
    oferente_destino_label: "* País destino que aplica tu propuesta",
    oferente_idiomas_placeholder: "* Idiomas que te comunicas",
    oferente_email_label: "* Tu email de contacto con Travelgrin",
    oferente_aceptar_terminos: "* Aceptar términos y condiciones",
    oferente_publicacion_basica: "Publicación Básica (gratis)",
    oferente_publicacion_destacada: "Publicación Destacada",
    oferente_plan_visible_listado: "Visible en el listado general",
    oferente_plan_duracion_60: "Duración 60 días",
    oferente_plan_descripcion_breve: "Descripción breve",
    oferente_plan_link_contacto: "1 link contacto",
    oferente_featured_item_results: "Aparece primero en resultados",
    oferente_featured_item_duration: "Duración 120 días",
    oferente_featured_item_badge: "Sello destacado",
    oferente_featured_item_description: "Descripción ampliada",
    oferente_featured_item_links: "Varios link de contacto",
    oferente_featured_item_languages: "Disponible en 4 idiomas",
    oferente_featured_item_gallery: "Galería hasta 5 imágenes",
    oferente_publicar_gratis: "Publicar Gratis",
    oferente_continuar_destacado: "Continuar con destacado",
    oferente_codigo_promocional: "Código promocional",
    oferente_destacado_intro: "Completá más información para destacarte y aumentar tus consultas. No se borra nada de lo que ya cargaste.",
    oferente_destacado_heading: "Completá más información para destacar y aumentar tus consultas",
    oferente_logo_label: "Foto o logo del perfil",
    oferente_tipo_perfil: "Tipo de perfil",
    oferente_seleccionar_imagen: "Seleccionar imagen",
    oferente_ninguna_imagen: "Ninguna imagen seleccionada",
    oferente_sede: "Sede principal del oferente",
    oferente_pais_sede: "País de la sede principal",
    oferente_ciudad_sede: "Ciudad de la sede principal",
    oferente_url_maps: "URL de Google Maps",
    oferente_imagenes_servicio: "Imágenes del servicio (hasta 5)",
    oferente_elegir_imagenes: "Elegir imágenes",
    oferente_limite_imagenes: "Seleccioná únicamente la cantidad restante; el límite es estricto de 5 imágenes.",
    oferente_sin_imagenes: "Todavía no cargaste imágenes.",
    oferente_pasaportes_label: "¿Para viajeros de qué países querés aparecer?",
    oferente_pasaportes_placeholder: "Si no elegís ninguno, aparece para todos",
    oferente_pasaportes_helper: "Si no elegís países, tu publicación aparece para todos. Si elegís uno o más, solo aparece para esos pasaportes.",
    oferente_incluye_placeholder: "* ¿Qué incluye tu servicio o qué te diferencia?",
    oferente_no_incluye_placeholder: "¿Qué no incluye o qué debe tener en cuenta el viajero?",
    oferente_links_contacto: "Links para que el viajero se contacte con usted",
    oferente_anadir_link: "+ Añadir link",
    oferente_link_email_placeholder: "Link o email",
    oferente_precio_moneda: "Precio de tu propuesta por moneda",
    oferente_agregar_moneda: "+ Agregar moneda",
    oferente_moneda: "Moneda",
    oferente_monto: "Monto",
    oferente_quitar: "Quitar",
    oferente_a_convenir: "*A convenir",
    oferente_periodo_precio: "Periodo del precio",
    oferente_periodo_mes: "Por mes",
    oferente_periodo_semana: "Por semana",
    oferente_periodo_dia: "Por día",
    oferente_periodo_anio: "Por año",
    oferente_periodo_unico: "Único",
    oferente_publicar_destacado: "Publicar Destacado",
    oferente_publicar_destacado_gratis: "Publicar Destacado Gratis",
    oferente_destacado_gratis_procesando: "Activando tu publicación destacada gratuita...",
    oferente_destacado_gratis_exito: "¡Publicación destacada gratis activada con éxito!",
    oferente_volver_atras: "Volver atrás",
    oferente_datos_seguros: "Tus datos están seguros.",
    oferente_sin_opciones: "No hay opciones disponibles",
    oferente_servicio_alt: "Servicio",
    oferente_contact_cellphone: "Celular",
    oferente_contact_other: "Otro",
    oferente_toast_nombre: "Completá el nombre de tu perfil o marca",
    oferente_toast_destino: "Elegí un país destino",
    oferente_toast_idioma: "Elegí al menos un idioma",
    oferente_toast_descripcion: "Completá la descripción",
    oferente_toast_web: "Completá el sitio web",
    oferente_toast_terminos: "Debés aceptar términos y condiciones",
    oferente_turnstile_required: "Completa la verificacion.",
    oferente_toast_sede: "Completá el país de tu sede principal",
    oferente_toast_categoria_limite: "Podés elegir hasta 3 subcategorías.",
    oferente_toast_subcategoria_requerida: "Debés seleccionar al menos 1 subcategoría (hasta 3).",
    oferente_toast_revision: "Tu publicación está en revisión",
    oferente_toast_pago_pestana: "Te abrimos una nueva pestaña para completar el pago.",
    oferente_toast_pago_exitoso: "Pago exitoso. Pronto verás la publicación en la web.",
    oferente_toast_pago_cancelado: "Pago no completado o cancelado. Podés intentarlo nuevamente.",
    oferente_toast_nueva_publicacion: "Nueva publicacion enviada. En breve nos pondremos en contacto con usted.",
    oferente_toast_cambios_enviados: "Solicitud de cambios enviada. El admin la revisara antes de actualizar la publicacion.",
    oferente_toast_cambios_error: "No se pudo enviar la solicitud de cambios. Intenta nuevamente.",
    oferente_solicitar_cambios: "Solicitar cambios",
    oferente_toast_imagen_valida: "Subí una imagen válida",
    oferente_toast_imagen_limite: "Podés subir hasta 5 imágenes. Te quedan {remaining}.",
    oferente_toast_imagen_tipo: "Solo se permiten imágenes válidas",
    oferente_toast_comprimir_imagenes: "No se pudieron comprimir las imágenes",
    oferente_promo_aplicar: "Aplicar",
    oferente_promo_empty_code: "Ingresá un código promocional.",
    oferente_promo_invalid: "Código promocional inválido.",
    oferente_promo_partner_only: "Este código promocional aplica solo a partners/intermediarios.",
    oferente_promo_expired: "El código promocional ya venció.",
    oferente_promo_max_uses_reached: "El código promocional ya alcanzó su límite de uso.",
    oferente_promo_already_used_by_user: "Ya has utilizado este código de descuento anteriormente.",
    oferente_promo_inactive: "El código promocional no está activo.",
    oferente_promo_validate_error: "No se pudo validar el código.",
    oferente_promo_applied: "Código aplicado. Descuento: {discount}%.",
    oferente_pago_preparando: "Preparando tu pago...",
    oferente_pago_redirigiendo: "Te estamos llevando al checkout seguro.",
    oferente_pago_completado: "Pago completado correctamente.",
    oferente_pago_no_completado: "El pago no fue completado.",
    oferente_pago_cancelado: "Pago cancelado o no completado. Tus datos siguen guardados para que puedas reintentar.",
    oferente_pago_error: "No se pudo iniciar el pago. Intentá nuevamente.",
    oferente_pago_popup_error: "No se pudo abrir el checkout. Habilitá ventanas emergentes e intentá nuevamente.",
    oferente_pago_verificando: "Verificando el estado del pago...",
    oferente_pago_cancelar_intento: "¿Cerraste o cancelaste el pago? Cancelar intento y volver a editar",
    oferente_pago_continuar_editando: "Continuar editando",
    oferente_opcional: "opcional",
    oferente_sede_helper: "La ciudad y el link de Google Maps son opcionales. Podés completarlos si querés sumar más contexto.",
  },
  en: {
    oferente_titulo_publicacion: "* Publication title",
    oferente_toast_titulo: "Complete the publication title",
    oferente_nombre_perfil: "* Profile or brand name",
    oferente_categoria_placeholder: "* Which category fits your proposal?",
    oferente_destino_label: "* Destination country for your proposal",
    oferente_idiomas_placeholder: "* Languages you communicate in",
    oferente_email_label: "* Your contact email with Travelgrin",
    oferente_aceptar_terminos: "* Accept terms and conditions",
    oferente_publicacion_basica: "Basic Publication (free)",
    oferente_publicacion_destacada: "Featured Publication",
    oferente_plan_visible_listado: "Visible in the general listing",
    oferente_plan_duracion_60: "60-day duration",
    oferente_plan_descripcion_breve: "Brief description",
    oferente_plan_link_contacto: "1 contact link",
    oferente_featured_item_results: "Appears first in results",
    oferente_featured_item_duration: "120-day duration",
    oferente_featured_item_badge: "Featured badge",
    oferente_featured_item_description: "Expanded description",
    oferente_featured_item_links: "Several contact links",
    oferente_featured_item_languages: "Available in 4 languages",
    oferente_featured_item_gallery: "Gallery up to 5 images",
    oferente_publicar_gratis: "Post for Free",
    oferente_continuar_destacado: "Continue with featured",
    oferente_codigo_promocional: "Promo code",
    oferente_destacado_intro: "Complete more information to stand out and increase your inquiries. Nothing you already entered will be deleted.",
    oferente_destacado_heading: "Complete more information to stand out and increase your inquiries",
    oferente_logo_label: "Profile photo or logo",
    oferente_tipo_perfil: "Profile type",
    oferente_seleccionar_imagen: "Select image",
    oferente_ninguna_imagen: "No image selected",
    oferente_sede: "Provider’s main headquarters",
    oferente_pais_sede: "Main headquarters country",
    oferente_ciudad_sede: "Headquarter city",
    oferente_url_maps: "Google Maps URL",
    oferente_imagenes_servicio: "Service images (up to 5)",
    oferente_elegir_imagenes: "Choose images",
    oferente_limite_imagenes: "Select only the remaining amount; the limit is exactly 5 images.",
    oferente_sin_imagenes: "You have not uploaded images yet.",
    oferente_pasaportes_label: "Which travelers' countries do you want to appear for?",
    oferente_pasaportes_placeholder: "If you do not choose any, it appears for everyone",
    oferente_pasaportes_helper: "If you do not choose countries, your publication appears for everyone. If you choose one or more, it only appears for those passports.",
    oferente_incluye_placeholder: "* What does your service include or what makes it different?",
    oferente_no_incluye_placeholder: "What is not included or what should the traveler keep in mind?",
    oferente_links_contacto: "Links so travelers can contact you",
    oferente_anadir_link: "+ Add link",
    oferente_link_email_placeholder: "Link or email",
    oferente_precio_moneda: "Price of your proposal by currency",
    oferente_agregar_moneda: "+ Add currency",
    oferente_moneda: "Currency",
    oferente_monto: "Amount",
    oferente_quitar: "Remove",
    oferente_a_convenir: "*To be agreed",
    oferente_periodo_precio: "Price period",
    oferente_periodo_mes: "Per month",
    oferente_periodo_semana: "Per week",
    oferente_periodo_dia: "Per day",
    oferente_periodo_anio: "Per year",
    oferente_periodo_unico: "One time",
    oferente_publicar_destacado: "Post Featured",
    oferente_publicar_destacado_gratis: "Post Featured for Free",
    oferente_destacado_gratis_procesando: "Activating your free featured publication...",
    oferente_destacado_gratis_exito: "Free featured publication successfully activated!",
    oferente_volver_atras: "Go back",
    oferente_datos_seguros: "Your data is safe.",
    oferente_sin_opciones: "No options available",
    oferente_servicio_alt: "Service",
    oferente_contact_cellphone: "Mobile phone",
    oferente_contact_other: "Other",
    oferente_toast_nombre: "Complete your profile or brand name",
    oferente_toast_destino: "Choose a destination country",
    oferente_toast_idioma: "Choose at least one language",
    oferente_toast_descripcion: "Complete the description",
    oferente_toast_web: "Complete the website",
    oferente_toast_terminos: "You must accept terms and conditions",
    oferente_turnstile_required: "Please complete the verification.",
    oferente_toast_sede: "Select the country of your main headquarters",
    oferente_toast_categoria_limite: "You can choose up to 3 subcategories.",
    oferente_toast_subcategoria_requerida: "You must select at least 1 subcategory (up to 3).",
    oferente_toast_revision: "Your publication is under review",
    oferente_toast_pago_pestana: "We opened a new tab for you to complete the payment.",
    oferente_toast_pago_exitoso: "Payment successful. You will soon see the publication on the website.",
    oferente_toast_pago_cancelado: "Payment not completed or cancelled. You can try again.",
    oferente_toast_nueva_publicacion: "New publication sent. We will contact you shortly.",
    oferente_toast_cambios_enviados: "Change request sent. The admin will review it before updating the publication.",
    oferente_toast_cambios_error: "The change request could not be sent. Please try again.",
    oferente_solicitar_cambios: "Request changes",
    oferente_toast_imagen_valida: "Upload a valid image",
    oferente_toast_imagen_limite: "You can upload up to 5 images. You have {remaining} left.",
    oferente_toast_imagen_tipo: "Only valid images are allowed",
    oferente_toast_comprimir_imagenes: "The images could not be compressed",
    oferente_promo_aplicar: "Apply",
    oferente_promo_empty_code: "Enter a promo code.",
    oferente_promo_invalid: "Invalid promo code.",
    oferente_promo_partner_only: "This promo code applies only to partners/intermediaries.",
    oferente_promo_expired: "This promo code has expired.",
    oferente_promo_max_uses_reached: "This promo code has reached its usage limit.",
    oferente_promo_already_used_by_user: "You have already used this promo code previously.",
    oferente_promo_inactive: "This promo code is not active.",
    oferente_promo_validate_error: "The promo code could not be validated.",
    oferente_promo_applied: "Code applied. Discount: {discount}%.",
    oferente_pago_preparando: "Preparing your payment...",
    oferente_pago_redirigiendo: "Taking you to the secure checkout.",
    oferente_pago_completado: "Payment completed successfully.",
    oferente_pago_no_completado: "The payment was not completed.",
    oferente_pago_cancelado: "Payment cancelled or not completed. Your data remains saved so you can try again.",
    oferente_pago_error: "The payment could not be started. Please try again.",
    oferente_pago_popup_error: "The checkout could not be opened. Enable pop-ups and try again.",
    oferente_pago_verificando: "Checking payment status...",
    oferente_pago_cancelar_intento: "Did you close or cancel the payment? Cancel attempt and continue editing",
    oferente_pago_continuar_editando: "Continue editing",
    oferente_opcional: "optional",
    oferente_sede_helper: "The city and Google Maps link are optional. You can add them if you want to provide more context.",
  },
  pt: {
    oferente_titulo_publicacion: "* Título da publicação",
    oferente_toast_titulo: "Complete o título da publicação",
    oferente_nombre_perfil: "* Nome do seu perfil ou marca",
    oferente_categoria_placeholder: "* Em qual categoria sua proposta se encaixa?",
    oferente_destino_label: "* País de destino da sua proposta",
    oferente_idiomas_placeholder: "* Idiomas em que você se comunica",
    oferente_email_label: "* Seu email de contato com a Travelgrin",
    oferente_aceptar_terminos: "* Aceitar termos e condições",
    oferente_publicacion_basica: "Publicação Básica (grátis)",
    oferente_publicacion_destacada: "Publicação em Destaque",
    oferente_plan_visible_listado: "Visível na listagem geral",
    oferente_plan_duracion_60: "Duração de 60 dias",
    oferente_plan_descripcion_breve: "Descrição breve",
    oferente_plan_link_contacto: "1 link de contato",
    oferente_featured_item_results: "Aparece primeiro nos resultados",
    oferente_featured_item_duration: "Duração de 120 dias",
    oferente_featured_item_badge: "Selo de destaque",
    oferente_featured_item_description: "Descrição ampliada",
    oferente_featured_item_links: "Vários links de contato",
    oferente_featured_item_languages: "Disponível em 4 idiomas",
    oferente_featured_item_gallery: "Galeria de até 5 imagens",
    oferente_publicar_gratis: "Publicar Grátis",
    oferente_continuar_destacado: "Continuar com destaque",
    oferente_codigo_promocional: "Código promocional",
    oferente_destacado_intro: "Complete mais informações para se destacar e aumentar suas consultas. Nada do que você já preencheu será apagado.",
    oferente_destacado_heading: "Complete mais informações para se destacar e aumentar suas consultas",
    oferente_logo_label: "Foto ou logo do perfil",
    oferente_tipo_perfil: "Tipo de perfil",
    oferente_seleccionar_imagen: "Selecionar imagem",
    oferente_ninguna_imagen: "Nenhuma imagem selecionada",
    oferente_sede: "Sede principal do ofertante",
    oferente_pais_sede: "País da sede principal",
    oferente_ciudad_sede: "Cidade da sede principal",
    oferente_url_maps: "URL do Google Maps",
    oferente_imagenes_servicio: "Imagens do serviço (até 5)",
    oferente_elegir_imagenes: "Escolher imagens",
    oferente_limite_imagenes: "Selecione apenas a quantidade restante; o limite é exatamente 5 imagens.",
    oferente_sin_imagenes: "Você ainda não carregou imagens.",
    oferente_pasaportes_label: "Para viajantes de quais países você quer aparecer?",
    oferente_pasaportes_placeholder: "Se não escolher nenhum, aparece para todos",
    oferente_pasaportes_helper: "Se não escolher países, sua publicação aparece para todos. Se escolher um ou mais, aparece apenas para esses passaportes.",
    oferente_incluye_placeholder: "* O que seu serviço inclui ou o que o diferencia?",
    oferente_no_incluye_placeholder: "O que não inclui ou o que o viajante deve considerar?",
    oferente_links_contacto: "Links para que o viajante entre em contato com você",
    oferente_anadir_link: "+ Adicionar link",
    oferente_link_email_placeholder: "Link ou email",
    oferente_precio_moneda: "Preço da sua proposta por moeda",
    oferente_agregar_moneda: "+ Adicionar moeda",
    oferente_moneda: "Moeda",
    oferente_monto: "Valor",
    oferente_quitar: "Remover",
    oferente_a_convenir: "*A combinar",
    oferente_periodo_precio: "Período do preço",
    oferente_periodo_mes: "Por mês",
    oferente_periodo_semana: "Por semana",
    oferente_periodo_dia: "Por dia",
    oferente_periodo_anio: "Por ano",
    oferente_periodo_unico: "Único",
    oferente_publicar_destacado: "Publicar em Destaque",
    oferente_publicar_destacado_gratis: "Publicar em Destaque Grátis",
    oferente_destacado_gratis_procesando: "Ativando sua publicação destacada gratuita...",
    oferente_destacado_gratis_exito: "Publicação destacada gratuita ativada com sucesso!",
    oferente_volver_atras: "Voltar",
    oferente_datos_seguros: "Seus dados estão seguros.",
    oferente_sin_opciones: "Não há opções disponíveis",
    oferente_servicio_alt: "Serviço",
    oferente_contact_cellphone: "Celular",
    oferente_contact_other: "Outro",
    oferente_toast_nombre: "Complete o nome do seu perfil ou marca",
    oferente_toast_destino: "Escolha um país de destino",
    oferente_toast_idioma: "Escolha pelo menos um idioma",
    oferente_toast_descripcion: "Complete a descrição",
    oferente_toast_web: "Complete o site",
    oferente_toast_terminos: "Você deve aceitar os termos e condições",
    oferente_turnstile_required: "Complete a verificacao.",
    oferente_toast_sede: "Selecione o país da sua sede principal",
    oferente_toast_categoria_limite: "Você pode escolher até 3 subcategorias.",
    oferente_toast_subcategoria_requerida: "Você deve escolher pelo menos 1 subcategoria (até 3).",
    oferente_toast_revision: "Sua publicação está em revisão",
    oferente_toast_pago_pestana: "Abrimos uma nova aba para você concluir o pagamento.",
    oferente_toast_pago_exitoso: "Pagamento realizado com sucesso. Em breve você verá a publicação no site.",
    oferente_toast_pago_cancelado: "Pagamento não concluído ou cancelado. Você pode tentar novamente.",
    oferente_toast_nueva_publicacion: "Nova publicacao enviada. Entraremos em contato em breve.",
    oferente_toast_cambios_enviados: "Solicitacao de alteracoes enviada. O admin vai revisar antes de atualizar a publicacao.",
    oferente_toast_cambios_error: "Nao foi possivel enviar a solicitacao de alteracoes. Tente novamente.",
    oferente_solicitar_cambios: "Solicitar alteracoes",
    oferente_toast_imagen_valida: "Carregue uma imagem válida",
    oferente_toast_imagen_limite: "Você pode carregar até 5 imagens. Restam {remaining}.",
    oferente_toast_imagen_tipo: "Somente imagens válidas são permitidas",
    oferente_toast_comprimir_imagenes: "Não foi possível comprimir as imagens",
    oferente_promo_aplicar: "Aplicar",
    oferente_promo_empty_code: "Insira um código promocional.",
    oferente_promo_invalid: "Código promocional inválido.",
    oferente_promo_partner_only: "Este código promocional se aplica apenas a partners/intermediários.",
    oferente_promo_expired: "Este código promocional expirou.",
    oferente_promo_max_uses_reached: "Este código promocional atingiu seu limite de uso.",
    oferente_promo_already_used_by_user: "Você já utilizou este código de desconto anteriormente.",
    oferente_promo_inactive: "Este código promocional não está ativo.",
    oferente_promo_validate_error: "Não foi possível validar o código.",
    oferente_promo_applied: "Código aplicado. Desconto: {discount}%.",
    oferente_pago_preparando: "Preparando seu pagamento...",
    oferente_pago_redirigiendo: "Levando você ao checkout seguro.",
    oferente_pago_completado: "Pagamento concluído corretamente.",
    oferente_pago_no_completado: "O pagamento não foi concluído.",
    oferente_pago_cancelado: "Pagamento cancelado ou não concluído. Seus dados continuam salvos para você tentar novamente.",
    oferente_pago_error: "Não foi possível iniciar o pagamento. Tente novamente.",
    oferente_pago_popup_error: "Não foi possível abrir o checkout. Ative pop-ups e tente novamente.",
    oferente_pago_verificando: "Verificando o estado do pagamento...",
    oferente_pago_cancelar_intento: "Fechou ou cancelou o pagamento? Cancelar tentativa e continuar editando",
    oferente_pago_continuar_editando: "Continuar editando",
    oferente_opcional: "opcional",
    oferente_sede_helper: "A cidade e o link do Google Maps são opcionais. Você pode preenchê-los se quiser adicionar mais contexto.",
  },
  it: {
    oferente_titulo_publicacion: "* Titolo della pubblicazione",
    oferente_toast_titulo: "Completa il titolo della pubblicazione",
    oferente_nombre_perfil: "* Nome del tuo profilo o brand",
    oferente_categoria_placeholder: "* In quale categoria rientra la tua proposta?",
    oferente_destino_label: "* Paese di destinazione della tua proposta",
    oferente_idiomas_placeholder: "* Lingue in cui comunichi",
    oferente_email_label: "* La tua email di contatto con Travelgrin",
    oferente_aceptar_terminos: "* Accetta termini e condizioni",
    oferente_publicacion_basica: "Pubblicazione Base (gratis)",
    oferente_publicacion_destacada: "Pubblicazione in Evidenza",
    oferente_plan_visible_listado: "Visibile nell'elenco generale",
    oferente_plan_duracion_60: "Durata 60 giorni",
    oferente_plan_descripcion_breve: "Descrizione breve",
    oferente_plan_link_contacto: "1 link di contatto",
    oferente_featured_item_results: "Appare per prima nei risultati",
    oferente_featured_item_duration: "Durata 120 giorni",
    oferente_featured_item_badge: "Badge in evidenza",
    oferente_featured_item_description: "Descrizione ampliata",
    oferente_featured_item_links: "Vari link di contatto",
    oferente_featured_item_languages: "Disponibile in 4 lingue",
    oferente_featured_item_gallery: "Galleria fino a 5 immagini",
    oferente_publicar_gratis: "Pubblica Gratis",
    oferente_continuar_destacado: "Continua in evidenza",
    oferente_codigo_promocional: "Codice promozionale",
    oferente_destacado_intro: "Completa più informazioni per distinguerti e aumentare le richieste. Nulla di ciò che hai già inserito verrà cancellato.",
    oferente_destacado_heading: "Completa più informazioni per distinguerti e aumentare le richieste",
    oferente_logo_label: "Foto o logo del profilo",
    oferente_tipo_perfil: "Tipo di profilo",
    oferente_seleccionar_imagen: "Seleziona immagine",
    oferente_ninguna_imagen: "Nessuna immagine selezionata",
    oferente_sede: "Sede principale dell’offerente",
    oferente_pais_sede: "Paese della sede principale",
    oferente_ciudad_sede: "Città della sede principale",
    oferente_url_maps: "URL di Google Maps",
    oferente_imagenes_servicio: "Immagini del servizio (fino a 5)",
    oferente_elegir_imagenes: "Scegli immagini",
    oferente_limite_imagenes: "Seleziona solo la quantità restante; il limite è esattamente 5 immagini.",
    oferente_sin_imagenes: "Non hai ancora caricato immagini.",
    oferente_pasaportes_label: "Per viaggiatori di quali paesi vuoi apparire?",
    oferente_pasaportes_placeholder: "Se non scegli nessuno, appare per tutti",
    oferente_pasaportes_helper: "Se non scegli paesi, la tua pubblicazione appare per tutti. Se ne scegli uno o più, appare solo per quei passaporti.",
    oferente_incluye_placeholder: "* Cosa include il tuo servizio o cosa lo rende diverso?",
    oferente_no_incluye_placeholder: "Cosa non include o cosa deve tenere presente il viaggiatore?",
    oferente_links_contacto: "Link per permettere al viaggiatore di contattarti",
    oferente_anadir_link: "+ Aggiungi link",
    oferente_link_email_placeholder: "Link o email",
    oferente_precio_moneda: "Prezzo della tua proposta per valuta",
    oferente_agregar_moneda: "+ Aggiungi valuta",
    oferente_moneda: "Valuta",
    oferente_monto: "Importo",
    oferente_quitar: "Rimuovi",
    oferente_a_convenir: "*Da concordare",
    oferente_periodo_precio: "Periodo del prezzo",
    oferente_periodo_mes: "Al mese",
    oferente_periodo_semana: "A settimana",
    oferente_periodo_dia: "Al giorno",
    oferente_periodo_anio: "All'anno",
    oferente_periodo_unico: "Una volta",
    oferente_publicar_destacado: "Pubblica in Evidenza",
    oferente_publicar_destacado_gratis: "Pubblica in Evidenza Gratis",
    oferente_destacado_gratis_procesando: "Attivazione della pubblicazione in evidenza gratuita...",
    oferente_destacado_gratis_exito: "Pubblicazione in evidenza gratuita attivata con successo!",
    oferente_volver_atras: "Torna indietro",
    oferente_datos_seguros: "I tuoi dati sono al sicuro.",
    oferente_sin_opciones: "Nessuna opzione disponibile",
    oferente_servicio_alt: "Servizio",
    oferente_contact_cellphone: "Cellulare",
    oferente_contact_other: "Altro",
    oferente_toast_nombre: "Completa il nome del profilo o del brand",
    oferente_toast_destino: "Scegli un paese di destinazione",
    oferente_toast_idioma: "Scegli almeno una lingua",
    oferente_toast_descripcion: "Completa la descrizione",
    oferente_toast_web: "Completa il sito web",
    oferente_toast_terminos: "Devi accettare termini e condizioni",
    oferente_turnstile_required: "Completa la verifica.",
    oferente_toast_sede: "Seleziona il paese della tua sede principale",
    oferente_toast_categoria_limite: "Puoi scegliere fino a 3 sottocategorie.",
    oferente_toast_subcategoria_requerida: "Devi selezionare almeno 1 sottocategoria (fino a 3).",
    oferente_toast_revision: "La tua pubblicazione è in revisione",
    oferente_toast_pago_pestana: "Abbiamo aperto una nuova scheda per completare il pagamento.",
    oferente_toast_pago_exitoso: "Pagamento riuscito. Presto vedrai la pubblicazione sul sito.",
    oferente_toast_pago_cancelado: "Pagamento non completato o annullato. Puoi riprovare.",
    oferente_toast_nueva_publicacion: "Nuova pubblicazione inviata. Ti contatteremo a breve.",
    oferente_toast_cambios_enviados: "Richiesta di modifiche inviata. L'admin la esaminera prima di aggiornare la pubblicazione.",
    oferente_toast_cambios_error: "Non e stato possibile inviare la richiesta di modifiche. Riprova.",
    oferente_solicitar_cambios: "Richiedi modifiche",
    oferente_toast_imagen_valida: "Carica un'immagine valida",
    oferente_toast_imagen_limite: "Puoi caricare fino a 5 immagini. Ne restano {remaining}.",
    oferente_toast_imagen_tipo: "Sono consentite solo immagini valide",
    oferente_toast_comprimir_imagenes: "Non è stato possibile comprimere le immagini",
    oferente_promo_aplicar: "Applica",
    oferente_promo_empty_code: "Inserisci un codice promozionale.",
    oferente_promo_invalid: "Codice promozionale non valido.",
    oferente_promo_partner_only: "Questo codice promozionale si applica solo a partner/intermediari.",
    oferente_promo_expired: "Questo codice promozionale è scaduto.",
    oferente_promo_max_uses_reached: "Questo codice promozionale ha raggiunto il limite di utilizzo.",
    oferente_promo_already_used_by_user: "Hai già utilizzato questo codice promozionale in precedenza.",
    oferente_promo_inactive: "Questo codice promozionale non è attivo.",
    oferente_promo_validate_error: "Non è stato possibile validare il codice.",
    oferente_promo_applied: "Codice applicato. Sconto: {discount}%.",
    oferente_pago_preparando: "Preparazione del pagamento...",
    oferente_pago_redirigiendo: "Ti stiamo portando al checkout sicuro.",
    oferente_pago_completado: "Pagamento completato correttamente.",
    oferente_pago_no_completado: "Il pagamento non è stato completato.",
    oferente_pago_cancelado: "Pagamento annullato o non completato. I tuoi dati restano salvati per riprovare quando vuoi.",
    oferente_pago_error: "Non è stato possibile avviare il pagamento. Riprova.",
    oferente_pago_popup_error: "Non è stato possibile aprire il checkout. Abilita i pop-up e riprova.",
    oferente_pago_verificando: "Verifica dello stato del pagamento...",
    oferente_pago_cancelar_intento: "Hai chiuso o annullato il pagamento? Annulla tentativo e continua a modificare",
    oferente_pago_continuar_editando: "Continua a modificare",
    oferente_opcional: "opzionale",
    oferente_sede_helper: "La città e il link di Google Maps sono opzionali. Puoi aggiungerli se vuoi fornire più contesto.",
  },
} as const;

type OferenteModalLocale = keyof typeof OFERENTE_MODAL_TEXT;
type OferenteModalTextKey = keyof typeof OFERENTE_MODAL_TEXT.es;
type PaymentUiState = {
  status: "idle" | "preparing" | "redirected" | "success" | "cancel" | "error";
  messageKey?: OferenteModalTextKey;
  detail?: string;
};

const CURRENCY_OPTIONS = ["ARS", "USD", "EUR", "BRL", "CLP", "COP", "MXN", "PEN", "UYU", "JPY"];
type PriceEntry = { currency: string; amount: string };
type VenueEntry = { country: string; city: string; mapUrl: string };
type ProviderDetails = { destinationCity:string; destinationMapUrl:string; startDate:string; keyCountries:string[]; travelOrientation:string; conditionalAnswers:Record<string,string>; activity:string[]; modality:string[]; filterSelections:string[]; prestaciones:string[]; excludedPrestaciones:string[]; passportMode:""|"all"|"only"|"except"; providerDescription:string; providerStartYear:string; requirements:string; availability:string; additionalVenues:VenueEntry[] };
const blankDetails:ProviderDetails={destinationCity:"",destinationMapUrl:"",startDate:"",keyCountries:[],travelOrientation:"",conditionalAnswers:{},activity:[],modality:[],filterSelections:[],prestaciones:[],excludedPrestaciones:[],passportMode:"",providerDescription:"",providerStartYear:"",requirements:"",availability:"",additionalVenues:[]};
function readProviderDetails(value:any, legacy=false):ProviderDetails {
  const arr=(v:unknown)=>Array.isArray(v)?v.filter((x):x is string=>typeof x==="string").slice(0,20):[];
  const txt=(v:unknown,max=500)=>typeof v==="string"?v.slice(0,max):"";
  const mode=value?.passportMode??value?.receivingCountriesMode;
  const venues=value?.additionalVenues??(Array.isArray(value?.venues)?value.venues.slice(1):[]);
  return {destinationCity:txt(value?.destinationCity??value?.city,120),destinationMapUrl:txt(value?.destinationMapUrl,700),startDate:txt(value?.startDate,10),keyCountries:arr(value?.keyCountries),travelOrientation:txt(value?.travelOrientation),conditionalAnswers:Object.fromEntries(Object.entries(value?.conditionalAnswers??{}).filter(([k,v])=>/^[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+$/.test(k)&&typeof v==="string").slice(0,100).map(([k,v])=>[k,txt(v,160)])),activity:arr(value?.activity),modality:arr(value?.modality),filterSelections:arr(value?.filterSelections),prestaciones:arr(value?.prestaciones),excludedPrestaciones:arr(value?.excludedPrestaciones),passportMode:mode==="only"||mode==="except"||mode==="all"?mode:legacy?"all":"",providerDescription:txt(value?.providerDescription),providerStartYear:txt(typeof value?.providerStartYear==="number"?String(value.providerStartYear):value?.providerStartYear,4),requirements:txt(value?.requirements),availability:txt(value?.availability),additionalVenues:Array.isArray(venues)?venues.slice(0,7).map(v=>({country:txt(v?.country,120),city:txt(v?.city,120),mapUrl:txt(v?.mapUrl,700)})):[]};
}
function ProviderTextField({label,value,onChange,maxLength=120,icon:Icon=MapPin}:{label:string;value:string;onChange:(v:string)=>void;maxLength?:number;icon?:typeof MapPin}){
  return <label className="group relative block w-full rounded-2xl bg-white shadow-[0_12px_36px_-18px_rgba(8,217,189,0.55),0_6px_18px_-9px_rgba(4,181,189,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-xl focus-within:ring-2 focus-within:ring-[#00A9C6]/30">
    <Icon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#0B8FA3]"/>
    <input value={value} onChange={e=>onChange(e.target.value)} maxLength={maxLength} placeholder=" " aria-label={label} className="peer w-full rounded-2xl bg-transparent pb-3 pl-12 pr-3 pt-6 text-sm text-slate-900 outline-none"/>
    <span className="pointer-events-none absolute left-12 right-3 top-2 truncate text-[10px] text-[#007D92] transition-all peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:text-sm peer-placeholder-shown:text-slate-500 peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-[10px] peer-focus:text-[#007D92]">{label}</span>
  </label>;
}
type ContactKind = "web" | "email" | "youtube" | "instagram" | "facebook" | "whatsapp" | "cellphone" | "linkedin" | "other";
type ContactEntry = { kind: ContactKind; url: string; label: string };
type ProviderFormDraft = {
  version: number;
  sourceMode?: "web"|"manual";
  manualContactKind?: "whatsapp"|"instagram"|"facebook"|"web";
  manualContact?:string;
  basicPhase?: "questions"|"confirm";
  analysisSource?:string;
  websiteImported?: boolean;
  updatedAt: number;
  step: Step;
  reviewEditingBasic?: boolean;
  providerDetails?: ProviderDetails;
  selectedPlan: "basic_free" | "featured" | "monthly";
  selectedPaidPlanType: "featured_120d" | "featured_monthly";
  pricingOption?: FeaturedPricingOption;
  publicationTitle: string;
  profileName: string;
  proposalCategories: string[];
  isOfrezco: boolean;
  isIntermediario: boolean;
  destinationCountry: string;
  destinationAvailabilityMode: "all" | "some";
  destinationAvailabilityCountries: string[];
  languages: string[];
  primaryVenue: VenueEntry;
  description: string;
  website: string;
  email: string;
  acceptedTerms: boolean;
  providerLogo: string;
  providerLogoAsset: ImageAsset | null;
  providerLogoName: string;
  providerType: string;
  serviceImages: string[];
  serviceImageAssets: ImageAsset[];
  serviceImageNames: string[];
  passportCountries: string[];
  passportUnverified?: boolean;
  included: string;
  notIncluded: string;
  contactLinks: ContactEntry[];
  priceEntries: PriceEntry[];
  priceNegotiable: boolean;
  pricePeriod: string;
  promoCode: string;
};

const MAX_PROVIDER_CATEGORIES = 3;
const PROVIDER_DRAFT_VERSION = 1;

const normalize = (value: string) => String(value ?? "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();

function parseUnknownJsonObject(value: unknown) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  try {
    const parsed = JSON.parse(String(value ?? "{}"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {}
  return {};
}

function normalizeOptionKey(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[-_]/g, " ")
    .trim();
}

function uniqueOptions(options: SelectOption[]) {
  const seen = new Set<string>();
  return options.filter((option) => {
    const key = normalizeOptionKey(option.label || option.value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function fileToCompressedImageAsset(file: File) {
  return uploadImageAsset(file, { folder: "oferentes", maxSizeMB: 0.65, maxWidthOrHeight: 1600 });
}

function MultiOptionSelect({
  selectedValues,
  setSelectedValues,
  options,
  optionGroups,
  placeholder,
  icon = "languages",
  isEmpty = false,
  emptyText,
  maxSelections,
  onLimitReached,
  allowParentSelect = false,
}: {
  selectedValues: string[];
  setSelectedValues: (values: string[]) => void;
  options: SelectOption[];
  optionGroups?: SelectOptionGroup[];
  placeholder: string;
  icon?: "languages" | "tag" | "user";
  isEmpty?: boolean;
  emptyText: string;
  maxSelections?: number;
  onLimitReached?: () => void;
  allowParentSelect?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const selectedLabels = selectedValues
    .map((value) => options.find((option) => normalize(option.value) === normalize(value))?.label ?? value)
    .filter(Boolean);
  const Icon = icon === "tag" ? Tag : icon === "user" ? UserRound : Languages;
  const displayText = selectedLabels.length ? selectedLabels.join(", ") : placeholder;
  const hasGroupedOptions = Boolean(optionGroups?.length);

  useEffect(() => {
    if (!isOpen || !optionGroups?.length) return;
    setExpandedGroups((prev) => {
      const next = { ...prev };
      optionGroups.forEach((group) => {
        const shouldExpand = group.children.some((child) =>
          selectedValues.some((entry) => normalize(entry) === normalize(child.value))
        );
        if (shouldExpand && next[group.value] === undefined) {
          next[group.value] = true;
        }
      });
      return next;
    });
  }, [isOpen, optionGroups, selectedValues]);

  const toggleValue = (value: string) => {
    const exists = selectedValues.some((entry) => normalize(entry) === normalize(value));
    if (!exists && typeof maxSelections === "number" && selectedValues.length >= maxSelections) {
      onLimitReached?.();
      return;
    }
    setSelectedValues(exists ? selectedValues.filter((entry) => normalize(entry) !== normalize(value)) : [...selectedValues, value]);
  };

  const toggleGroup = (value: string) => {
    setExpandedGroups((prev) => ({ ...prev, [value]: !prev[value] }));
  };

  return (
    <div className="relative w-full text-black">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title={displayText}
        className="relative flex w-full items-center justify-between rounded-2xl bg-white p-4 pt-6 text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl focus:scale-[1.01] focus-visible:ring-2 focus-visible:ring-[#00A9C6]/30"
        aria-expanded={isOpen}
        aria-label={placeholder}
        style={{
          boxShadow: isEmpty
            ? "0 8px 25px -8px rgba(220, 38, 38, 0.4), 0 4px 12px -4px rgba(220, 38, 38, 0.2)"
            : "0 12px 36px -18px rgba(8, 217, 189, 0.55), 0 6px 18px -9px rgba(4, 181, 189, 0.35)",
        }}
      >
        {(isOpen || selectedLabels.length>0) && <span className="pointer-events-none absolute left-12 right-9 top-1 truncate text-[10px] font-medium text-[#007D92]">{placeholder}</span>}
        <span className="flex min-w-0 items-center gap-3">
          <Icon className="h-5 w-5 shrink-0 text-[#0B8FA3]" />
          <span title={displayText} className={`truncate ${selectedLabels.length ? "text-gray-700 font-medium" : "text-gray-600"}`}>
            {displayText}
          </span>
        </span>
        <ChevronDown className={`h-5 w-5 text-gray-400 transition-transform duration-200 ${isOpen ? "rotate-180 text-teal-500" : ""}`} />
      </button>

      {isOpen ? (
        <div className="absolute left-0 right-0 top-full z-[9999999] mt-2 max-h-64 overflow-hidden rounded-xl border border-gray-100 bg-white shadow-2xl">
          <div className="max-h-64 overflow-y-auto p-2">
            {hasGroupedOptions ? (
              optionGroups?.length ? (
                optionGroups.map((group) => {
                  const hasChildren = group.children.length > 0;
                  const isParentSelectable = allowParentSelect || !hasChildren;
                  const checked = isParentSelectable && selectedValues.some((entry) => normalize(entry) === normalize(group.value));
                  const isExpanded = expandedGroups[group.value] ?? false;

                  return (
                    <div key={group.value} className="mb-1 rounded-xl border border-transparent last:mb-0">
                      <div
                        className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm transition ${
                          checked ? "bg-teal-50 text-teal-700 font-medium" : "text-gray-700 hover:bg-teal-50/60 hover:text-teal-700 font-medium"
                        } ${!isParentSelectable && hasChildren ? "cursor-pointer" : ""}`}
                        onClick={() => {
                          if (isParentSelectable) {
                            toggleValue(group.value);
                          } else if (hasChildren) {
                            toggleGroup(group.value);
                          }
                        }}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                          {isParentSelectable ? (
                            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? "border-teal-500 bg-teal-500" : "border-gray-300"}`}>
                              {checked ? <Check className="h-3 w-3 text-white" /> : null}
                            </span>
                          ) : (
                            <Tag className="h-4 w-4 shrink-0 text-[#0B8FA3]" />
                          )}
                          <span className="truncate font-medium text-gray-700">{group.label}</span>
                        </div>
                        {hasChildren ? (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleGroup(group.value);
                            }}
                            aria-label={isExpanded ? "Contraer subcategorias" : "Expandir subcategorias"}
                            className="rounded-md p-1 text-slate-400 transition hover:bg-white/80 hover:text-teal-600"
                          >
                            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? "rotate-180 text-teal-600" : ""}`} />
                          </button>
                        ) : null}
                      </div>
                      {hasChildren && isExpanded ? (
                        <div className="mt-1 space-y-1 border-l-2 border-teal-100 pl-3 ml-2">
                          {group.children.map((child) => {
                            const childChecked = selectedValues.some((entry) => normalize(entry) === normalize(child.value));
                            return (
                              <button
                                key={child.value}
                                type="button"
                                onClick={() => toggleValue(child.value)}
                                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${
                                  childChecked ? "bg-teal-50 text-teal-700 font-medium" : "text-gray-600 hover:bg-slate-50 hover:text-teal-700"
                                }`}
                              >
                                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${childChecked ? "border-teal-500 bg-teal-500" : "border-gray-300"}`}>
                                  {childChecked ? <Check className="h-3 w-3 text-white" /> : null}
                                </span>
                                <span>{child.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <div className="p-3 text-center text-sm text-gray-500">{emptyText}</div>
              )
            ) : options.length ? (
              options.map((option) => {
                const checked = selectedValues.some((entry) => normalize(entry) === normalize(option.value));
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => toggleValue(option.value)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${
                      checked ? "bg-teal-50 text-teal-700 font-medium" : "text-gray-700 hover:bg-teal-50"
                    }`}
                  >
                    <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? "border-teal-500 bg-teal-500" : "border-gray-300"}`}>
                      {checked ? <Check className="h-3 w-3 text-white" /> : null}
                    </span>
                    <span>{option.label}</span>
                  </button>
                );
              })
            ) : (
              <div className="p-3 text-center text-sm text-gray-500">{emptyText}</div>
            )}
          </div>
        </div>
      ) : null}

      {isOpen ? <div className="fixed inset-0 z-[9999998]" onClick={() => setIsOpen(false)} /> : null}
    </div>
  );
}

function SingleOptionSelect({
  selectedValue,
  setSelectedValue,
  options,
  placeholder,
  emptyText,
}: {
  selectedValue: string;
  setSelectedValue: (value: string) => void;
  options: SelectOption[];
  placeholder: string;
  emptyText: string;
}) {
  return (
    <MultiOptionSelect
      selectedValues={selectedValue ? [selectedValue] : []}
      setSelectedValues={(values) => setSelectedValue(values.at(-1) ?? "")}
      options={options}
      placeholder={placeholder}
      icon="user"
      emptyText={emptyText}
    />
  );
}

function PlanCard({
  title,
  tone,
  price,
  basePrice,
  showStrikethroughPrice = false,
  priceCaption,
  items,
  buttonLabel,
  onClick,
  disabled,
  showPromo = false,
  promoCode = "",
  onPromoCodeChange,
  onApplyPromo,
  promoPlaceholder,
  promoApplyLabel,
  promoDisabled = false,
  promoStatusText,
  promoStatusError = false,
  compact = false,
  pricingChoices,
}: {
  title: string;
  tone: "free" | "featured";
  price: string;
  basePrice?: string;
  showStrikethroughPrice?: boolean;
  priceCaption?: string;
  items: string[];
  buttonLabel: string;
  onClick: () => void;
  disabled?: boolean;
  showPromo?: boolean;
  promoCode?: string;
  onPromoCodeChange?: (value: string) => void;
  onApplyPromo?: () => void;
  promoPlaceholder: string;
  promoApplyLabel?: string;
  promoDisabled?: boolean;
  promoStatusText?: string;
  promoStatusError?: boolean;
  compact?: boolean;
  pricingChoices?: React.ReactNode;
}) {
  const isFeatured = tone === "featured";
  return (
    <div className={`flex h-full flex-col gap-3 rounded-2xl border text-sm shadow-sm ${compact ? "p-4" : "p-5"} ${isFeatured ? "border-[#1F2B5B] bg-[#1F2B5B] text-white" : "border-slate-200 bg-white text-[#1F2B5B]"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-bold">{title}</h3>
        <div className="flex items-baseline gap-2">
          {showStrikethroughPrice && basePrice && <span className="text-xs opacity-75 line-through">{basePrice}</span>}
          <span className="text-lg font-bold">{price}</span>
        </div>
      </div>
      {priceCaption && <p className={`text-xs ${isFeatured ? "text-cyan-100" : "text-slate-600"}`}>{priceCaption}</p>}
      {pricingChoices}
      <ul className={`flex-1 space-y-1 text-xs leading-relaxed ${isFeatured ? "text-cyan-50" : "text-slate-600"}`}>
        {items.map(item => <li key={item}>• {item}</li>)}
      </ul>
      {showPromo ? (
        <>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              value={promoCode}
              disabled={promoDisabled}
              onChange={(event) => onPromoCodeChange?.(event.target.value)}
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
              style={{ colorScheme: "light" }}
              placeholder={promoPlaceholder}
            />
            <button
              type="button"
              onClick={onApplyPromo}
              className={`h-10 w-full rounded-xl border px-4 text-sm font-semibold transition hover:brightness-105 disabled:opacity-60 sm:w-auto ${isFeatured ? "border-white/30 bg-white/20 text-white hover:bg-white/30" : "border-[#273166]/15 bg-[#273166] text-white hover:bg-[#1d2550]"}`}
              disabled={!onApplyPromo || promoDisabled || disabled}
            >
              {promoApplyLabel ?? "Aplicar"}
            </button>
          </div>
          {promoStatusText ? (
            <p className={`mt-2 text-xs ${promoStatusError ? "text-rose-100" : "text-emerald-100"}`}>{promoStatusText}</p>
          ) : null}
        </>
      ) : null}
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`group relative mt-3 overflow-hidden rounded-xl px-4 py-2 text-sm font-bold shadow transition before:absolute before:inset-y-0 before:-left-1/2 before:w-1/2 before:skew-x-[-18deg] before:bg-white/35 before:opacity-0 before:transition-all before:duration-700 hover:before:left-[120%] hover:before:opacity-100 disabled:cursor-not-allowed disabled:opacity-60 ${isFeatured ? "bg-[#137D78] text-white hover:bg-[#0E6E68]" : "border border-[#1F2B5B] bg-white text-[#1F2B5B] hover:bg-slate-50"}`}
      >
        <span className="relative z-10">{buttonLabel}</span>
      </button>
    </div>
  );
}

function PaymentStatusPanel({
  state,
  text,
  onCancelAttempt,
  onDismiss,
}: {
  state: PaymentUiState;
  text: (key: OferenteModalTextKey) => string;
  onCancelAttempt?: () => void;
  onDismiss?: () => void;
}) {
  if (state.status === "idle") return null;

  const isLoadingState = state.status === "preparing" || state.status === "redirected";
  const isSuccess = state.status === "success";
  const Icon = isLoadingState ? Loader2 : isSuccess ? CheckCircle2 : XCircle;
  const messageKey =
    state.messageKey ??
    (isLoadingState
      ? "oferente_pago_preparando"
      : isSuccess
        ? "oferente_pago_completado"
        : "oferente_pago_no_completado");

  return (
    <div
      className={`rounded-2xl border px-4 py-5 text-center shadow-sm transition-all ${
        isLoadingState
          ? "border-cyan-200 bg-cyan-50 text-[#0B7187]"
          : isSuccess
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-rose-200 bg-rose-50 text-rose-700"
      }`}
      role="status"
      aria-live="polite"
    >
      <Icon className={`mx-auto h-10 w-10 ${isLoadingState ? "animate-spin" : ""}`} />
      <p className="mt-3 text-sm font-bold">{text(messageKey)}</p>
      {state.detail ? <p className="mt-1 text-xs opacity-80">{state.detail}</p> : null}
      {isLoadingState && onCancelAttempt ? (
        <div className="mt-3.5">
          <button
            type="button"
            onClick={onCancelAttempt}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-cyan-900 shadow-sm transition hover:bg-cyan-100/60"
          >
            <span>{text("oferente_pago_cancelar_intento")}</span>
          </button>
        </div>
      ) : null}
      {state.status === "cancel" && onDismiss ? (
        <div className="mt-3">
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-medium text-rose-800 shadow-sm transition hover:bg-rose-100/60"
          >
            <span>{text("oferente_pago_continuar_editando")}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function ModalOferente({
  onClose,
  preview,
  initialEmail = "",
  lockEmail = false,
  visiblePlans = ["basic_free", "featured"],
  fixedCountry = "",
  initialPlan = "basic_free",
  preferredPaidPlanType = "featured_120d",
  requestKind = "new_publication",
  previousPlan,
  sourceServiceId = "",
  sourcePublicationId = "",
  publicationChangeMode = false,
  initialData = null,
  resumeMode = false,
  resumeSubmissionId = "",
  resumePaymentState = "",
  resumeStatusReason = "",
  compactPlanCards = false,
  onSubmitted,
  onPaymentResolved,
}: Props) {
  const { t, locale } = useTranslation();
  const { selectedCountry, setIsOpenModal } = useCountry();
  const modalLocale: OferenteModalLocale = locale in OFERENTE_MODAL_TEXT ? (locale as OferenteModalLocale) : "es";
  const mt = (key: OferenteModalTextKey) => OFERENTE_MODAL_TEXT[modalLocale][key] ?? OFERENTE_MODAL_TEXT.es[key];
  const fillText = (key: OferenteModalTextKey, replacements: Record<string, string>) =>
    (Object.entries(replacements) as Array<[string, string]>).reduce<string>(
      (text, [token, value]) => text.replace(`{${token}}`, value),
      mt(key),
    );
  const promoMessageKey = (payload: any): OferenteModalTextKey => {
    const code = String(payload?.errorCode ?? payload?.reason ?? "").trim().toLowerCase();
    if (code.includes("already_used") || code.includes("user")) return "oferente_promo_already_used_by_user";
    if (code.includes("empty")) return "oferente_promo_empty_code";
    if (code.includes("partner")) return "oferente_promo_partner_only";
    if (code.includes("expired")) return "oferente_promo_expired";
    if (code.includes("max_uses") || code.includes("limit")) return "oferente_promo_max_uses_reached";
    if (code.includes("inactive")) return "oferente_promo_inactive";
    if (code.includes("invalid")) return "oferente_promo_invalid";
    const raw = normalize(String(payload?.error ?? ""));
    if (raw.includes("anteriormente") || raw.includes("ya fue utilizado")) return "oferente_promo_already_used_by_user";
    if (raw.includes("partner") || raw.includes("intermediario")) return "oferente_promo_partner_only";
    if (raw.includes("limite") || raw.includes("uso")) return "oferente_promo_max_uses_reached";
    if (raw.includes("vencio") || raw.includes("expired")) return "oferente_promo_expired";
    if (raw.includes("activo") || raw.includes("active")) return "oferente_promo_inactive";
    if (raw.includes("invalido") || raw.includes("invalid")) return "oferente_promo_invalid";
    return "oferente_promo_validate_error";
  };
  const basicItems = [
    mt("oferente_plan_visible_listado"),
    mt("oferente_plan_duracion_60"),
    mt("oferente_plan_descripcion_breve"),
    mt("oferente_plan_link_contacto"),
  ];

  const [mounted, setMounted] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filterGroups, setFilterGroups] = useState<FilterGroupLite[]>([]);
  const [step, setStep] = useState<Step>("basic");
  const canShowIntro=Boolean(preview)||requestKind==="new_publication"&&!initialData&&!resumeMode&&!publicationChangeMode&&!sourcePublicationId&&!sourceServiceId;
  const [showIntro,setShowIntro] = useState(canShowIntro);
  const [basicPhase,setBasicPhase]=useState<"questions"|"confirm">("questions");
  const [freeSubmissionComplete,setFreeSubmissionComplete]=useState(false);
  const [sourceMode,setSourceMode] = useState<"web"|"manual">("web");
  const [manualContactKind,setManualContactKind]=useState<"whatsapp"|"instagram"|"facebook"|"web">("whatsapp");
  const [manualContact,setManualContact]=useState("");
  const [expandedQuestions,setExpandedQuestions]=useState<string[]>([]);
  const [openPrimaryGroups,setOpenPrimaryGroups]=useState<string[]>([]);
  const [aiConfirmedOptions,setAiConfirmedOptions]=useState<Record<string,string[]>>({});
  const [analysisSource,setAnalysisSource]=useState("");
  const [websiteImported,setWebsiteImported]=useState(false);
  const [restoredDraft,setRestoredDraft]=useState(false);
  const [websiteImportReset,setWebsiteImportReset]=useState(0);
  const [completedAiAnalysis,setCompletedAiAnalysis]=useState("");
  const [formConfig,setFormConfig] = useState<ProviderFormConfig>(emptyFormConfig);
  const isPreview = Boolean(preview);
  const previewStage = preview?.stage;
  useEffect(()=>{
    if(!previewStage)return;
    setFreeSubmissionComplete(false);
    setShowIntro(previewStage==="intro");
    setStep(previewStage==="intro"||previewStage==="confirm"?"basic":previewStage);
    setBasicPhase(previewStage==="confirm"?"confirm":"questions");
    setSelectedPlan(previewStage==="featured"||previewStage==="review"?"featured":"basic_free");
    setReviewEdit(null);
  },[previewStage]);
  useEffect(()=>{
    if(isPreview)return;
    const controller=new AbortController();
    fetch("/api/provider-form-settings",{cache:"no-store",signal:controller.signal}).then(res=>res.ok?res.json():null).then(data=>{if(data?.ok&&!controller.signal.aborted)setFormConfig(sanitizeFormConfig(data.settings));}).catch(()=>{});
    return ()=>controller.abort();
  },[isPreview]);
  const [reviewEditingBasic,setReviewEditingBasic] = useState(false);
  const [reviewEdit,setReviewEdit] = useState<ReviewSection | null>(null);
  const [mediaUploading,setMediaUploading] = useState(false);
  const mediaUploadLock = useRef(false);
  const [isReviewSubmitting,setIsReviewSubmitting] = useState(false);
  const reviewSubmitLock = useRef(false);
  const [isLoading, setIsLoading] = useState(false);
  const [paymentUi, setPaymentUi] = useState<PaymentUiState>({ status: "idle" });
  const paymentTabRef = useRef<Window | null>(null);
  const paymentWatcherRef = useRef<number | null>(null);
  const paymentResultReceivedRef = useRef(false);
  const submittedServiceIdRef = useRef<string | null>(null);
  const [isOpenModalAI, setIsOpenModalAI] = useState(false);
  const resetDialogRef = useRef<HTMLDialogElement>(null);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  const draftLoadedRef = useRef(false);
  const [hasHydratedInitialData, setHasHydratedInitialData] = useState(false);

  const draftStorageKey = useMemo(() => {
    const keyParts = [
      "travelgrin_oferente_draft",
      requestKind,
      resumeSubmissionId || sourcePublicationId || sourceServiceId || initialEmail || "new",
      initialPlan,
    ].map((entry) => String(entry ?? "").trim()).filter(Boolean);
    return keyParts.join("__");
  }, [initialEmail, initialPlan, requestKind, resumeSubmissionId, sourcePublicationId, sourceServiceId]);

  const [publicationTitle, setPublicationTitle] = useState("");
  const [isEmptyPublicationTitle, setIsEmptyPublicationTitle] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [proposalCategories, setProposalCategories] = useState<string[]>([]);
  const [isOfrezco, setIsOfrezco] = useState(false);
  const [isIntermediario, setIsIntermediario] = useState(false);
  const previousIntermediarioRef = useRef(isIntermediario);
  const [destinationCountry, setDestinationCountry] = useState("");
  const [destinationAvailabilityMode, setDestinationAvailabilityMode] = useState<"all" | "some">("all");
  const [destinationAvailabilityCountries, setDestinationAvailabilityCountries] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [primaryVenue, setPrimaryVenue] = useState<VenueEntry>({ country: "", city: "", mapUrl: "" });
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [emailError, setEmailError] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const [providerLogo, setProviderLogo] = useState("");
  const [providerLogoAsset, setProviderLogoAsset] = useState<ImageAsset | null>(null);
  const [providerLogoName, setProviderLogoName] = useState("");
  const [providerType, setProviderType] = useState("");
  const [providerDetails,setProviderDetails] = useState<ProviderDetails>(blankDetails);
  const updateDetails = <K extends keyof ProviderDetails,>(key:K,value:ProviderDetails[K])=>setProviderDetails(prev=>({...prev,[key]:value}));
  const [serviceImages, setServiceImages] = useState<string[]>([]);
  const [serviceImageAssets, setServiceImageAssets] = useState<ImageAsset[]>([]);
  const [serviceImageNames, setServiceImageNames] = useState<string[]>([]);
  const [passportCountries, setPassportCountries] = useState<string[]>([]);
  const [passportUnverified, setPassportUnverified] = useState(false);
  const [included, setIncluded] = useState("");
  const [notIncluded, setNotIncluded] = useState("");
  const [contactLinks, setContactLinks] = useState<ContactEntry[]>([{ kind: "web", url: "", label: "" }]);
  const [venueCitySuggestions, setVenueCitySuggestions] = useState<string[]>([]);
  const [priceEntries, setPriceEntries] = useState<PriceEntry[]>([{ currency: "USD", amount: "" }]);
  const [priceNegotiable, setPriceNegotiable] = useState(false);
  const [showPriceAmount,setShowPriceAmount]=useState(false);
  const [websiteImportBusy,setWebsiteImportBusy]=useState(false);
  const [pricePeriod, setPricePeriod] = useState("month");
  const [promoCode, setPromoCode] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<"basic_free" | "featured" | "monthly">(initialPlan);
  const [selectedPaidPlanType, setSelectedPaidPlanType] = useState<"featured_120d" | "featured_monthly">(preferredPaidPlanType);
  const [featured120PlanPricing, setFeatured120PlanPricing] = useState<FeaturedPlanPricing>({
    country: null,
    planType: "featured_120d",
    currency: "USD",
    amount: FEATURED_PLAN_AMOUNT > 0 ? FEATURED_PLAN_AMOUNT : 0,
  });
  const [pricingOption, setPricingOption] = useState<FeaturedPricingOption>(
    initialData?.pricingOption === "featured_alternate" ? "featured_alternate" : "featured_120d",
  );
  const [alternatePlanPricing, setAlternatePlanPricing] = useState<FeaturedPlanPricing | null>(null);
  const [pricingLoading, setPricingLoading] = useState(true);
  const [pricingRefresh, setPricingRefresh] = useState(0);
  const [monthlyPlanPricing, setMonthlyPlanPricing] = useState<FeaturedPlanPricing>({
    country: null,
    planType: "featured_monthly",
    currency: "USD",
    amount: FEATURED_PLAN_AMOUNT > 0 ? FEATURED_PLAN_AMOUNT : 0,
  });
  const [promoValidation, setPromoValidation] = useState<PromoValidationState>({
    applied: false,
    code: "",
    discountPercent: 0,
    originalAmount: FEATURED_PLAN_AMOUNT > 0 ? FEATURED_PLAN_AMOUNT : null,
    discountedAmount: FEATURED_PLAN_AMOUNT > 0 ? FEATURED_PLAN_AMOUNT : null,
    message: "",
    error: false,
  });

  const [isEmptyProfileName, setIsEmptyProfileName] = useState(false);
  const [isEmptyProposalCategory, setIsEmptyProposalCategory] = useState(false);
  const [isEmptyEmail, setIsEmptyEmail] = useState(false);
  const [isEmptyTerms, setIsEmptyTerms] = useState(false);
  const [featuredTypeFocusKey, setFeaturedTypeFocusKey] = useState(0);
  const effectiveResumePaymentState = String(resumePaymentState || initialData?.paymentStatus || initialData?.paymentReturnStatus || "").trim().toLowerCase();
  const canReuseCompletedPayment = resumeMode && ["paid", "approved", "completed", "success", "ok"].includes(effectiveResumePaymentState);

  const effectiveCountry = String(fixedCountry || selectedCountry || "").trim();
  const chosenFeaturedPricing = pricingOption === "featured_alternate"
    ? alternatePlanPricing ?? {country:null, currency:"USD" as const, amount:0}
    : featured120PlanPricing;
  const effectivePlanPricing = selectedPlan === "monthly" ? monthlyPlanPricing : chosenFeaturedPricing;
  const pricingContext = JSON.stringify([destinationCountry || effectiveCountry, pricingOption, promoCode.trim().toUpperCase()]);
  const pricingContextRef = useRef(pricingContext);
  useEffect(()=>{pricingContextRef.current=pricingContext;},[pricingContext]);

  const calculatePromoBreakdown = (
    basePlanAmount: number,
    currency: "ARS" | "USD",
    promo: PromoValidationState,
  ): PriceBreakdown => {
    const isPromoApplied = promo.applied && !promo.error;
    const baseAmount = isPromoApplied && promo.customPrice !== null && promo.customPrice !== undefined && Number(promo.customPrice) > 0
      ? Number(promo.customPrice)
      : (basePlanAmount > 0 ? basePlanAmount : null);

    if (isPromoApplied && baseAmount !== null) {
      const discount = Number(promo.discountPercent || 0);
      let finalAmount: number;
      if (discount === 100) {
        finalAmount = 0;
      } else if (discount > 0) {
        finalAmount = Number((baseAmount * (1 - discount / 100)).toFixed(2));
      } else if (promo.discountedAmount !== null && Number.isFinite(promo.discountedAmount)) {
        finalAmount = Number(promo.discountedAmount);
      } else {
        finalAmount = baseAmount;
      }

      const showStrikethrough = finalAmount < baseAmount;
      return {
        baseLabel: formatMoneyLabel(baseAmount, currency),
        finalLabel: formatMoneyLabel(finalAmount, currency),
        showStrikethrough,
      };
    }

    return {
      baseLabel: formatMoneyLabel(baseAmount, currency),
      finalLabel: formatMoneyLabel(baseAmount, currency),
      showStrikethrough: false,
    };
  };

  const featuredPriceBreakdown = useMemo<PriceBreakdown>(() => {
    return calculatePromoBreakdown(effectivePlanPricing.amount, effectivePlanPricing.currency, promoValidation);
  }, [effectivePlanPricing.amount, effectivePlanPricing.currency, promoValidation]);

  const effectiveFeaturedDurationDays = promoValidation.applied && promoValidation.durationDays
    ? promoValidation.durationDays
    : (chosenFeaturedPricing.durationDays || 120);

  const featuredDurationLabel = locale === "en"
    ? `${effectiveFeaturedDurationDays}-day duration`
    : locale === "pt"
      ? `Duração de ${effectiveFeaturedDurationDays} dias`
      : locale === "it"
        ? `Durata ${effectiveFeaturedDurationDays} giorni`
        : `Duración ${effectiveFeaturedDurationDays} días`;

  const featuredItems = [
    mt("oferente_featured_item_results"),
    mt("oferente_featured_item_badge"),
    mt("oferente_featured_item_description"),
    mt("oferente_featured_item_links"),
    mt("oferente_featured_item_languages"),
    mt("oferente_featured_item_gallery"),
  ];

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!initialEmail) return;
    setEmail(initialEmail);
    setEmailError("");
    setIsEmptyEmail(false);
  }, [initialEmail]);
  useEffect(() => {
    if (!resumeMode) return;
    setSelectedPlan(initialPlan);
    setSelectedPaidPlanType(preferredPaidPlanType);
    setStep("basic");
  }, [initialPlan, preferredPaidPlanType, resumeMode]);
  useEffect(() => {
    if (!initialData) {
      setHasHydratedInitialData(true);
      return;
    }
    const fallbackExtra = parseUnknownJsonObject(initialData.whatSearchingRaw ?? initialData.whatSearching ?? null);
    const mergedInitialData = { ...fallbackExtra, ...initialData };
    if(mergedInitialData.pricingOption==="featured_alternate")setPricingOption("featured_alternate");
    setPublicationTitle(String(mergedInitialData.publicationTitle ?? mergedInitialData.title ?? "").trim());
    setProfileName(String(mergedInitialData.name ?? mergedInitialData.profileName ?? "").trim());
    setProposalCategories(
      Array.isArray(mergedInitialData.category)
        ? mergedInitialData.category.map((entry: unknown) => String(entry ?? "").trim()).filter(Boolean)
        : [],
    );
    setIsOfrezco(Boolean(mergedInitialData.isOfrezco));
    setIsIntermediario(Boolean(mergedInitialData.isIntermediario));
    setDestinationCountry(String(mergedInitialData.destinationCountry ?? "").trim());
    setProviderDetails(readProviderDetails(mergedInitialData,true));
    // Passport eligibility is not a destination-country restriction.
    setDestinationAvailabilityMode("all");
    setDestinationAvailabilityCountries(
      Array.isArray(mergedInitialData.receivingCountries)
        ? mergedInitialData.receivingCountries.map((entry: unknown) => String(entry ?? "").trim()).filter(Boolean)
        : [],
    );
    setPassportCountries(
      Array.isArray(mergedInitialData.receivingCountries)
        ? mergedInitialData.receivingCountries.map((entry: unknown) => String(entry ?? "").trim()).filter(Boolean)
        : [],
    );
    setLanguages(
      Array.isArray(mergedInitialData.languages)
        ? mergedInitialData.languages.map((entry: unknown) => String(entry ?? "").trim()).filter(Boolean)
        : [],
    );
    const firstVenue =
      Array.isArray(mergedInitialData.venues) && mergedInitialData.venues[0] && typeof mergedInitialData.venues[0] === "object"
        ? (mergedInitialData.venues[0] as Record<string, unknown>)
        : null;
    setPrimaryVenue({
      country: String(firstVenue?.country ?? mergedInitialData.headquarterCountry ?? "").trim(),
      city: String(firstVenue?.city ?? mergedInitialData.headquarterCity ?? "").trim(),
      mapUrl: String(firstVenue?.mapUrl ?? mergedInitialData.headquarterMapUrl ?? "").trim(),
    });
    setDescription(String(mergedInitialData.contanos ?? mergedInitialData.description ?? "").trim());
    setWebsite(String(mergedInitialData.website ?? "").trim());
    setProviderLogo(String(mergedInitialData.providerLogo ?? "").trim());
    setProviderLogoAsset(mergedInitialData.providerLogoAsset && typeof mergedInitialData.providerLogoAsset === "object" ? mergedInitialData.providerLogoAsset as ImageAsset : null);
    setProviderType(
      Array.isArray(mergedInitialData.typeProfile)
        ? String(mergedInitialData.typeProfile[0] ?? "").trim()
        : String(mergedInitialData.providerType ?? "").trim(),
    );
    setServiceImages(
      Array.isArray(mergedInitialData.images)
        ? mergedInitialData.images.map((entry: unknown) => String(entry ?? "").trim()).filter(Boolean)
        : [],
    );
    setServiceImageAssets(
      Array.isArray(mergedInitialData.imageAssets)
        ? mergedInitialData.imageAssets.filter((entry: unknown) => entry && typeof entry === "object") as ImageAsset[]
        : [],
    );
    setIncluded(
      Array.isArray(mergedInitialData.included)
        ? mergedInitialData.included.map((entry: unknown) => String(entry ?? "").trim()).filter(Boolean).join("\n")
        : String(mergedInitialData.included ?? "").trim(),
    );
    setNotIncluded(
      Array.isArray(mergedInitialData.notIncluded)
        ? mergedInitialData.notIncluded.map((entry: unknown) => String(entry ?? "").trim()).filter(Boolean).join("\n")
        : String(mergedInitialData.notIncluded ?? "").trim(),
    );
    const detailedLinks = Array.isArray(mergedInitialData.socialLinksDetailed)
      ? mergedInitialData.socialLinksDetailed
          .map((entry: unknown) => {
            if (!entry || typeof entry !== "object") return null;
            const item = entry as Record<string, unknown>;
            return {
              kind: String(item.kind ?? "web") as ContactKind,
              label: String(item.label ?? "").trim(),
              url: String(item.url ?? "").trim(),
            };
          })
          .filter(Boolean) as ContactEntry[]
      : [];
    setContactLinks(detailedLinks.length ? detailedLinks : [{ kind: "web", url: "", label: "" }]);
    const nextPrices = Array.isArray(mergedInitialData.priceByCurrency)
      ? mergedInitialData.priceByCurrency
          .map((entry: unknown) => {
            if (!entry || typeof entry !== "object") return null;
            const item = entry as Record<string, unknown>;
            const currency = String(item.currency ?? "").trim().toUpperCase();
            const amount = String(item.amount ?? "").trim();
            if (!currency || !amount) return null;
            return { currency, amount };
          })
          .filter(Boolean) as PriceEntry[]
      : [];
    setPriceEntries(nextPrices.length ? nextPrices : [{ currency: "USD", amount: "" }]);
    setPriceNegotiable(Boolean(mergedInitialData.priceNegotiable));
    setPricePeriod(String(mergedInitialData.pricePeriod ?? "month").trim() || "month");
    setAcceptedTerms(Boolean(mergedInitialData.acceptedTerms ?? true));
    setHasHydratedInitialData(true);
  }, [initialData]);

  const clearDraft = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(draftStorageKey);
    } catch {}
  }, [draftStorageKey]);

  useEffect(() => {
    if (isPreview || !mounted || !hasHydratedInitialData || draftLoadedRef.current || typeof window === "undefined") return;
    draftLoadedRef.current = true;
    if (initialData && (publicationChangeMode || requestKind === "edit_publication" || sourcePublicationId.trim())) return;
    try {
      const stored = window.localStorage.getItem(draftStorageKey);
      if (!stored) return;
      const parsed = JSON.parse(stored) as Partial<ProviderFormDraft> | null;
      if (!parsed || parsed.version !== PROVIDER_DRAFT_VERSION) return;
      if(parsed.publicationTitle||parsed.website||parsed.description||parsed.profileName)setRestoredDraft(true);
      if(parsed.publicationTitle||parsed.website||parsed.description||parsed.step!=="basic")setShowIntro(false);
      setSourceMode(parsed.sourceMode==="manual"?"manual":"web");
      const restoredWebsiteImport = parsed.sourceMode === "web" && Boolean(
        normalizeProviderLink(parsed.website ?? "") && parsed.publicationTitle && parsed.profileName && parsed.description
      );
      setWebsiteImported(parsed.websiteImported ?? restoredWebsiteImport);
      if(parsed.manualContactKind&&["whatsapp","instagram","facebook","web"].includes(parsed.manualContactKind))setManualContactKind(parsed.manualContactKind);
      setManualContact(String(parsed.manualContact??""));
      setBasicPhase(parsed.basicPhase==="confirm"?"confirm":"questions");
      setAnalysisSource(String(parsed.analysisSource??""));
      setStep(parsed.step === "review" && (parsed.selectedPlan === "featured" || parsed.selectedPlan === "monthly") ? "review" : parsed.step === "featured" ? "featured" : "basic");
      setReviewEditingBasic(parsed.step === "basic" && parsed.reviewEditingBasic === true && (parsed.selectedPlan === "featured" || parsed.selectedPlan === "monthly"));
      setSelectedPlan(parsed.selectedPlan === "monthly" || parsed.selectedPlan === "featured" ? parsed.selectedPlan : "basic_free");
      setSelectedPaidPlanType(parsed.selectedPaidPlanType === "featured_monthly" ? "featured_monthly" : "featured_120d");
      if(parsed.pricingOption)setPricingOption(parsed.pricingOption === "featured_alternate" ? "featured_alternate" : "featured_120d");
      setPublicationTitle(String(parsed.publicationTitle ?? "").trim());
      setProfileName(String(parsed.profileName ?? "").trim());
      setProposalCategories(Array.isArray(parsed.proposalCategories) ? parsed.proposalCategories.map((entry) => String(entry ?? "").trim()).filter(Boolean) : []);
      setIsOfrezco(Boolean(parsed.isOfrezco));
      setIsIntermediario(Boolean(parsed.isIntermediario));
      setDestinationCountry(String(parsed.destinationCountry ?? "").trim());
      setProviderDetails(readProviderDetails(parsed.providerDetails??{receivingCountriesMode:parsed.passportCountries?.length?"only":undefined}));
      setPassportUnverified(parsed.passportUnverified === true);
      setDestinationAvailabilityMode("all");
      setDestinationAvailabilityCountries(Array.isArray(parsed.destinationAvailabilityCountries) ? parsed.destinationAvailabilityCountries.map((entry) => String(entry ?? "").trim()).filter(Boolean) : []);
      setLanguages(Array.isArray(parsed.languages) ? parsed.languages.map((entry) => String(entry ?? "").trim()).filter(Boolean) : []);
      const nextVenue = parsed.primaryVenue && typeof parsed.primaryVenue === "object"
        ? {
            country: String(parsed.primaryVenue.country ?? "").trim(),
            city: String(parsed.primaryVenue.city ?? "").trim(),
            mapUrl: String(parsed.primaryVenue.mapUrl ?? "").trim(),
          }
        : { country: "", city: "", mapUrl: "" };
      const savedDestinationCity = String(parsed.providerDetails?.destinationCity ?? "").trim();
      const savedDestinationCountry = String(parsed.destinationCountry ?? "").trim();
      if ((parsed.websiteImported ?? restoredWebsiteImport) && parsed.sourceMode === "web" && savedDestinationCountry &&
        (!nextVenue.country || normalize(nextVenue.country) === normalize(savedDestinationCountry)) &&
        (!nextVenue.city || !savedDestinationCity || normalize(nextVenue.city) === normalize(savedDestinationCity))) {
        setPrimaryVenue({
          country: nextVenue.country || savedDestinationCountry,
          city: nextVenue.city || savedDestinationCity,
          mapUrl: nextVenue.mapUrl || normalizeProviderLink(parsed.providerDetails?.destinationMapUrl, "map") || "",
        });
      } else setPrimaryVenue(nextVenue);
      setDescription(String(parsed.description ?? "").trim());
      setWebsite(String(parsed.website ?? "").trim());
      if (!lockEmail) setEmail(String(parsed.email ?? initialEmail ?? "").trim());
      setAcceptedTerms(Boolean(parsed.acceptedTerms));
      setProviderLogo(String(parsed.providerLogo ?? "").trim());
      setProviderLogoAsset(parsed.providerLogoAsset && typeof parsed.providerLogoAsset === "object" ? parsed.providerLogoAsset as ImageAsset : null);
      setProviderLogoName(String(parsed.providerLogoName ?? "").trim());
      setProviderType(String(parsed.providerType ?? "").trim());
      setServiceImages(Array.isArray(parsed.serviceImages) ? parsed.serviceImages.map((entry) => String(entry ?? "").trim()).filter(Boolean) : []);
      setServiceImageAssets(Array.isArray(parsed.serviceImageAssets) ? parsed.serviceImageAssets.filter((entry): entry is ImageAsset => Boolean(entry && typeof entry === "object")) : []);
      setServiceImageNames(Array.isArray(parsed.serviceImageNames) ? parsed.serviceImageNames.map((entry) => String(entry ?? "").trim()).filter(Boolean) : []);
      setPassportCountries(Array.isArray(parsed.passportCountries) ? parsed.passportCountries.map((entry) => String(entry ?? "").trim()).filter(Boolean) : []);
      setIncluded(String(parsed.included ?? "").trim());
      setNotIncluded(String(parsed.notIncluded ?? "").trim());
      setContactLinks(Array.isArray(parsed.contactLinks) && parsed.contactLinks.length
        ? parsed.contactLinks.map((entry) => ({
            kind: String(entry?.kind ?? "web") as ContactKind,
            url: String(entry?.url ?? "").trim(),
            label: String(entry?.label ?? "").trim(),
          }))
        : [{ kind: "web", url: "", label: "" }]);
      setPriceEntries(Array.isArray(parsed.priceEntries) && parsed.priceEntries.length
        ? parsed.priceEntries.map((entry) => ({ currency: String(entry?.currency ?? "").trim(), amount: String(entry?.amount ?? "").trim() }))
        : [{ currency: "USD", amount: "" }]);
      setPriceNegotiable(Boolean(parsed.priceNegotiable));
      setPricePeriod(String(parsed.pricePeriod ?? "month").trim() || "month");
      setPromoCode(String(parsed.promoCode ?? "").trim());
    } catch {}
  }, [draftStorageKey, hasHydratedInitialData, initialData, initialEmail, lockEmail, mounted, publicationChangeMode, requestKind, sourcePublicationId]);

  useEffect(() => {
    if (freeSubmissionComplete || isPreview || !mounted || !draftLoadedRef.current || typeof window === "undefined") return;
    if (publicationChangeMode || requestKind === "edit_publication" || sourcePublicationId.trim()) return;
    const draft: ProviderFormDraft = {
      version: PROVIDER_DRAFT_VERSION,
      sourceMode,manualContactKind,manualContact,basicPhase,analysisSource,websiteImported,
      updatedAt: Date.now(),
      step,
      reviewEditingBasic,
      providerDetails,
      selectedPlan,
      selectedPaidPlanType,
      pricingOption,
      publicationTitle,
      profileName,
      proposalCategories,
      isOfrezco,
      isIntermediario,
      destinationCountry,
      destinationAvailabilityMode,
      destinationAvailabilityCountries,
      languages,
      primaryVenue,
      description,
      website,
      email,
      acceptedTerms,
      providerLogo,
      providerLogoAsset,
      providerLogoName,
      providerType,
      serviceImages,
      serviceImageAssets,
      serviceImageNames,
      passportCountries,
      passportUnverified,
      included,
      notIncluded,
      contactLinks,
      priceEntries,
      priceNegotiable,
      pricePeriod,
      promoCode,
    };
    try {
      window.localStorage.setItem(draftStorageKey, JSON.stringify(draft));
    } catch {}
  }, [
    acceptedTerms,
    freeSubmissionComplete,
    sourceMode,manualContactKind,manualContact,basicPhase,analysisSource,websiteImported,
    contactLinks,
    description,
    destinationAvailabilityCountries,
    destinationAvailabilityMode,
    destinationCountry,
    draftStorageKey,
    email,
    included,
    isIntermediario,
    isOfrezco,
    languages,
    mounted,
    notIncluded,
    passportCountries,
    passportUnverified,
    priceEntries,
    priceNegotiable,
    pricePeriod,
    profileName,
    promoCode,
    proposalCategories,
    providerLogo,
    providerLogoAsset,
    providerLogoName,
    providerType,
    providerDetails,
    primaryVenue,
    selectedPaidPlanType,
    pricingOption,
    selectedPlan,
    publicationTitle,
    serviceImageAssets,
    serviceImageNames,
    serviceImages,
    publicationChangeMode,
    requestKind,
    sourcePublicationId,
    step,
    reviewEditingBasic,
    website,
  ]);

  useEffect(() => {
    const venueCountry = String(primaryVenue.country ?? "").trim();
    if (!venueCountry) {
      setVenueCitySuggestions([]);
      return;
    }

    let isCancelled = false;
    const loadCitySuggestions = async () => {
      try {
        const params = new URLSearchParams({
          status: "active",
          destinationCountry: venueCountry,
          perPage: "50",
          page: "1",
        });
        const response = await fetch(`/api/publications?${params.toString()}`, { cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        const items = Array.isArray(data?.items) ? data.items : [];
        const seen = new Set<string>();
        const nextSuggestions = items
          .flatMap((item: any) => [
            normalize(String(item?.headquarterCountry ?? "")) === normalize(venueCountry) ? String(item?.headquarterCity ?? "").trim() : "",
            ...(Array.isArray(item?.fields?.headquarterLocations)
              ? item.fields.headquarterLocations.filter((location: any) => normalize(String(location?.country ?? "")) === normalize(venueCountry)).map((location: any) => String(location?.city ?? "").trim())
              : []),
          ])
          .filter(Boolean)
          .filter((city: string) => {
            const key = normalize(city);
            if (!key || seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .sort((a: string, b: string) => a.localeCompare(b, locale === "en" ? "en" : locale === "pt" ? "pt" : locale === "it" ? "it" : "es"));
        if (!isCancelled) setVenueCitySuggestions(nextSuggestions);
      } catch {
        if (!isCancelled) setVenueCitySuggestions([]);
      }
    };

    void loadCitySuggestions();
    return () => {
      isCancelled = true;
    };
  }, [locale, primaryVenue.country]);
  useEffect(() => {
    if(isPreview)return;
    const originalOverflow = document.body.style.overflow;
    const originalPosition = document.body.style.position;
    const originalTop = document.body.style.top;
    const originalWidth = document.body.style.width;
    const scrollY = window.scrollY;
    const isMobile = window.matchMedia("(max-width: 768px)").matches;

    document.body.style.overflow = "hidden";
    if (!isMobile) {
      document.body.style.position = "fixed";
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = "100%";
    }

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.position = originalPosition;
      document.body.style.top = originalTop;
      document.body.style.width = originalWidth;
      if (!isMobile) window.scrollTo(0, scrollY);
    };
  }, []);

  useEffect(() => {
    Promise.all([
      fetch("/api/categories").then((res) => res.json()).catch(() => ({ items: [] })),
      fetch("/api/filters").then((res) => res.json()).catch(() => ({ groups: [] })),
      fetch("/api/oferente-destinations").then((res) => res.json()).catch(() => ({ mode: "all", countries: [] })),
    ])
      .then(([categoryData, filterData, destinationData]) => {
        setCategories(Array.isArray(categoryData?.items) ? categoryData.items : []);
        setFilterGroups(Array.isArray(filterData?.groups) ? filterData.groups : []);
        const mode = destinationData?.mode === "some" ? "some" : "all";
        const countries = Array.isArray(destinationData?.countries)
          ? destinationData.countries.map((entry: unknown) => String(entry ?? "").trim()).filter(Boolean)
          : [];
        setDestinationAvailabilityMode(mode);
        setDestinationAvailabilityCountries(countries);
      })
      .catch(() => {
        setCategories([]);
        setFilterGroups([]);
        setDestinationAvailabilityMode("all");
        setDestinationAvailabilityCountries([]);
      });
  }, []);

  useEffect(() => {
    if (destinationAvailabilityMode !== "some") return;
    if (!destinationCountry.trim()) return;
    const normalized = destinationCountry.trim().toLowerCase();
    const allowed = new Set(destinationAvailabilityCountries.map((country) => country.trim().toLowerCase()));
    if (!allowed.has(normalized)) setDestinationCountry("");
  }, [destinationAvailabilityMode, destinationAvailabilityCountries, destinationCountry]);

  useEffect(() => {
    const country = destinationCountry.trim() || effectiveCountry;
    const controller = new AbortController();
    setPricingLoading(true);
    setPromoValidation(previous=>previous.applied?{...previous,applied:false,code:"",message:"",error:false}:previous);
    const readPricing = async (planType: FeaturedPricingOption | "featured_monthly"): Promise<FeaturedPlanPricing | null> => {
      try {
        const response = await fetch(`/api/featured-plan-pricing?country=${encodeURIComponent(country)}&planType=${planType}`, {
          cache: "no-store", signal: controller.signal,
        });
        const data = await response.json();
        const item = data?.item;
        if (!response.ok || item?.id === "fallback" || item?.planType !== planType || item?.isActive === false ||
            !Number.isFinite(item.amount) || item.amount <= 0 || !Number.isSafeInteger(item.durationDays) || item.durationDays <= 0) return null;
        return {country:item.country??null,planType,currency:item.currency==="ARS"?"ARS":"USD",amount:item.amount,durationDays:item.durationDays};
      } catch { return null; }
    };
    Promise.all([
      readPricing("featured_120d"),
      readPricing("featured_alternate"),
      initialPlan==="monthly" ? readPricing("featured_monthly") : Promise.resolve(null),
    ]).then(([standard,alternate,monthly])=>{
      if(controller.signal.aborted)return;
      setFeatured120PlanPricing(standard??{country:null,planType:"featured_120d",currency:"USD",amount:0});
      setAlternatePlanPricing(alternate);
      if(monthly)setMonthlyPlanPricing(monthly);
      setPricingLoading(false);
    });
    return ()=>controller.abort();
  },[destinationCountry,effectiveCountry,initialPlan,pricingRefresh]);

  useEffect(() => {
    if (!promoCode.trim()) {
      setPromoValidation((prev) => ({
        ...prev,
        applied: false,
        code: "",
        discountPercent: 0,
        discountedAmount: effectivePlanPricing.amount > 0 ? effectivePlanPricing.amount : null,
        message: "",
        error: false,
      }));
      return;
    }
    if (!promoValidation.applied) return;
    if (promoValidation.code.trim().toUpperCase() !== promoCode.trim().toUpperCase()) {
      setPromoValidation((prev) => ({
        ...prev,
        applied: false,
        code: "",
        discountPercent: 0,
        discountedAmount: effectivePlanPricing.amount > 0 ? effectivePlanPricing.amount : null,
        message: "",
        error: false,
      }));
    }
  }, [effectivePlanPricing.amount, promoCode, promoValidation.applied, promoValidation.code]);

  // useEffect(() => {
  //   if (previousIntermediarioRef.current === isIntermediario) return;
  //   previousIntermediarioRef.current = isIntermediario;
  //   if (!promoValidation.applied) return;
  //   setPromoValidation((prev) => ({
  //     ...prev,
  //     applied: false,
  //     code: "",
  //     discountPercent: 0,
  //     discountedAmount: effectivePlanPricing.amount > 0 ? effectivePlanPricing.amount : null,
  //     message: "",
  //     error: false,
  //   }));
  // }, [effectivePlanPricing.amount, isIntermediario, promoValidation.applied]);

  const clearPaymentWatcher = useCallback(() => {
    if (paymentWatcherRef.current !== null) {
      window.clearInterval(paymentWatcherRef.current);
      paymentWatcherRef.current = null;
    }
  }, []);

  const normalizePaymentResult = useCallback((rawStatus: string): "success" | "cancel" | "pending" => {
    const value = String(rawStatus ?? "").trim().toLowerCase();
    if (["success", "approved", "paid", "completed", "ok"].includes(value)) return "success";
    if (["pending", "processing", "in_process", "authorized"].includes(value)) return "pending";
    if (["cancel", "cancelled", "canceled", "back", "failed", "rejected", "not_found", "no_payment", "error"].includes(value)) return "cancel";
    return "pending";
  }, []);

  const verifyPaymentStatus = useCallback(async (serviceId: string, returnStatus = "check") => {
    try {
      const response = await fetch("/api/payments/featured/return", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId, status: returnStatus }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.ok === false) return returnStatus === "cancel" ? "cancel" as const : "pending" as const;
      return normalizePaymentResult(String(data?.status ?? ""));
    } catch {
      return returnStatus === "cancel" ? "cancel" as const : "pending" as const;
    }
  }, [normalizePaymentResult]);

  const verifyPaymentWithRetries = useCallback(async (serviceId: string, returnStatus = "check") => {
    setPaymentUi({ status: "preparing", messageKey: "oferente_pago_verificando" });
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const result = await verifyPaymentStatus(serviceId, returnStatus);
      if (result !== "pending") return result;
      await new Promise((resolve) => window.setTimeout(resolve, 1200));
    }
    return "pending" as const;
  }, [verifyPaymentStatus]);

  const keepCheckingPendingPayment = useCallback((serviceId: string, paidPlan: "featured" | "monthly") => {
    clearPaymentWatcher();
    let attempts = 0;
    paymentWatcherRef.current = window.setInterval(() => {
      attempts += 1;
      void verifyPaymentStatus(serviceId, "check").then((nextResult) => {
        if (nextResult === "success") {
          clearPaymentWatcher();
          setPaymentUi({ status: "success", messageKey: "oferente_pago_completado" });
          clearDraft();
          onSubmitted?.({ serviceId, plan: paidPlan });
          submittedServiceIdRef.current = null;
          return;
        }
        if (nextResult === "cancel") {
          clearPaymentWatcher();
          setPaymentUi({ status: "cancel", messageKey: "oferente_pago_no_completado" });
          onPaymentResolved?.({ serviceId, plan: paidPlan, status: "cancel" });
          submittedServiceIdRef.current = null;
        }
      });
      if (attempts >= 80) {
        clearPaymentWatcher();
      }
    }, 3000);
  }, [clearDraft, clearPaymentWatcher, onPaymentResolved, onSubmitted, verifyPaymentStatus]);

  const handleResolvedPaymentResult = useCallback((
    result: "success" | "cancel" | "pending",
    serviceId: string,
    paidPlan: "featured" | "monthly",
  ) => {
    paymentResultReceivedRef.current = true;
    clearPaymentWatcher();
    setIsLoading(false);
    setStep("review");
    if (result === "success") {
      setPaymentUi({ status: "success", messageKey: "oferente_pago_completado" });
      clearDraft();
      toast.success(mt("oferente_toast_pago_exitoso") || "Pago exitoso. Pronto verás la publicación en la web.", { duration: 7000 });
      onSubmitted?.({ serviceId, plan: paidPlan });
      submittedServiceIdRef.current = null;
      window.setTimeout(() => {
        onClose();
      }, 1500);
      return;
    }
    if (result === "pending") {
      setPaymentUi({ status: "preparing", messageKey: "oferente_pago_verificando" });
      keepCheckingPendingPayment(serviceId, paidPlan);
      return;
    }
    setPaymentUi({ status: "cancel", messageKey: "oferente_pago_cancelado" });
    toast.error(mt("oferente_toast_pago_cancelado") || "Pago no completado o cancelado. Podés intentarlo nuevamente.");
    onPaymentResolved?.({ serviceId, plan: paidPlan, status: "cancel" });
    submittedServiceIdRef.current = null;
  }, [clearDraft, clearPaymentWatcher, keepCheckingPendingPayment, mt, onClose, onPaymentResolved, onSubmitted]);

  const cancelActivePaymentAttempt = useCallback(async () => {
    const activeServiceId = submittedServiceIdRef.current;
    const paidPlan = selectedPlan === "monthly" ? "monthly" : "featured";
    if (paymentTabRef.current && !paymentTabRef.current.closed) {
      try {
        paymentTabRef.current.close();
      } catch {}
    }
    paymentTabRef.current = null;
    paymentResultReceivedRef.current = true;
    clearPaymentWatcher();
    setIsLoading(false);
    setPaymentUi({ status: "cancel", messageKey: "oferente_pago_cancelado" });

    if (activeServiceId) {
      try {
        await fetch("/api/payments/featured/return", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ serviceId: activeServiceId, status: "cancel" }),
        });
      } catch {}
      onPaymentResolved?.({ serviceId: activeServiceId, plan: paidPlan, status: "cancel" });
    }
  }, [clearPaymentWatcher, onPaymentResolved, selectedPlan]);

  useEffect(() => {
    if(isPreview)return;
    const handlePaymentResult = async (rawStatus: string, payloadServiceId?: string) => {
      const paidPlan = selectedPlan === "monthly" ? "monthly" : "featured";
      const currentServiceId = String(payloadServiceId || submittedServiceIdRef.current || "").trim();
      if (!currentServiceId) {
        setIsLoading(false);
        setPaymentUi({ status: "cancel", messageKey: "oferente_pago_cancelado" });
        return;
      }
      paymentResultReceivedRef.current = true;
      clearPaymentWatcher();
      const normalizedFromPayload = normalizePaymentResult(rawStatus);
      const result = normalizedFromPayload === "pending"
        ? await verifyPaymentWithRetries(currentServiceId, "check")
        : await verifyPaymentWithRetries(currentServiceId, rawStatus);
      handleResolvedPaymentResult(result, currentServiceId, paidPlan);
    };

    const checkTabState = async () => {
      const isBusy = paymentUi.status === "preparing" || paymentUi.status === "redirected";
      if (!isBusy) return;

      const targetTab = paymentTabRef.current;
      if (targetTab && targetTab.closed && !paymentResultReceivedRef.current) {
        paymentTabRef.current = null;
        const currentServiceId = submittedServiceIdRef.current;
        const paidPlan = selectedPlan === "monthly" ? "monthly" : "featured";
        if (!currentServiceId) {
          setIsLoading(false);
          setPaymentUi({ status: "cancel", messageKey: "oferente_pago_cancelado" });
          return;
        }

        try {
          const checkResult = await verifyPaymentStatus(currentServiceId, "check");
          if (checkResult === "success") {
            handleResolvedPaymentResult("success", currentServiceId, paidPlan);
            return;
          }
          await fetch("/api/payments/featured/return", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ serviceId: currentServiceId, status: "cancel" }),
          }).catch(() => null);
          handleResolvedPaymentResult("cancel", currentServiceId, paidPlan);
        } catch {
          handleResolvedPaymentResult("cancel", currentServiceId, paidPlan);
        }
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key !== "tg-featured-payment-result" || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as { status?: string; serviceId?: string };
        void handlePaymentResult(String(parsed?.status ?? ""), String(parsed?.serviceId ?? ""));
      } catch {}
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; status?: string; serviceId?: string } | null;
      if (!data || data.type !== "tg-featured-payment-result") return;
      void handlePaymentResult(String(data.status ?? ""), String(data.serviceId ?? ""));
    };

    const intervalId = window.setInterval(() => {
      void checkTabState();
    }, 800);
    const onFocus = () => {
      void checkTabState();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkTabState();
      }
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("message", onMessage);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearPaymentWatcher();
      window.clearInterval(intervalId);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("message", onMessage);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [clearPaymentWatcher, handleResolvedPaymentResult, normalizePaymentResult, paymentUi.status, selectedPlan, verifyPaymentStatus, verifyPaymentWithRetries]);

  const taxonomyFor = (category: Category, byId: Map<string, Category>): string => {
    let current: Category | undefined = category;
    let blockId = "";
    const visited = new Set<string>();
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      if (!blockId && current.blockId) blockId = current.blockId;
      const own = normalize(current.taxonomyType);
      if (own && !["inherit", "predeterminado", "default"].includes(own)) return canonicalTaxonomy(own) ?? own;
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    const block = filterGroups.find(group => group.id === blockId);
    return canonicalTaxonomy(block?.taxonomyType) ?? "categoria";
  };

  const resolveCategoryRoot = useCallback((category: Category, byId: Map<string, Category>) => {
    let current: Category | undefined = category;
    let depth = 0;
    while (current?.parentId && depth < 10) {
      const parent = byId.get(current.parentId);
      if (!parent) break;
      current = parent;
      depth += 1;
    }
    return current ?? category;
  }, []);

  const byTaxonomy = useCallback((aliases: string[]) => {
    const wanted = aliases.map(normalize);
    const byId = new Map(categories.map((c) => [c.id, c]));
    return categories
      .filter((c) => c.isPublicVisible !== false && wanted.includes(taxonomyFor(c, byId)))
      .map((c) => ({ value: c.description, label: c.descriptionI18n?.[modalLocale] || c.description }))
      .filter((c) => c.value);
  }, [categories, filterGroups, modalLocale]);

  const categoriaOptionGroups = useMemo<SelectOptionGroup[]>(() => {
    const byId = new Map(categories.map((category) => [category.id, category]));
    const rootMap = new Map<string, SelectOptionGroup>();

    categories
      .filter((category) => {
        if (category.isPublicVisible === false) return false;
        if (normalize(taxonomyFor(category, byId)) !== "categoria") return false;
        const root = resolveCategoryRoot(category, byId);
        return root.isPrimaryCategory === true && root.isPublicVisible !== false;
      })
      .forEach((category) => {
        const root = resolveCategoryRoot(category, byId);
        const rootKey = root.id || root.description;
        if (!rootMap.has(rootKey)) {
          rootMap.set(rootKey, {
            value: root.description,
            label: root.descriptionI18n?.[modalLocale] || root.description,
            children: [],
          });
        }
        if (category.parentId) {
          rootMap.get(rootKey)?.children.push({
            value: category.description,
            label: category.descriptionI18n?.[modalLocale] || category.description,
          });
        }
      });

    return Array.from(rootMap.values()).map((group) => ({
      ...group,
      children: uniqueOptions(group.children),
    }));
  }, [categories, filterGroups, resolveCategoryRoot, modalLocale]);

  const categoriaOptions = useMemo(
    () => uniqueOptions(
      categoriaOptionGroups.flatMap((group) => [
        { value: group.value, label: group.label },
        ...group.children.map((child) => ({
          value: child.value,
          label: `${group.label} / ${child.label}`,
        })),
      ])
    ),
    [categoriaOptionGroups]
  );

  const optionsByTaxonomy = useCallback((taxonomyAliases: string[]) => {
    const fromCategories = byTaxonomy(taxonomyAliases);
    const wanted = taxonomyAliases.map(normalize);
    const fromFilters = filterGroups
      .filter((group) => [group.key, group.label, group.taxonomyType].some((value) => wanted.includes(normalize(String(value ?? "")))))
      .flatMap((group) => group.options ?? [])
      .map((option) => ({ value: String(option.value ?? option.label ?? "").trim(), label: String(option.labelI18n?.[modalLocale] ?? option.label ?? option.value ?? "").trim() }))
      .filter((option) => option.value);
    return uniqueOptions([...fromCategories, ...fromFilters]);
  }, [byTaxonomy, filterGroups, modalLocale]);

  const languageOptions = useMemo(() => optionsByTaxonomy(["idioma", "idiomas", "language", "languages"]), [optionsByTaxonomy]);
  const typeOptions = useMemo(() => optionsByTaxonomy(["tipo", "tipos", "type", "types", "tipo perfil", "tipoperfil", "profile type", "profile_type"]), [optionsByTaxonomy]);

  const activityOptions = useMemo(()=>optionsByTaxonomy(["actividad","actividades","activity","activities"]),[optionsByTaxonomy]);
  const modalityOptions = useMemo(()=>optionsByTaxonomy(["modalidad","modalidades","modality","modalities"]),[optionsByTaxonomy]);
  // Additional public classification blocks use actual category records, not invented
  // AI labels or internal administrative blocks. Main category remains separate.
  const legacyManualFilterGroups=useMemo(()=>{
    const byId=new Map(categories.map(c=>[c.id,c]));
    const reserved=["actividad","actividades","modalidad","modalidades","idioma","idiomas","tipo","tipos","prestacion","prestaciones","price","precio","category","categories","categoria","categorias","language","languages","activity","activities","modality","modalities","type","types","profile type","profile_type"];
    const separateTaxonomy=reserved.filter(v=>!["category","categories","categoria","categorias"].includes(v));
    return filterGroups.filter(g=>g.id&&g.type!=="range"&&![g.key,g.label].some(v=>reserved.includes(normalize(String(v??""))))&&!separateTaxonomy.includes(normalize(String(g.taxonomyType??"")))).map(g=>{
      const options=uniqueOptions(categories.filter(c=>{
        const root=resolveCategoryRoot(c,byId);
        return c.isPublicVisible!==false&&root.isPublicVisible!==false&&!root.isPrimaryCategory&&(c.blockId||root.blockId)===g.id&&!separateTaxonomy.includes(taxonomyFor(c,byId));
      }).map(c=>({value:c.description,label:c.descriptionI18n?.[modalLocale]||c.description})));
      return {key:String(g.id),label:g.labelI18n?.[modalLocale]||g.label||g.key||"",options};
    }).filter(g=>g.label&&g.options.length);
  },[categories,filterGroups,resolveCategoryRoot,modalLocale]);
  const activeFormConfig=preview?.config??formConfig;
  const questionCatalog=useMemo(()=>configuredQuestions(categories,filterGroups,activeFormConfig,modalLocale),[categories,filterGroups,activeFormConfig,modalLocale]);
  const manualFilterGroups=useMemo<Array<{key:string;label:string;options:SelectOption[];maxSelections:number}>>(()=>{
    const configuredIds=new Set(activeFormConfig.questions.map(q=>q.blockId));
    const fixedGeneric=questionCatalog.filter(q=>providerQuestions.some(f=>f.id===q.key&&f.taxonomy==="categoria"));
    const assigned=new Set(fixedGeneric.flatMap(q=>q.options.map(o=>o.value)));
    const legacy=legacyManualFilterGroups.flatMap(g=>{
      const custom=questionCatalog.find(q=>q.key===g.key);
      if(configuredIds.has(g.key)&&!custom)return [];
      const base=configuredIds.has(g.key)&&custom?custom:{...g,maxSelections:10};
      return [{...base,options:base.options.filter(o=>!assigned.has(o.value))}];
    }).filter(g=>g.options.length);
    const customExtra=questionCatalog.filter(q=>!q.key.startsWith("field-")&&configuredIds.has(q.key)&&!legacy.some(g=>g.key===q.key)).map(q=>({...q,options:q.options.filter(o=>!assigned.has(o.value))})).filter(q=>q.options.length);
    // Only explicitly configured additional questions belong in the new wizard.
    return canShowIntro?[...fixedGeneric,...legacy.filter(g=>configuredIds.has(g.key)),...customExtra]:[...fixedGeneric,...legacy,...customExtra];
  },[questionCatalog,activeFormConfig,legacyManualFilterGroups,canShowIntro]);
  const detailCopy=({
    es:{city:"¿En qué ciudad o provincia se ofrece tu propuesta? (si aplica)",activity:"¿A qué actividad te dedicas?",modality:"¿Cómo prestas tus servicios?",passports:"¿Qué pasaportes recibes?",all:"Todos los pasaportes",only:"Solo los países seleccionados",except:"Todos excepto los seleccionados",choose:"Selecciona una opción",passportError:"Indica qué pasaportes recibes y selecciona países si corresponde.",about:"Cuéntanos un poco sobre tu empresa o perfil (opcional)",year:"Año de inicio de actividad (opcional)",requirements:"¿Qué requisitos debe cumplir el viajero? (si aplica)",availability:"¿Cuándo comienza, cuánto dura o cuándo está disponible? (si aplica)",additional:"Sedes adicionales del oferente",add:"Añadir sede",remove:"Quitar sede",invalidLink:"Revisa la página web, los enlaces y los mapas. Usa direcciones públicas válidas.",invalidYear:"Revisa el año de inicio de actividad.",invalidVenue:"Completa el país y la ciudad de cada sede adicional."},
    en:{city:"Where is your offer available? City or region (if applicable)",activity:"What is your activity?",modality:"How do you provide your services?",passports:"Which passports do you accept?",all:"All passports",only:"Only selected countries",except:"All except selected countries",choose:"Select an option",passportError:"Confirm passport eligibility and choose countries when needed.",about:"Tell us about your business or profile (optional)",year:"Year established (optional)",requirements:"What requirements must travelers meet? (if applicable)",availability:"When does it start, how long does it last or when is it available? (if applicable)",additional:"Additional provider locations",add:"Add location",remove:"Remove location",invalidLink:"Check the website, links and maps. Use valid public addresses.",invalidYear:"Check the year established.",invalidVenue:"Enter a country and city for each additional location."},
    pt:{city:"Em qual cidade ou região sua proposta está disponível? (se aplicável)",activity:"Qual é sua atividade?",modality:"Como você presta seus serviços?",passports:"Quais passaportes você aceita?",all:"Todos os passaportes",only:"Apenas os países selecionados",except:"Todos exceto os selecionados",choose:"Selecione uma opção",passportError:"Confirme os passaportes aceitos e selecione os países quando necessário.",about:"Conte um pouco sobre sua empresa ou perfil (opcional)",year:"Ano de início da atividade (opcional)",requirements:"Quais requisitos o viajante deve cumprir? (se aplicável)",availability:"Quando começa, quanto dura ou quando está disponível? (se aplicável)",additional:"Sedes adicionais do ofertante",add:"Adicionar local",remove:"Remover local",invalidLink:"Verifique o site, os links e os mapas. Use endereços públicos válidos.",invalidYear:"Verifique o ano de início.",invalidVenue:"Informe o país e a cidade de cada local adicional."},
    it:{city:"In quale città o regione è disponibile la proposta? (se applicabile)",activity:"Qual è la tua attività?",modality:"Come offri i tuoi servizi?",passports:"Quali passaporti accetti?",all:"Tutti i passaporti",only:"Solo i paesi selezionati",except:"Tutti tranne i paesi selezionati",choose:"Seleziona un’opzione",passportError:"Conferma i passaporti accettati e seleziona i paesi se necessario.",about:"Raccontaci della tua azienda o del tuo profilo (facoltativo)",year:"Anno di inizio attività (facoltativo)",requirements:"Quali requisiti deve soddisfare il viaggiatore? (se applicabile)",availability:"Quando inizia, quanto dura o quando è disponibile? (se applicabile)",additional:"Sedi aggiuntive dell’offerente",add:"Aggiungi sede",remove:"Rimuovi sede",invalidLink:"Controlla sito, link e mappe. Usa indirizzi pubblici validi.",invalidYear:"Controlla l’anno di inizio attività.",invalidVenue:"Indica il paese e la città di ogni sede aggiuntiva."}
  } as const)[modalLocale];
  const manualFlow=canShowIntro&&sourceMode==="manual";
  const manualContactUrl=()=>{const value=normalizeProviderLink(manualContact,manualContactKind);if(!value)return "";if(manualContactKind==="whatsapp"&&/^\+?\d+$/.test(value))return "https://wa.me/"+value.replace(/^\+/,"");try{const host=new URL(value).hostname;const valid=manualContactKind==="whatsapp"?["wa.me","api.whatsapp.com","www.whatsapp.com","whatsapp.com"].includes(host):manualContactKind==="instagram"?["instagram.com","www.instagram.com"].includes(host):manualContactKind==="facebook"?["facebook.com","www.facebook.com","m.facebook.com","fb.me"].includes(host):true;return valid?value:"";}catch{return "";}};
  const formCopy=({es:{name:"Nombre de tu empresa, organización o perfil",contact:"Contacto público para validar tu oferta",invalid:"Completa el nombre, la descripción y un contacto público válido.",photo:"Sube una foto de la oferta (obligatoria sin web)",photos:"Foto principal de la oferta",logo:"Logo de tu organización (opcional)",change:"Cambiar",empty:"Sin confirmar",organization:"Tu organización",preview:"Vista previa de la publicación",desc:"Descripción de esta oportunidad",connect:"Conectar",site:"Página oficial o contacto público",missingPhoto:"Agrega una foto antes de enviar una publicación sin web.",note:"Esta es una vista previa; el equipo revisará la solicitud antes de publicarla."},en:{name:"Business, organization or profile name",contact:"Public contact to validate your offer",invalid:"Enter a name, description and valid public contact.",photo:"Upload an offer photo (required without a website)",photos:"Main offer photo",logo:"Organization logo (optional)",change:"Change",empty:"Not confirmed",organization:"Your organization",preview:"Publication preview",desc:"Opportunity description",connect:"Connect",site:"Official page or public contact",missingPhoto:"Add a photo before submitting an offer without a website.",note:"This is a preview; the team reviews the request before publishing."},pt:{name:"Nome da empresa, organização ou perfil",contact:"Contato público para validar sua oferta",invalid:"Preencha nome, descrição e um contato público válido.",photo:"Envie uma foto da oferta (obrigatória sem site)",photos:"Foto principal da oferta",logo:"Logo da organização (opcional)",change:"Alterar",empty:"Não confirmado",organization:"Sua organização",preview:"Prévia da publicação",desc:"Descrição da oportunidade",connect:"Conectar",site:"Página oficial ou contato público",missingPhoto:"Adicione uma foto antes de enviar uma oferta sem site.",note:"Esta é uma prévia; a equipe revisará a solicitação."},it:{name:"Nome dell’azienda, organizzazione o profilo",contact:"Contatto pubblico per verificare l’offerta",invalid:"Inserisci nome, descrizione e un contatto pubblico valido.",photo:"Carica una foto dell’offerta (obbligatoria senza sito)",photos:"Foto principale dell’offerta",logo:"Logo dell’organizzazione (facoltativo)",change:"Modifica",empty:"Non confermato",organization:"La tua organizzazione",preview:"Anteprima della pubblicazione",desc:"Descrizione dell’opportunità",connect:"Contatta",site:"Pagina ufficiale o contatto pubblico",missingPhoto:"Aggiungi una foto prima di inviare un’offerta senza sito.",note:"Questa è un’anteprima; la richiesta sarà verificata."}} as const)[modalLocale];
  const validateBasic = () => {
    if (!effectiveCountry) {
      setIsOpenModal?.(true);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("tg-open-country-modal"));
      }
      toast.error("Elegi tu pais de pasaporte para continuar.");
      return false;
    }
    if (emailError.length > 0) {
      toast.error(t("email_valido"));
      return false;
    }
    if (!publicationTitle.trim()) {
      setIsEmptyPublicationTitle(true);
      toast.error(mt("oferente_toast_titulo"));
      return false;
    }
    setIsEmptyPublicationTitle(false);

    if (!profileName.trim()) {
      setIsEmptyProfileName(true);
      toast.error(mt("oferente_toast_nombre"));
      return false;
    }
    setIsEmptyProfileName(false);

    if (!proposalCategories.length) {
      setIsEmptyProposalCategory(true);
      toast.error(mt("oferente_toast_subcategoria_requerida"));
      return false;
    }
    setIsEmptyProposalCategory(false);

    if (!email.trim()) {
      setIsEmptyEmail(true);
      toast.error(t("completa_campo_email"));
      return false;
    }
    setIsEmptyEmail(false);

    if (!canShowIntro && !isIntermediario && !isOfrezco) {
      toast.error(t("seleccionar_como_actuas"));
      return false;
    }
    if (!destinationCountry.trim()) {
      toast.error(mt("oferente_toast_destino"));
      return false;
    }
    if (!languages.length) {
      toast.error(mt("oferente_toast_idioma"));
      return false;
    }
    if (!description.trim()) {
      toast.error(mt("oferente_toast_descripcion"));
      return false;
    }
    if (!providerDetails.passportMode || (providerDetails.passportMode!=="all"&&!passportCountries.length)) {toast.error(detailCopy.passportError);return false;}
    if (manualFlow) {
      if(!manualContactUrl()){toast.error(formCopy.invalid);return false;}
      if(!serviceImages.length){toast.error(formCopy.missingPhoto);return false;}
    } else {
      if (!website.trim()) {toast.error(mt("oferente_toast_web"));return false;}
      if (!normalizeProviderLink(website)) {toast.error(detailCopy.invalidLink);return false;}
    }
    if (!acceptedTerms) {
      setIsEmptyTerms(true);
      toast.error(mt("oferente_toast_terminos"));
      return false;
    }
    if (canShowIntro&&((providerDetails.destinationMapUrl.trim()&&!normalizeProviderLink(providerDetails.destinationMapUrl,"map"))||[primaryVenue,...providerDetails.additionalVenues].some(v=>v.mapUrl.trim()&&!normalizeProviderLink(v.mapUrl,"map"))||contactLinks.some(v=>v.url.trim()&&!normalizeProviderLink(v.url,v.kind)))) {toast.error(detailCopy.invalidLink);return false;}
    if (canShowIntro && providerDetails.providerStartYear && (!/^\d{4}$/.test(providerDetails.providerStartYear)||Number(providerDetails.providerStartYear)>new Date().getFullYear()||Number(providerDetails.providerStartYear)<1000)) {toast.error(detailCopy.invalidYear);return false;}
    if (canShowIntro&&(providerDetails.additionalVenues.some(v=>!v.country.trim()||!v.city.trim())||(!primaryVenue.country.trim()&&Boolean(primaryVenue.city.trim()||primaryVenue.mapUrl.trim())))) {toast.error(detailCopy.invalidVenue);return false;}
    setIsEmptyTerms(false);
    return true;
  };

  const validateFeatured = () => {
    if (!validateBasic()) return false;
    if (!included.trim()&&!providerDetails.prestaciones.length&&!canShowIntro) {
      toast.error(
        locale === "en"
          ? "Please fill in what your service includes"
          : locale === "pt"
            ? "Por favor preencha o que seu serviço inclui"
            : locale === "it"
              ? "Compila cosa include il tuo servizio"
              : "Por favor completa el campo obligatorio: ¿Qué incluye tu servicio?",
      );
      return false;
    }
    if (!canShowIntro && providerDetails.providerStartYear && (!/^\d{4}$/.test(providerDetails.providerStartYear)||Number(providerDetails.providerStartYear)>new Date().getFullYear()||Number(providerDetails.providerStartYear)<1000)) {toast.error(detailCopy.invalidYear);return false;}
    if (providerDetails.additionalVenues.some(v=>!v.country.trim()||!v.city.trim())) {toast.error(detailCopy.invalidVenue);return false;}
    if (contactLinks.filter(v=>v.url.trim()).length>12) {toast.error(detailCopy.invalidLink);return false;}
    if ([primaryVenue,...providerDetails.additionalVenues].some(v=>v.mapUrl.trim()&&!normalizeProviderLink(v.mapUrl,"map")) || contactLinks.some(v=>v.url.trim()&&!normalizeProviderLink(v.url,v.kind))) {toast.error(detailCopy.invalidLink);return false;}
    if (!primaryVenue.country.trim()&&!canShowIntro) {
      toast.error(mt("oferente_toast_sede"));
      return false;
    }
    return true;
  };

  const applyPromoCode = async (): Promise<{ valid: boolean; promoInfo?: typeof promoValidation; isFree?: boolean; data?: Record<string, unknown> }> => {
    if(isPreview)return {valid:false};
    const code = promoCode.trim();
    if (!code) {
      setPromoValidation((prev) => ({ ...prev, applied: false, message: mt("oferente_promo_empty_code"), error: true }));
      return { valid: false };
    }
    try {
      const response = await fetch("/api/promo-codes/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, country: destinationCountry.trim() || effectiveCountry, pricingOption }),
      });
      const data = await response.json().catch(() => ({}));
      if (pricingContextRef.current !== pricingContext) return {valid:false};
      if (!response.ok || data?.ok === false) {
        setPromoValidation((prev) => ({
          ...prev,
          applied: false,
          code: "",
          discountPercent: 0,
          discountedAmount: effectivePlanPricing.amount > 0 ? effectivePlanPricing.amount : null,
          message: mt(promoMessageKey(data)),
          error: true,
        }));
        return { valid: false, data };
      }
      const promoScope = String(data?.promo?.scope ?? "").toLowerCase();
      const customPrice = data?.promo?.customPrice !== null && data?.promo?.customPrice !== undefined && Number.isFinite(Number(data.promo.customPrice)) && Number(data.promo.customPrice) >= 0
        ? Number(data.promo.customPrice)
        : null;
      const durationDays = data?.promo?.durationDays !== null && data?.promo?.durationDays !== undefined && Number.isFinite(Number(data.promo.durationDays)) && Number(data.promo.durationDays) > 0
        ? Number(data.promo.durationDays)
        : null;
      const discountPercent = Number(data?.promo?.discountPercent ?? 0);

      const hasCustomPrice = customPrice !== null;
      const calculatedDiscountedAmount = Number(data?.pricing?.discountedAmount);
      if (data?.pricing?.discountedAmount == null || !Number.isFinite(calculatedDiscountedAmount) || calculatedDiscountedAmount < 0) {
        throw new Error("Invalid server price");
      }

      let appliedMessage = "";
      if (hasCustomPrice) {
        if (discountPercent > 0) {
          appliedMessage = locale === "en"
            ? `Promo code applied! ${discountPercent}% discount on fixed price: ${effectivePlanPricing.currency} ${customPrice}`
            : `¡Código promocional aplicado! ${discountPercent}% de descuento sobre precio fijo: ${effectivePlanPricing.currency} ${customPrice}`;
        } else {
          appliedMessage = locale === "en"
            ? `Promo code applied! Fixed price: ${effectivePlanPricing.currency} ${customPrice}`
            : `¡Código promocional aplicado! Precio fijo: ${effectivePlanPricing.currency} ${customPrice}`;
        }
      } else {
        appliedMessage = locale === "en"
          ? `Promo code applied! ${discountPercent}% discount`
          : `¡Código promocional aplicado! ${discountPercent}% de descuento`;
      }

      const originalAmount = data?.pricing?.originalAmount == null ? null : Number(data.pricing.originalAmount);

      const promoInfo = {
        applied: true,
        code: String(data?.promo?.code ?? code).toUpperCase(),
        discountPercent,
        customPrice,
        durationDays,
        scope: promoScope,
        originalAmount,
        discountedAmount: calculatedDiscountedAmount,
        message: appliedMessage,
        error: false,
      };

      setPromoValidation(promoInfo);
      setPromoCode(String(data?.promo?.code ?? code).toUpperCase());
      const isFree = promoInfo.discountedAmount === 0 || discountPercent === 100 || (hasCustomPrice && calculatedDiscountedAmount === 0);
      return { valid: true, promoInfo, isFree, data };
    } catch {
      setPromoValidation((prev) => ({ ...prev, applied: false, message: mt("oferente_promo_validate_error"), error: true }));
      return { valid: false };
    }
  };

  const confirmedPassportMode = providerDetails.passportMode;
  const selectedDescriptionLabels = (key: string) => questionCatalog.find(question => question.key === key)?.options
    .filter(option => providerDetails.filterSelections.includes(option.value)).map(option =>
      providerDetails.conditionalAnswers[`${key}:${option.id}`]?.trim() || option.label).join(", ") ?? "";
  const displayPrice = priceEntries.find(entry => entry.currency && /^\d+(?:[.,]\d+)?$/.test(entry.amount.trim()));
  const billingPeriod = ({month:mt("oferente_periodo_mes"),week:mt("oferente_periodo_semana"),day:mt("oferente_periodo_dia"),year:mt("oferente_periodo_anio"),once:mt("oferente_periodo_unico")} as Record<string,string>)[pricePeriod];
  const presentation = completeDraftDetails(passportDescription(description,modalLocale,confirmedPassportMode,passportCountries), modalLocale, {
    audience: selectedDescriptionLabels("field-audience"),
    requirements: providerExtraNotes(providerDetails.requirements) || selectedDescriptionLabels("field-requirements"),
    summary: [
      providerDetails.startDate || selectedDescriptionLabels("field-start"),
      selectedDescriptionLabels("field-duration"),
      priceNegotiable ? mt("oferente_a_convenir") : displayPrice
        ? [displayPrice.currency, displayPrice.amount.trim(), billingPeriod].filter(Boolean).join(" ")
        : selectedDescriptionLabels("field-cost"),
    ],
    included: providerExtraNotes(included) || providerDetails.prestaciones.join(", "),
    excluded: providerExtraNotes(notIncluded) || providerDetails.excludedPrestaciones.join(", "),
  });
  const buildPayload = (
    publicationPlan: "basic_free" | "featured" | "monthly",
    activePromo = promoValidation,
  ) => {
    const cleanVenue = {
      country: primaryVenue.country.trim(),
      city: primaryVenue.city.trim(),
      mapUrl: primaryVenue.mapUrl.trim(),
    };
    const venueEntries = [cleanVenue,...providerDetails.additionalVenues].filter(v=>v.country||v.city||v.mapUrl).map(v=>({country:v.country.trim(),city:v.city.trim(),mapUrl:v.mapUrl.trim()?normalizeProviderLink(v.mapUrl,"map")||"":""}));
    const socialLinksDetailed = contactLinks
      .map((entry) => ({
        kind: entry.kind,
        label: entry.label.trim(),
        url: normalizeProviderLink(entry.url,entry.kind)||"",
      }))
      .filter((entry) => entry.url);
    const socialLinks = socialLinksDetailed.map((entry) => entry.url);
    const cleanPrices = priceNegotiable||(canShowIntro&&knownFreeCost)
      ? []
      : priceEntries
          .filter((entry) => entry.currency && entry.amount.trim())
          .filter((entry, index, self) => self.findIndex((item) => item.currency === entry.currency) === index);
    const primaryPrice = cleanPrices[0] ?? { currency: "", amount: "" };
    const currentPlanPricing = publicationPlan === "monthly" ? monthlyPlanPricing : chosenFeaturedPricing;
    const effectivePlanAmount = currentPlanPricing.amount > 0 ? currentPlanPricing.amount : 0;
    const isPromoValid = activePromo.applied && !activePromo.error;
    const isPromoFree = isPromoValid && (activePromo.discountPercent === 100 || (activePromo.customPrice !== null && activePromo.customPrice === 0) || activePromo.discountedAmount === 0);
    const discountedPlanAmount = isPromoValid && activePromo.discountedAmount !== null
      ? Number(activePromo.discountedAmount)
      : (isPromoFree ? 0 : effectivePlanAmount);
    const isPaidPlan = publicationPlan === "featured" || publicationPlan === "monthly";
    const effectivePlanDurationDays = isPromoValid && activePromo.durationDays
      ? activePromo.durationDays
      : (chosenFeaturedPricing.durationDays || 120);

    return {
      taxonomyType: "oferente",
      status: "pendiente",
      publicationPlan,
      publicationTitle: publicationTitle.trim(),
      name: profileName.trim(),
      phone: "",
      email,
      typeProfile: providerType ? [providerType] : [],
      category: proposalCategories,
      activity: providerDetails.activity,
      modality: providerDetails.modality,
      filterSelections: providerDetails.filterSelections,
      prestaciones: providerDetails.prestaciones,
      excludedPrestaciones: providerDetails.excludedPrestaciones,
      languages,
      isOfrezco,
      isIntermediario,
      isPartnerPromoApplicant: isPromoValid && activePromo.scope === "partners",
      destinationCountry,
      city: providerDetails.destinationCity.trim(),
      destinationCity: providerDetails.destinationCity.trim(),
      destinationMapUrl: normalizeProviderLink(providerDetails.destinationMapUrl,"map")||"",
      startDate:canShowIntro&&knownAllYear&&!isPaidPlan?"":providerDetails.startDate,
      keyCountries:isPaidPlan?providerDetails.keyCountries:[],
      travelOrientation:isPaidPlan?providerDetails.travelOrientation:"",
      sourceDescription:analysisSource.slice(0,4000),
      conditionalAnswers:Object.fromEntries(Object.entries(providerDetails.conditionalAnswers).filter(([key,value])=>{const [question,id]=key.split(":");const option=questionCatalog.find(q=>q.key===question)?.options.find(o=>o.id===id);const config=activeFormConfig.questions.find(q=>q.blockId===question);const selected=question==="field-type"?[providerType]:question==="field-activity"?providerDetails.activity:question==="field-modality"?providerDetails.modality:question==="field-language"?languages:question==="field-included"?providerDetails.prestaciones:question==="field-excluded"?providerDetails.excludedPrestaciones:providerDetails.filterSelections;return Boolean(value.trim()&&option&&config?.conditionalInputs?.[id]&&selected.includes(option.value));})),
      headquarterCountry: cleanVenue.country,
      headquarterCity: cleanVenue.city,
      headquarterMapUrl: normalizeProviderLink(cleanVenue.mapUrl,"map")||"",
      venues: isPaidPlan ? venueEntries : venueEntries.slice(0,1),
      receivingCountriesMode: providerDetails.passportMode || "all",
      receivingCountries: providerDetails.passportMode==="all"?[]:passportCountries,
      providerDescription: providerDetails.providerDescription,
      providerStartYear: isPaidPlan || canShowIntro ? providerDetails.providerStartYear : "",
      requirements: providerDetails.requirements,
      availability: providerDetails.availability,
      contanos: presentation.slice(0, 4000),
      ...(canShowIntro?{sourceMode:manualFlow?"manual":"web"}:{}),
      website: manualFlow?manualContactUrl():normalizeProviderLink(website)||"",
      images: isPaidPlan?serviceImages:serviceImages.slice(0,1),
      imageAssets: isPaidPlan?serviceImageAssets:serviceImageAssets.slice(0,1),
      providerLogo:isPaidPlan?providerLogo:"",
      providerLogoAsset:isPaidPlan?providerLogoAsset:null,
      included: providerExtraNotes(included,providerDetails.prestaciones).slice(0,500),
      notIncluded: providerExtraNotes(notIncluded,providerDetails.excludedPrestaciones).slice(0,500),
      socialLinks: isPaidPlan?socialLinks:[],
      socialLinksDetailed: isPaidPlan?socialLinksDetailed:[],
      price: primaryPrice.amount,
      currency: primaryPrice.currency,
      priceByCurrency: cleanPrices,
      priceNegotiable:priceNegotiable&&!(canShowIntro&&knownFreeCost),
      pricePeriod: !priceNegotiable&&cleanPrices.length?pricePeriod:"",
      promoCode: activePromo.code || promoCode,
      planAmount: isPaidPlan ? (isPromoValid && typeof activePromo.customPrice === "number" && activePromo.customPrice >= 0 ? activePromo.customPrice : effectivePlanAmount) : 0,
      planCurrency: isPaidPlan ? currentPlanPricing.currency : "USD",
      discountedPlanAmount: isPaidPlan ? discountedPlanAmount : 0,
      planDurationDays: effectivePlanDurationDays,
      ...(publicationPlan === "featured" && !resumeMode && !publicationChangeMode ? {
        pricingOption,
        featuredQuote: {amount:discountedPlanAmount,currency:currentPlanPricing.currency,durationDays:effectivePlanDurationDays},
      } : {}),
      paymentType: publicationPlan === "monthly" ? "monthly" : publicationPlan === "featured" ? "one_time" : "",
      planType: publicationPlan === "monthly" ? "featured_monthly" : publicationPlan === "featured" ? "featured_120d" : "",
      requestKind,
      previousPlan: previousPlan ?? "",
      requestedPlan: publicationPlan === "monthly" ? "featured_monthly" : publicationPlan === "featured" ? `Destacado ${effectivePlanDurationDays} días` : "basic_free",
      sourceServiceId: sourceServiceId.trim(),
      sourcePublicationId: sourcePublicationId.trim(),
      country: destinationCountry.trim() || effectiveCountry,
      locale,
      acceptedTerms: true,
      submittedViaPortal: Boolean(initialEmail.trim()),
      portalOwnerEmail: initialEmail.trim().toLowerCase(),
      turnstileToken,
    };
  };

  const refreshChangedPricing = () => {
    setPricingLoading(true);
    setPricingRefresh(previous=>previous+1);
    setPromoValidation(previous=>({...previous,applied:false,code:"",message:"",error:false,discountPercent:0,customPrice:null,discountedAmount:null,durationDays:null}));
    setStep("basic");
    setBasicPhase("confirm");
    setReviewEditingBasic(false);
  };

  const submit = async (publicationPlan: "basic_free" | "featured" | "monthly") => {
    if(isPreview){if(publicationPlan==="basic_free"){setFreeSubmissionComplete(true);modalBodyRef.current?.scrollTo({top:0});}else toast("Vista previa: no se envió ninguna publicación.");return;}
    if (String(publicationPlan) === "monthly") { toast.error("El plan mensual aún no está disponible."); return; }
    if (isLoading) return;
    if (!validateBasic()) return;
    const isPaidPlan = publicationPlan === "featured" || publicationPlan === "monthly";
    if (isPaidPlan && (step !== "review" || !validateFeatured())) return;
    if (!turnstileToken) {
      toast.error(mt("oferente_turnstile_required"));
      return;
    }
    const isPublicationChangeRequest = publicationChangeMode || requestKind === "edit_publication";
    const isResumePaidWithoutNewCharge = isPaidPlan && (canReuseCompletedPayment || isPublicationChangeRequest);
    if (isPaidPlan && !resumeMode && !isResumePaidWithoutNewCharge && (pricingLoading || chosenFeaturedPricing.amount <= 0)) {
      toast.error(({es:"No hay un precio activo para esta opción.",en:"This option has no active price.",pt:"Esta opção não tem preço ativo.",it:"Questa opzione non ha un prezzo attivo."} as const)[modalLocale]);
      return;
    }

    let activePromo = promoValidation;
    if (isPaidPlan && !isResumePaidWithoutNewCharge && promoCode.trim()) {
      const result = await applyPromoCode();
      if (!result.valid) {
        setIsLoading(false);
        return;
      }
      if (result.promoInfo) {
        activePromo = result.promoInfo;
        // Never initiate checkout at a different promotional amount or duration
        // from the review the provider just confirmed.
        if (step === "review" && (!promoValidation.applied || promoValidation.error ||
          promoValidation.code !== activePromo.code || promoValidation.discountedAmount !== activePromo.discountedAmount ||
          promoValidation.durationDays !== activePromo.durationDays || promoValidation.customPrice !== activePromo.customPrice)) {
          toast(reviewCopy.promoChanged);
          return;
        }
      }
    }

    const currentPlanPricing = publicationPlan === "monthly" ? monthlyPlanPricing : chosenFeaturedPricing;
    const basePlanAmount = currentPlanPricing.amount > 0 ? currentPlanPricing.amount : 0;
    const isPromoFree = activePromo.applied && (activePromo.discountPercent === 100 || (activePromo.customPrice !== null && activePromo.customPrice === 0) || activePromo.discountedAmount === 0);
    const effectivePlanAmount = activePromo.applied && activePromo.discountedAmount !== null
      ? activePromo.discountedAmount
      : (isPromoFree ? 0 : basePlanAmount);
    const isZeroAmountPlan = isPaidPlan && (effectivePlanAmount === 0 || isPromoFree);

    let preparedPaymentTab: Window | null = null;
    let keepPaymentLoading = false;
    if (isPaidPlan && !isResumePaidWithoutNewCharge && !isZeroAmountPlan) {
      setPaymentUi({ status: "preparing", messageKey: "oferente_pago_preparando" });
      const pendingServiceId = String((resumeMode ? resumeSubmissionId : submittedServiceIdRef.current) || "pending").trim() || "pending";
      const preparingUrl = `${window.location.origin}/featured-payment-launch?serviceId=${encodeURIComponent(pendingServiceId)}&locale=${encodeURIComponent(locale)}&state=preparing`;
      preparedPaymentTab = window.open(preparingUrl, "_blank");
      if (!preparedPaymentTab) {
        setPaymentUi({ status: "error", messageKey: "oferente_pago_popup_error" });
        return;
      }
      paymentTabRef.current = preparedPaymentTab;
      paymentResultReceivedRef.current = false;
      setIsLoading(true);
    } else if (isZeroAmountPlan) {
      setPaymentUi({ status: "preparing", messageKey: "oferente_destacado_gratis_procesando" });
    } else {
      setPaymentUi({ status: "idle" });
    }

    setIsLoading(true);
    try {
      if (resumeMode && !String(resumeSubmissionId || "").trim()) {
        throw new Error(t("enlace_reanudacion_invalido"));
      }
      const endpoint = resumeMode
        ? `/api/provider-portal/submissions/${encodeURIComponent(String(resumeSubmissionId || "").trim())}`
        : isPublicationChangeRequest && sourcePublicationId.trim()
          ? `/api/provider-portal/publications/${encodeURIComponent(sourcePublicationId.trim())}/change-request`
        : "/api/travel-services";
      const response = await fetch(endpoint, {
        method: resumeMode ? "PUT" : "POST",
        credentials: resumeMode || isPublicationChangeRequest ? "include" : undefined,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(publicationPlan, activePromo)),
      }).finally(() => {
        // A submission attempt can consume the token even when the request fails.
        setTurnstileToken("");
        setTurnstileResetKey(value => value + 1);
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errCode = String(data?.errorCode ?? "");
        if(errCode==="unsafe_provider_link") throw new Error(detailCopy.invalidLink);
        if(errCode==="featured_quote_changed") refreshChangedPricing();
        const errReason = String(data?.reason ?? "");
        const isPromoError =
          errCode.startsWith("promo_") ||
          ["invalid", "partner_only", "expired", "max_uses_reached", "already_used_by_user", "inactive", "empty_code"].includes(errReason);
        if (isPaidPlan && isPromoError) {
          setPromoValidation((prev) => ({
            ...prev,
            applied: false,
            code: "",
            discountPercent: 0,
            discountedAmount: effectivePlanPricing.amount > 0 ? effectivePlanPricing.amount : null,
            message: mt(promoMessageKey(data)),
            error: true,
          }));
          try {
            preparedPaymentTab?.close();
          } catch {}
          setPaymentUi({ status: "idle" });
          return;
        }
        throw new Error(String(data?.details ?? data?.error ?? "") || (isPublicationChangeRequest ? mt("oferente_toast_cambios_error") : t("error_form")));
      }
      const serviceId = String(data?.item?.id ?? data?.id ?? resumeSubmissionId ?? "").trim();
      submittedServiceIdRef.current = serviceId;
      const isReallyFree = publicationPlan === "basic_free" || (isResumePaidWithoutNewCharge && (data?.item?.paymentStatus === "paid" || isPublicationChangeRequest)) || data?.isFreePromo === true;
      if (isReallyFree) {
        try {
          preparedPaymentTab?.close();
        } catch {}
        clearDraft();
        toast.success(
          isPublicationChangeRequest
            ? mt("oferente_toast_cambios_enviados")
            : resumeMode
              ? t("solicitud_reenviada")
              : (isZeroAmountPlan ? (mt("oferente_destacado_gratis_exito") || "¡Tu publicación destacada fue enviada y está en revisión!") : mt("oferente_toast_nueva_publicacion")),
          { duration: 7000 },
        );
        onSubmitted?.({ serviceId, plan: publicationPlan });
        submittedServiceIdRef.current = null;
        setIsLoading(false);
        if(publicationPlan==="basic_free"&&canShowIntro&&!onSubmitted){setFreeSubmissionComplete(true);modalBodyRef.current?.scrollTo({top:0});}else onClose();
        return;
      }

      if (isPaidPlan) {
        const paidPayload = buildPayload(publicationPlan, activePromo);
        const checkoutResponse = await fetch("/api/payments/featured/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            serviceId,
            country: destinationCountry.trim() || effectiveCountry,
            amount: paidPayload.discountedPlanAmount,
            currency: paidPayload.planCurrency,
            promoCode: activePromo.code || promoCode,
            email,
            paymentType: publicationPlan === "monthly" ? "monthly" : "one_time",
            planType: publicationPlan === "monthly" ? "featured_monthly" : "featured_120d",
            locale,
          }),
        });
        const checkoutData = await checkoutResponse.json().catch(() => ({}));
        if (!checkoutResponse.ok || !checkoutData?.redirectUrl) {
          if (checkoutData?.errorCode === "featured_quote_changed" && !resumeMode) refreshChangedPricing();
          throw new Error(String(checkoutData?.error ?? "payment_checkout_failed"));
        }
        if (checkoutData?.providerMode === "free_promo" || checkoutData?.providerMode === "already_paid") {
          try {
            preparedPaymentTab?.close();
          } catch {}
          clearDraft();
          toast.success(mt("oferente_destacado_gratis_exito") || "¡Tu publicación destacada fue enviada y está en revisión!", { duration: 6000 });
          onSubmitted?.({ serviceId, plan: publicationPlan });
          onClose();
          return;
        }
        const redirectUrl = String(checkoutData.redirectUrl);
        const launchUrl = `${window.location.origin}/featured-payment-launch?serviceId=${encodeURIComponent(serviceId)}&locale=${encodeURIComponent(locale)}&redirect=${encodeURIComponent(btoa(redirectUrl))}&state=connecting`;
        const paymentTab = preparedPaymentTab ?? window.open(launchUrl, "_blank");
        if (!paymentTab) {
          if (submittedServiceIdRef.current) {
            void fetch("/api/payments/featured/return", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ serviceId: submittedServiceIdRef.current, status: "cancel" }),
            }).catch(() => null);
            submittedServiceIdRef.current = null;
          }
          setPaymentUi({ status: "error", messageKey: "oferente_pago_popup_error" });
          return;
        }
        paymentTabRef.current = paymentTab;
        paymentResultReceivedRef.current = false;
        try {
          paymentTab.location.replace(launchUrl);
        } catch {
          paymentTabRef.current = null;
          if (submittedServiceIdRef.current) {
            void fetch("/api/payments/featured/return", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ serviceId: submittedServiceIdRef.current, status: "cancel" }),
            }).catch(() => null);
            submittedServiceIdRef.current = null;
          }
          try {
            paymentTab.close();
          } catch {}
          setPaymentUi({ status: "error", messageKey: "oferente_pago_popup_error" });
          return;
        }
        submittedServiceIdRef.current = serviceId;
        keepPaymentLoading = false;
        setIsLoading(false);
        setPaymentUi({ status: "preparing", messageKey: "oferente_pago_redirigiendo" });
        toast.success(mt("oferente_pago_redirigiendo") || "Te estamos llevando al checkout seguro para completar tu pago.", { duration: 6000 });
        return;
      }
      clearDraft();
      toast.success(mt("oferente_toast_revision"), { duration: 6000 });
      onClose();
    } catch (error) {
      try {
        preparedPaymentTab?.close();
      } catch {}
      if (isPaidPlan) {
        const detail = error instanceof Error && error.message && error.message !== "payment_checkout_failed"
          ? error.message
          : undefined;
        setPaymentUi({ status: "error", messageKey: "oferente_pago_error", detail });
        toast.error(detail || mt("oferente_pago_error"), { duration: 7000 });
        modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        toast.error(error instanceof Error && error.message ? error.message : (isPublicationChangeRequest ? mt("oferente_toast_cambios_error") : t("error_form")));
      }
    } finally {
      if (!keepPaymentLoading) setIsLoading(false);
    }
  };

  const goPaid = async (plan: "featured" | "monthly", planType: "featured_120d" | "featured_monthly") => {
    if(isPreview){setSelectedPlan(plan);setSelectedPaidPlanType(planType);setStep("featured");return;}
    if (isLoading) return;
    if (!validateBasic()) return;
    setPaymentUi({ status: "idle" });
    setSelectedPlan(plan);
    setSelectedPaidPlanType(planType);
    if (promoCode.trim()) {
      const result = await applyPromoCode();
      if (!result.valid) return;
    }
    setReviewEditingBasic(false);
    setIsOpenModalAI(false);
    setStep("featured");
    setFeaturedTypeFocusKey((prev) => prev + 1);
  };

  useEffect(() => {
    setSelectedPlan(initialPlan);
  }, [initialPlan]);

  useEffect(() => {
    setSelectedPaidPlanType(preferredPaidPlanType);
  }, [preferredPaidPlanType]);

  const choosePricingOption = (option: FeaturedPricingOption) => {
    if (option === pricingOption) return;
    setPricingOption(option);
    setPromoValidation(previous=>({...previous,applied:false,code:"",message:"",error:false,
      discountPercent:0,customPrice:null,discountedAmount:null,durationDays:null}));
  };

  const paidPlanTitle = selectedPlan === "monthly"
    ? (locale === "en" ? "Monthly plan" : locale === "pt" ? "Plano mensal" : locale === "it" ? "Piano mensile" : "Plan mensual")
    : mt("oferente_publicacion_destacada");
  const reviewCopy = ({
    es:{heading:"Revisa tu publicación",intro:"Comprueba todos los datos antes de confirmar. Puedes editarlos o pedirle ayuda al asistente.",continue:"Revisar publicación",editBasic:"Editar datos básicos",editFeatured:"Editar datos del destacado",return:"Volver a la revisión",pay:"Confirmar e ir al pago",notSet:"Sin completar",all:"Todos los pasaportes",accepted:"Aceptados",notAccepted:"No aceptados",plan:"Plan seleccionado",price:"Importe de la publicación",duration:"Duración",days:"días",promo:"Código promocional",editText:"Puedes modificar estos textos directamente o con el asistente.",description:"Descripción",title:"Título de la publicación",noNewCharge:"Sin nuevo cobro",write:"Escribe aquí",promoChanged:"El importe o las condiciones del código se actualizaron. Revisa los datos y confirma de nuevo."},
    en:{heading:"Review your publication",intro:"Check all details before confirming. You can edit them or ask the assistant for help.",continue:"Review publication",editBasic:"Edit basic details",editFeatured:"Edit featured details",return:"Back to review",pay:"Confirm and proceed to payment",notSet:"Not provided",all:"All passports",accepted:"Accepted",notAccepted:"Not accepted",plan:"Selected plan",price:"Publication fee",duration:"Duration",days:"days",promo:"Promo code",editText:"Edit these texts directly or with the assistant.",description:"Description",title:"Publication title",noNewCharge:"No new charge",write:"Write here",promoChanged:"The promotional terms or amount changed. Review the details and confirm again."},
    pt:{heading:"Revise sua publicação",intro:"Confira todos os dados antes de confirmar. Você pode editá-los ou pedir ajuda ao assistente.",continue:"Revisar publicação",editBasic:"Editar dados básicos",editFeatured:"Editar dados do destaque",return:"Voltar à revisão",pay:"Confirmar e ir ao pagamento",notSet:"Não informado",all:"Todos os passaportes",accepted:"Aceitos",notAccepted:"Não aceitos",plan:"Plano selecionado",price:"Valor da publicação",duration:"Duração",days:"dias",promo:"Código promocional",editText:"Edite estes textos diretamente ou com o assistente.",description:"Descrição",title:"Título da publicação",noNewCharge:"Sem nova cobrança",write:"Escreva aqui",promoChanged:"O valor ou as condições promocionais mudaram. Revise os dados e confirme novamente."},
    it:{heading:"Rivedi la tua pubblicazione",intro:"Controlla tutti i dati prima di confermare. Puoi modificarli o chiedere aiuto all’assistente.",continue:"Rivedi pubblicazione",editBasic:"Modifica dati di base",editFeatured:"Modifica dati in evidenza",return:"Torna alla revisione",pay:"Conferma e vai al pagamento",notSet:"Non indicato",all:"Tutti i passaporti",accepted:"Accettati",notAccepted:"Non accettati",plan:"Piano selezionato",price:"Costo della pubblicazione",duration:"Durata",days:"giorni",promo:"Codice promozionale",editText:"Modifica questi testi direttamente o con l’assistente.",description:"Descrizione",title:"Titolo della pubblicazione",noNewCharge:"Nessun nuovo addebito",write:"Scrivi qui",promoChanged:"L’importo o le condizioni promozionali sono cambiati. Controlla i dati e conferma di nuovo."}
  } as const)[modalLocale];
  const paperCopy = ({es:{edit:"Editar",done:"Finalizar edición",updated:"Cambios actualizados",classification:"Categorías y tipo de propuesta",contact:"Contacto y condiciones",identity:"Datos del oferente",venue:"Sede y ubicación",images:"Galería de imágenes",category:"Categorías",languages:"Idiomas de atención",destination:"País de destino",profile:"Nombre del perfil o marca",email:"Correo de contacto con TravelGrin"},en:{edit:"Edit",done:"Finish editing",updated:"Changes updated",classification:"Categories and proposal type",contact:"Contact and terms",identity:"Provider details",venue:"Venue and location",images:"Image gallery",category:"Categories",languages:"Service languages",destination:"Destination country",profile:"Profile or brand name",email:"Contact email for TravelGrin"},pt:{edit:"Editar",done:"Concluir edição",updated:"Alterações atualizadas",classification:"Categorias e tipo de proposta",contact:"Contato e condições",identity:"Dados do ofertante",venue:"Sede e localização",images:"Galeria de imagens",category:"Categorias",languages:"Idiomas de atendimento",destination:"País de destino",profile:"Nome do perfil ou marca",email:"E-mail de contato com TravelGrin"},it:{edit:"Modifica",done:"Termina modifica",updated:"Modifiche aggiornate",classification:"Categorie e tipo di proposta",contact:"Contatti e condizioni",identity:"Dati dell’offerente",venue:"Sede e posizione",images:"Galleria immagini",category:"Categorie",languages:"Lingue di servizio",destination:"Paese di destinazione",profile:"Nome del profilo o marchio",email:"Email di contatto con TravelGrin"}} as const)[modalLocale];
  const includedLabel = mt("oferente_incluye_placeholder").replace(/^\*\s*/,"");
  const notIncludedLabel = mt("oferente_no_incluye_placeholder").replace(/^\*\s*/,"");
  const isPublicationChangeRequestMode = publicationChangeMode || requestKind === "edit_publication";
  const resumeSubmitLabel = locale === "en"
    ? "Update publication"
    : locale === "pt"
      ? "Atualizar publicação"
      : locale === "it"
        ? "Aggiorna pubblicazione"
        : "Actualizar publicación";
  const basicSubmitLabel = isPublicationChangeRequestMode
    ? mt("oferente_solicitar_cambios")
    : resumeMode
      ? resumeSubmitLabel
      : mt("oferente_publicar_gratis");
  const monthlySubmitLabel = locale === "en" ? "Subscribe monthly" : locale === "pt" ? "Assinar mensal" : locale === "it" ? "Attiva piano mensile" : "Contratar mensual";
  const visiblePlanSet = new Set(visiblePlans);

  const visiblePlanCount =
    (visiblePlanSet.has("basic_free") ? 1 : 0) +
    (visiblePlanSet.has("featured") ? 1 : 0);
  const useCompactPlanCards =
    compactPlanCards &&
    visiblePlanSet.has("basic_free") &&
    visiblePlanSet.has("featured");
  const useSinglePlanCard = visiblePlanCount === 1;
  const useCompactPlanCardSize = useCompactPlanCards || useSinglePlanCard;
  const planCardsGridClass = useCompactPlanCards
    ? "max-w-[38rem] md:grid-cols-2"
    : useSinglePlanCard
      ? "max-w-[21rem] md:grid-cols-1"
      : `max-w-[920px] xl:gap-5 ${visiblePlanCount >= 3 ? "lg:grid-cols-3" : visiblePlanCount === 2 ? "md:grid-cols-2" : "md:grid-cols-1"}`;

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>("[data-featured-type='1'] select, [data-featured-type='1'] button");
      if (step === "featured") el?.focus();
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "auto" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [step, featuredTypeFocusKey]);

  const handleProviderLogoUpload = async (file: File | null) => {
    if(isPreview){toast("Vista previa: las imágenes no se suben.");return;}
    if (!file || mediaUploadLock.current) return;
    if (!file.type.startsWith("image/")) {
      toast.error(mt("oferente_toast_imagen_valida"));
      return;
    }
    mediaUploadLock.current = true;
    setMediaUploading(true);
    try {
      const optimized = await fileToCompressedImageAsset(file);
      setProviderLogo(optimized.url);
      setProviderLogoAsset(optimized);
      setProviderLogoName(file.name.replace(/\.[^.]+$/, ".webp"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : mt("oferente_toast_comprimir_imagenes"));
    } finally { mediaUploadLock.current = false; setMediaUploading(false); }
  };

  const handleServiceImagesUpload = async (files: FileList | null, limit=5, replacePrimary=false) => {
    if(isPreview){toast("Vista previa: las imágenes no se suben.");return;}
    if (!files?.length || mediaUploadLock.current) return;
    const remaining = replacePrimary ? 1 : Math.max(0, limit - serviceImages.length);
    const fileList = Array.from(files);
    if (!remaining || fileList.length > remaining) {
      toast.error(mt("oferente_toast_imagen_limite").replace("{remaining}", String(remaining)));
      return;
    }
    if (fileList.some((file) => !file.type.startsWith("image/"))) {
      toast.error(mt("oferente_toast_imagen_tipo"));
      return;
    }
    mediaUploadLock.current = true;
    setMediaUploading(true);
    try {
      const encoded = await Promise.all(fileList.map(fileToCompressedImageAsset));
      const names = fileList.map((file) => file.name.replace(/\.[^.]+$/, ".webp"));
      setServiceImages((prev) => replacePrimary ? [encoded[0].url, ...prev.slice(1)] : [...prev, ...encoded.map((asset) => asset.url)]);
      setServiceImageAssets((prev) => replacePrimary ? [encoded[0], ...prev.slice(1)] : [...prev, ...encoded]);
      setServiceImageNames((prev) => replacePrimary ? [names[0], ...prev.slice(1)] : [...prev, ...names]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : mt("oferente_toast_comprimir_imagenes"));
    } finally { mediaUploadLock.current = false; setMediaUploading(false); }
  };

  const needsSubmissionVerification = !isPreview && !showIntro && !freeSubmissionComplete &&
    (step === "review" || (step === "basic" && !reviewEditingBasic && visiblePlanSet.has("basic_free") && (!canShowIntro || basicPhase === "confirm")));
  useEffect(() => {
    setTurnstileToken("");
  }, [needsSubmissionVerification, step]);

  if (!mounted) return null;
  const isPaymentBusy = paymentUi.status === "preparing" || paymentUi.status === "redirected";
  const formLocked = isLoading || isPaymentBusy || isReviewSubmitting || mediaUploading || paymentUi.status === "success";
  const returnToReview = () => {
    if (formLocked || !validateBasic()) return;
    setReviewEditingBasic(false);
    setIsOpenModalAI(false);
    setStep("review");
  };
  const goReview = () => {
    if(isPreview){setStep("review");return;}
    if (formLocked || mediaUploadLock.current || !validateFeatured()) return;
    setIsOpenModalAI(false);
    setReviewEditingBasic(false);
    setReviewEdit(null);
    setStep("review");
  };
  const editReviewSection = (target: ReviewSection) => {
    if (formLocked) return;
    setReviewEdit(current => current === target ? null : target);
  };
  const showReviewError = (target: ReviewSection) => {
    setReviewEdit(target);
    window.requestAnimationFrame(() => document.getElementById("review-section-"+target)?.scrollIntoView({block:"nearest",behavior:"smooth"}));
  };
  const confirmReview = async () => {
    if(isPreview){toast("Vista previa: no se realizó ningún pago.");return;}
    if (step !== "review" || formLocked || reviewSubmitLock.current || mediaUploadLock.current || selectedPlan === "basic_free") return;
    if (!validateBasic()) {
      if (!effectiveCountry) return;
      showReviewError(emailError || !email.trim() || !profileName.trim() ? "identity" : !publicationTitle.trim() ? "title" : !proposalCategories.length || (!canShowIntro && !isOfrezco && !isIntermediario) || !destinationCountry.trim() || !languages.length || !providerDetails.passportMode || (providerDetails.passportMode!=="all"&&!passportCountries.length) ? "classification" : !description.trim() ? "description" : "contact");
      return;
    }
    if (!validateFeatured()) { showReviewError(!included.trim() ? "included" : providerDetails.providerStartYear && (!/^\d{4}$/.test(providerDetails.providerStartYear)||Number(providerDetails.providerStartYear)>new Date().getFullYear()||Number(providerDetails.providerStartYear)<1000) ? "details" : contactLinks.some(v=>v.url.trim()&&!normalizeProviderLink(v.url,v.kind)) ? "contact" : "venue"); return; }
    if (!turnstileToken) { toast.error(mt("oferente_turnstile_required")); return; }
    reviewSubmitLock.current = true;
    setIsOpenModalAI(false);
    setIsReviewSubmitting(true);
    try { await submit(selectedPlan === "monthly" ? "monthly" : "featured"); }
    finally { reviewSubmitLock.current = false; setIsReviewSubmitting(false); }
  };

  const passportEditor = <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
    <h3 className="flex items-center gap-2 text-sm font-semibold text-[#273166]"><Globe2 className="h-4 w-4 text-[#0B8FA3]"/>{detailCopy.passports}{providerDetails.passportMode&&aiConfirmedOptions.passport?.includes(providerDetails.passportMode)&&<span className="rounded-full bg-cyan-50 px-2 py-1 text-[11px] text-[#007D92]">{({es:"Según la web",en:"From the website",pt:"Conforme o site",it:"Dal sito web"} as const)[modalLocale]}</span>}</h3>
    {!providerDetails.passportMode && aiConfirmedOptions.passport?.includes("restricted") && <p role="status" className="text-xs text-amber-800">
      {({es:"La oferta indica una restricción de pasaportes. Revisá qué países corresponde seleccionar.",en:"The offer lists a passport restriction. Confirm which countries to select.",pt:"A oferta informa uma restrição de passaportes. Confira quais países selecionar.",it:"L’offerta indica una limitazione sui passaporti. Verifica quali Paesi selezionare."} as const)[modalLocale]}
    </p>}
    <div className="space-y-2">{(["all","only","except"] as const).map(mode=><button type="button" key={mode} aria-pressed={providerDetails.passportMode===mode} disabled={formLocked} onClick={()=>{setPassportUnverified(false);setAiConfirmedOptions(prev=>({...prev,passport:[]}));if(providerDetails.passportMode!==mode)setPassportCountries([]);updateDetails("passportMode",mode);}} className={`w-full rounded-xl border px-3 py-3 text-left text-sm transition hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#00A9C6]/30 ${providerDetails.passportMode===mode?"border-[#0B8FA3] bg-[#E3F5F3] font-semibold text-[#0E5E58]":"border-slate-200 bg-white text-[#273166]"}`}>{detailCopy[mode]}</button>)}</div>
    {(providerDetails.passportMode==="only"||providerDetails.passportMode==="except")&&<CountryMultiSelect label={providerDetails.passportMode==="except"?detailCopy.except:detailCopy.only} selected={passportCountries} onChange={setPassportCountries} placeholder={mt("oferente_pasaportes_placeholder")}/>}
  </section>;
  const layoutCopy = ({es:{offer:"Tu propuesta",identity:"Tu perfil y actividad",destination:"Destino de la propuesta",destinationHelp:"Lugar al que viaja el usuario o donde se realiza la actividad, no necesariamente tu sede.",filters:"¿A quién va dirigida?",contact:"Descripción y contacto",hqHelp:"Indicá dónde está ubicada tu organización, aunque ofrezcas servicios en otro país.",media:"Presentación del oferente",details:"Detalles del servicio",commercial:"Contacto y precio del servicio",plan:"Elegí cómo publicar",basic:"Información básica",featured:"Ampliar publicación",review:"Revisión"},en:{offer:"Your offer",identity:"Your profile and activity",destination:"Offer destination",destinationHelp:"Where the traveler goes or the activity takes place, not necessarily your headquarters.",filters:"Who is it for?",contact:"Description and contact",hqHelp:"Enter your organization’s location, even if you offer services in another country.",media:"Provider presentation",details:"Service details",commercial:"Contact and service price",plan:"Choose your plan",basic:"Basic information",featured:"Expand publication",review:"Review"},pt:{offer:"Sua proposta",identity:"Seu perfil e atividade",destination:"Destino da proposta",destinationHelp:"Local da viagem ou atividade, não necessariamente sua sede.",filters:"Para quem é?",contact:"Descrição e contato",hqHelp:"Informe onde fica sua organização, mesmo que ofereça serviços em outro país.",media:"Apresentação do ofertante",details:"Detalhes do serviço",commercial:"Contato e preço do serviço",plan:"Escolha como publicar",basic:"Informações básicas",featured:"Ampliar publicação",review:"Revisão"},it:{offer:"La tua proposta",identity:"Profilo e attività",destination:"Destinazione della proposta",destinationHelp:"Luogo del viaggio o dell’attività, non necessariamente la tua sede.",filters:"A chi si rivolge?",contact:"Descrizione e contatti",hqHelp:"Indica dove si trova la tua organizzazione, anche se offri servizi in un altro paese.",media:"Presentazione dell’offerente",details:"Dettagli del servizio",commercial:"Contatti e prezzo del servizio",plan:"Scegli come pubblicare",basic:"Informazioni di base",featured:"Amplia pubblicazione",review:"Revisione"}} as const)[modalLocale];
  const sectionHeading = (label:string, helper?:string) => <div className="min-w-0 border-b border-[#0B8FA3]/15 pb-2"><h3 className="text-base font-bold text-[#273166]">{label}</h3>{helper&&<p className="mt-1 text-xs leading-relaxed text-slate-600">{helper}</p>}</div>;
  const previewConfigButton=(key:string)=>preview?.onConfigure?<button type="button" onClick={()=>preview.onConfigure?.(key)} className="rounded-lg border border-cyan-200 bg-cyan-50 px-2 py-1 text-xs font-semibold text-[#007D92]">⚙ Configurar pregunta</button>:null;
  const conditionalFields=(key:string,values:string[])=>questionCatalog.find(q=>q.key===key)?.options.filter(o=>values.includes(o.value)).map(o=>{
    const spec=activeFormConfig.questions.find(q=>q.blockId===key)?.conditionalInputs?.[o.id];
    if(!spec)return null;
    const id=key+":"+o.id;
    const label=spec.placeholders[modalLocale]||spec.placeholders.es||o.label;
    return <label key={id} className="block text-xs font-medium text-[#273166]">{label}<input type={spec.kind} maxLength={160} placeholder={label} value={providerDetails.conditionalAnswers[id]??""} disabled={formLocked} onChange={e=>updateDetails("conditionalAnswers",{...providerDetails.conditionalAnswers,[id]:e.target.value.slice(0,160)})} className="mt-1 w-full rounded-xl border border-cyan-100 bg-white px-3 py-3 text-sm outline-none focus:ring-2 focus:ring-cyan-200"/></label>;
  });
  const questionCard=(key:string,label:string,options:SelectOption[],values:string[],change:(v:string[])=>void,maxSelections:number,extra?:React.ReactNode)=>(
    <section key={key} className="space-y-3 rounded-2xl border border-[#0B8FA3]/15 bg-white p-4 shadow-[0_12px_36px_-18px_rgba(8,217,189,0.30)]">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold text-[#273166]"><Tag className="h-4 w-4 shrink-0 text-[#0B8FA3]"/>{label}</h3>{values.some(v=>aiConfirmedOptions[key]?.includes(v))&&<span className="rounded-full bg-cyan-50 px-2 py-1 text-[11px] font-medium text-[#007D92]">{({es:"Sugerido por la IA",en:"AI suggested",pt:"Sugerido pela IA",it:"Suggerito dall’IA"} as const)[modalLocale]}</span>}{previewConfigButton(key)}{canShowIntro&&step==="basic"&&basicPhase==="confirm"&&!reviewEditingBasic&&!["field-excluded","field-included"].includes(key)&&<button type="button" aria-expanded={expandedQuestions.includes(key)} onClick={()=>setExpandedQuestions(prev=>prev.includes(key)?prev.filter(k=>k!==key):[...prev,key])} className="rounded-lg bg-[#EAF9FB] px-3 py-2 text-xs font-semibold text-[#007D92]">{expandedQuestions.includes(key)?paperCopy.done:formCopy.change}</button>}</div>
      {canShowIntro&&step==="basic"&&basicPhase==="confirm"&&!reviewEditingBasic&&!["field-excluded","field-included"].includes(key)&&!expandedQuestions.includes(key)?<p className="text-sm text-slate-600">{options.filter(o=>values.includes(o.value)).map(o=>o.label).join(" · ")||formCopy.empty}</p>:<div className={canShowIntro&&basicPhase==="questions"&&["field-start","field-foreigners"].includes(key)?"flex flex-col gap-2":"flex flex-wrap gap-2"}>{uniqueOptions(options).map(option=>{
        const selected=values.includes(option.value);
        return <button key={option.value} type="button" aria-pressed={selected} disabled={formLocked} onClick={()=>{setAiConfirmedOptions(prev=>({...prev,[key]:[]}));if(selected)change(values.filter(v=>v!==option.value));else if(maxSelections===1)change([option.value]);else if(values.length<maxSelections)change([...values,option.value]);}} className={`${canShowIntro&&basicPhase==="questions"&&["field-start","field-foreigners"].includes(key)?"w-full rounded-xl text-left":"rounded-full"} border px-3 py-2 text-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#00A9C6]/30 ${selected?"border-[#0B8FA3] bg-[#E3F5F3] font-semibold text-[#0E5E58]":"border-slate-200 bg-white text-[#273166]"}`}>{option.label}</button>;
      })}</div>}
      {canShowIntro&&step==="basic"&&basicPhase==="confirm"&&!reviewEditingBasic&&!["field-excluded","field-included"].includes(key)&&!expandedQuestions.includes(key)?null:conditionalFields(key,values)}
      {!options.length&&!extra&&<p className="text-xs text-slate-500">{mt("oferente_sin_opciones")}</p>}{extra}
    </section>);
  const genericQuestion=(group:typeof manualFilterGroups[number],extra?:React.ReactNode)=>{
    const values=new Set(group.options.map(o=>o.value));
    const selected=providerDetails.filterSelections.filter(v=>values.has(v));
    return questionCard(group.key,group.label,group.options,selected,v=>{const next=[...new Set([...providerDetails.filterSelections.filter(x=>!values.has(x)),...v])];if(next.length>20){toast.error(({es:"Máximo 20 filtros generales.",en:"Maximum 20 general filters.",pt:"Máximo de 20 filtros gerais.",it:"Massimo 20 filtri generali."} as const)[modalLocale]);return;}updateDetails("filterSelections",next);},group.maxSelections,extra);
  };
  const specialQuestion=(key:string,fallback:SelectOption[],values:string[],change:(v:string[])=>void)=>{
    const group=questionCatalog.find(q=>q.key===key);
    if(!group)return null;
    const configured=activeFormConfig.questions.some(q=>q.blockId===key);
    const options=uniqueOptions(configured?group.options:[...group.options,...fallback.filter(option=>{
      const keys=new Set([option.value,option.label].map(normalizeOptionKey));
      return !group.options.some(canonical=>{
        const category=categories.find(c=>c.description===canonical.value);
        const aliases=[canonical.value,canonical.label,...Object.values(category?.descriptionI18n??{}).filter((v):v is string=>typeof v==="string")];
        return aliases.some(value=>keys.has(normalizeOptionKey(value)));
      });
    })]);
    return questionCard(key,group.label,options,values,change,group.maxSelections);
  };
  const includedQuestion=specialQuestion("field-included",[],providerDetails.prestaciones,v=>{
    setProviderDetails(prev=>({...prev,prestaciones:v,excludedPrestaciones:prev.excludedPrestaciones.filter(x=>!v.includes(x))}));
  });
  const excludedQuestion=specialQuestion("field-excluded",[],providerDetails.excludedPrestaciones,v=>{
    setProviderDetails(prev=>({...prev,excludedPrestaciones:v,prestaciones:prev.prestaciones.filter(x=>!v.includes(x))}));
  });
  const applyClassificationSuggestionInternal=(suggestion:ClassificationSuggestion)=>{
    if(formLocked||isPreview)return false;
    const q=questionCatalog.find(q=>q.key===suggestion.question);
    const o=q?.options.find(o=>o.id===suggestion.id);
    if(!q||!o)return false;
    const append=(values:string[])=>values.includes(o.value)?values:values.length<q.maxSelections?[...values,o.value]:null;
    switch(q.key){
      case "field-type":if(providerType&&providerType!==o.value)return false;setProviderType(o.value);return true;
      case "field-activity":{const v=append(providerDetails.activity);if(!v)return false;updateDetails("activity",v);return true;}
      case "field-modality":{const v=append(providerDetails.modality);if(!v)return false;updateDetails("modality",v);return true;}
      case "field-language":{const v=append(languages);if(!v)return false;setLanguages(v);return true;}
      case "field-included":{const v=append(providerDetails.prestaciones);if(!v)return false;setProviderDetails(prev=>({...prev,prestaciones:v,excludedPrestaciones:prev.excludedPrestaciones.filter(x=>!v.includes(x))}));return true;}
      default:{
        const group=manualFilterGroups.find(g=>g.key===q.key&&g.options.some(x=>x.value===o.value));
        if(!group)return false;
        const v=append(providerDetails.filterSelections.filter(x=>group.options.some(a=>a.value===x)));
        if(!v||(!providerDetails.filterSelections.includes(o.value)&&providerDetails.filterSelections.length>=20))return false;
        updateDetails("filterSelections",[...new Set([...providerDetails.filterSelections,o.value])]);return true;
      }
    }
  };
  const applyClassificationSuggestion=(suggestion:ClassificationSuggestion)=>{
    const option=questionCatalog.find(q=>q.key===suggestion.question)?.options.find(o=>o.id===suggestion.id);
    const existing=suggestion.question==="field-type"?[providerType]:suggestion.question==="field-activity"?providerDetails.activity:suggestion.question==="field-modality"?providerDetails.modality:suggestion.question==="field-language"?languages:suggestion.question==="field-included"?providerDetails.prestaciones:providerDetails.filterSelections;
    const accepted=applyClassificationSuggestionInternal(suggestion);
    if(accepted&&option&&!existing.includes(option.value))setAiConfirmedOptions(prev=>({...prev,[suggestion.question]:[...new Set([...(prev[suggestion.question]??[]),option.value])]}));
    return accepted;
  };
  const applyAutomaticSuggestions=(rows:ClassificationSuggestion[],fromWebsite=false):string[]=>{
    if(isPreview||formLocked||!canShowIntro)return [];
    const next={...providerDetails,filterSelections:[...providerDetails.filterSelections],activity:[...providerDetails.activity],modality:[...providerDetails.modality],prestaciones:[...providerDetails.prestaciones]};
    let nextLanguages=[...languages],nextType=providerType;
    const nextCategories=[...proposalCategories];
    next.excludedPrestaciones=[...providerDetails.excludedPrestaciones];
    const applied:string[]=[];
    const marks:Record<string,string[]>={};
    const choices=(key:string):string[]=>key==="field-type"?[nextType].filter(Boolean):key==="field-activity"?next.activity:key==="field-modality"?next.modality:key==="field-language"?nextLanguages:key==="field-included"?next.prestaciones:key==="field-excluded"?next.excludedPrestaciones:next.filterSelections.filter(v=>questionCatalog.find(q=>q.key===key)?.options.some(o=>o.value===v));
    const allowedQuestion=(key:string)=>providerQuestions.some(f=>f.id===key&&(fromWebsite||f.phase==="review"))||(!key.startsWith("field-")&&manualFilterGroups.some(q=>q.key===key));
    const locked=new Set(questionCatalog.filter(q=>allowedQuestion(q.key)&&choices(q.key).length).map(q=>q.key));
    for(const row of rows){
      if(fromWebsite&&row.question==="field-primary"){
        const category=categories.find(c=>c.id===row.id);
        const group = categoriaOptionGroups.find(entry=>entry.children.some(child=>child.value===category?.description) || entry.value===category?.description);
        const sharesCategory = !proposalCategories.length || Boolean(group &&
          proposalCategories.some(value=>value===group.value || group.children.some(child=>child.value===value)));
        if (category && sharesCategory && categoriaOptions.some(option=>option.value===category.description) &&
          !nextCategories.includes(category.description) && nextCategories.length<MAX_PROVIDER_CATEGORIES) {
          nextCategories.push(category.description);
          applied.push(row.question + ":" + row.id);
        }
        continue;
      }
      const q=questionCatalog.find(q=>q.key===row.question),o=q?.options.find(o=>o.id===row.id);
      if(!q||!o||!allowedQuestion(q.key)||(!q.key.startsWith("field-")&&!manualFilterGroups.some(g=>g.key===q.key&&g.options.some(option=>option.value===o.value)))||locked.has(q.key)||choices(q.key).includes(o.value)||choices(q.key).length>=q.maxSelections)continue;
      if(q.key==="field-type")nextType=o.value;
      else if(q.key==="field-activity")next.activity.push(o.value);
      else if(q.key==="field-modality")next.modality.push(o.value);
      else if(q.key==="field-language")nextLanguages.push(o.value);
      else if(q.key==="field-included"){if(next.excludedPrestaciones.includes(o.value))continue;next.prestaciones.push(o.value);}
      else if(q.key==="field-excluded"){if(next.prestaciones.includes(o.value))continue;next.excludedPrestaciones.push(o.value);}
      else {if(next.filterSelections.length>=20)continue;next.filterSelections.push(o.value);}
      applied.push(q.key+":"+o.id);marks[q.key]=[...(marks[q.key]??[]),o.value];
    }
    if(applied.length){setProviderDetails(prev=>({...prev,filterSelections:next.filterSelections,activity:next.activity,modality:next.modality,prestaciones:next.prestaciones,excludedPrestaciones:next.excludedPrestaciones}));setLanguages(nextLanguages);setProviderType(nextType);if(fromWebsite)setProposalCategories(nextCategories);setAiConfirmedOptions(prev=>({...prev,...marks}));}
    return applied;
  };
  const applyPublicationDraft=(draft:PublicationDraft)=>{
    if(isPreview||formLocked)return;
    if(draft.title)setPublicationTitle(prev=>prev.trim()?prev:draft.title!);
    if(draft.description)setDescription(prev=>!prev.trim()||prev===analysisSource?draft.description!:prev);
    if(draft.included)setIncluded(prev=>prev.trim()?prev:draft.included!);
    if(draft.notIncluded)setNotIncluded(prev=>prev.trim()?prev:draft.notIncluded!);
    setProviderDetails(prev=>({...prev,requirements:prev.requirements||draft.requirements||"",availability:prev.availability||draft.availability||"",providerDescription:prev.providerDescription||draft.providerDescription||""}));
  };
  const selectedAnswers = manualFilterGroups.flatMap(group => {
    const options = questionCatalog.find(question=>question.key===group.key)?.options ?? [];
    return options.filter(option=>providerDetails.filterSelections.includes(option.value)).map(option=>({
      question: group.label,
      choice: option.label,
      detail: providerDetails.conditionalAnswers[`${group.key}:${option.id}`]?.trim(),
    }));
  });
  const aiAnswers=JSON.stringify({
    passportMode:confirmedPassportMode,passportCountries,category:proposalCategories,
    priceNegotiable,priceEntries,pricePeriod,startDate:providerDetails.startDate,languages,
    answers:selectedAnswers.slice(0,8),
    requirements:providerDetails.requirements.slice(0,240),availability:providerDetails.availability.slice(0,240),
    includedCategories:providerDetails.prestaciones,excludedCategories:providerDetails.excludedPrestaciones,
    included:included.slice(0,200),notIncluded:notIncluded.slice(0,200),
    travelOrientation:providerDetails.travelOrientation.slice(0,180),
  });
  const aiAnalysisKey=JSON.stringify([modalLocale,analysisSource||description,profileName,providerDetails.destinationCity,destinationCountry,{category:proposalCategories,priceNegotiable,priceEntries,pricePeriod,passportCountries,filters:providerDetails.filterSelections.filter(v=>manualFilterGroups.some(g=>providerQuestions.some(q=>q.id===g.key&&q.phase==="basic")&&g.options.some(o=>o.value===v))),startDate:providerDetails.startDate,passportMode:providerDetails.passportMode,conditionalAnswers:providerDetails.conditionalAnswers}]);
  const autoClassify = canShowIntro && step === "basic" && basicPhase === "confirm" && !reviewEditingBasic;
  const incompleteWebsiteDraft = !profileName.trim() || !description.trim();
  const incompleteWebsiteCopy = ({
    es:"Guardamos los datos encontrados. Revisá el nombre y la descripción que faltan.",
    en:"We saved the details we found. Review any missing name or description.",
    pt:"Salvamos os dados encontrados. Confira se falta o nome ou a descrição.",
    it:"Abbiamo salvato i dati trovati. Controlla se manca il nome o la descrizione.",
  } as const)[modalLocale];
  const importedClassification = autoClassify && sourceMode === "web" && websiteImported;
  const classificationAssistant = importedClassification ? (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">
      <p role="status" className="flex items-center gap-2">
        <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
        {incompleteWebsiteDraft ? incompleteWebsiteCopy : ({
          es: "Análisis de la web completado. Ya podés revisar tu publicación.",
          en: "Website analysis complete. Your publication is ready to review.",
          pt: "Análise do site concluída. Você já pode revisar sua publicação.",
          it: "Analisi del sito completata. Ora puoi rivedere la pubblicazione.",
        } as const)[modalLocale]}
      </p>
      <button type="button" disabled={formLocked} onClick={()=>{
        setWebsiteImported(false);
        setShowIntro(true);
        setWebsiteImportReset(value=>value+1);
        modalBodyRef.current?.scrollTo({top:0});
      }} className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60">
        {({es:"Volver a analizar la web",en:"Analyze the website again",pt:"Analisar o site novamente",it:"Analizza nuovamente il sito"} as const)[modalLocale]}
      </button>
    </div>
  ) : (
    <ProviderClassificationAssistant locale={modalLocale} description={analysisSource||description} name={profileName} destination={[providerDetails.destinationCity,destinationCountry].filter(Boolean).join(", ")} answers={aiAnswers} auto={autoClassify} completed={completedAiAnalysis===aiAnalysisKey} onComplete={()=>setCompletedAiAnalysis(aiAnalysisKey)} preview={isPreview} disabled={formLocked} onApply={applyClassificationSuggestion} onDraft={applyPublicationDraft} onSuggestions={applyAutomaticSuggestions}/>
  );
  const basicClassification = <div className="relative z-[2] space-y-4">
    {!autoClassify && classificationAssistant}
    {(!canShowIntro||reviewEditingBasic)&&passportEditor}
    {canShowIntro&&!reviewEditingBasic ? <>
      {["field-stage","field-audience","field-requirements","field-modality","field-kind","field-language"].map(key=>{
        const group=manualFilterGroups.find(question=>question.key===key);
        if (key==="field-modality") return <div key={key}>{specialQuestion(key,modalityOptions,providerDetails.modality,value=>updateDetails("modality",value))}</div>;
        if (key==="field-language") return <div key={key}>{specialQuestion(key,languageOptions,languages,setLanguages)}</div>;
        return group && (group.options.length || isPreview) ? <div key={key}>{genericQuestion(group)}</div> : null;
      })}
      {manualFilterGroups.filter(group=>!group.key.startsWith("field-")).map(group=>genericQuestion(group))}
    </> : <>{manualFilterGroups.map(group=>genericQuestion(group))}{specialQuestion("field-modality",modalityOptions,providerDetails.modality,value=>updateDetails("modality",value))}{includedQuestion}{canShowIntro&&specialQuestion("field-language",languageOptions,languages,setLanguages)}</>}
    {canShowIntro&&!reviewEditingBasic&&includedQuestion}
    {canShowIntro&&<details className="rounded-xl border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm font-semibold text-[#007D92]">{({es:"Otra cosa que incluye (opcional)",en:"Other inclusions (optional)",pt:"Outras inclusões (opcional)",it:"Altre inclusioni (facoltativo)"} as const)[modalLocale]}</summary><div className="mt-3"><MaterialTextarea isContanos labelAbove value={included} setValue={setIncluded} placeholder={includedLabel} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")}/></div></details>}
    {excludedQuestion}
    {canShowIntro&&<details className="rounded-xl border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm font-semibold text-[#007D92]">{({es:"Otra cosa que no incluye (opcional)",en:"Other exclusions (optional)",pt:"Outras exclusões (opcional)",it:"Altre esclusioni (facoltativo)"} as const)[modalLocale]}</summary><div className="mt-3"><MaterialTextarea isContanos labelAbove value={notIncluded} setValue={setNotIncluded} placeholder={notIncludedLabel} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")}/></div></details>}
    {sectionHeading(formCopy.organization)}
    {specialQuestion("field-type",typeOptions,providerType?[providerType]:[],v=>setProviderType(v.at(-1)??""))}
    {specialQuestion("field-activity",activityOptions,providerDetails.activity,v=>updateDetails("activity",v))}
  </div>;
  const additionalVenueEditor = <div className="space-y-3">
    <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-[#273166]">{detailCopy.additional}</h3><button type="button" disabled={providerDetails.additionalVenues.length>=7} onClick={()=>updateDetails("additionalVenues",[...providerDetails.additionalVenues,{country:"",city:"",mapUrl:""}])} className="rounded-lg bg-cyan-50 px-3 py-2 text-xs font-semibold text-[#007D92] disabled:opacity-50">+ {detailCopy.add}</button></div>
    {providerDetails.additionalVenues.map((venue,index)=>{
      const change=(key:keyof VenueEntry,value:string)=>updateDetails("additionalVenues",providerDetails.additionalVenues.map((v,i)=>i===index?(key==="country"&&normalize(v.country)!==normalize(value)?{country:value,city:"",mapUrl:""}:{...v,[key]:value}):v));
      return <div key={index} className="space-y-3 rounded-xl bg-white p-3 shadow-sm">
        <DestinationSelect destinationCountry={venue.country} setDestinationCountry={v=>change("country",v)} label={mt("oferente_pais_sede")} customClass="mb-0" isInModal textBuscarPais={t("buscar_pais")} noHayPaises={t("no_hay_paises")}/>
        <ProviderTextField label={mt("oferente_ciudad_sede")} value={venue.city} onChange={v=>change("city",v)}/>
        <ProviderTextField label={mt("oferente_url_maps")} value={venue.mapUrl} onChange={v=>change("mapUrl",v)} maxLength={700} icon={LinkIcon}/>
        <button type="button" onClick={()=>updateDetails("additionalVenues",providerDetails.additionalVenues.filter((_,i)=>i!==index))} className="text-xs font-semibold text-[#007D92]">{detailCopy.remove}</button>
      </div>;
    })}
  </div>;

  const changeDestinationCountry = (next:string) => {
    if(normalize(next)!==normalize(destinationCountry)) setProviderDetails(prev=>({...prev,destinationCity:"",destinationMapUrl:""}));
    setDestinationCountry(next);
  };
  const applyWebsiteField = (key:ImportKey,value:string) => {
    if(formLocked) return;
    switch(key){
      case "title": setPublicationTitle(value); break;
      case "name": setProfileName(value); break;
      case "description": setDescription(value); setAnalysisSource(value); break;
      case "providerDescription": updateDetails("providerDescription",value); break;
      case "providerStartYear": updateDetails("providerStartYear",value); break;
      case "requirements": updateDetails("requirements",value); break;
      case "availability": updateDetails("availability",value); break;
      case "included": setIncluded(value); break;
      case "notIncluded": setNotIncluded(value); break;
    }
  };
  const applyWebsiteLocation = async(kind:"destination"|"headquarter",country:string,city:string,mapUrl?:string):Promise<boolean> => {
    if(formLocked) return false;
    const response=await fetch("/api/countries");
    if(!response.ok) return false;
    const payload=await response.json();
    const items=Array.isArray(payload?.items)?payload.items:[];
    const match=items.find((entry:any)=>[entry?.name?.common,entry?.translations?.spa?.common,entry?.translations?.por?.common,entry?.translations?.ita?.common,entry?.cca2].some(v=>typeof v==="string"&&normalize(v)===normalize(country)));
    if(!match) return false;
    const canonical=String(match.translations?.spa?.common||match.name?.common||"").trim();
    if(!canonical) return false;
    if(kind==="destination"){
      if(destinationAvailabilityMode==="some"&&!destinationAvailabilityCountries.some(value=>[canonical,match.name?.common,match.cca2].some(v=>typeof v==="string"&&normalize(v)===normalize(value)))) return false;
      const sameCountry = !destinationCountry || [canonical,match.name?.common,match.cca2].some(value=>normalize(value)===normalize(destinationCountry));
      if (mapUrl !== undefined && (!sameCountry || (providerDetails.destinationCity && city && normalize(providerDetails.destinationCity)!==normalize(city)))) return false;
      setDestinationCountry(canonical);
      setProviderDetails(previous=>({
        ...previous,
        destinationCity: city || (sameCountry ? previous.destinationCity : ""),
        destinationMapUrl: (sameCountry ? previous.destinationMapUrl : "") || normalizeProviderLink(mapUrl,"map") || "",
      }));
    } else {
      const importedMap = normalizeProviderLink(mapUrl, "map") || "";
      setPrimaryVenue(previous => {
        if (mapUrl !== undefined && ((previous.country && normalize(previous.country) !== normalize(canonical)) ||
          (previous.city && city && normalize(previous.city) !== normalize(city)))) return previous;
        const sameCountry = normalize(previous.country) === normalize(canonical);
        const sameCity = !previous.city || !city || normalize(previous.city) === normalize(city);
        return {
          country: canonical,
          city: city || (sameCountry ? previous.city : ""),
          mapUrl: (sameCountry && sameCity ? previous.mapUrl : "") || importedMap,
        };
      });
    }
    return true;
  };
  const applyWebsiteExtras: NonNullable<React.ComponentProps<typeof ProviderWebsiteImport>["onWebsiteExtras"]> = ({images,logo,contacts}) => {
    const importedAsset = (url:string):ImageAsset => ({url,secureUrl:url,publicId:"",source:"data-url"});
    const extraImages=[...new Set(images)].filter(url=>url!==logo&&!serviceImages.includes(url)).slice(0,Math.max(0,5-serviceImages.length));
    if(extraImages.length){
      setServiceImages([...serviceImages,...extraImages]);
      setServiceImageAssets([...serviceImages.map((url,index)=>serviceImageAssets[index]??importedAsset(url)),...extraImages.map(importedAsset)]);
      setServiceImageNames([...serviceImages.map((_,index)=>serviceImageNames[index]??""),...extraImages.map((_,index)=>`foto-web-${serviceImages.length+index+1}`)]);
    }
    if(logo&&!providerLogo){
      setProviderLogo(logo);
      setProviderLogoAsset(importedAsset(logo));
      setProviderLogoName("logo-web.webp");
    }
    const publicKinds: readonly string[]=["web","email","whatsapp","instagram","facebook","youtube","linkedin"];
    setContactLinks(previous=>{
      const merged=previous.filter(entry=>entry.url.trim());
      for(const entry of contacts){
        if(merged.length>=12)break;
        if(!publicKinds.includes(entry.kind))continue;
        const kind=entry.kind as ContactKind;
        const url=normalizeProviderLink(entry.url,kind);
        if(url&&!merged.some(existing=>existing.kind===kind&&normalizeProviderLink(existing.url,kind)===url))merged.push({kind,url,label:""});
      }
      return merged.length?merged:previous;
    });
  };
  const applyWebsitePassports: NonNullable<React.ComponentProps<typeof ProviderWebsiteImport>["onPassports"]> = ({ mode, countries, explicit }) => {
    if (providerDetails.passportMode && !passportUnverified) return;
    const countryNames = new Intl.DisplayNames(["es"], { type: "region" });
    updateDetails("passportMode", mode === "restricted" ? "" : mode);
    setPassportCountries(countries.map(code => countryNames.of(code) ?? code));
    setPassportUnverified(mode === "all" && !explicit);
    setAiConfirmedOptions(previous => ({ ...previous, passport: explicit ? [mode] : [] }));
  };
  const websiteImport = (importStep:"basic"|"featured"|"all") => <ProviderWebsiteImport key={importStep+":"+websiteImportReset} onWebsiteExtras={importStep==="all"?applyWebsiteExtras:undefined} onPrice={importStep==="all"?value=>{if(priceNegotiable||priceEntries.some(entry=>entry.amount.trim())||providerDetails.filterSelections.some(value=>questionCatalog.find(q=>q.key==="field-cost")?.options.some(option=>option.value===value)))return;if(value.mode==="negotiable"){setPriceNegotiable(true);setShowPriceAmount(false);}else{setPriceEntries([{amount:value.amount,currency:value.currency}]);setPricePeriod(value.period);setPriceNegotiable(false);setShowPriceAmount(true);}}:undefined} onPublicEmail={importStep==="all"?value=>{if(!lockEmail&&!email.trim()){setEmail(prev=>prev.trim()?prev:value);setEmailError("");setIsEmptyEmail(false);}}:undefined} onPassports={importStep==="all"?applyWebsitePassports:undefined} onComplete={importStep==="all"?()=>setWebsiteImported(true):undefined} onBusyChange={importStep==="all"?setWebsiteImportBusy:undefined} onSuggestions={importStep==="all"?rows=>{applyAutomaticSuggestions(rows,true);}:undefined} locale={modalLocale} step={importStep} website={website} disabled={formLocked} preview={isPreview} existing={{title:publicationTitle,name:profileName,description:importStep==="all"&&description.trim()===analysisSource.trim()?"":description,destinationCountry,destinationCity:providerDetails.destinationCity,providerDescription:providerDetails.providerDescription,providerStartYear:providerDetails.providerStartYear,requirements:providerDetails.requirements,availability:providerDetails.availability,included,notIncluded,headquarterCountry:primaryVenue.country,headquarterCity:primaryVenue.city}} onApply={applyWebsiteField} onLocation={applyWebsiteLocation} onSource={value=>{if(!formLocked){setWebsite(value);if(importStep==="all")setWebsiteImported(false);}}}/>;
  const introCopy=({es:{title:"Publica tu oferta en pocos minutos",sub:"Empieza con tu web o cuéntanos qué ofreces. Podrás revisar y completar todos los datos antes de publicar.",web:"Tengo web",manual:"No tengo web",link:"Enlace de tu oferta",text:"Cuéntanos tu oferta con tus palabras",contact:"Enlace público de tu red social o WhatsApp",next:"Continuar"},en:{title:"Publish your offer in minutes",sub:"Start with your website or describe your offer. You can review and complete every detail before publishing.",web:"I have a website",manual:"I do not have a website",link:"Offer link",text:"Describe your offer in your own words",contact:"Public social media or WhatsApp link",next:"Continue"},pt:{title:"Publique sua oferta em poucos minutos",sub:"Comece pelo seu site ou descreva sua oferta. Revise e complete os dados antes de publicar.",web:"Tenho site",manual:"Não tenho site",link:"Link da oferta",text:"Descreva sua oferta com suas palavras",contact:"Link público de rede social ou WhatsApp",next:"Continuar"},it:{title:"Pubblica la tua offerta in pochi minuti",sub:"Inizia dal sito o descrivi la tua offerta. Puoi rivedere tutti i dati prima di pubblicare.",web:"Ho un sito",manual:"Non ho un sito",link:"Link della tua offerta",text:"Descrivi la tua offerta con parole tue",contact:"Link pubblico social o WhatsApp",next:"Continua"}} as const)[modalLocale];
  const completionCopy=({es:{portal:"¿Ya publicaste? Entra a tu portal",sent:"Tu solicitud fue enviada",review:"Tu publicación gratuita está pendiente de revisión. No se realizó ningún cobro.",finish:"Cerrar",test:"Simulación: no se ha enviado ninguna solicitud.",progress:"Datos completados"},en:{portal:"Already published? Open your portal",sent:"Your request was sent",review:"Your free publication is pending review. No payment was made.",finish:"Close",test:"Simulation: no request was submitted.",progress:"Completed details"},pt:{portal:"Já publicou? Acesse seu portal",sent:"Sua solicitação foi enviada",review:"Sua publicação gratuita está pendente de revisão. Nenhum pagamento foi realizado.",finish:"Fechar",test:"Simulação: nenhuma solicitação foi enviada.",progress:"Dados preenchidos"},it:{portal:"Hai già pubblicato? Apri il tuo portale",sent:"La tua richiesta è stata inviata",review:"La tua pubblicazione gratuita è in attesa di revisione. Non è stato effettuato alcun pagamento.",finish:"Chiudi",test:"Simulazione: nessuna richiesta è stata inviata.",progress:"Dati completati"}} as const)[modalLocale];
  
  const portalLink=isPreview?<span className="block text-center text-xs font-semibold text-[#007D92]">{completionCopy.portal}</span>:<Link href="/panel-oferente" className="block text-center text-xs font-semibold text-[#007D92] underline-offset-4 hover:underline">{completionCopy.portal}</Link>;
  const freeSuccessStep=<section role="status" className="space-y-4 rounded-2xl border border-cyan-200 bg-white p-6 text-center shadow-sm"><span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#E3F5F3] text-2xl font-bold text-[#0E7C74]">✓</span><h2 className="text-xl font-bold text-[#273166]">{isPreview?completionCopy.test:completionCopy.sent}</h2>{!isPreview&&<p className="text-sm leading-relaxed text-slate-600">{completionCopy.review}</p>}{portalLink}<button type="button" onClick={()=>{if(isPreview){setFreeSubmissionComplete(false);setShowIntro(true);}else onClose();}} className="w-full rounded-xl bg-[#273166] px-4 py-3 font-semibold text-white hover:shadow-lg">{completionCopy.finish}</button></section>;
  const manualContactEditor=<div className="space-y-2"><label className="block text-sm font-semibold text-[#273166]">{formCopy.contact}<select aria-label={formCopy.contact} value={manualContactKind} onChange={e=>{setManualContactKind(e.target.value as typeof manualContactKind);setManualContact("");}} className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm focus:ring-2 focus:ring-[#00A9C6]/30"><option value="whatsapp">WhatsApp</option><option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="web">{formCopy.site}</option></select></label><ProviderTextField label={manualContactKind==="whatsapp"?"+54 9 … / https://wa.me/…":introCopy.contact} value={manualContact} onChange={setManualContact} icon={LinkIcon} maxLength={700}/></div>;
  const resetDraftCopy = ({
    es: { heading: "¿Empezar una publicación nueva?", body: "Se borrarán los datos y fotos del borrador actual guardado en este navegador.", cancel: "Conservar borrador", confirm: "Empezar de cero" },
    en: { heading: "Start a new publication?", body: "The current draft and its photos will be removed from this browser.", cancel: "Keep draft", confirm: "Start over" },
    pt: { heading: "Começar uma nova publicação?", body: "Os dados e fotos do rascunho atual serão removidos deste navegador.", cancel: "Manter rascunho", confirm: "Recomeçar" },
    it: { heading: "Iniziare una nuova pubblicazione?", body: "I dati e le foto della bozza attuale saranno rimossi da questo browser.", cancel: "Conserva bozza", confirm: "Ricomincia" },
  } as const)[modalLocale];
  const resetOfferDraft=()=>{
    if (websiteImportBusy || formLocked) return;
    clearDraft();setRestoredDraft(false);setShowIntro(true);setStep("basic");setBasicPhase("questions");setReviewEditingBasic(false);setReviewEdit(null);setSelectedPlan(initialPlan);setSelectedPaidPlanType(preferredPaidPlanType);
    setSourceMode("web");setManualContactKind("whatsapp");setManualContact("");setWebsite("");setWebsiteImported(false);setWebsiteImportReset(n=>n+1);setPricingOption(featured120PlanPricing.amount>0||!alternatePlanPricing?"featured_120d":"featured_alternate");setAnalysisSource("");setCompletedAiAnalysis("");setAiConfirmedOptions({});setExpandedQuestions([]);setOpenPrimaryGroups([]);
    setPublicationTitle("");setProfileName("");setDescription("");setProposalCategories([]);setIsOfrezco(false);setIsIntermediario(false);setDestinationCountry("");setProviderDetails(blankDetails);setLanguages([]);setPrimaryVenue({country:"",city:"",mapUrl:""});setPassportCountries([]);setPassportUnverified(false);
    setIncluded("");setNotIncluded("");setProviderType("");setProviderLogo("");setProviderLogoAsset(null);setProviderLogoName("");setServiceImages([]);setServiceImageAssets([]);setServiceImageNames([]);setContactLinks([{kind:"web",url:"",label:""}]);setPriceEntries([{currency:"USD",amount:""}]);setPriceNegotiable(false);setShowPriceAmount(false);setPricePeriod("month");setPromoCode("");setPromoValidation(prev=>({...prev,applied:false,code:"",discountPercent:0,message:"",error:false}));setAcceptedTerms(false);setEmail(lockEmail?initialEmail:"");setEmailError("");setIsEmptyPublicationTitle(false);setIsEmptyProfileName(false);setIsEmptyProposalCategory(false);setIsEmptyEmail(false);setIsEmptyTerms(false);setTurnstileToken("");setTurnstileResetKey(n=>n+1);modalBodyRef.current?.scrollTo({top:0});
  };
  const introStep=<div className="space-y-4"><div className="text-center"><h2 className="text-2xl font-bold text-[#273166]">{introCopy.title}</h2><p className="mt-2 text-sm leading-relaxed text-slate-600">{introCopy.sub}</p></div><div className="flex flex-wrap gap-2">{(["web","manual"] as const).map(mode=><button key={mode} type="button" disabled={websiteImportBusy} aria-pressed={sourceMode===mode} onClick={()=>setSourceMode(mode)} className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-[#00A9C6]/40 ${sourceMode===mode?"border-[#0B8FA3] bg-[#EAF9FB] text-[#007D92]":"border-slate-200 bg-white text-[#273166]"}`}>{mode==="web"?<Globe2 className="h-4 w-4"/>:<FileText className="h-4 w-4"/>}{introCopy[mode]}</button>)}</div>{sourceMode==="manual"?<><ProviderTextField label={formCopy.name} value={profileName} onChange={setProfileName} icon={UserRound} maxLength={120}/><MaterialTextarea maxLengthOverride={4000} value={analysisSource||description} setValue={v=>{setAnalysisSource(v);setDescription(v);}} isContanos placeholder={introCopy.text} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")}/>{manualContactEditor}</>:websiteImported?<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">{incompleteWebsiteDraft ? incompleteWebsiteCopy : ({es:"Tu borrador está listo. En el paso 2 podés revisar los datos básicos. En el paso 3 vas a ver cómo quedará tu publicación.",en:"Your draft is ready. Review the basic details in step 2 and preview your publication in step 3.",pt:"Seu rascunho está pronto. Revise os dados na etapa 2 e veja a publicação na etapa 3.",it:"La bozza è pronta. Rivedi i dati al punto 2 e visualizza l’anteprima al punto 3."} as const)[modalLocale]}</p>:websiteImport("all")}<button type="button" disabled={websiteImportBusy} onClick={()=>{if(!isPreview&&sourceMode==="web"&&!normalizeProviderLink(website)){toast.error(detailCopy.invalidLink);return;}if(!isPreview&&sourceMode==="manual"&&(!profileName.trim()||!description.trim()||!manualContactUrl())){toast.error(formCopy.invalid);return;}setBasicPhase("questions");setShowIntro(false);modalBodyRef.current?.scrollTo({top:0});}} className="w-full rounded-xl bg-[#273166] px-5 py-4 font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-[#00A9C6]/50">{sourceMode==="web"&&websiteImported?({es:"Continuar al paso 2",en:"Continue to step 2",pt:"Continuar para a etapa 2",it:"Continua al punto 2"} as const)[modalLocale]:introCopy.next}</button>{portalLink}</div>;
  const questionsCopy=({es:{title:"5 preguntas sobre tu oferta",category:"¿Qué viene a hacer la persona que viaja?",next:"Armar mi publicación",confirm:"Así se verá tu publicación",back:"Volver a las preguntas",filters:"Así te van a encontrar"},en:{title:"5 questions about your offer",category:"What does the traveler come to do?",next:"Build my publication",confirm:"This is how your publication will look",back:"Back to the questions",filters:"How travelers will find you"},pt:{title:"5 perguntas sobre sua oferta",category:"O que a pessoa vem fazer?",next:"Montar minha publicação",confirm:"Assim ficará sua publicação",back:"Voltar às perguntas",filters:"Como vão encontrar você"},it:{title:"5 domande sulla tua offerta",category:"Cosa viene a fare il viaggiatore?",next:"Crea la mia pubblicazione",confirm:"Ecco come apparirà la tua pubblicazione",back:"Torna alle domande",filters:"Come ti troveranno"}} as const)[modalLocale];
  const offerPriceEditor=<div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <label className="text-sm font-semibold text-[#273166]">{mt("oferente_precio_moneda")}</label>
          <button type="button" onClick={() => setPriceEntries((prev) => [...prev, { currency: "", amount: "" }])} disabled={priceNegotiable} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{mt("oferente_agregar_moneda")}</button>
        </div>
        <div className="space-y-2">
          {priceEntries.map((entry, index) => (
            <div key={`price-entry-${index}`} className="grid grid-cols-1 gap-2 sm:grid-cols-[100px_minmax(0,1fr)_auto]">
              <select value={entry.currency} onChange={(event) => setPriceEntries((prev) => prev.map((item, idx) => idx === index ? { ...item, currency: event.target.value } : item))} disabled={priceNegotiable} className="h-11 rounded-xl border border-slate-200 bg-white px-2 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30 disabled:bg-slate-100">
                <option value="">{mt("oferente_moneda")}</option>
                {CURRENCY_OPTIONS.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
              </select>
              <input value={entry.amount} onChange={(event) => setPriceEntries((prev) => prev.map((item, idx) => idx === index ? { ...item, amount: event.target.value } : item))} disabled={priceNegotiable} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30 disabled:bg-slate-100" placeholder={mt("oferente_monto")} />
              <button type="button" onClick={() => setPriceEntries((prev) => prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev)} disabled={priceNegotiable || priceEntries.length <= 1} className="rounded-xl border border-slate-200 px-3 text-xs text-slate-600 disabled:opacity-40">{mt("oferente_quitar")}</button>
            </div>
          ))}
        </div>
        {(!canShowIntro||step!=="basic")&&<label className="mt-3 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={priceNegotiable} onChange={(event) => setPriceNegotiable(event.target.checked)} className="h-4 w-4 accent-[#00A9C6]" /> {mt("oferente_a_convenir")}</label>}
        <div className="mt-3">
          <label className="mb-1 block text-sm font-medium text-slate-700">{mt("oferente_periodo_precio")}</label>
          <select value={pricePeriod} onChange={(event) => setPricePeriod(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30">
            <option value="month">{mt("oferente_periodo_mes")}</option><option value="week">{mt("oferente_periodo_semana")}</option><option value="day">{mt("oferente_periodo_dia")}</option><option value="year">{mt("oferente_periodo_anio")}</option><option value="once">{mt("oferente_periodo_unico")}</option>
          </select>
        </div>
      </div>;
  const selectedQuestionOptions=(key:string)=>manualFilterGroups.find(g=>g.key===key)?.options.filter(o=>providerDetails.filterSelections.includes(o.value))??[];
  const costSelected=selectedQuestionOptions("field-cost");
  const startSelected=selectedQuestionOptions("field-start");
  const knownFreeCost=costSelected.length>0&&costSelected.every(o=>/^(gratis|gratuito|gratuita|free|gratuito com bolsa|gratuit|gratuito o gratuita|con beca o te pagan|con beca|sin costo|sem custo|senza costo)$/.test(normalize(o.value)));
  const knownAllYear=startSelected.length>0&&startSelected.every(o=>/^(todo el ano|all year|year round|todo o ano|tutto l.anno)$/.test(normalize(o.value)));
  const priceChoiceCopy=({es:{amount:"Monto",date:"Fecha de inicio (opcional)"},en:{amount:"Amount",date:"Start date (optional)"},pt:{amount:"Valor",date:"Data de início (opcional)"},it:{amount:"Importo",date:"Data di inizio (facoltativa)"}} as const)[modalLocale];
  const questionsStep=<div className="space-y-3">{sourceMode==="web"&&<ProviderTextField label={formCopy.name} value={profileName} onChange={setProfileName} icon={UserRound} maxLength={120}/>}
    <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm"><h3 className="font-semibold text-[#273166]">1. {questionsCopy.category}</h3><div style={{ position: "relative", zIndex: 9999998 }}>
          <div className="flex flex-wrap gap-2">
          {categoriaOptionGroups.map(group=>{
            const selected=proposalCategories.includes(group.value)||group.children.some(child=>proposalCategories.includes(child.value));
            const open=openPrimaryGroups.includes(group.value)||selected;
            const toggle=(value:string)=>{if(proposalCategories.includes(value))setProposalCategories(proposalCategories.filter(v=>v!==value));else if(proposalCategories.length<MAX_PROVIDER_CATEGORIES)setProposalCategories([...proposalCategories,value]);else toast.error(mt("oferente_toast_categoria_limite"));};
            const pill=(active:boolean)=>`rounded-full border px-3 py-2 text-sm transition hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#00A9C6]/30 ${active?"border-[#0B8FA3] bg-[#E3F5F3] font-semibold text-[#0E5E58]":"border-slate-200 bg-white text-[#273166]"}`;
            return <div key={group.value} className={open&&group.children.length?"w-full space-y-2":""}><button type="button" disabled={formLocked} aria-expanded={group.children.length?open:undefined} aria-pressed={group.children.length?undefined:selected} onClick={()=>group.children.length?setOpenPrimaryGroups(prev=>prev.includes(group.value)?prev.filter(v=>v!==group.value):[...prev,group.value]):toggle(group.value)} className={pill(selected||open)}>{group.label}</button>{open&&group.children.length>0&&<div className="ml-2 flex flex-wrap gap-2 border-l-2 border-cyan-200 pl-3">{group.children.map(child=><button key={child.value} type="button" disabled={formLocked} aria-pressed={proposalCategories.includes(child.value)} onClick={()=>toggle(child.value)} className={pill(proposalCategories.includes(child.value))}>{child.label}</button>)}</div>}</div>;
          })}
          {!categoriaOptionGroups.length&&<p className="text-xs text-slate-500">{mt("oferente_sin_opciones")}</p>}
        </div>
        </div>{sectionHeading(layoutCopy.destination,layoutCopy.destinationHelp)}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div style={{ position: "relative", zIndex: 9999997, isolation: "isolate" }}>
          <DestinationSelect destinationCountry={destinationCountry} setDestinationCountry={changeDestinationCountry} label={mt("oferente_destino_label")} customClass="mb-0" isInModal textBuscarPais={t("buscar_pais")} noHayPaises={t("no_hay_paises")} allowedCountries={destinationAvailabilityMode === "some" ? destinationAvailabilityCountries : []} />
        </div>
        <ProviderTextField label={detailCopy.city} value={providerDetails.destinationCity} onChange={v=>updateDetails("destinationCity",v)}/>
      <div className="sm:col-span-2"><ProviderTextField label={mt("oferente_url_maps")+" ("+mt("oferente_opcional")+")"} value={providerDetails.destinationMapUrl} onChange={v=>updateDetails("destinationMapUrl",v)} maxLength={700} icon={LinkIcon}/>{providerDetails.destinationMapUrl&&<p className="mt-1 text-xs text-slate-600">{({es:"Verificá que el mapa corresponda al destino de esta oferta.",en:"Check that the map matches the offer location.",pt:"Confira se o mapa corresponde ao destino da oferta.",it:"Verifica che la mappa corrisponda alla destinazione dell’offerta."} as const)[modalLocale]}</p>}</div>
      </div></section>
    {manualFilterGroups.filter(g=>providerQuestions.some(q=>q.id===g.key&&q.phase==="basic")).map((g,index)=>{
      const numbered={...g,label:(index+2)+". "+g.label};
      if(g.key==="field-foreigners")return <div key={g.key} className="space-y-2">{g.options.length||preview?.onConfigure?genericQuestion(numbered):<h3 className="px-2 text-sm font-semibold text-[#273166]">{numbered.label}</h3>}{passportEditor}</div>;
      if(g.key==="field-cost")return genericQuestion(numbered,!knownFreeCost?<div className="space-y-2"><div className="flex flex-wrap gap-2">{[{label:priceChoiceCopy.amount,active:!priceNegotiable&&(showPriceAmount||priceEntries.some(p=>p.amount.trim())),click:()=>{setShowPriceAmount(true);setPriceNegotiable(false);}},{label:mt("oferente_a_convenir"),active:priceNegotiable,click:()=>{setShowPriceAmount(false);setPriceNegotiable(true);}}].map(o=><button key={o.label} type="button" aria-pressed={o.active} onClick={o.click} className={`rounded-full border px-4 py-2 text-sm ${o.active?"border-[#0B8FA3] bg-cyan-50 text-[#007D92]":"bg-white border-slate-200"}`}>{o.label}</button>)}</div>{!priceNegotiable&&(showPriceAmount||priceEntries.some(p=>p.amount.trim()))&&offerPriceEditor}</div>:<span/>);
      if(g.key==="field-start")return genericQuestion(numbered,!knownAllYear&&(!g.options.length||startSelected.length>0)&&!startSelected.some(o=>{const id=questionCatalog.find(q=>q.key===g.key)?.options.find(option=>option.value===o.value)?.id;return Boolean(id&&activeFormConfig.questions.find(q=>q.blockId===g.key)?.conditionalInputs?.[id]?.kind==="date");})?<label className="block rounded-xl bg-white p-3 text-sm text-[#273166]">{priceChoiceCopy.date}<input type="date" value={providerDetails.startDate} onChange={e=>updateDetails("startDate",e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 p-3"/></label>:undefined);
      return genericQuestion(numbered);
    })}
    <MaterialInputs required disabled={lockEmail} label={mt("oferente_email_label")} value={email} setValue={setEmail} isEmpty={isEmptyEmail} setEmailError={setEmailError} emailError={emailError} textPorfavor={t("por_favor")} textCampoRequerido={t("campo_requerido")}/>
    <button type="button" className="w-full rounded-xl bg-[#273166] px-4 py-3 font-semibold text-white transition hover:shadow-lg focus-visible:ring-2 focus-visible:ring-[#00A9C6]/40" onClick={()=>{
      if(!isPreview){
        if(!profileName.trim()){toast.error(mt("oferente_toast_nombre"));return;}
        if(providerDetails.destinationMapUrl.trim()&&!normalizeProviderLink(providerDetails.destinationMapUrl,"map")){toast.error(detailCopy.invalidLink);return;}
        if(!proposalCategories.length){setIsEmptyProposalCategory(true);toast.error(mt("oferente_toast_subcategoria_requerida"));return;}
        setIsEmptyProposalCategory(false);
        if(!destinationCountry.trim()){toast.error(mt("oferente_toast_destino"));return;}
        if(!providerDetails.passportMode||(providerDetails.passportMode!=="all"&&!passportCountries.length)){toast.error(detailCopy.passportError);return;}
        if(!email.trim()){setIsEmptyEmail(true);toast.error(t("completa_campo_email"));return;}
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())){toast.error(t("email_valido"));return;}
        setIsEmptyEmail(false);
      }
      setAnalysisSource(analysisSource||description);
      setShowPriceAmount(false);
      setBasicPhase("confirm");modalBodyRef.current?.scrollTo({top:0});
    }}>{questionsCopy.next}</button>
  </div>;
  const previewLogo = (suffix:string) => <div className="flex items-center gap-1"><input id={"provider-preview-logo-"+suffix} type="file" accept="image/jpeg,image/png,image/webp" disabled={formLocked} className="sr-only" onChange={e=>{void handleProviderLogoUpload(e.target.files?.[0]??null);e.currentTarget.value="";}}/><label htmlFor={"provider-preview-logo-"+suffix} title={formCopy.logo} aria-label={formCopy.logo} className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border border-cyan-200 bg-cyan-50 text-[#007D92] focus-within:ring-2 focus-within:ring-[#00A9C6]">{providerLogo?<img src={providerLogo} alt={profileName} referrerPolicy="no-referrer" className="h-full w-full object-contain"/>:<ImagePlus className="h-5 w-5"/>}</label>{providerLogo&&<button type="button" disabled={formLocked} onClick={()=>{setProviderLogo("");setProviderLogoAsset(null);setProviderLogoName("");}} className="text-xs text-[#007D92]">{mt("oferente_quitar")}</button>}</div>;
  const previewPhoto = <div className="relative rounded-3xl border border-gray-200 bg-white p-3"><input id="provider-preview-photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={formLocked} className="sr-only" onChange={e=>{void handleServiceImagesUpload(e.target.files,1,true);e.currentTarget.value="";}}/>{serviceImages.length?<><PublicationGallery images={step==="basic"?serviceImages.slice(0,1):serviceImages} title={publicationTitle||profileName}/><div className="absolute right-5 top-5 flex gap-2"><label htmlFor="provider-preview-photo" className="cursor-pointer rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#007D92] shadow">{formCopy.change}</label><button type="button" disabled={formLocked} onClick={()=>{setServiceImages(prev=>prev.slice(1));setServiceImageAssets(prev=>prev.slice(1));setServiceImageNames(prev=>prev.slice(1));}} className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#007D92] shadow">{mt("oferente_quitar")}</button></div></>:<label htmlFor="provider-preview-photo" className="grid aspect-[4/3] cursor-pointer place-content-center justify-items-center gap-3 rounded-2xl bg-[#E3F5F3] p-4 text-center text-sm font-medium text-[#007D92] focus-within:ring-2 focus-within:ring-[#00A9C6]"><ImagePlus className="h-7 w-7"/>{manualFlow?formCopy.photo:formCopy.photos}</label>}</div>;
  const previewDescription = <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-[0_12px_40px_rgba(15,23,42,0.06)]">
    <h3 className="mb-2 text-xl font-semibold text-[#0B8FA3] md:text-2xl">{formCopy.desc}</h3>
    <RichText value={presentation||formCopy.empty} className="whitespace-pre-wrap break-words text-base leading-7 text-gray-700 md:text-lg" />
    {providerDetails.prestaciones.length>0&&<div className="mt-5 rounded-2xl border border-[#BDECF2] bg-[#EFFBFD] p-3"><p className="text-xs font-semibold uppercase tracking-wide text-[#0B8FA3]">{({es:"Incluye los siguientes recursos",en:"Includes the following resources",pt:"Inclui os seguintes recursos",it:"Include le seguenti risorse"} as const)[modalLocale]}</p><div className="mt-2 flex flex-wrap gap-2">{Array.from(new Set(providerDetails.prestaciones)).map(value=><span key={value} className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-[#0B8FA3] ring-1 ring-[#BDECF2]">{value}</span>)}</div></div>}
    <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-[#007D92]">{paperCopy.edit}</summary><MaterialTextarea maxLengthOverride={4000} value={presentation} setValue={setDescription} isContanos placeholder={formCopy.desc} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")}/></details>
  </div>;
  const previewIdentityCard=(layout:"split"|"stack")=><PlanProvider preview><PublicationSidebarCard preview layout={layout} logoEditor={step==="featured"||step==="review"?previewLogo(layout):undefined} title={publicationTitle} publisherName={profileName} languages={languages} locationCity={providerDetails.destinationCity} locationCountry={destinationCountry} mapUrl={providerDetails.destinationMapUrl} categories={categories} primaryGroupTags={providerDetails.filterSelections} categoryLabels={proposalCategories} price={knownFreeCost?"gratis":priceNegotiable?null:priceEntries.find(p=>p.amount.trim())?.amount||formCopy.empty} currency={priceNegotiable||knownFreeCost?undefined:priceEntries.find(p=>p.amount.trim())?.currency} pricePeriod={priceNegotiable||knownFreeCost?undefined:pricePeriod}/></PlanProvider>;
  const previewIdentityEditor=<details className="rounded-2xl border border-cyan-100 bg-white p-3"><summary className="cursor-pointer text-sm font-semibold text-[#007D92]">{paperCopy.edit} · {reviewCopy.title} / {paperCopy.profile}</summary><div className="mt-3 space-y-3"><ProviderTextField label={reviewCopy.title} value={publicationTitle} onChange={setPublicationTitle} icon={FileText}/><ProviderTextField label={paperCopy.profile} value={profileName} onChange={setProfileName} icon={UserRound}/>{manualFlow?manualContactEditor:<ProviderTextField label={introCopy.link} value={website} onChange={setWebsite} icon={LinkIcon} maxLength={700}/>}</div></details>;
  const previewSidebarExtras=<div className="space-y-3"><div className="rounded-2xl bg-gradient-to-r from-[#0FA8AE] to-[#19549D] p-3 text-white"><h3 className="font-bold">{formCopy.connect}</h3><div className="mt-2 rounded-xl bg-white p-2 text-center text-sm font-semibold text-[#19549D]">{manualFlow?manualContactKind==="whatsapp"?"WhatsApp":manualContactKind==="instagram"?"Instagram":manualContactKind==="facebook"?"Facebook":formCopy.site:formCopy.site}</div></div><ProviderInfo name={profileName} value={providerDetails.providerDescription?{[modalLocale]:providerDetails.providerDescription}:null} startYear={providerDetails.providerStartYear} activityList={providerDetails.activity} providerType={providerType} logo={providerLogo} website={normalizeProviderLink(website)||null} headquarterLocations={[primaryVenue,...(step!=="basic"?providerDetails.additionalVenues:[])].filter(venue=>Boolean(venue.country||venue.city)).map(venue=>({...venue,mapUrl:normalizeProviderLink(venue.mapUrl,"map")||""}))}/></div>;
  const paidPreviewExtras=step!=="basic"?<section className="space-y-2 rounded-2xl border border-cyan-100 bg-white p-3 text-sm text-slate-700">{providerDetails.startDate&&<p><strong>{priceChoiceCopy.date}: </strong>{providerDetails.startDate}</p>}{providerDetails.providerStartYear&&<p><strong>{detailCopy.year}: </strong>{providerDetails.providerStartYear}</p>}{providerDetails.travelOrientation&&<p className="whitespace-pre-wrap break-words"><strong>{({es:"Orientación para su viaje",en:"Travel guidance",pt:"Orientação para a viagem",it:"Orientamento per il viaggio"} as const)[modalLocale]}: </strong>{providerDetails.travelOrientation}</p>}{providerDetails.keyCountries.length>0&&<p><strong>{({es:"Países clave",en:"Key countries",pt:"Países-chave",it:"Paesi chiave"} as const)[modalLocale]}: </strong>{providerDetails.keyCountries.join(", ")}</p>}{providerDetails.additionalVenues.length>0&&<div><strong>{detailCopy.additional}</strong>{providerDetails.additionalVenues.map((venue,index)=><p key={index}>{[venue.city,venue.country].filter(Boolean).join(", ")}</p>)}</div>}{contactLinks.some(link=>Boolean(normalizeProviderLink(link.url,link.kind)))&&<div><strong>{mt("oferente_links_contacto")}</strong>{contactLinks.filter(link=>Boolean(normalizeProviderLink(link.url,link.kind))).map((link,index)=><p key={index} className="break-all">{link.label||link.kind}: {normalizeProviderLink(link.url,link.kind)}</p>)}</div>}</section>:null;
  const publicationPreview = <section className="space-y-3"><p className="text-xs text-slate-500">{formCopy.note}</p><PreviewViewport locale={modalLocale} initialDevice={preview?.device}><main className="mx-auto max-w-5xl p-2 sm:p-3"><div className="grid min-w-0 gap-3 lg:grid-cols-[1.6fr_1fr]"><section className="min-w-0">{previewPhoto}<div className="mt-6 lg:hidden">{previewIdentityCard("split")}{previewIdentityEditor}</div><div className="mt-5">{previewDescription}</div></section><aside className="min-w-0 space-y-3 lg:sticky lg:top-24 lg:self-start"><div className="hidden lg:block">{previewIdentityCard("stack")}{previewIdentityEditor}</div>{previewSidebarExtras}{paidPreviewExtras}</aside></div></main></PreviewViewport></section>;
  const primaryVenueEditor=<div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
        <div className="mb-3 text-sm font-semibold text-[#273166]">{mt("oferente_sede")}</div>
        <p className="mb-3 text-xs leading-relaxed text-slate-600">{layoutCopy.hqHelp}</p>
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
          <div style={{ position: "relative", zIndex: 9999995 }}>
            <label className="mb-1 block text-sm font-medium text-slate-700">{mt("oferente_pais_sede")}</label>
            <DestinationSelect
              destinationCountry={primaryVenue.country}
              setDestinationCountry={(country) => {
                const nextCountry = String(country ?? "").trim();
                setPrimaryVenue((prev) => normalize(prev.country) === normalize(nextCountry) ? prev : { country: nextCountry, city: "", mapUrl: "" });
              }}
              label={mt("oferente_pais_sede")}
              customClass="mb-0"
              isInModal
              textBuscarPais={t("buscar_pais")}
              noHayPaises={t("no_hay_paises")}
            />
          </div>
          <div className="rounded-2xl bg-white p-3 shadow-[0_12px_36px_-18px_rgba(8,217,189,0.55),0_6px_18px_-9px_rgba(4,181,189,0.35)]">
            <input value={primaryVenue.city} onChange={(event) => setPrimaryVenue((prev) => ({ ...prev, city: event.target.value }))} list="provider-venue-city-suggestions" autoComplete="address-level2" title={`${mt("oferente_ciudad_sede")} (${mt("oferente_opcional")})`} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30 dark:bg-white dark:text-slate-900" style={{ colorScheme: "light" }} placeholder={`${mt("oferente_ciudad_sede")} (${mt("oferente_opcional")})`} />
            {venueCitySuggestions.length ? (
              <datalist id="provider-venue-city-suggestions">
                {venueCitySuggestions.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
            ) : null}
          </div>
          <div className="rounded-2xl bg-white p-3 shadow-[0_12px_36px_-18px_rgba(8,217,189,0.55),0_6px_18px_-9px_rgba(4,181,189,0.35)]">
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-[#0B8FA3]" />
              <input value={primaryVenue.mapUrl} onChange={(event) => setPrimaryVenue((prev) => ({ ...prev, mapUrl: event.target.value }))} title={`${mt("oferente_url_maps")} (${mt("oferente_opcional")})`} className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30 dark:bg-white dark:text-slate-900" style={{ colorScheme: "light" }} placeholder={`${mt("oferente_url_maps")} (${mt("oferente_opcional")})`} />
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">{mt("oferente_sede_helper")}</p>
      </div>;
  const qualityChecks=[{label:formCopy.name,done:!!profileName.trim()},{label:mt("oferente_titulo_publicacion"),done:!!publicationTitle.trim()},{label:formCopy.desc,done:!!description.trim()},{label:layoutCopy.destination,done:!!destinationCountry.trim()},{label:questionsCopy.category,done:proposalCategories.length>0},{label:detailCopy.passports,done:!!providerDetails.passportMode&&(providerDetails.passportMode==="all"||passportCountries.length>0)},{label:formCopy.photos,done:serviceImages.length>0},{label:detailCopy.requirements,done:!!providerDetails.requirements.trim()||providerDetails.filterSelections.some(v=>questionCatalog.find(q=>q.key==="field-requirements")?.options.some(o=>o.value===v))},{label:detailCopy.availability,done:!!providerDetails.availability.trim()||!!providerDetails.startDate||startSelected.length>0},{label:formCopy.contact,done:!!(manualFlow?manualContactUrl():normalizeProviderLink(website))}];
  const qualityDone=qualityChecks.filter(item=>item.done).length;
  const qualityMissing=qualityChecks.filter(item=>!item.done);
  const qualityText=({
    es:{title:"Tu publicación va tomando forma",subtitle:"Estos datos ayudan a presentar mejor tu oferta.",score:"datos completos",missing:"Ver detalles para mejorar",complete:"¡Completaste los datos sugeridos!",optional:"Algunos datos pueden no aplicar a tu oferta."},
    en:{title:"Your publication is taking shape",subtitle:"These details help present your offer.",score:"details completed",missing:"See ways to improve",complete:"You completed the suggested details!",optional:"Some details may not apply to your offer."},
    pt:{title:"Sua publicação está tomando forma",subtitle:"Esses dados ajudam a apresentar sua oferta.",score:"dados completos",missing:"Ver como melhorar",complete:"Você completou os dados sugeridos!",optional:"Alguns dados podem não se aplicar à sua oferta."},
    it:{title:"La tua pubblicazione prende forma",subtitle:"Questi dettagli aiutano a presentare la tua offerta.",score:"dettagli completati",missing:"Vedi come migliorare",complete:"Hai completato i dettagli suggeriti!",optional:"Alcuni dettagli potrebbero non riguardare la tua offerta."}
  } as const)[modalLocale];
  const qualityCard=<section className="overflow-hidden rounded-2xl border border-[#BFEAF3] bg-gradient-to-br from-white via-[#F5FCFC] to-[#E8F7F8] p-4 shadow-sm sm:p-5" aria-label={qualityText.title}>
    <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#D9F3F2] text-[#007D92]"><CheckCircle2 className="h-5 w-5" aria-hidden="true"/></span><div className="min-w-0 flex-1"><h3 className="text-sm font-bold text-[#273166] sm:text-base">{qualityText.title}</h3><p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">{qualityText.subtitle}</p></div><div className="shrink-0 rounded-xl border border-white bg-white/90 px-3 py-2 text-center shadow-sm"><span className="block whitespace-nowrap text-xl font-bold leading-none text-[#007D92]">{qualityDone}<span className="text-sm font-medium text-slate-400">/{qualityChecks.length}</span></span><span className="mt-1 block text-[10px] font-medium leading-tight text-slate-600">{qualityText.score}</span></div></div>
    <progress aria-label={qualityText.score} value={qualityDone} max={qualityChecks.length} className="mt-4 block h-2 w-full overflow-hidden rounded-full accent-[#0B8FA3]"/>
    {qualityMissing.length?<details className="group mt-3 rounded-xl border border-[#CDEAE9] bg-white/80"><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-semibold text-[#007D92] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B8FA3]"><span>{qualityText.missing} <span className="font-normal text-slate-500">({qualityMissing.length})</span></span><ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true"/></summary><div className="border-t border-[#E3F2F1] px-3 pb-3 pt-2"><ul className="grid gap-2 sm:grid-cols-2">{qualityMissing.map((item,index)=><li key={index} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0B8FA3]"/>{item.label}</li>)}</ul><p className="mt-3 text-xs leading-relaxed text-slate-500">{qualityText.optional}</p></div></details>:<p className="mt-3 flex items-center gap-2 text-sm font-medium text-[#0E706A]"><Check className="h-4 w-4 shrink-0" aria-hidden="true"/>{qualityText.complete}</p>}
  </section>;
  const organizationProfileFields = (
    <>
      <MaterialTextarea isContanos labelAbove value={providerDetails.providerDescription}
        setValue={value=>updateDetails("providerDescription",value)} placeholder={detailCopy.about}
        textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />
      <ProviderTextField label={detailCopy.year} value={providerDetails.providerStartYear}
        onChange={value=>updateDetails("providerStartYear",value)} maxLength={4} icon={FileText} />
    </>
  );
  const basicStep = (
    <>
      {!reviewEditingBasic&&!manualFlow&&!canShowIntro&&websiteImport("basic")}
      {canShowIntro&&!reviewEditingBasic&&<button type="button" onClick={()=>{setBasicPhase("questions");modalBodyRef.current?.scrollTo({top:0});}} className="text-sm font-semibold text-[#007D92]">{questionsCopy.back}</button>}
      {canShowIntro&&!reviewEditingBasic&&<>{classificationAssistant}{publicationPreview}<div className="space-y-4 rounded-2xl border border-cyan-100 bg-white p-4"><div className="space-y-2"><ProviderTextField label={reviewCopy.title} value={publicationTitle} onChange={setPublicationTitle} icon={FileText} maxLength={120}/><ProviderRewrite field="title" locale={modalLocale} name={profileName} description={presentation} destination={[providerDetails.destinationCity,destinationCountry].filter(Boolean).join(", ")} answers={JSON.stringify({currentTitle:publicationTitle,source:analysisSource.slice(0,400),...JSON.parse(aiAnswers)})} disabled={formLocked||isPreview} onApply={setPublicationTitle}/></div><div className="space-y-2"><div>
          <p className="mb-2 text-sm font-semibold text-[#273166]">{formCopy.desc}</p>
          <ProviderDescriptionEditor label={formCopy.desc} value={presentation} onChange={setDescription} disabled={formLocked} className="max-h-80 overflow-y-auto" />
          <div className="mt-2 flex justify-between px-1 text-sm">
            <span className="text-green-600">{presentation && t("perfecto")}</span>
            <span className="text-slate-500">{presentation.length}/4000</span>
          </div>
          <div aria-hidden="true" className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-teal-500 to-blue-500" style={{ width: `${Math.min(presentation.length / 40, 100)}%` }} />
          </div>
        </div><ProviderRewrite field="description" locale={modalLocale} name={profileName} description={presentation} destination={[providerDetails.destinationCity,destinationCountry].filter(Boolean).join(", ")} answers={JSON.stringify({currentTitle:publicationTitle,source:analysisSource.slice(0,400),...JSON.parse(aiAnswers)})} disabled={formLocked||isPreview} onApply={setDescription}/></div></div></>}
      {(!canShowIntro||reviewEditingBasic)&&<>{sectionHeading(layoutCopy.offer)}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="relative w-full sm:col-span-2">
          <FileText className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-[#0B8FA3]" />
          <input
            value={publicationTitle}
            onChange={(e) => setPublicationTitle(e.target.value)}
            title={mt("oferente_titulo_publicacion")}
            className="w-full rounded-2xl bg-white p-4 pb-5 pl-12 pt-5 text-black outline-none transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl focus:scale-[1.01]"
            style={{
              boxShadow: isEmptyPublicationTitle
                ? "0 8px 25px -8px rgba(220, 38, 38, 0.4), 0 4px 12px -4px rgba(220, 38, 38, 0.2)"
                : "0 12px 36px -18px rgba(8, 217, 189, 0.55), 0 6px 18px -9px rgba(4, 181, 189, 0.35)",
            }}
            placeholder={mt("oferente_titulo_publicacion")}
          />
        </div>

        <div className="relative w-full">
          <Tag className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-[#0B8FA3]" />
          <input
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            title={mt("oferente_nombre_perfil")}
            className="w-full rounded-2xl bg-white p-4 pb-5 pl-12 pt-5 text-black outline-none transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl focus:scale-[1.01]"
            style={{
              boxShadow: isEmptyProfileName
                ? "0 8px 25px -8px rgba(220, 38, 38, 0.4), 0 4px 12px -4px rgba(220, 38, 38, 0.2)"
                : "0 12px 36px -18px rgba(8, 217, 189, 0.55), 0 6px 18px -9px rgba(4, 181, 189, 0.35)",
            }}
            placeholder={mt("oferente_nombre_perfil")}
          />
        </div>
        <div style={{ position: "relative", zIndex: 9999998 }}>
          <MultiOptionSelect
            selectedValues={proposalCategories}
            setSelectedValues={setProposalCategories}
            options={categoriaOptions}
            optionGroups={categoriaOptionGroups}
            placeholder={mt("oferente_categoria_placeholder")}
            icon="tag"
            isEmpty={isEmptyProposalCategory}
            emptyText={mt("oferente_sin_opciones")}
            maxSelections={MAX_PROVIDER_CATEGORIES}
            onLimitReached={() => toast.error(mt("oferente_toast_categoria_limite"))}
          />
        </div>
      </div>

      </>}
      {!canShowIntro&&<div className="rounded-2xl bg-white/60 p-4 shadow-inner">
        <p className="text-[#273166] text-[17px] font-semibold text-center">*{t("como_actuas")}</p>
        <div className="mt-4 flex flex-col items-start justify-start space-y-4 w-full lg:px-4">
          <RoundedCheckbox id="ofrezco" checked={isOfrezco} onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setIsOfrezco(e.target.checked); setIsIntermediario(false); }} label={t("ofrezco_directamente")} />
          <div className="ml-5 md:-ml-0">
            <RoundedCheckbox id="intermediario" checked={isIntermediario} onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setIsIntermediario(e.target.checked); setIsOfrezco(false); }} label={t("intermediario")} />
          </div>
        </div>
      </div>}

      {(!canShowIntro||reviewEditingBasic)&&<>{sectionHeading(layoutCopy.destination,layoutCopy.destinationHelp)}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div style={{ position: "relative", zIndex: 9999997, isolation: "isolate" }}>
          <DestinationSelect destinationCountry={destinationCountry} setDestinationCountry={changeDestinationCountry} label={mt("oferente_destino_label")} customClass="mb-0" isInModal textBuscarPais={t("buscar_pais")} noHayPaises={t("no_hay_paises")} allowedCountries={destinationAvailabilityMode === "some" ? destinationAvailabilityCountries : []} />
        </div>
        <ProviderTextField label={detailCopy.city} value={providerDetails.destinationCity} onChange={v=>updateDetails("destinationCity",v)}/>
        <div className="sm:col-span-2" style={{ position: "relative", zIndex: 9999996 }}>
          {!canShowIntro&&specialQuestion("field-language",languageOptions,languages,setLanguages)}
        </div>
      </div>

      </>}
      {sectionHeading(canShowIntro?questionsCopy.filters:layoutCopy.identity)}
      {basicClassification}
      {canShowIntro&&!reviewEditingBasic&&<details className="rounded-2xl border border-[#BFEAF3] bg-white p-3"><summary className="cursor-pointer text-sm font-semibold text-[#273166]">{formCopy.organization} · {mt("oferente_sede")}</summary><div className="mt-3 space-y-3">{primaryVenueEditor}{organizationProfileFields}<details className="rounded-xl border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm text-[#007D92]">{({es:"Detalles adicionales (opcional)",en:"Additional details (optional)",pt:"Detalhes adicionais (opcional)",it:"Dettagli aggiuntivi (facoltativo)"} as const)[modalLocale]}</summary><div className="mt-3 space-y-3"><ProviderTextField label={detailCopy.requirements} value={providerDetails.requirements} onChange={v=>updateDetails("requirements",v)} maxLength={500} icon={FileText}/></div></details></div></details>}
      {(!canShowIntro||reviewEditingBasic)&&<>{sectionHeading(layoutCopy.contact)}
      <div className="space-y-4">
        {(!canShowIntro||reviewEditingBasic)&&<MaterialTextarea maxLengthOverride={4000} value={presentation} setValue={setDescription} isContanos placeholder={"* " + t("contanos")} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />}
        {manualFlow?manualContactEditor:<MaterialTextarea value={website} setValue={setWebsite} placeholder={"* " + t("web")} isWeb textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />}
      </div>

      {(!canShowIntro||reviewEditingBasic)&&<div>
        <MaterialInputs required disabled={lockEmail} label={mt("oferente_email_label")} value={email} setValue={setEmail} isEmpty={isEmptyEmail} setEmailError={setEmailError} emailError={emailError} textPorfavor={t("por_favor")} textCampoRequerido={t("campo_requerido")} />
      </div>}</>}

      <label className={`flex items-center gap-3 rounded-xl bg-white/80 p-3 text-sm shadow-sm ${isEmptyTerms ? "text-red-600 ring-1 ring-red-300" : "text-[#273166]"}`}>
        <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} className="h-4 w-4 rounded border-gray-300 accent-[#00A9C6]" />
        <Link href="/term-condicion" target="_blank" className="font-medium underline decoration-[#00A9C6]/50 underline-offset-4 hover:text-[#00A9C6]" onClick={(event) => event.stopPropagation()}>
          {mt("oferente_aceptar_terminos")}
        </Link>
      </label>

      {canShowIntro&&!reviewEditingBasic&&qualityCard}
      {sectionHeading(layoutCopy.plan)}
      {reviewEditingBasic ? (
        <button type="button" onClick={returnToReview} disabled={formLocked} className="w-full rounded-xl bg-[#273166] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{reviewCopy.return}</button>
      ) : <div className={`mx-auto grid w-full gap-4 ${planCardsGridClass}`}>
        {visiblePlanSet.has("basic_free") ? (
          <PlanCard
            title={mt("oferente_publicacion_basica")}
            tone="free"
            price="$ 0"
            items={basicItems}
            buttonLabel={isLoading ? t("guardando") : basicSubmitLabel}
            onClick={() => submit("basic_free")}
            disabled={isLoading || isPaymentBusy || (!isPreview&&!turnstileToken)}
            promoPlaceholder={mt("oferente_codigo_promocional")}
            compact={useCompactPlanCardSize}
          />
        ) : null}
        {visiblePlanSet.has("featured") ? (
          <PlanCard
            title={mt("oferente_publicacion_destacada")}
            tone="featured"
            price={pricingLoading ? "…" : chosenFeaturedPricing.amount > 0 ? featuredPriceBreakdown.finalLabel : "—"}
            pricingChoices={<div className="flex flex-wrap gap-2" role="group" aria-label={reviewCopy.duration}>
              {!pricingLoading && [featured120PlanPricing, alternatePlanPricing].filter((option): option is FeaturedPlanPricing=>Boolean(option && option.amount>0)).sort((a,b)=>(a.durationDays??120)-(b.durationDays??120)).map(option=><button
                key={option.planType}
                type="button"
                aria-pressed={pricingOption===option.planType}
                disabled={formLocked}
                onClick={()=>choosePricingOption(option.planType==="featured_alternate"?"featured_alternate":"featured_120d")}
                className={`min-h-10 rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-cyan-200 ${pricingOption===option.planType?"border-white bg-white text-[#1F2B5B]":"border-white/50 text-white hover:bg-white/10"}`}
              >{option.durationDays} {reviewCopy.days} · {formatMoneyLabel(option.amount,option.currency)}</button>)}
            </div>}
            basePrice={featuredPriceBreakdown.baseLabel}
            showStrikethroughPrice={featuredPriceBreakdown.showStrikethrough}
            priceCaption={pricingLoading ? undefined : chosenFeaturedPricing.amount>0 ? featuredDurationLabel :
              ({es:"Elegí una opción con precio activo.",en:"Choose an option with an active price.",pt:"Escolha uma opção com preço ativo.",it:"Scegli un’opzione con un prezzo attivo."} as const)[modalLocale]}
            items={featuredItems}
            buttonLabel={mt("oferente_continuar_destacado")}
            onClick={() => { void goPaid("featured", "featured_120d"); }}
            disabled={isLoading || isPaymentBusy || (!isPreview&&(pricingLoading||chosenFeaturedPricing.amount<=0))}
            showPromo
            promoCode={promoCode}
            onPromoCodeChange={setPromoCode}
            onApplyPromo={() => { void applyPromoCode(); }}
            promoPlaceholder={mt("oferente_codigo_promocional")}
            promoApplyLabel={mt("oferente_promo_aplicar")}
            promoDisabled={isLoading || isPaymentBusy}
            promoStatusText={promoValidation.message}
            promoStatusError={promoValidation.error}
            compact={useCompactPlanCardSize}
          />
        ) : null}
      </div>}
    </>
  );

  const paidPlanCard = (
      <div className="mx-auto w-full max-w-[21rem]">
        <PlanCard
          title={paidPlanTitle}
          tone="featured"
          price={step === "review" && (canReuseCompletedPayment || isPublicationChangeRequestMode) ? reviewCopy.noNewCharge : featuredPriceBreakdown.finalLabel}
          basePrice={featuredPriceBreakdown.baseLabel}
          showStrikethroughPrice={featuredPriceBreakdown.showStrikethrough && !(step === "review" && (canReuseCompletedPayment || isPublicationChangeRequestMode))}
          priceCaption={featuredDurationLabel}
          items={featuredItems}
          buttonLabel={
            step !== "review" ? reviewCopy.continue : formLocked
              ? t("guardando")
              : isPublicationChangeRequestMode
                ? mt("oferente_solicitar_cambios")
                : canReuseCompletedPayment
                  ? resumeSubmitLabel
                  : ((promoValidation.applied && promoValidation.discountedAmount === 0)  )
                    ? mt("oferente_publicar_destacado_gratis")
                    : selectedPlan === "monthly"
                      ? monthlySubmitLabel
                      : reviewCopy.pay
          }
          onClick={step === "review" ? () => { void confirmReview(); } : goReview}
          disabled={formLocked || (step === "review" && !isPreview && !turnstileToken)}
          showPromo={!(step === "review" && (canReuseCompletedPayment || isPublicationChangeRequestMode))}
          promoCode={promoCode}
          onPromoCodeChange={setPromoCode}
          onApplyPromo={() => { void applyPromoCode(); }}
          promoPlaceholder={mt("oferente_codigo_promocional")}
          promoApplyLabel={mt("oferente_promo_aplicar")}
          promoDisabled={formLocked}
          promoStatusText={promoValidation.message}
          promoStatusError={promoValidation.error}
          compact
        />
      </div>
  );

  const featureCopy=({es:{heading:"Haz que tu publicación destaque",help:"No se borra nada. Abre cada mejora para revisar o completar tus datos.",photos:"Más fotos (hasta 5)",photosHelp:"Las mejores imágenes de tu oferta",included:"Qué incluye y qué no, en detalle",includedHelp:"Menos consultas repetidas",requirements:"Qué debe tener la persona",requirementsHelp:"Edad, nivel, apto médico, documentos",dates:"Fechas, cupos y horarios",datesHelp:"Próximas salidas o turnos",contact:"Contacto directo",contactHelp:"WhatsApp, correo y redes",countries:"Personas de países clave",countriesHelp:"Pasaportes que puedes recibir",organization:"Tu organización y sus sedes",organizationHelp:"Logo, ubicación y datos de tu perfil",view:"Ver",next:"Continuar al pago"},en:{heading:"Make your publication stand out",help:"Nothing is deleted. Open each improvement to review or add details.",photos:"More photos (up to 5)",photosHelp:"The best images of your offer",included:"Included and not included, in detail",includedHelp:"Fewer repeated questions",requirements:"What the traveler needs",requirementsHelp:"Age, level, health and documents",dates:"Dates, capacity and times",datesHelp:"Upcoming departures or appointments",contact:"Direct contact",contactHelp:"WhatsApp, email and social media",countries:"Travelers from key countries",countriesHelp:"Accepted passports",organization:"Your organization and locations",organizationHelp:"Logo, location and profile",view:"View",next:"Continue to payment"},pt:{heading:"Destaque sua publicação",help:"Nada será apagado. Abra cada melhoria para revisar ou completar os dados.",photos:"Mais fotos (até 5)",photosHelp:"As melhores imagens da oferta",included:"O que inclui e o que não inclui",includedHelp:"Menos perguntas repetidas",requirements:"O que a pessoa precisa",requirementsHelp:"Idade, nível, saúde e documentos",dates:"Datas, vagas e horários",datesHelp:"Próximas saídas ou horários",contact:"Contato direto",contactHelp:"WhatsApp, e-mail e redes",countries:"Pessoas de países-chave",countriesHelp:"Passaportes aceitos",organization:"Sua organização e sedes",organizationHelp:"Logo, localização e perfil",view:"Ver",next:"Continuar para o pagamento"},it:{heading:"Metti in evidenza la tua pubblicazione",help:"Non perdi nulla. Apri ogni miglioramento per rivedere o completare i dati.",photos:"Altre foto (fino a 5)",photosHelp:"Le migliori immagini dell’offerta",included:"Cosa è incluso e cosa no",includedHelp:"Meno domande ripetute",requirements:"Cosa serve al viaggiatore",requirementsHelp:"Età, livello, salute e documenti",dates:"Date, posti e orari",datesHelp:"Prossime partenze o appuntamenti",contact:"Contatto diretto",contactHelp:"WhatsApp, email e social",countries:"Persone dei paesi chiave",countriesHelp:"Passaporti accettati",organization:"Organizzazione e sedi",organizationHelp:"Logo, posizione e profilo",view:"Vedi",next:"Continua al pagamento"}} as const)[modalLocale];
  const featuredExtraCopy=({es:{countries:"Países de las personas a quienes quieres llegar (no cambia los pasaportes aceptados)",orientation:"Orientación para su viaje",orientationHelp:"Información práctica que puedes confirmar: llegada, preparación y recomendaciones",notes:"Consejos para llegar o prepararse (opcional)"},en:{countries:"Countries you want to reach (does not change accepted passports)",orientation:"Travel guidance",orientationHelp:"Confirmed arrival, preparation and practical recommendations",notes:"Arrival or preparation tips (optional)"},pt:{countries:"Países que deseja alcançar (não altera os passaportes aceitos)",orientation:"Orientação para a viagem",orientationHelp:"Informações confirmadas sobre chegada e preparação",notes:"Dicas de chegada ou preparação (opcional)"},it:{countries:"Paesi che vuoi raggiungere (non cambia i passaporti accettati)",orientation:"Orientamento per il viaggio",orientationHelp:"Informazioni confermate su arrivo e preparazione",notes:"Consigli per arrivare o prepararsi (facoltativo)"}} as const)[modalLocale];
  const featureCard=(label:string,help:string,children:React.ReactNode,complete:boolean)=><details className={`group rounded-2xl border shadow-sm ${complete?"border-[#0B8FA3] bg-[#E3F5F3]":"border-slate-200 bg-white"}`}><summary className="cursor-pointer list-none p-3 text-sm text-[#273166] focus-visible:ring-2 focus-visible:ring-[#00A9C6]/30"><span className="flex items-center gap-3"><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg font-bold ${complete?"bg-[#0B8FA3] text-white":"bg-slate-100 text-slate-500"}`}>{complete?"✓":"+"}</span><span className="min-w-0 flex-1"><strong className="block">{label}</strong><small className="block text-xs text-slate-600">{help}</small></span><span className="shrink-0 text-xs font-semibold text-[#007D92]">{featureCopy.view}</span></span></summary><div className="space-y-3 border-t border-cyan-100 p-3">{children}</div></details>;
  const featuredStep=<>
    {qualityCard}
    {!canShowIntro&&!manualFlow&&websiteImport("featured")}
    {featureCard(featureCopy.photos,featureCopy.photosHelp,<>
<div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
        <div className="flex items-center justify-between gap-3">
          <label className="text-sm font-semibold text-[#273166]">{mt("oferente_imagenes_servicio")}</label>
          <span className="text-xs text-slate-500">{serviceImages.length}/5</span>
        </div>
        <input id="service-images-upload" type="file" accept="image/*" multiple onChange={(event) => { handleServiceImagesUpload(event.target.files); event.currentTarget.value = ""; }} className="sr-only" />
        <label htmlFor="service-images-upload" className="mt-3 inline-flex cursor-pointer items-center rounded-xl bg-[#EAF9FB] px-4 py-2 text-sm font-bold text-[#007D92] transition hover:bg-[#D8F3F0]">
          {mt("oferente_elegir_imagenes")}
        </label>
        <p className="mt-2 text-xs text-slate-500">{mt("oferente_limite_imagenes")}</p>
        {serviceImages.length ? (
          <div className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-5">
            {serviceImages.map((image, index) => (
              <button key={`${index}-${image.slice(0, 20)}`} type="button" onClick={() => { setServiceImages((prev) => prev.filter((_, idx) => idx !== index)); setServiceImageAssets((prev) => prev.filter((_, idx) => idx !== index)); setServiceImageNames((prev) => prev.filter((_, idx) => idx !== index)); }} className="group relative h-20 overflow-hidden rounded-xl border border-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt={`${mt("oferente_servicio_alt")} ${index + 1}`} className="h-full w-full object-cover" />
                <span className="absolute inset-0 hidden place-items-center bg-black/50 text-xs font-semibold text-white group-hover:grid">{mt("oferente_quitar")}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-2 text-sm text-slate-500"><ImagePlus className="h-4 w-4" /> {mt("oferente_sin_imagenes")}</div>
        )}
        {serviceImageNames.length ? <p className="mt-2 text-xs text-slate-500">{serviceImageNames.join(", ")}</p> : null}
      </div>
</>,serviceImages.length>1)}
    {featureCard(featureCopy.included,featureCopy.includedHelp,<>
      {!canShowIntro ? <>{includedQuestion}{excludedQuestion}</> : <div className="space-y-2 rounded-xl bg-white/80 p-3 text-sm">
        <p><strong>{({es:"Incluye",en:"Includes",pt:"Inclui",it:"Include"} as const)[modalLocale]}</strong> · {providerDetails.prestaciones.join(", ")||formCopy.empty}</p>
        <p><strong>{({es:"No incluye",en:"Does not include",pt:"Não inclui",it:"Non include"} as const)[modalLocale]}</strong> · {providerDetails.excludedPrestaciones.join(", ")||formCopy.empty}</p>
      </div>}
      <div className="space-y-3">
        <MaterialTextarea isContanos labelAbove value={included} setValue={setIncluded} placeholder={includedLabel} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />
        <MaterialTextarea isContanos labelAbove value={notIncluded} setValue={setNotIncluded} placeholder={notIncludedLabel} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />
      </div>
</>,Boolean(included.trim()||notIncluded.trim()||providerDetails.prestaciones.length||providerDetails.excludedPrestaciones.length))}
    {featureCard(featureCopy.requirements,featureCopy.requirementsHelp,<MaterialTextarea isContanos value={providerDetails.requirements} setValue={v=>updateDetails("requirements",v)} placeholder={detailCopy.requirements} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")}/>,Boolean(providerDetails.requirements.trim()))}
    {featureCard(featureCopy.dates,featureCopy.datesHelp,<div className="space-y-2">{providerDetails.startDate&&<p className="rounded-lg bg-white px-3 py-2 text-sm text-[#273166]">{priceChoiceCopy.date}: {providerDetails.startDate}</p>}<MaterialTextarea isContanos labelAbove value={providerDetails.availability} setValue={v=>updateDetails("availability",v)} placeholder={({es:"Cupos, horarios y detalles adicionales (opcional)",en:"Availability, times and extra details (optional)",pt:"Vagas, horários e detalhes adicionais (opcional)",it:"Posti, orari e dettagli aggiuntivi (facoltativo)"} as const)[modalLocale]} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")}/></div>,Boolean(providerDetails.availability.trim()||providerDetails.startDate))}
    {featureCard(featureCopy.contact,featureCopy.contactHelp,<>
<div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
        <div className="mb-3 flex items-center justify-between">
          <label className="text-sm font-semibold text-[#273166]">{mt("oferente_links_contacto")}</label>
          <button type="button" disabled={contactLinks.length>=12||formLocked} onClick={() => setContactLinks((prev) => [...prev, { kind: "web", url: "", label: "" }])} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">{mt("oferente_anadir_link")}</button>
        </div>
        <div className="space-y-2">
          {contactLinks.map((entry, index) => (
            <div key={`contact-${index}`} className="grid grid-cols-1 gap-2 md:grid-cols-[140px_1fr_auto]">
              <select value={entry.kind} onChange={(event) => setContactLinks((prev) => prev.map((item, idx) => idx === index ? { ...item, kind: event.target.value as ContactKind } : item))} className="h-11 rounded-xl border border-slate-200 bg-white px-2 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30">
                <option value="web">Web</option><option value="email">Email</option><option value="youtube">YouTube</option><option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="whatsapp">WhatsApp</option><option value="cellphone">{mt("oferente_contact_cellphone")}</option><option value="linkedin">LinkedIn</option><option value="other">{mt("oferente_contact_other")}</option>
              </select>
              <div className="relative">
                <LinkIcon className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[#0B8FA3]" />
                <input value={entry.url} onChange={(event) => setContactLinks((prev) => prev.map((item, idx) => idx === index ? { ...item, url: event.target.value } : item))} title={mt("oferente_link_email_placeholder")} className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30" placeholder={mt("oferente_link_email_placeholder")} />
              </div>
              <button type="button" onClick={() => setContactLinks((prev) => prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev)} disabled={contactLinks.length <= 1} className="rounded-xl border border-slate-200 px-3 text-xs text-slate-600 disabled:opacity-40">{mt("oferente_quitar")}</button>
            </div>
          ))}
        </div>
      </div>
</>,contactLinks.some(v=>Boolean(v.url.trim()&&normalizeProviderLink(v.url,v.kind))))}
    {featureCard(featureCopy.countries,featuredExtraCopy.countries,<CountryMultiSelect label={featuredExtraCopy.countries} selected={providerDetails.keyCountries} onChange={v=>updateDetails("keyCountries",v.slice(0,20))} placeholder={mt("oferente_pasaportes_placeholder")}/>,Boolean(providerDetails.keyCountries.length))}
    {featureCard(featuredExtraCopy.orientation,featuredExtraCopy.orientationHelp,<MaterialTextarea isContanos value={providerDetails.travelOrientation} setValue={v=>updateDetails("travelOrientation",v)} placeholder={featuredExtraCopy.notes} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")}/>,Boolean(providerDetails.travelOrientation.trim()))}
    {featureCard(featureCopy.organization,featureCopy.organizationHelp,<div className="space-y-3">

      
        <div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
          <label className="text-sm font-semibold text-[#273166]">{mt("oferente_logo_label")}</label>
          <div className="mt-3 flex items-center gap-3">
            <label htmlFor="provider-logo-upload" className="grid h-20 w-20 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-2xl border border-[#BFEAF3] bg-[#F4FCFD]">
              {providerLogo ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={providerLogo} alt={mt("oferente_logo_label")} className="h-full w-full object-cover" />
                </>
              ) : <Upload className="h-7 w-7 text-[#0B8FA3]" />}
            </label>
            <div className="min-w-0 flex-1">
              <input id="provider-logo-upload" type="file" accept="image/*" onChange={(event) => handleProviderLogoUpload(event.target.files?.[0] ?? null)} className="sr-only" />
              <label htmlFor="provider-logo-upload" className="inline-flex cursor-pointer items-center rounded-xl bg-[#EAF9FB] px-4 py-2 text-sm font-bold text-[#007D92] transition hover:bg-[#D8F3F0]">
                {mt("oferente_seleccionar_imagen")}
              </label>
              <p className="mt-2 truncate text-xs text-slate-500">{providerLogoName || mt("oferente_ninguna_imagen")}</p>
            </div>
          </div>
        </div>
{!canShowIntro&&<>{organizationProfileFields}{primaryVenueEditor}</>}{additionalVenueEditor}</div>,Boolean(providerLogo&&primaryVenue.country))}
    {canShowIntro?<><button type="button" disabled={formLocked} onClick={goReview} className="w-full rounded-xl bg-[#273166] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{featureCopy.next} · {featuredPriceBreakdown.finalLabel}</button><button type="button" onClick={()=>{setStep("basic");setBasicPhase("confirm");modalBodyRef.current?.scrollTo({top:0});}} className="w-full text-sm text-[#007D92]">{questionsCopy.back}</button></>:paidPlanCard}
  </>;


  const reviewValue = (value: string) => <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{value.trim() || <span className="text-slate-400">{reviewCopy.notSet}</span>}</p>;
  const reviewRow = (label: string,value: string) => <div className="min-w-0"><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-800">{value.trim() || reviewCopy.notSet}</dd></div>;
  const reviewEditFooter = (key: ReviewSection) => (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
      <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
        <span aria-hidden="true">✓</span>{paperCopy.updated}
      </span>
      <button type="button" onClick={()=>editReviewSection(key)} disabled={formLocked} className="ml-auto min-h-10 rounded-lg bg-[#008E9F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#007D92] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008E9F] disabled:opacity-50">{paperCopy.done}</button>
    </div>
  );
  const reviewSection = (key: ReviewSection,label: string,read: React.ReactNode,editor: React.ReactNode) => (
    <section id={"review-section-"+key} key={key} className="min-w-0 scroll-mt-3 border-t border-slate-200 py-4">
      <div className="mb-2 flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold leading-snug text-[#273166]">{label}</h3>
        {reviewEdit!==key && <button type="button" aria-expanded={false} onClick={()=>editReviewSection(key)} disabled={formLocked} className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-[#007D92] hover:bg-cyan-50 disabled:opacity-50">{paperCopy.edit}</button>}
      </div>
      {reviewEdit===key?<div className="space-y-3">{editor}{reviewEditFooter(key)}</div>:read}
    </section>
  );
  const reviewText = (key: "included" | "notIncluded",label: string,value: string,setValue:(value:string)=>void) => reviewSection(key,label,reviewValue(value),<textarea aria-label={label} value={value} onChange={event=>setValue(event.target.value)} maxLength={500} rows={4} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30 resize-y" />);
  const featuredContentEditor = (
    <div className="space-y-4">
      {!canShowIntro && organizationProfileFields}
      <MaterialTextarea isContanos labelAbove value={providerDetails.requirements} setValue={v=>updateDetails("requirements",v)} placeholder={detailCopy.requirements} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />
      <MaterialTextarea isContanos labelAbove value={providerDetails.availability} setValue={v=>updateDetails("availability",v)} placeholder={detailCopy.availability} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />
    </div>
  );
  const reviewStep = (
    <>
      <p className="text-center text-sm text-slate-600">{reviewCopy.intro}</p>
      {canShowIntro&&publicationPreview}
      {mediaUploading && <p role="status" className="flex items-center justify-center gap-2 text-sm text-[#007D92]"><Loader2 className="h-4 w-4 animate-spin"/>{t("guardando")}</p>}
      <fieldset disabled={formLocked} className="min-w-0 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-6 disabled:opacity-70">
        <section id="review-section-identity" className="pb-5">
          <div className="flex items-start gap-3">
            <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-[#F4FCFD] text-xl font-semibold text-[#007D92]">
              {providerLogo?<img src={providerLogo} alt={mt("oferente_logo_label")} className="h-full w-full object-contain"/>:(profileName.trim().charAt(0).toUpperCase()||<UserRound className="h-7 w-7"/>)}
            </div>
            <div className="min-w-0 flex-1 pt-1">
              <p className="break-words text-base font-bold text-[#273166]">{profileName||reviewCopy.notSet}</p>
              <p className="mt-1 break-all text-xs text-slate-500">{email||reviewCopy.notSet}</p>
            </div>
            {reviewEdit!=="identity" && <button type="button" aria-expanded={false} onClick={()=>editReviewSection("identity")} disabled={formLocked} className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-[#007D92] hover:bg-cyan-50 disabled:opacity-50">{paperCopy.edit}</button>}
          </div>
          {reviewEdit==="identity"&&<div className="mt-4 space-y-3">
            <label className="block text-xs font-medium text-slate-600">{paperCopy.profile}<input value={profileName} onChange={event=>setProfileName(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"/></label>
            <div>
        <MaterialInputs required disabled={lockEmail} label={mt("oferente_email_label")} value={email} setValue={setEmail} isEmpty={isEmptyEmail} setEmailError={setEmailError} emailError={emailError} textPorfavor={t("por_favor")} textCampoRequerido={t("campo_requerido")} />
      </div>
            <div className="flex flex-wrap items-center gap-2">
              <input id="review-logo-upload" type="file" accept="image/*" className="sr-only" onChange={event=>{void handleProviderLogoUpload(event.target.files?.[0]??null);event.currentTarget.value="";}}/>
              <label htmlFor="review-logo-upload" className="cursor-pointer rounded-lg bg-cyan-50 px-3 py-2 text-xs font-semibold text-[#007D92]">{mt("oferente_seleccionar_imagen")}</label>
              {providerLogo&&<button type="button" onClick={()=>{setProviderLogo("");setProviderLogoAsset(null);setProviderLogoName("");}} className="text-xs text-slate-600">{mt("oferente_quitar")}</button>}
            </div>
            {reviewEditFooter("identity")}
          </div>}
        </section>
        {reviewSection("title",reviewCopy.title,<p className="break-words text-lg font-semibold leading-snug text-[#273166]">{publicationTitle||reviewCopy.notSet}</p>,<input aria-label={reviewCopy.title} value={publicationTitle} onChange={event=>setPublicationTitle(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"/>)}
        {reviewSection("description", reviewCopy.description,
          presentation.trim()
            ? <RichText value={presentation} className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800" />
            : reviewValue(""),
          <ProviderDescriptionEditor label={reviewCopy.description} value={presentation} onChange={setDescription} disabled={formLocked} />,
        )}
        {reviewText("included",includedLabel,included,setIncluded)}
        {reviewText("notIncluded",notIncludedLabel,notIncluded,setNotIncluded)}
        {reviewSection("details",detailCopy.about,<dl className="space-y-3">{reviewRow(detailCopy.about,providerDetails.providerDescription)}{reviewRow(detailCopy.year,providerDetails.providerStartYear)}{reviewRow(detailCopy.requirements,providerDetails.requirements)}{reviewRow(detailCopy.availability,providerDetails.availability)}</dl>,featuredContentEditor)}
        {reviewSection("classification",paperCopy.classification,<dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {reviewRow(paperCopy.category,proposalCategories.join(", "))}
          {reviewRow(mt("oferente_tipo_perfil"),providerType)}
          {!canShowIntro&&reviewRow(t("como_actuas"),[isOfrezco?t("ofrezco_directamente"):"",isIntermediario?t("intermediario"):""].filter(Boolean).join(" · "))}
          {reviewRow(paperCopy.destination,[providerDetails.destinationCity,destinationCountry].filter(Boolean).join(", "))}
          {reviewRow(detailCopy.activity,providerDetails.activity.join(", "))}
          {reviewRow(detailCopy.modality,providerDetails.modality.join(", "))}
          {reviewRow(includedLabel,providerDetails.prestaciones.join(", "))}
          {reviewRow(notIncludedLabel,providerDetails.excludedPrestaciones.join(", "))}
          {manualFilterGroups.map(group=><div key={group.key}>{reviewRow(group.label,providerDetails.filterSelections.filter(v=>group.options.some(o=>o.value===v)).map(v=>group.options.find(o=>o.value===v)?.label||v).join(", "))}</div>)}
          {reviewRow(paperCopy.languages,languages.join(", "))}
          {reviewRow(mt("oferente_pasaportes_label"),providerDetails.passportMode==="all"?detailCopy.all:[providerDetails.passportMode==="except"?detailCopy.except:detailCopy.only,passportCountries.join(", ")].join(": "))}
        </dl>,<>
          <div style={{ position: "relative", zIndex: 9999998 }}>
          <MultiOptionSelect
            selectedValues={proposalCategories}
            setSelectedValues={setProposalCategories}
            options={categoriaOptions}
            optionGroups={categoriaOptionGroups}
            placeholder={mt("oferente_categoria_placeholder")}
            icon="tag"
            isEmpty={isEmptyProposalCategory}
            emptyText={mt("oferente_sin_opciones")}
            maxSelections={MAX_PROVIDER_CATEGORIES}
            onLimitReached={() => toast.error(mt("oferente_toast_categoria_limite"))}
          />
        </div>
          {basicClassification}
          {!canShowIntro&&<div className="rounded-2xl bg-white/60 p-4 shadow-inner">
        <p className="text-[#273166] text-[17px] font-semibold text-center">*{t("como_actuas")}</p>
        <div className="mt-4 flex flex-col items-start justify-start space-y-4 w-full lg:px-4">
          <RoundedCheckbox id="ofrezco" checked={isOfrezco} onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setIsOfrezco(e.target.checked); setIsIntermediario(false); }} label={t("ofrezco_directamente")} />
          <div className="ml-5 md:-ml-0">
            <RoundedCheckbox id="intermediario" checked={isIntermediario} onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setIsIntermediario(e.target.checked); setIsOfrezco(false); }} label={t("intermediario")} />
          </div>
        </div>
      </div>}
          {sectionHeading(layoutCopy.destination,layoutCopy.destinationHelp)}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div style={{ position: "relative", zIndex: 9999997, isolation: "isolate" }}>
          <DestinationSelect destinationCountry={destinationCountry} setDestinationCountry={changeDestinationCountry} label={mt("oferente_destino_label")} customClass="mb-0" isInModal textBuscarPais={t("buscar_pais")} noHayPaises={t("no_hay_paises")} allowedCountries={destinationAvailabilityMode === "some" ? destinationAvailabilityCountries : []} />
        </div>
        <ProviderTextField label={detailCopy.city} value={providerDetails.destinationCity} onChange={v=>updateDetails("destinationCity",v)}/>
        <div className="sm:col-span-2" style={{ position: "relative", zIndex: 9999996 }}>
          {specialQuestion("field-language",languageOptions,languages,setLanguages)}
        </div>
      </div>
        </>)}
        {reviewSection("contact",paperCopy.contact,<dl className="space-y-3">
          {reviewRow(t("web"),website)}
          {reviewRow(mt("oferente_links_contacto"),contactLinks.filter(entry=>entry.url.trim()).map(entry=>[entry.kind,entry.label,entry.url].filter(Boolean).join(" · ")).join("\n"))}
          {reviewRow(mt("oferente_aceptar_terminos").replace(/^\*\s*/,""),acceptedTerms?reviewCopy.accepted:reviewCopy.notAccepted)}
        </dl>,<>
          <label className="block text-xs font-medium text-slate-600">{t("web")}<input value={website} maxLength={500} onChange={event=>setWebsite(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"/></label>
          <div className="rounded-lg bg-slate-50 p-3">
        <div className="mb-3 flex items-center justify-between">
          <label className="text-sm font-semibold text-[#273166]">{mt("oferente_links_contacto")}</label>
          <button type="button" onClick={() => setContactLinks((prev) => [...prev, { kind: "web", url: "", label: "" }])} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">{mt("oferente_anadir_link")}</button>
        </div>
        <div className="space-y-2">
          {contactLinks.map((entry, index) => (
            <div key={`contact-${index}`} className="grid grid-cols-1 gap-2 md:grid-cols-[140px_1fr_auto]">
              <select value={entry.kind} onChange={(event) => setContactLinks((prev) => prev.map((item, idx) => idx === index ? { ...item, kind: event.target.value as ContactKind } : item))} className="h-11 rounded-xl border border-slate-200 bg-white px-2 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30">
                <option value="web">Web</option><option value="email">Email</option><option value="youtube">YouTube</option><option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="whatsapp">WhatsApp</option><option value="cellphone">{mt("oferente_contact_cellphone")}</option><option value="linkedin">LinkedIn</option><option value="other">{mt("oferente_contact_other")}</option>
              </select>
              <div className="relative">
                <LinkIcon className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[#0B8FA3]" />
                <input value={entry.url} onChange={(event) => setContactLinks((prev) => prev.map((item, idx) => idx === index ? { ...item, url: event.target.value } : item))} title={mt("oferente_link_email_placeholder")} className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30" placeholder={mt("oferente_link_email_placeholder")} />
              </div>
              <button type="button" onClick={() => setContactLinks((prev) => prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev)} disabled={contactLinks.length <= 1} className="rounded-xl border border-slate-200 px-3 text-xs text-slate-600 disabled:opacity-40">{mt("oferente_quitar")}</button>
            </div>
          ))}
        </div>
      </div>
          <label className={`flex items-center gap-3 rounded-xl bg-white/80 p-3 text-sm shadow-sm ${isEmptyTerms ? "text-red-600 ring-1 ring-red-300" : "text-[#273166]"}`}>
        <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} className="h-4 w-4 rounded border-gray-300 accent-[#00A9C6]" />
        <Link href="/term-condicion" target="_blank" className="font-medium underline decoration-[#00A9C6]/50 underline-offset-4 hover:text-[#00A9C6]" onClick={(event) => event.stopPropagation()}>
          {mt("oferente_aceptar_terminos")}
        </Link>
      </label>
        </>)}
        {reviewSection("price",mt("oferente_precio_moneda"),<dl className="space-y-3">
          {reviewRow(mt("oferente_precio_moneda"),priceNegotiable?mt("oferente_a_convenir"):priceEntries.filter(entry=>entry.currency&&entry.amount.trim()).map(entry=>entry.currency+" "+entry.amount).join("\n"))}
          {reviewRow(mt("oferente_periodo_precio"),({month:mt("oferente_periodo_mes"),week:mt("oferente_periodo_semana"),day:mt("oferente_periodo_dia"),year:mt("oferente_periodo_anio"),once:mt("oferente_periodo_unico")} as Record<string,string>)[pricePeriod]||pricePeriod)}
        </dl>,<div className="rounded-lg bg-slate-50 p-3">
        <div className="mb-3 flex items-center justify-between gap-3">
          <label className="text-sm font-semibold text-[#273166]">{mt("oferente_precio_moneda")}</label>
          <button type="button" onClick={() => setPriceEntries((prev) => [...prev, { currency: "", amount: "" }])} disabled={priceNegotiable} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{mt("oferente_agregar_moneda")}</button>
        </div>
        <div className="space-y-2">
          {priceEntries.map((entry, index) => (
            <div key={`price-entry-${index}`} className="grid grid-cols-1 gap-2 sm:grid-cols-[90px_minmax(0,1fr)_auto]">
              <select value={entry.currency} onChange={(event) => setPriceEntries((prev) => prev.map((item, idx) => idx === index ? { ...item, currency: event.target.value } : item))} disabled={priceNegotiable} className="h-11 rounded-xl border border-slate-200 bg-white px-2 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30 disabled:bg-slate-100">
                <option value="">{mt("oferente_moneda")}</option>
                {CURRENCY_OPTIONS.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
              </select>
              <input value={entry.amount} onChange={(event) => setPriceEntries((prev) => prev.map((item, idx) => idx === index ? { ...item, amount: event.target.value } : item))} disabled={priceNegotiable} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30 disabled:bg-slate-100" placeholder={mt("oferente_monto")} />
              <button type="button" onClick={() => setPriceEntries((prev) => prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev)} disabled={priceNegotiable || priceEntries.length <= 1} className="rounded-xl border border-slate-200 px-3 text-xs text-slate-600 disabled:opacity-40">{mt("oferente_quitar")}</button>
            </div>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={priceNegotiable} onChange={(event) => setPriceNegotiable(event.target.checked)} className="h-4 w-4 accent-[#00A9C6]" /> {mt("oferente_a_convenir")}</label>
        <div className="mt-3">
          <label className="mb-1 block text-sm font-medium text-slate-700">{mt("oferente_periodo_precio")}</label>
          <select value={pricePeriod} onChange={(event) => setPricePeriod(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30">
            <option value="month">{mt("oferente_periodo_mes")}</option><option value="week">{mt("oferente_periodo_semana")}</option><option value="day">{mt("oferente_periodo_dia")}</option><option value="year">{mt("oferente_periodo_anio")}</option><option value="once">{mt("oferente_periodo_unico")}</option>
          </select>
        </div>
      </div>)}
        {reviewSection("venue",paperCopy.venue,<dl className="space-y-3">
          {reviewRow(mt("oferente_sede"),[primaryVenue.city,primaryVenue.country].filter(Boolean).join(", "))}
          {reviewRow(mt("oferente_url_maps"),primaryVenue.mapUrl)}
          {providerDetails.additionalVenues.map((v,i)=><div key={i} className="border-t pt-2">{reviewRow(detailCopy.additional,[v.city,v.country].filter(Boolean).join(", "))}{reviewRow(mt("oferente_url_maps"),v.mapUrl)}</div>)}
        </dl>,<><div className="rounded-lg bg-slate-50 p-3">
        <div className="mb-3 text-sm font-semibold text-[#273166]">{mt("oferente_sede")}</div>
        <div className="grid grid-cols-1 gap-3">
          <div style={{ position: "relative", zIndex: 9999995 }}>
            <label className="mb-1 block text-sm font-medium text-slate-700">{mt("oferente_pais_sede")}</label>
            <DestinationSelect
              destinationCountry={primaryVenue.country}
              setDestinationCountry={(country) => {
                const nextCountry = String(country ?? "").trim();
                setPrimaryVenue((prev) => normalize(prev.country) === normalize(nextCountry) ? prev : { country: nextCountry, city: "", mapUrl: "" });
              }}
              label={mt("oferente_pais_sede")}
              customClass="mb-0"
              isInModal
              textBuscarPais={t("buscar_pais")}
              noHayPaises={t("no_hay_paises")}
            />
          </div>
          <div className="min-w-0">
            <input value={primaryVenue.city} onChange={(event) => setPrimaryVenue((prev) => ({ ...prev, city: event.target.value }))} list="provider-venue-city-suggestions" autoComplete="address-level2" title={`${mt("oferente_ciudad_sede")} (${mt("oferente_opcional")})`} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30 dark:bg-white dark:text-slate-900" style={{ colorScheme: "light" }} placeholder={`${mt("oferente_ciudad_sede")} (${mt("oferente_opcional")})`} />
            {venueCitySuggestions.length ? (
              <datalist id="provider-venue-city-suggestions">
                {venueCitySuggestions.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
            ) : null}
          </div>
          <div className="min-w-0">
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-[#0B8FA3]" />
              <input value={primaryVenue.mapUrl} onChange={(event) => setPrimaryVenue((prev) => ({ ...prev, mapUrl: event.target.value }))} title={`${mt("oferente_url_maps")} (${mt("oferente_opcional")})`} className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30 dark:bg-white dark:text-slate-900" style={{ colorScheme: "light" }} placeholder={`${mt("oferente_url_maps")} (${mt("oferente_opcional")})`} />
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">{mt("oferente_sede_helper")}</p>
      </div>{additionalVenueEditor}</>)}
        {reviewSection("images",paperCopy.images+" · "+serviceImages.length+"/5",serviceImages.length?<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{serviceImages.map((image,index)=><img key={index} src={image} alt={mt("oferente_servicio_alt")+" "+(index+1)} className="aspect-[4/3] w-full rounded-lg border border-slate-200 object-contain"/>)}</div>:reviewValue(mt("oferente_sin_imagenes")),<div className="rounded-lg bg-slate-50 p-3">
        <div className="flex items-center justify-between gap-3">
          <label className="text-sm font-semibold text-[#273166]">{mt("oferente_imagenes_servicio")}</label>
          <span className="text-xs text-slate-500">{serviceImages.length}/5</span>
        </div>
        <input id="service-images-upload" type="file" accept="image/*" multiple onChange={(event) => { handleServiceImagesUpload(event.target.files); event.currentTarget.value = ""; }} className="sr-only" />
        <label htmlFor="service-images-upload" className="mt-3 inline-flex cursor-pointer items-center rounded-xl bg-[#EAF9FB] px-4 py-2 text-sm font-bold text-[#007D92] transition hover:bg-[#D8F3F0]">
          {mt("oferente_elegir_imagenes")}
        </label>
        <p className="mt-2 text-xs text-slate-500">{mt("oferente_limite_imagenes")}</p>
        {serviceImages.length ? (
          <div className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-5">
            {serviceImages.map((image, index) => (
              <button key={`${index}-${image.slice(0, 20)}`} type="button" onClick={() => { setServiceImages((prev) => prev.filter((_, idx) => idx !== index)); setServiceImageAssets((prev) => prev.filter((_, idx) => idx !== index)); setServiceImageNames((prev) => prev.filter((_, idx) => idx !== index)); }} className="group relative h-20 overflow-hidden rounded-xl border border-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt={`${mt("oferente_servicio_alt")} ${index + 1}`} className="h-full w-full object-cover" />
                <span className="absolute inset-0 hidden place-items-center bg-black/50 text-xs font-semibold text-white group-hover:grid">{mt("oferente_quitar")}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-2 text-sm text-slate-500"><ImagePlus className="h-4 w-4" /> {mt("oferente_sin_imagenes")}</div>
        )}
        {serviceImageNames.length ? <p className="mt-2 text-xs text-slate-500">{serviceImageNames.join(", ")}</p> : null}
      </div>)}
      </fieldset>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <dl className="grid grid-cols-2 gap-3">
          {reviewRow(reviewCopy.plan,paidPlanTitle)}
          {reviewRow(reviewCopy.duration,String(effectiveFeaturedDurationDays)+" "+reviewCopy.days)}
          {reviewRow(reviewCopy.price,canReuseCompletedPayment||isPublicationChangeRequestMode?reviewCopy.noNewCharge:featuredPriceBreakdown.finalLabel+" · "+effectivePlanPricing.currency)}
          {reviewRow(reviewCopy.promo,promoCode)}
        </dl>
      </section>
      {paidPlanCard}
    </>
  );

  const currentFormStage=showIntro?1:step==="featured"?4:step==="review"?5:basicPhase==="questions"?2:3;
  const totalFormStages=step==="featured"||step==="review"?5:3;
  const modalContent = (
    <>
      {!isPreview&&<div className="fixed inset-0 bg-black/60" style={{ zIndex: 400 }} onClick={formLocked && paymentUi.status !== "success" ? undefined : onClose} />}
      <div className={isPreview?"flex w-full items-start justify-center":"fixed inset-0 flex items-start justify-center p-2 sm:p-4 sm:pt-5"} style={isPreview?undefined:{ zIndex: 410, pointerEvents: "none" }}>
        <div
          className={`relative flex max-h-[95dvh] w-full flex-col overflow-hidden rounded-2xl sm:rounded-[1.5rem] bg-white shadow-2xl ${preview?.device==="mobile"||preview?.mobile?"max-w-[400px]":preview?.device==="tablet"?"max-w-[768px]":canShowIntro&&basicPhase==="confirm"&&!reviewEditingBasic&&step!=="featured"?"max-w-[64rem]":"max-w-[43rem]"}`}
          style={{ pointerEvents: "auto", zIndex: isPreview?1:1000000, isolation: "isolate" }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex-shrink-0 px-4 py-3 sm:px-6 border-b border-gray-100 bg-white">
            <div className="flex flex-row items-start justify-between">
              <Image src="/logo-degrade.png" width={200} height={200} className="object-contain w-[9rem] h-[3rem]" alt="logo degrade" />
              <div className="flex items-center gap-2">
                {(!freeSubmissionComplete&&(step !== "basic" || reviewEditingBasic || (!showIntro&&canShowIntro))) ? (
                  <button type="button" onClick={() => { setIsOpenModalAI(false); if (reviewEditingBasic) {setReviewEditingBasic(false);setStep("review");} else if(step === "review") setStep("featured"); else if(step==="featured")setStep("basic"); else if(canShowIntro){if(basicPhase==="confirm")setBasicPhase("questions");else setShowIntro(true);} }} disabled={formLocked} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
                    {mt("oferente_volver_atras")}
                  </button>
                ) : null}
                <button type="button" aria-label={({es:"Cerrar",en:"Close",pt:"Fechar",it:"Chiudi"} as const)[modalLocale]} onClick={()=>{if(isPreview){setShowIntro(true);setStep("basic");}else onClose();}} disabled={formLocked && paymentUi.status !== "success"} className="p-2 hover:bg-gray-100 rounded-full transition-colors duration-200 flex-shrink-0 disabled:cursor-not-allowed disabled:opacity-50">
                  <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
            </div>
            {canShowIntro?<div className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#273166]" aria-current="step"><div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-[#00A9C6] transition-all duration-300" style={{width:(currentFormStage/totalFormStages*100)+"%"}}/></div><span>{({es:"Paso",en:"Step",pt:"Etapa",it:"Passo"} as const)[modalLocale]} {currentFormStage} {({es:"de",en:"of",pt:"de",it:"di"} as const)[modalLocale]} {totalFormStages}</span></div>:<>            <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#273166]" aria-current="step"><span className="h-1.5 w-10 rounded-full bg-[#00A9C6]"/><span className={`h-1.5 w-10 rounded-full ${step!=="basic"?"bg-[#00A9C6]":"bg-slate-200"}`}/><span className={`h-1.5 w-10 rounded-full ${step==="review"?"bg-[#00A9C6]":"bg-slate-200"}`}/><span>{showIntro?({es:"Inicio",en:"Start",pt:"Início",it:"Inizio"} as const)[modalLocale]:layoutCopy[step]}</span></div></>}
          </div>

          <div ref={modalBodyRef} className="flex-1 overflow-y-auto bg-gradient-to-b from-[#F5FBFB] via-[#EEEEEE] to-[#F8FAFC] p-3 sm:p-4 pb-16 sm:pb-16 space-y-3">
            {canShowIntro&&!isPreview&&!formLocked&&!freeSubmissionComplete&&step==="basic"&&(restoredDraft||(showIntro&&sourceMode==="web"&&!websiteImported&&Boolean(profileName||publicationTitle||description||serviceImages.length)))&&<div className="rounded-2xl border border-[#BFEAF3] bg-white p-4 text-sm text-[#273166] shadow-sm"><p className="font-semibold">{restoredDraft?({es:"Retomaste un borrador guardado",en:"You resumed a saved draft",pt:"Você retomou um rascunho salvo",it:"Hai ripreso una bozza salvata"} as const)[modalLocale]:({es:"¿Es una oferta diferente?",en:"Is this a different offer?",pt:"É uma oferta diferente?",it:"È un’offerta diversa?"} as const)[modalLocale]}</p><p className="mt-1 text-xs leading-relaxed text-slate-600">{({es:"Este formulario conserva datos y fotos anteriores. Para otra oferta, podés empezar de cero.",en:"This form retains previous details and photos. Start fresh for a different offer.",pt:"Este formulário mantém dados e fotos anteriores. Para outra oferta, comece do zero.",it:"Questo modulo conserva dati e foto precedenti. Per un’altra offerta, ricomincia da zero."} as const)[modalLocale]}</p><button type="button" disabled={websiteImportBusy} onClick={()=>resetDialogRef.current?.showModal()} className="mt-3 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-semibold text-[#007D92] disabled:opacity-50">{({es:"Empezar una publicación nueva",en:"Start a new publication",pt:"Começar uma nova publicação",it:"Inizia una nuova pubblicazione"} as const)[modalLocale]}</button></div>}
            {!showIntro&&!freeSubmissionComplete&&<div className="flex items-center justify-center flex-col text-center">
              <h2 style={{ color: "#273166" }} className="text-xl font-semibold leading-tight text-gray-800 md:text-2xl">{step==="featured"&&canShowIntro?featureCopy.heading:step === "review" ? reviewCopy.heading : step==="basic"&&canShowIntro&&!reviewEditingBasic?(basicPhase==="questions"?questionsCopy.title:questionsCopy.confirm):t("conecta_con_viajeros")}</h2>
              {step==="featured"&&canShowIntro&&<p className="mt-2 text-sm text-slate-600">{featureCopy.help}</p>}{step !== "review" && !(step==="featured"&&canShowIntro) && !(step==="basic"&&canShowIntro&&!reviewEditingBasic) && <h2 className="mt-2" style={{ color: "#323232" }}>{step === "featured" ? mt("oferente_destacado_heading") : t("cambiamos_la_manera")}</h2>}
            </div>}
            <PaymentStatusPanel
              state={paymentUi}
              text={mt}
              onCancelAttempt={cancelActivePaymentAttempt}
              onDismiss={() => setPaymentUi({ status: "idle" })}
            />
            {resumeMode ? (
              <div className="rounded-2xl border border-cyan-200 bg-cyan-50 p-4 text-sm text-cyan-950">
                <div className="font-semibold">{t("reanudar_solicitud")}</div>
                <div className="mt-1">{t("si_ya_pagaste_no_pagas_de_nuevo")}</div>
                {resumeStatusReason ? (
                  <div className="mt-2 text-xs">
                    <span className="font-semibold">{t("completar_info")}:</span> {resumeStatusReason}
                  </div>
                ) : null}
              </div>
            ) : null}
            {freeSubmissionComplete ? freeSuccessStep : showIntro ? introStep : step === "basic" ? (canShowIntro&&basicPhase==="questions"&&!reviewEditingBasic?questionsStep:basicStep) : step === "featured" ? featuredStep : reviewStep}
            {needsSubmissionVerification && <TurnstileWidget
              key={step}
              resetKey={turnstileResetKey}
              onTokenChange={setTurnstileToken}
              appearance="interaction-only"
              centered
            />}
            <div className="flex items-center justify-center gap-2 text-xs text-slate-600">
              <Globe2 className="h-4 w-4" />
              {mt("oferente_datos_seguros")}
            </div>
          </div>

          {!formLocked && !showIntro && !freeSubmissionComplete ? (
            <div className="pointer-events-none absolute bottom-4 right-4 z-[2147483000] h-16 w-16 md:h-14 md:w-14">
              <div className="pointer-events-auto relative h-full w-full">
                <FloatingAIButton is425w={false} onClick={() => {if(isPreview){toast("Vista previa: asistente sin llamadas reales.");return;}setIsOpenModalAI(true);}} isInFooter />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {!isPreview && canShowIntro && (
        <dialog ref={resetDialogRef} aria-labelledby="provider-reset-title" aria-describedby="provider-reset-description" className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl border border-cyan-100 bg-white p-6 text-center text-[#273166] shadow-2xl backdrop:bg-slate-950/55 sm:p-8">
          <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-cyan-50 text-[#0B8FA3]"><FileText aria-hidden="true" className="h-6 w-6" /></span>
          <h2 id="provider-reset-title" className="text-xl font-bold">{resetDraftCopy.heading}</h2>
          <p id="provider-reset-description" className="mt-2 text-sm leading-relaxed text-slate-600">{resetDraftCopy.body}</p>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <button type="button" autoFocus onClick={()=>resetDialogRef.current?.close()} className="min-h-11 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[#0B8FA3]">{resetDraftCopy.cancel}</button>
            <button type="button" onClick={()=>{resetDialogRef.current?.close();resetOfferDraft();}} className="min-h-11 rounded-xl bg-[#273166] px-3 py-2 text-sm font-semibold text-white hover:bg-[#1D2550] focus-visible:ring-2 focus-visible:ring-[#0B8FA3]">{resetDraftCopy.confirm}</button>
          </div>
        </dialog>
      )}

      {isOpenModalAI && !formLocked ? (
        <ModalAI
          onClose={() => setIsOpenModalAI(false)}
          publicationTitle={publicationTitle}
          setPublicationTitle={setPublicationTitle}
          baseDescriptionSetter={setDescription}
          serviceLanguages={languages}
          includedValue={step !== "basic" ? included : undefined}
          setIncludedValue={step !== "basic" ? setIncluded : undefined}
          notIncludedValue={step !== "basic" ? notIncluded : undefined}
          setNotIncludedValue={step !== "basic" ? setNotIncluded : undefined}
          description={description}
          setDescription={setDescription}
          typeProfile={providerType}
          selectedCategory={proposalCategories.join(", ")}
          isOfrezco={isOfrezco}
          isIntermediario={isIntermediario}
          destinationCountry={destinationCountry}
          contanos={description}
          website={website}
          country={selectedCountry}
          fieldTarget="description"
          reviewMode={step === "review"}
          includedContext={step !== "basic" ? included : undefined}
        />
      ) : null}
    </>
  );

  return isPreview ? modalContent : createPortal(modalContent, document.body);
}

