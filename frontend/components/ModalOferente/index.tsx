"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Calendar, Check, CheckCircle2, ChevronDown, Eye, FileText, Globe2, HelpCircle, ImagePlus, Languages, Link as LinkIcon, ListChecks, Loader2, MapPin, Phone, Plus, SlidersHorizontal, Sparkles, Star, Tag, Trash2, Upload, UserRound, XCircle } from "lucide-react";
import { useTranslation } from "@/app/hooks/useTranslation";
import { useCountry } from "@/app/context/CountryProvider";
import { RoundedCheckbox } from "../MaterialCheckbox";
import DestinationSelect from "../DestinationSelect";
import MaterialTextarea from "../MaterialTextarea";
import MaterialInputs from "../MaterialInput";
import FloatingAIButton from "../FloatingAIButton";
import ModalAI, { type AssistantFieldKey, type AssistantSuggestion } from "../ModalAI";
import CountryMultiSelect from "../CountryMultiSelect";
import TurnstileWidget from "@/components/TurnstileWidget";
import { uploadImageAsset, type ImageAsset } from "@/app/lib/cloudinaryUpload";

type Props = {
  onClose: () => void;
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
type Category = { id: string; description: string; taxonomyType: string; isPrimaryCategory?: boolean; visibleInCard?: boolean; isPublicVisible?: boolean; parentId?: string | null };
type FilterOptionLite = { id?: string; value?: string; label?: string; labelI18n?: Record<string, string> | null; parentId?: string | null };
type FilterGroupLite = { id?: string; key?: string; label?: string; labelI18n?: Record<string, string> | null; taxonomyType?: string | null; options?: FilterOptionLite[] };
type SelectOption = { value: string; label: string };
type SelectOptionGroup = { value: string; label: string; children: SelectOption[] };
type Step = "basic" | "featured" | "preview";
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
type FeaturedPlanPricing = {
  country: string | null;
  planType?: "featured_120d" | "featured_monthly";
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
    oferente_sede: "Ubicación donde se cumple tu propuesta",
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
    oferente_toast_sede: "Completá el país donde se cumple tu propuesta",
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
    oferente_sede: "Location where your proposal takes place",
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
    oferente_toast_sede: "Complete the country where your proposal takes place",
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
    oferente_sede: "Local onde sua proposta acontece",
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
    oferente_toast_sede: "Preencha o país onde sua proposta acontece",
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
    oferente_sede: "Luogo in cui si svolge la tua proposta",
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
    oferente_toast_sede: "Completa il paese in cui si svolge la tua proposta",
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
type FaqEntry = { question: string; answer: string };
type ContactKind = "web" | "email" | "youtube" | "instagram" | "facebook" | "whatsapp" | "cellphone" | "linkedin" | "other";
type ContactEntry = { kind: ContactKind; url: string; label: string };
type AiFieldTarget = "description" | "included" | "notIncluded";
type ProviderFormDraft = {
  version: number;
  updatedAt: number;
  step: Step;
  selectedPlan: "basic_free" | "featured" | "monthly";
  selectedPaidPlanType: "featured_120d" | "featured_monthly";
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
  extraVenues?: VenueEntry[];
  description: string;
  website: string;
  phone?: string;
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
  selectedFilterOptionIds?: string[];
  applicationDeadline?: string;
  providerDescription?: string;
  durationSchedule?: string;
  highlightBenefit?: string;
  howToStartSteps?: string[];
  faqs?: FaqEntry[];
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
        className="flex w-full items-center justify-between rounded-2xl bg-white p-4 pt-6 text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl focus:scale-[1.01]"
        style={{
          boxShadow: isEmpty
            ? "0 8px 25px -8px rgba(220, 38, 38, 0.4), 0 4px 12px -4px rgba(220, 38, 38, 0.2)"
            : "0 12px 36px -18px rgba(8, 217, 189, 0.55), 0 6px 18px -9px rgba(4, 181, 189, 0.35)",
        }}
      >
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
}) {
  const isFeatured = tone === "featured";
  return (
    <div className={`flex h-full flex-col rounded-[1.5rem] border text-sm shadow-[0_18px_45px_rgba(15,23,42,0.10)] transition hover:-translate-y-0.5 hover:shadow-[0_24px_60px_rgba(15,23,42,0.16)] ${compact ? "min-h-[24rem] p-4 md:p-5" : "min-h-[30rem] p-5 md:p-6"} ${isFeatured ? "border-[#67E8F9] bg-gradient-to-br from-[#102A6B] via-[#0B8FA3] to-[#00A9C6] text-white" : "border-emerald-300 bg-white/95 text-slate-800"}`}>
      <div className={`flex items-center gap-2 text-sm font-bold ${isFeatured ? "text-white" : "text-[#273166]"}`}>
        <span className={`h-3 w-3 rounded-full ${isFeatured ? "bg-cyan-200 shadow-[0_0_18px_rgba(165,243,252,0.95)]" : "bg-emerald-500"}`} />
        {title}
      </div>
      <ul className={`mt-4 flex-1 space-y-2 text-sm ${compact ? "leading-5" : "leading-6"} ${isFeatured ? "text-cyan-50" : "text-slate-700"}`}>
        {items.map((item) => <li key={item}>• {item}</li>)}
      </ul>
      <div className={`${compact ? "mt-4" : "mt-5"} text-center`}>
        {showStrikethroughPrice && basePrice ? (
          <div className={`text-sm font-semibold line-through ${isFeatured ? "text-cyan-100/90" : "text-slate-500"}`}>{basePrice}</div>
        ) : null}
        <div className={`${compact ? "text-[1.55rem]" : "text-2xl"} font-extrabold ${isFeatured ? "text-white" : "text-slate-900"}`}>{price}</div>
        {priceCaption ? <div className={`text-xs ${isFeatured ? "text-cyan-100" : "text-slate-500"}`}>{priceCaption}</div> : null}
      </div>
      {showPromo ? (
        <>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              value={promoCode}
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
        className={`group relative mt-3 overflow-hidden rounded-xl px-4 py-2 text-sm font-bold shadow transition before:absolute before:inset-y-0 before:-left-1/2 before:w-1/2 before:skew-x-[-18deg] before:bg-white/35 before:opacity-0 before:transition-all before:duration-700 hover:before:left-[120%] hover:before:opacity-100 disabled:cursor-not-allowed disabled:opacity-60 ${isFeatured ? "bg-[#273166] text-white shadow-[0_0_26px_rgba(39,49,102,0.35)] hover:bg-[#1d2550] hover:shadow-[0_0_36px_rgba(39,49,102,0.45)]" : "bg-[#273166] text-white hover:bg-[#1d2550]"}`}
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
  initialEmail = "",
  lockEmail = false,
  showMonthlyPlanOption = false,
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
  const [isLoading, setIsLoading] = useState(false);
  const [paymentUi, setPaymentUi] = useState<PaymentUiState>({ status: "idle" });
  const paymentTabRef = useRef<Window | null>(null);
  const paymentWatcherRef = useRef<number | null>(null);
  const paymentResultReceivedRef = useRef(false);
  const submittedServiceIdRef = useRef<string | null>(null);
  const [isOpenModalAI, setIsOpenModalAI] = useState(false);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  const draftLoadedRef = useRef(false);
  const [hasHydratedInitialData, setHasHydratedInitialData] = useState(false);
  const autoFilledVenueCountryRef = useRef("");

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
  const [extraVenues, setExtraVenues] = useState<VenueEntry[]>([]);
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [emailError, setEmailError] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const [selectedFilterOptionIds, setSelectedFilterOptionIds] = useState<string[]>([]);
  const [applicationDeadline, setApplicationDeadline] = useState("");
  const [providerDescription, setProviderDescription] = useState("");
  const [durationSchedule, setDurationSchedule] = useState("");
  const [highlightBenefit, setHighlightBenefit] = useState("");
  const [howToStartSteps, setHowToStartSteps] = useState<string[]>([]);
  const [faqs, setFaqs] = useState<FaqEntry[]>([]);
  const [showBasicFilters, setShowBasicFilters] = useState(false);
  const [showBasicPassports, setShowBasicPassports] = useState(false);
  const [showBasicExtras, setShowBasicExtras] = useState(false);

  const [providerLogo, setProviderLogo] = useState("");
  const [providerLogoAsset, setProviderLogoAsset] = useState<ImageAsset | null>(null);
  const [providerLogoName, setProviderLogoName] = useState("");
  const [providerType, setProviderType] = useState("");
  const [serviceImages, setServiceImages] = useState<string[]>([]);
  const [serviceImageAssets, setServiceImageAssets] = useState<ImageAsset[]>([]);
  const [serviceImageNames, setServiceImageNames] = useState<string[]>([]);
  const [passportCountries, setPassportCountries] = useState<string[]>([]);
  const [included, setIncluded] = useState("");
  const [notIncluded, setNotIncluded] = useState("");
  const [contactLinks, setContactLinks] = useState<ContactEntry[]>([{ kind: "web", url: "", label: "" }]);
  const [venueCitySuggestions, setVenueCitySuggestions] = useState<string[]>([]);
  const [priceEntries, setPriceEntries] = useState<PriceEntry[]>([{ currency: "USD", amount: "" }]);
  const [priceNegotiable, setPriceNegotiable] = useState(false);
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
  const effectivePlanPricing = selectedPlan === "monthly" ? monthlyPlanPricing : featured120PlanPricing;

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

  const featured120PriceBreakdown = useMemo<PriceBreakdown>(() => {
    return calculatePromoBreakdown(featured120PlanPricing.amount, featured120PlanPricing.currency, promoValidation);
  }, [featured120PlanPricing.amount, featured120PlanPricing.currency, promoValidation]);

  const monthlyPriceBreakdown = useMemo<PriceBreakdown>(() => {
    return calculatePromoBreakdown(monthlyPlanPricing.amount, monthlyPlanPricing.currency, promoValidation);
  }, [monthlyPlanPricing.amount, monthlyPlanPricing.currency, promoValidation]);

  const effectiveFeaturedDurationDays = promoValidation.applied && promoValidation.durationDays
    ? promoValidation.durationDays
    : (featured120PlanPricing.durationDays || 120);

  const featuredDurationLabel = locale === "en"
    ? `${effectiveFeaturedDurationDays}-day duration`
    : locale === "pt"
      ? `Duração de ${effectiveFeaturedDurationDays} dias`
      : locale === "it"
        ? `Durata ${effectiveFeaturedDurationDays} giorni`
        : `Duración ${effectiveFeaturedDurationDays} días`;

  const featuredItems = [
    mt("oferente_featured_item_results"),
    featuredDurationLabel,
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
    setDestinationAvailabilityMode(mergedInitialData.receivingCountriesMode === "only" ? "some" : "all");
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
      city: String(firstVenue?.city ?? mergedInitialData.headquarterCity ?? mergedInitialData.city ?? "").trim(),
      mapUrl: String(firstVenue?.mapUrl ?? mergedInitialData.headquarterMapUrl ?? mergedInitialData.destinationMapUrl ?? "").trim(),
    });
    const hydratedExtraVenues = Array.isArray(mergedInitialData.venues) && mergedInitialData.venues.length > 1
      ? mergedInitialData.venues
          .slice(1)
          .filter((entry: unknown) => entry && typeof entry === "object")
          .map((entry: any) => ({
            country: String(entry.country ?? "").trim(),
            city: String(entry.city ?? "").trim(),
            mapUrl: String(entry.mapUrl ?? "").trim(),
          }))
          .filter((v: VenueEntry) => v.country || v.city || v.mapUrl)
      : [];
    setExtraVenues(hydratedExtraVenues);
    setDescription(String(mergedInitialData.contanos ?? mergedInitialData.description ?? "").trim());
    setWebsite(String(mergedInitialData.website ?? "").trim());
    setPhone(String(mergedInitialData.phone ?? "").trim());
    setSelectedFilterOptionIds(
      Array.isArray(mergedInitialData.filterOptionIds)
        ? mergedInitialData.filterOptionIds.map((entry: unknown) => String(entry ?? "").trim()).filter(Boolean)
        : [],
    );
    setApplicationDeadline(String(mergedInitialData.applicationDeadline ?? "").trim());
    setProviderDescription(String(mergedInitialData.providerDescription ?? mergedInitialData.providerInfo ?? "").trim());
    setDurationSchedule(String(mergedInitialData.durationSchedule ?? "").trim());
    setHighlightBenefit(String(mergedInitialData.highlightBenefit ?? "").trim());
    setHowToStartSteps(
      Array.isArray(mergedInitialData.howToStartSteps)
        ? mergedInitialData.howToStartSteps.map((entry: unknown) => String(entry ?? "").trim()).filter(Boolean).slice(0, 3)
        : [],
    );
    setFaqs(
      Array.isArray(mergedInitialData.faqs)
        ? mergedInitialData.faqs
            .filter((entry: unknown) => entry && typeof entry === "object")
            .map((entry: any) => ({
              question: String(entry.question ?? "").trim(),
              answer: String(entry.answer ?? "").trim(),
            }))
            .filter((entry: FaqEntry) => entry.question || entry.answer)
            .slice(0, 5)
        : [],
    );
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
    autoFilledVenueCountryRef.current = String(firstVenue?.country ?? mergedInitialData.headquarterCountry ?? "").trim();
    setHasHydratedInitialData(true);
  }, [initialData]);

  const clearDraft = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(draftStorageKey);
    } catch {}
  }, [draftStorageKey]);

  useEffect(() => {
    if (!mounted || !hasHydratedInitialData || draftLoadedRef.current || typeof window === "undefined") return;
    draftLoadedRef.current = true;
    if (initialData && (publicationChangeMode || requestKind === "edit_publication" || sourcePublicationId.trim())) return;
    try {
      const stored = window.localStorage.getItem(draftStorageKey);
      if (!stored) return;
      const parsed = JSON.parse(stored) as Partial<ProviderFormDraft> | null;
      if (!parsed || parsed.version !== PROVIDER_DRAFT_VERSION) return;
      setStep(parsed.step === "featured" || parsed.step === "preview" ? parsed.step : "basic");
      setSelectedPlan(parsed.selectedPlan === "monthly" || parsed.selectedPlan === "featured" ? parsed.selectedPlan : "basic_free");
      setSelectedPaidPlanType(parsed.selectedPaidPlanType === "featured_monthly" ? "featured_monthly" : "featured_120d");
      setPublicationTitle(String(parsed.publicationTitle ?? "").trim());
      setProfileName(String(parsed.profileName ?? "").trim());
      setProposalCategories(Array.isArray(parsed.proposalCategories) ? parsed.proposalCategories.map((entry) => String(entry ?? "").trim()).filter(Boolean) : []);
      setIsOfrezco(Boolean(parsed.isOfrezco));
      setIsIntermediario(Boolean(parsed.isIntermediario));
      setDestinationCountry(String(parsed.destinationCountry ?? "").trim());
      setDestinationAvailabilityMode(parsed.destinationAvailabilityMode === "some" ? "some" : "all");
      setDestinationAvailabilityCountries(Array.isArray(parsed.destinationAvailabilityCountries) ? parsed.destinationAvailabilityCountries.map((entry) => String(entry ?? "").trim()).filter(Boolean) : []);
      setLanguages(Array.isArray(parsed.languages) ? parsed.languages.map((entry) => String(entry ?? "").trim()).filter(Boolean) : []);
      const nextVenue = parsed.primaryVenue && typeof parsed.primaryVenue === "object"
        ? {
            country: String(parsed.primaryVenue.country ?? "").trim(),
            city: String(parsed.primaryVenue.city ?? "").trim(),
            mapUrl: String(parsed.primaryVenue.mapUrl ?? "").trim(),
          }
        : { country: "", city: "", mapUrl: "" };
      autoFilledVenueCountryRef.current = nextVenue.country;
      setPrimaryVenue(nextVenue);
      setExtraVenues(
        Array.isArray(parsed.extraVenues)
          ? parsed.extraVenues
              .filter((entry) => entry && typeof entry === "object")
              .map((entry) => ({
                country: String(entry?.country ?? "").trim(),
                city: String(entry?.city ?? "").trim(),
                mapUrl: String(entry?.mapUrl ?? "").trim(),
              }))
          : [],
      );
      setDescription(String(parsed.description ?? "").trim());
      setWebsite(String(parsed.website ?? "").trim());
      setPhone(String(parsed.phone ?? "").trim());
      setSelectedFilterOptionIds(Array.isArray(parsed.selectedFilterOptionIds) ? parsed.selectedFilterOptionIds.map((entry) => String(entry ?? "").trim()).filter(Boolean) : []);
      setApplicationDeadline(String(parsed.applicationDeadline ?? "").trim());
      setProviderDescription(String(parsed.providerDescription ?? "").trim());
      setDurationSchedule(String(parsed.durationSchedule ?? "").trim());
      setHighlightBenefit(String(parsed.highlightBenefit ?? "").trim());
      setHowToStartSteps(Array.isArray(parsed.howToStartSteps) ? parsed.howToStartSteps.map((entry) => String(entry ?? "").trim()).slice(0, 3) : []);
      setFaqs(
        Array.isArray(parsed.faqs)
          ? parsed.faqs
              .filter((entry) => entry && typeof entry === "object")
              .map((entry) => ({ question: String(entry?.question ?? "").trim(), answer: String(entry?.answer ?? "").trim() }))
              .slice(0, 5)
          : [],
      );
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
    if (!mounted || !draftLoadedRef.current || typeof window === "undefined") return;
    if (publicationChangeMode || requestKind === "edit_publication" || sourcePublicationId.trim()) return;
    const draft: ProviderFormDraft = {
      version: PROVIDER_DRAFT_VERSION,
      updatedAt: Date.now(),
      step,
      selectedPlan,
      selectedPaidPlanType,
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
      extraVenues,
      description,
      website,
      phone,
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
      selectedFilterOptionIds,
      applicationDeadline,
      providerDescription,
      durationSchedule,
      highlightBenefit,
      howToStartSteps,
      faqs,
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
    applicationDeadline,
    contactLinks,
    description,
    destinationAvailabilityCountries,
    destinationAvailabilityMode,
    destinationCountry,
    draftStorageKey,
    durationSchedule,
    email,
    extraVenues,
    faqs,
    highlightBenefit,
    howToStartSteps,
    included,
    isIntermediario,
    isOfrezco,
    languages,
    mounted,
    notIncluded,
    passportCountries,
    phone,
    priceEntries,
    priceNegotiable,
    pricePeriod,
    profileName,
    promoCode,
    proposalCategories,
    providerDescription,
    providerLogo,
    providerLogoAsset,
    providerLogoName,
    providerType,
    primaryVenue,
    selectedFilterOptionIds,
    selectedPaidPlanType,
    selectedPlan,
    publicationTitle,
    serviceImageAssets,
    serviceImageNames,
    serviceImages,
    publicationChangeMode,
    requestKind,
    sourcePublicationId,
    step,
    website,
  ]);

  useEffect(() => {
    const nextDestinationCountry = String(destinationCountry ?? "").trim();
    if (!nextDestinationCountry) return;
    setPrimaryVenue((prev) => {
      const currentCountry = String(prev.country ?? "").trim();
      if (!currentCountry) {
        autoFilledVenueCountryRef.current = nextDestinationCountry;
        return { ...prev, country: nextDestinationCountry };
      }
      if (autoFilledVenueCountryRef.current && normalize(currentCountry) === normalize(autoFilledVenueCountryRef.current)) {
        autoFilledVenueCountryRef.current = nextDestinationCountry;
        if (normalize(currentCountry) === normalize(nextDestinationCountry)) return prev;
        return { ...prev, country: nextDestinationCountry };
      }
      return prev;
    });
  }, [destinationCountry]);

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
            String(item?.city ?? "").trim(),
            String(item?.headquarterCity ?? "").trim(),
            ...(Array.isArray(item?.fields?.headquarterLocations)
              ? item.fields.headquarterLocations.map((location: any) => String(location?.city ?? "").trim())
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
    if (!country) return;
    Promise.all([
      fetch(`/api/featured-plan-pricing?country=${encodeURIComponent(country)}&planType=featured_120d`, { cache: "no-store" }).then((res) => res.json()).catch(() => ({})),
      fetch(`/api/featured-plan-pricing?country=${encodeURIComponent(country)}&planType=featured_monthly`, { cache: "no-store" }).then((res) => res.json()).catch(() => ({})),
    ])
      .then(([featuredData, monthlyData]) => {
        const parsePricing = (raw: any, fallbackPlanType: "featured_120d" | "featured_monthly"): FeaturedPlanPricing => {
          const item = raw?.item ?? {};
          const amount = Number(item?.amount ?? 0);
          const currency = String(item?.currency ?? "USD").toUpperCase() === "ARS" ? "ARS" : "USD";
          const durationDays = Number(item?.durationDays);
          return {
            country: item?.country ? String(item.country) : null,
            planType: fallbackPlanType,
            currency,
            amount: Number.isFinite(amount) ? amount : 0,
            durationDays: Number.isFinite(durationDays) && durationDays > 0 ? Math.round(durationDays) : 120,
          };
        };
        const nextFeatured120 = parsePricing(featuredData, "featured_120d");
        const nextMonthly = parsePricing(monthlyData, "featured_monthly");
        setFeatured120PlanPricing(nextFeatured120);
        setMonthlyPlanPricing(nextMonthly);
        const currentPlanPricing = selectedPlan === "monthly" ? nextMonthly : nextFeatured120;
        setPromoValidation((prev) => {
          const hasCustomPrice = prev.customPrice !== null && prev.customPrice !== undefined && Number(prev.customPrice) > 0;
          const original = hasCustomPrice
            ? Number(prev.customPrice)
            : (currentPlanPricing.amount > 0 ? currentPlanPricing.amount : null);
          let discounted: number | null = null;
          if (prev.applied && !prev.error) {
            if (hasCustomPrice) {
              discounted = Number(prev.discountPercent || 0) > 0
                ? Number((Number(prev.customPrice) * (1 - Number(prev.discountPercent || 0) / 100)).toFixed(2))
                : Number(prev.customPrice);
            } else {
              discounted = Number((currentPlanPricing.amount * (1 - Number(prev.discountPercent || 0) / 100)).toFixed(2));
            }
          } else {
            discounted = currentPlanPricing.amount > 0 ? currentPlanPricing.amount : null;
          }
          return {
            ...prev,
            originalAmount: original,
            discountedAmount: discounted,
          };
        });
      })
      .catch(() => null);
  }, [destinationCountry, effectiveCountry, selectedPlan]);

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
    setStep("featured");
    setFeaturedTypeFocusKey((prev) => prev + 1);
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
    let depth = 0;
    while (current && depth < 10) {
      const own = normalize(current.taxonomyType);
      if (own && !["inherit", "predeterminado", "default"].includes(own)) return own;
      if (!current.parentId) break;
      current = byId.get(current.parentId);
      depth += 1;
    }
    return normalize(category.taxonomyType);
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
      .filter((c) => wanted.includes(taxonomyFor(c, byId)))
      .map((c) => ({ value: c.description, label: c.description }))
      .filter((c) => c.value);
  }, [categories]);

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
            label: root.description,
            children: [],
          });
        }
        if (category.parentId) {
          rootMap.get(rootKey)?.children.push({
            value: category.description,
            label: category.description,
          });
        }
      });

    return Array.from(rootMap.values()).map((group) => ({
      ...group,
      children: uniqueOptions(group.children),
    }));
  }, [categories, resolveCategoryRoot]);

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
      .map((option) => ({ value: String(option.value ?? option.label ?? "").trim(), label: String(option.label ?? option.value ?? "").trim() }))
      .filter((option) => option.value);
    return uniqueOptions([...fromCategories, ...fromFilters]);
  }, [byTaxonomy, filterGroups]);

  const languageOptions = useMemo(() => optionsByTaxonomy(["idioma", "idiomas", "language", "languages"]), [optionsByTaxonomy]);
  const typeOptions = useMemo(() => optionsByTaxonomy(["tipo", "tipos", "type", "types", "tipo perfil", "tipoperfil", "profile type", "profile_type"]), [optionsByTaxonomy]);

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

    if (!isIntermediario && !isOfrezco) {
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
    if (!website.trim()) {
      toast.error(mt("oferente_toast_web"));
      return false;
    }

    if (!acceptedTerms) {
      setIsEmptyTerms(true);
      toast.error(mt("oferente_toast_terminos"));
      return false;
    }
    setIsEmptyTerms(false);
    return true;
  };

  const validateFeatured = () => {
    if (!validateBasic()) return false;
    if (!included.trim()) {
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
    if (!primaryVenue.country.trim()) {
      toast.error(mt("oferente_toast_sede"));
      return false;
    }
    return true;
  };

  const applyPromoCode = async (): Promise<{ valid: boolean; promoInfo?: typeof promoValidation; isFree?: boolean; data?: Record<string, unknown> }> => {
    const code = promoCode.trim();
    if (!code) {
      setPromoValidation((prev) => ({ ...prev, applied: false, message: mt("oferente_promo_empty_code"), error: true }));
      return { valid: false };
    }
    try {
      const applicantEmail = initialEmail.trim() || email.trim();
      const response = await fetch("/api/promo-codes/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, planAmount: effectivePlanPricing.amount, isIntermediario, email: applicantEmail }),
      });
      const data = await response.json().catch(() => ({}));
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
      if (promoScope === "partners") {
        setIsIntermediario(true);
      }
      const customPrice = data?.promo?.customPrice !== null && data?.promo?.customPrice !== undefined && Number.isFinite(Number(data.promo.customPrice)) && Number(data.promo.customPrice) > 0
        ? Number(data.promo.customPrice)
        : null;
      const durationDays = data?.promo?.durationDays !== null && data?.promo?.durationDays !== undefined && Number.isFinite(Number(data.promo.durationDays)) && Number(data.promo.durationDays) > 0
        ? Number(data.promo.durationDays)
        : null;
      const discountPercent = Number(data?.promo?.discountPercent ?? 0);

      const hasCustomPrice = customPrice !== null && customPrice > 0;
      const baseAmountForPromo = hasCustomPrice ? customPrice : effectivePlanPricing.amount;
      let calculatedDiscountedAmount: number;
      if (discountPercent === 100) {
        calculatedDiscountedAmount = 0;
      } else if (discountPercent > 0 && baseAmountForPromo > 0) {
        calculatedDiscountedAmount = Number((baseAmountForPromo * (1 - discountPercent / 100)).toFixed(2));
      } else if (hasCustomPrice) {
        calculatedDiscountedAmount = customPrice;
      } else if (data?.pricing?.discountedAmount !== null && data?.pricing?.discountedAmount !== undefined && Number.isFinite(Number(data.pricing.discountedAmount))) {
        calculatedDiscountedAmount = Number(data.pricing.discountedAmount);
      } else {
        calculatedDiscountedAmount = effectivePlanPricing.amount;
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

      const originalAmount = hasCustomPrice
        ? customPrice
        : (effectivePlanPricing.amount > 0 ? effectivePlanPricing.amount : null);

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

  const selectableFilterGroups = useMemo(() => {
    return filterGroups
      .filter((group) => {
        const keyNorm = normalize(String(group.key ?? ""));
        const taxNorm = normalize(String(group.taxonomyType ?? ""));
        const labelNorm = normalize(String(group.label ?? ""));
        if (["price", "precio", "category", "categoria", "prestacion", "prestaciones"].includes(keyNorm)) return false;
        if (["categoria", "prestacion", "prestaciones"].includes(taxNorm)) return false;
        if (labelNorm === "categoria" || labelNorm === "categorias" || labelNorm === "prestaciones") return false;
        return Array.isArray(group.options) && group.options.some((opt) => Boolean(String(opt.id ?? "").trim()));
      })
      .map((group) => {
        const i18n = group.labelI18n && typeof group.labelI18n === "object" ? group.labelI18n : null;
        const localizedLabel = String((i18n && i18n[locale]) || group.label || group.key || "").trim();
        const options = (group.options ?? [])
          .filter((opt) => Boolean(String(opt.id ?? "").trim()))
          .map((opt) => {
            const optI18n = opt.labelI18n && typeof opt.labelI18n === "object" ? opt.labelI18n : null;
            return {
              id: String(opt.id ?? "").trim(),
              value: String(opt.value ?? "").trim(),
              label: String((optI18n && optI18n[locale]) || opt.label || opt.value || "").trim(),
            };
          })
          .filter((opt) => opt.id && opt.label);
        return {
          id: String(group.id ?? group.key ?? localizedLabel),
          key: String(group.key ?? ""),
          taxonomyType: String(group.taxonomyType ?? ""),
          label: localizedLabel,
          options,
        };
      })
      .filter((group) => group.options.length > 0);
  }, [filterGroups, locale]);

  const toggleFilterOption = useCallback((optionId: string) => {
    setSelectedFilterOptionIds((prev) =>
      prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
    );
  }, []);

  const selectedFilterSummary = useMemo(() => {
    const selectedSet = new Set(selectedFilterOptionIds);
    const byGroup: Record<string, string[]> = {};
    const modalities: string[] = [];
    const activities: string[] = [];
    const flatLabels: string[] = [];

    for (const group of selectableFilterGroups) {
      const picked = group.options.filter((opt) => selectedSet.has(opt.id));
      if (!picked.length) continue;
      const labels = picked.map((opt) => opt.label);
      byGroup[group.label] = labels;
      flatLabels.push(...labels);
      const groupSignature = normalize(`${group.key} ${group.taxonomyType} ${group.label}`);
      if (groupSignature.includes("modalid")) modalities.push(...labels);
      if (groupSignature.includes("activid") || groupSignature.includes("solucion")) activities.push(...labels);
    }

    return {
      byGroup,
      modalities: Array.from(new Set(modalities)),
      activities: Array.from(new Set(activities)),
      flatLabels: Array.from(new Set(flatLabels)),
    };
  }, [selectableFilterGroups, selectedFilterOptionIds]);

  const buildPayload = (
    publicationPlan: "basic_free" | "featured" | "monthly",
    activePromo = promoValidation,
  ) => {
    const cleanVenue = {
      country: primaryVenue.country.trim(),
      city: primaryVenue.city.trim(),
      mapUrl: primaryVenue.mapUrl.trim(),
    };
    const cleanExtraVenues = extraVenues
      .map((entry) => ({
        country: entry.country.trim(),
        city: entry.city.trim(),
        mapUrl: entry.mapUrl.trim(),
      }))
      .filter((entry) => entry.country || entry.city || entry.mapUrl);
    const venueEntries = [
      ...(cleanVenue.country || cleanVenue.city || cleanVenue.mapUrl ? [cleanVenue] : []),
      ...(publicationPlan === "basic_free" ? [] : cleanExtraVenues),
    ];
    const cleanPhone = phone.trim();
    const socialLinksDetailed = contactLinks
      .map((entry) => ({
        kind: entry.kind,
        label: entry.label.trim(),
        url: entry.url.trim(),
      }))
      .filter((entry) => entry.url);
    const socialLinks = socialLinksDetailed.map((entry) => entry.url);
    const cleanPrices = priceNegotiable
      ? []
      : priceEntries
          .filter((entry) => entry.currency && entry.amount.trim())
          .filter((entry, index, self) => self.findIndex((item) => item.currency === entry.currency) === index);
    const primaryPrice = cleanPrices[0] ?? { currency: "", amount: "" };
    const currentPlanPricing = publicationPlan === "monthly" ? monthlyPlanPricing : featured120PlanPricing;
    const effectivePlanAmount = currentPlanPricing.amount > 0 ? currentPlanPricing.amount : 0;
    const isPromoValid = activePromo.applied && !activePromo.error;
    const isPromoFree = isPromoValid && (activePromo.discountPercent === 100 || (activePromo.customPrice !== null && activePromo.customPrice === 0) || activePromo.discountedAmount === 0);
    const discountedPlanAmount = isPromoValid && activePromo.discountedAmount !== null
      ? Number(activePromo.discountedAmount)
      : (isPromoFree ? 0 : effectivePlanAmount);
    const isPaidPlan = publicationPlan === "featured" || publicationPlan === "monthly";
    const effectivePlanDurationDays = isPromoValid && activePromo.durationDays
      ? activePromo.durationDays
      : (featured120PlanPricing.durationDays || 120);
    const maxImagesForPlan = isPaidPlan ? 5 : 1;
    const cleanSteps = howToStartSteps.map((entry) => entry.trim()).filter(Boolean).slice(0, 3);
    const cleanFaqs = faqs
      .map((entry) => ({ question: entry.question.trim(), answer: entry.answer.trim() }))
      .filter((entry) => entry.question || entry.answer)
      .slice(0, 5);

    return {
      taxonomyType: "oferente",
      status: "pendiente",
      publicationPlan,
      publicationTitle: publicationTitle.trim(),
      name: profileName.trim(),
      phone: cleanPhone,
      whatsappLink: cleanPhone,
      email,
      typeProfile: providerType ? [providerType] : [],
      category: proposalCategories,
      activity: selectedFilterSummary.activities,
      modality: selectedFilterSummary.modalities,
      filterOptionIds: selectedFilterOptionIds,
      filterOptionLabels: selectedFilterSummary.byGroup,
      applicationDeadline: applicationDeadline.trim(),
      languages,
      isOfrezco,
      isIntermediario,
      isPartnerPromoApplicant: isPromoValid && activePromo.scope === "partners",
      destinationCountry,
      city: cleanVenue.city,
      destinationMapUrl: cleanVenue.mapUrl,
      headquarterCountry: cleanVenue.country || destinationCountry,
      headquarterCity: cleanVenue.city,
      headquarterMapUrl: cleanVenue.mapUrl,
      venues: venueEntries,
      receivingCountriesMode: passportCountries.length ? "only" : "all",
      receivingCountries: passportCountries,
      contanos: description.slice(0, 500),
      website,
      images: serviceImages.slice(0, maxImagesForPlan),
      imageAssets: serviceImageAssets.slice(0, maxImagesForPlan),
      providerLogo: isPaidPlan ? providerLogo : "",
      providerLogoAsset: isPaidPlan ? providerLogoAsset : null,
      included: isPaidPlan ? included : "",
      notIncluded: isPaidPlan ? notIncluded : "",
      providerDescription: isPaidPlan ? providerDescription.trim() : "",
      durationSchedule: isPaidPlan ? durationSchedule.trim() : "",
      highlightBenefit: isPaidPlan ? highlightBenefit.trim() : "",
      howToStartSteps: isPaidPlan ? cleanSteps : [],
      faqs: isPaidPlan ? cleanFaqs : [],
      socialLinks,
      socialLinksDetailed,
      price: primaryPrice.amount,
      currency: primaryPrice.currency,
      priceByCurrency: isPaidPlan ? cleanPrices : (primaryPrice.amount ? [primaryPrice] : []),
      priceNegotiable,
      pricePeriod,
      promoCode: activePromo.code || promoCode,
      planAmount: isPaidPlan ? (isPromoValid && typeof activePromo.customPrice === "number" && activePromo.customPrice > 0 ? activePromo.customPrice : effectivePlanAmount) : 0,
      planCurrency: isPaidPlan ? currentPlanPricing.currency : "USD",
      discountedPlanAmount: isPaidPlan ? discountedPlanAmount : 0,
      planDurationDays: effectivePlanDurationDays,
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

  const submit = async (publicationPlan: "basic_free" | "featured" | "monthly") => {
    if (isLoading) return;
    if (!validateBasic()) return;
    const isPaidPlan = publicationPlan === "featured" || publicationPlan === "monthly";
    if (isPaidPlan && !validateFeatured()) return;
    if (!turnstileToken) {
      toast.error(mt("oferente_turnstile_required"));
      return;
    }
    const isPublicationChangeRequest = publicationChangeMode || requestKind === "edit_publication";
    const isResumePaidWithoutNewCharge = isPaidPlan && (canReuseCompletedPayment || isPublicationChangeRequest);

    let activePromo = promoValidation;
    if (isPaidPlan && !isResumePaidWithoutNewCharge && promoCode.trim()) {
      const result = await applyPromoCode();
      if (!result.valid) {
        setIsLoading(false);
        return;
      }
      if (result.promoInfo) {
        activePromo = result.promoInfo;
      }
    }

    const currentPlanPricing = publicationPlan === "monthly" ? monthlyPlanPricing : featured120PlanPricing;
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
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (isPaidPlan && (data?.errorCode || data?.reason)) {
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
      const isReallyFree = publicationPlan === "basic_free" || isResumePaidWithoutNewCharge || isZeroAmountPlan || data?.isFreePromo === true;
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
        setTurnstileToken("");
        setTurnstileResetKey((value) => value + 1);
        setIsLoading(false);
        onClose();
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
          throw new Error(String(checkoutData?.error ?? "payment_checkout_failed"));
        }
        if (isZeroAmountPlan || checkoutData?.providerMode === "free_promo") {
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
      } else {
        toast.error(error instanceof Error && error.message ? error.message : (isPublicationChangeRequest ? mt("oferente_toast_cambios_error") : t("error_form")));
      }
    } finally {
      if (!keepPaymentLoading) setIsLoading(false);
    }
  };

  const goPaid = async (plan: "featured" | "monthly", planType: "featured_120d" | "featured_monthly") => {
    if (isLoading) return;
    if (!validateBasic()) return;
    if (!turnstileToken) {
      toast.error(mt("oferente_turnstile_required"));
      return;
    }
    setPaymentUi({ status: "idle" });
    setSelectedPlan(plan);
    setSelectedPaidPlanType(planType);
    if (promoCode.trim()) {
      const result = await applyPromoCode();
      if (!result.valid) return;
    }
    setStep("featured");
    setFeaturedTypeFocusKey((prev) => prev + 1);
  };

  const goPreview = async () => {
    if (isLoading) return;
    if (!validateBasic()) return;
    if (!validateFeatured()) return;
    if (!turnstileToken) {
      toast.error(mt("oferente_turnstile_required"));
      return;
    }
    if (promoCode.trim() && (!promoValidation.applied || promoValidation.code !== promoCode.trim().toUpperCase())) {
      const result = await applyPromoCode();
      if (!result.valid) return;
    }
    setPaymentUi({ status: "idle" });
    setStep("preview");
    window.requestAnimationFrame(() => {
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  const handleBasicCoverUpload = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(mt("oferente_toast_imagen_valida"));
      return;
    }
    try {
      const optimized = await fileToCompressedImageAsset(file);
      const nextName = file.name.replace(/\.[^.]+$/, ".webp");
      setServiceImages((prev) => [optimized.url, ...prev.slice(1)]);
      setServiceImageAssets((prev) => [optimized, ...prev.slice(1)]);
      setServiceImageNames((prev) => [nextName, ...prev.slice(1)]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : mt("oferente_toast_comprimir_imagenes"));
    }
  };

  useEffect(() => {
    setSelectedPlan(initialPlan);
  }, [initialPlan]);

  useEffect(() => {
    setSelectedPaidPlanType(preferredPaidPlanType);
  }, [preferredPaidPlanType]);

  const paidPlanTitle = selectedPlan === "monthly"
    ? (locale === "en" ? "Monthly plan" : locale === "pt" ? "Plano mensal" : locale === "it" ? "Piano mensile" : "Plan mensual")
    : mt("oferente_publicacion_destacada");
  const aiFieldTarget: AiFieldTarget = step === "featured" ? "included" : "description";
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
  const monthlyContinueLabel = locale === "en" ? "Continue monthly" : locale === "pt" ? "Continuar mensal" : locale === "it" ? "Continua mensile" : "Continuar mensual";
  const monthlySubmitLabel = locale === "en" ? "Subscribe monthly" : locale === "pt" ? "Assinar mensal" : locale === "it" ? "Attiva piano mensile" : "Contratar mensual";
  const visiblePlanSet = new Set(visiblePlans);
  const hasMonthlyPlanVisible = showMonthlyPlanOption && visiblePlanSet.has("monthly");
  const visiblePlanCount =
    (visiblePlanSet.has("basic_free") ? 1 : 0) +
    (visiblePlanSet.has("featured") ? 1 : 0) +
    (hasMonthlyPlanVisible ? 1 : 0);
  const useCompactPlanCards =
    compactPlanCards &&
    visiblePlanSet.has("basic_free") &&
    visiblePlanSet.has("featured") &&
    !hasMonthlyPlanVisible;
  const useSinglePlanCard = visiblePlanCount === 1;
  const useCompactPlanCardSize = useCompactPlanCards || useSinglePlanCard;
  const planCardsGridClass = useCompactPlanCards
    ? "max-w-[38rem] md:grid-cols-2"
    : useSinglePlanCard
      ? "max-w-[21rem] md:grid-cols-1"
      : `max-w-[920px] xl:gap-5 ${visiblePlanCount >= 3 ? "lg:grid-cols-3" : visiblePlanCount === 2 ? "md:grid-cols-2" : "md:grid-cols-1"}`;

  useEffect(() => {
    if (step !== "featured") return;
    const frame = window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>("[data-featured-type='1'] select, [data-featured-type='1'] button");
      el?.focus();
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [step, featuredTypeFocusKey]);

  const handleProviderLogoUpload = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(mt("oferente_toast_imagen_valida"));
      return;
    }
    try {
      const optimized = await fileToCompressedImageAsset(file);
      setProviderLogo(optimized.url);
      setProviderLogoAsset(optimized);
      setProviderLogoName(file.name.replace(/\.[^.]+$/, ".webp"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : mt("oferente_toast_comprimir_imagenes"));
    }
  };

  const handleServiceImagesUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    const remaining = Math.max(0, 5 - serviceImages.length);
    const fileList = Array.from(files);
    if (!remaining || fileList.length > remaining) {
      toast.error(mt("oferente_toast_imagen_limite").replace("{remaining}", String(remaining)));
      return;
    }
    if (fileList.some((file) => !file.type.startsWith("image/"))) {
      toast.error(mt("oferente_toast_imagen_tipo"));
      return;
    }
    try {
      const encoded = await Promise.all(fileList.map(fileToCompressedImageAsset));
      setServiceImages((prev) => [...prev, ...encoded.map((asset) => asset.url)]);
      setServiceImageAssets((prev) => [...prev, ...encoded]);
      setServiceImageNames((prev) => [...prev, ...fileList.map((file) => file.name.replace(/\.[^.]+$/, ".webp"))]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : mt("oferente_toast_comprimir_imagenes"));
    }
  };

  if (!mounted) return null;
  const isPaymentBusy = paymentUi.status === "preparing" || paymentUi.status === "redirected";

  const basicStep = (
    <>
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

      <div className="rounded-2xl bg-white/60 p-4 shadow-inner">
        <p className="text-[#273166] text-[17px] font-semibold text-center">*{t("como_actuas")}</p>
        <div className="mt-4 flex flex-col items-start justify-start space-y-4 w-full lg:px-4">
          <RoundedCheckbox id="ofrezco" checked={isOfrezco} onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setIsOfrezco(e.target.checked); setIsIntermediario(false); }} label={t("ofrezco_directamente")} />
          <div className="ml-5 md:-ml-0">
            <RoundedCheckbox id="intermediario" checked={isIntermediario} onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setIsIntermediario(e.target.checked); setIsOfrezco(false); }} label={t("intermediario")} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div style={{ position: "relative", zIndex: 9999997, isolation: "isolate" }}>
          <DestinationSelect destinationCountry={destinationCountry} setDestinationCountry={setDestinationCountry} label={mt("oferente_destino_label")} customClass="mb-0" isInModal textBuscarPais={t("buscar_pais")} noHayPaises={t("no_hay_paises")} allowedCountries={destinationAvailabilityMode === "some" ? destinationAvailabilityCountries : []} />
        </div>
        <div style={{ position: "relative", zIndex: 9999996 }}>
          <MultiOptionSelect selectedValues={languages} setSelectedValues={setLanguages} options={languageOptions} placeholder={mt("oferente_idiomas_placeholder")} emptyText={mt("oferente_sin_opciones")} />
        </div>
      </div>

      <div className="space-y-4">
        <MaterialTextarea value={description} setValue={setDescription} isContanos placeholder={"* " + t("contanos")} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />
        <MaterialTextarea value={website} setValue={setWebsite} placeholder={"* " + t("web")} isWeb textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />
      </div>

      <div>
        <MaterialInputs required disabled={lockEmail} label={mt("oferente_email_label")} value={email} setValue={setEmail} isEmpty={isEmptyEmail} setEmailError={setEmailError} emailError={emailError} textPorfavor={t("por_favor")} textCampoRequerido={t("campo_requerido")} />
      </div>

      {selectableFilterGroups.length > 0 ? (
        <div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
          <button
            type="button"
            onClick={() => setShowBasicFilters((prev) => !prev)}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EAF9FB] text-[#0B8FA3]">
                <SlidersHorizontal className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-[#273166]">¿Cómo encaja tu propuesta? (Filtros del buscador)</p>
                <p className="text-xs text-slate-500">Ayuda a que los viajeros y el buscador IA te encuentren mejor.</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {selectedFilterOptionIds.length > 0 ? (
                <span className="rounded-full bg-[#EAF9FB] px-2.5 py-1 text-xs font-bold text-[#007D92]">
                  {selectedFilterOptionIds.length} elegidos
                </span>
              ) : (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
                  Opcional
                </span>
              )}
              <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${showBasicFilters ? "rotate-180" : ""}`} />
            </div>
          </button>

          {showBasicFilters ? (
            <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
              {selectableFilterGroups.map((group) => (
                <div key={group.id}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#273166]/80">{group.label}</p>
                  <div className="flex flex-wrap gap-2">
                    {group.options.map((opt) => {
                      const active = selectedFilterOptionIds.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleFilterOption(opt.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                            active
                              ? "border-[#00A9C6] bg-[#00A9C6] text-white shadow-sm"
                              : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-[#00A9C6]/50 hover:bg-[#EAF9FB]/60"
                          }`}
                        >
                          {active ? <Check className="h-3.5 w-3.5" /> : null}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
        <button
          type="button"
          onClick={() => setShowBasicExtras((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EAF9FB] text-[#0B8FA3]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#273166]">Precio, portada, pasaportes y contacto</p>
              <p className="text-xs text-slate-500">Completá estos datos opcionales para que tu publicación se vea más completa.</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {(priceEntries[0]?.amount.trim() || priceNegotiable || serviceImages.length > 0 || phone.trim() || passportCountries.length > 0 || applicationDeadline) ? (
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                Completado
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
                Opcional
              </span>
            )}
            <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${showBasicExtras ? "rotate-180" : ""}`} />
          </div>
        </button>

        {showBasicExtras ? (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="relative">
                <label className="mb-1 block text-xs font-semibold text-[#273166]">WhatsApp o teléfono (opcional)</label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B8FA3]" />
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                    placeholder="+54 9 11 ..."
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#273166]">Fecha límite de postulación (opcional)</label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B8FA3]" />
                  <input
                    type="date"
                    value={applicationDeadline}
                    onChange={(e) => setApplicationDeadline(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                    style={{ colorScheme: "light" }}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
              <label className="mb-2 block text-xs font-semibold text-[#273166]">Precio orientativo (en Destacado podés sumar varias monedas)</label>
              <div className="grid grid-cols-[100px_1fr] gap-2 sm:grid-cols-[100px_1fr_140px]">
                <select
                  value={priceEntries[0]?.currency ?? "USD"}
                  onChange={(e) => setPriceEntries((prev) => [{ currency: e.target.value, amount: prev[0]?.amount ?? "" }, ...prev.slice(1)])}
                  disabled={priceNegotiable}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-2 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30 disabled:bg-slate-100"
                >
                  {CURRENCY_OPTIONS.map((currency) => (
                    <option key={currency} value={currency}>{currency}</option>
                  ))}
                </select>
                <input
                  value={priceEntries[0]?.amount ?? ""}
                  onChange={(e) => setPriceEntries((prev) => [{ currency: prev[0]?.currency || "USD", amount: e.target.value }, ...prev.slice(1)])}
                  disabled={priceNegotiable}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30 disabled:bg-slate-100"
                  placeholder={mt("oferente_monto")}
                />
                <select
                  value={pricePeriod}
                  onChange={(e) => setPricePeriod(e.target.value)}
                  className="col-span-2 h-10 rounded-xl border border-slate-200 bg-white px-2.5 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30 sm:col-span-1"
                >
                  <option value="month">{mt("oferente_periodo_mes")}</option>
                  <option value="week">{mt("oferente_periodo_semana")}</option>
                  <option value="day">{mt("oferente_periodo_dia")}</option>
                  <option value="year">{mt("oferente_periodo_anio")}</option>
                  <option value="once">{mt("oferente_periodo_unico")}</option>
                </select>
              </div>
              <label className="mt-2.5 flex items-center gap-2 text-xs font-medium text-slate-700">
                <input type="checkbox" checked={priceNegotiable} onChange={(e) => setPriceNegotiable(e.target.checked)} className="h-4 w-4 accent-[#00A9C6]" />
                <span>A convenir</span>
              </label>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#273166]">Imagen de portada (1 foto en plan Gratis)</p>
                  <p className="text-[11px] text-slate-500">Si pasás a Destacado vas a poder cargar hasta 5 imágenes y tu logo.</p>
                </div>
                <input
                  id="basic-cover-upload"
                  type="file"
                  accept="image/*"
                  onChange={(event) => { void handleBasicCoverUpload(event.target.files?.[0] ?? null); event.currentTarget.value = ""; }}
                  className="sr-only"
                />
                <label htmlFor="basic-cover-upload" className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#EAF9FB] px-3 py-1.5 text-xs font-bold text-[#007D92] transition hover:bg-[#D8F3F0]">
                  <ImagePlus className="h-3.5 w-3.5" />
                  {serviceImages[0] ? "Cambiar foto" : "Subir foto"}
                </label>
              </div>
              {serviceImages[0] ? (
                <div className="mt-2.5 flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={serviceImages[0]} alt="Portada" className="h-14 w-20 rounded-xl border border-slate-200 object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-700">{serviceImageNames[0] || "Imagen cargada"}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setServiceImages((prev) => prev.slice(1));
                        setServiceImageAssets((prev) => prev.slice(1));
                        setServiceImageNames((prev) => prev.slice(1));
                      }}
                      className="mt-1 text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Quitar imagen
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
              <button
                type="button"
                onClick={() => setShowBasicPassports((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div>
                  <p className="text-xs font-semibold text-[#273166]">{mt("oferente_pasaportes_label")}</p>
                  <p className="text-[11px] text-slate-500">
                    {passportCountries.length > 0
                      ? `Solo para ${passportCountries.length} pasaporte(s): ${passportCountries.slice(0, 3).join(", ")}${passportCountries.length > 3 ? "..." : ""}`
                      : "Actualmente visible para todos los pasaportes"}
                  </p>
                </div>
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${showBasicPassports ? "rotate-180" : ""}`} />
              </button>
              {showBasicPassports ? (
                <div className="mt-3">
                  <CountryMultiSelect
                    label=""
                    selected={passportCountries}
                    onChange={setPassportCountries}
                    placeholder={mt("oferente_pasaportes_placeholder")}
                  />
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <label className={`flex items-center gap-3 rounded-xl bg-white/80 p-3 text-sm shadow-sm ${isEmptyTerms ? "text-red-600 ring-1 ring-red-300" : "text-[#273166]"}`}>
        <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} className="h-4 w-4 rounded border-gray-300 accent-[#00A9C6]" />
        <Link href="/term-condicion" target="_blank" className="font-medium underline decoration-[#00A9C6]/50 underline-offset-4 hover:text-[#00A9C6]" onClick={(event) => event.stopPropagation()}>
          {mt("oferente_aceptar_terminos")}
        </Link>
      </label>

      <TurnstileWidget
        resetKey={turnstileResetKey}
        onTokenChange={setTurnstileToken}
        className="rounded-2xl border border-[#BFEAF3] bg-white/80 p-2 shadow-sm"
      />

      <div className={`mx-auto grid w-full gap-4 ${planCardsGridClass}`}>
        {visiblePlanSet.has("basic_free") ? (
          <PlanCard
            title={mt("oferente_publicacion_basica")}
            tone="free"
            price="$ 0"
            items={basicItems}
            buttonLabel={isLoading ? t("guardando") : basicSubmitLabel}
            onClick={() => submit("basic_free")}
            disabled={isLoading || isPaymentBusy || !turnstileToken}
            promoPlaceholder={mt("oferente_codigo_promocional")}
            compact={useCompactPlanCardSize}
          />
        ) : null}
        {visiblePlanSet.has("featured") ? (
          <PlanCard
            title={mt("oferente_publicacion_destacada")}
            tone="featured"
            price={featured120PriceBreakdown.finalLabel}
            basePrice={featured120PriceBreakdown.baseLabel}
            showStrikethroughPrice={featured120PriceBreakdown.showStrikethrough}
            priceCaption={`Moneda: ${featured120PlanPricing.currency}`}
            items={featuredItems}
            buttonLabel={mt("oferente_continuar_destacado")}
            onClick={() => { void goPaid("featured", "featured_120d"); }}
            disabled={isLoading || isPaymentBusy || !turnstileToken}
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
        {showMonthlyPlanOption && visiblePlanSet.has("monthly") ? (
          <PlanCard
            title={locale === "en" ? "Monthly plan" : locale === "pt" ? "Plano mensal" : locale === "it" ? "Piano mensile" : "Plan mensual"}
            tone="featured"
            price={monthlyPriceBreakdown.finalLabel}
            basePrice={monthlyPriceBreakdown.baseLabel}
            showStrikethroughPrice={monthlyPriceBreakdown.showStrikethrough}
            priceCaption={`Moneda: ${monthlyPlanPricing.currency}`}
            items={featuredItems}
            buttonLabel={monthlyContinueLabel}
            onClick={() => { void goPaid("monthly", "featured_monthly"); }}
            disabled={isLoading || isPaymentBusy || !turnstileToken}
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
      </div>
    </>
  );

  const featuredStep = (
    <>
      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-900">
        {mt("oferente_destacado_intro")}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
          <label className="text-sm font-semibold text-[#273166]">{mt("oferente_logo_label")}</label>
          <div className="mt-3 flex items-center gap-3">
            <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[#BFEAF3] bg-[#F4FCFD]">
              {providerLogo ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={providerLogo} alt={mt("oferente_logo_label")} className="h-full w-full object-cover" />
                </>
              ) : <Upload className="h-7 w-7 text-[#0B8FA3]" />}
            </div>
            <div className="min-w-0 flex-1">
              <input id="provider-logo-upload" type="file" accept="image/*" onChange={(event) => handleProviderLogoUpload(event.target.files?.[0] ?? null)} className="sr-only" />
              <label htmlFor="provider-logo-upload" className="inline-flex cursor-pointer items-center rounded-xl bg-[#EAF9FB] px-4 py-2 text-sm font-bold text-[#007D92] transition hover:bg-[#D8F3F0]">
                {mt("oferente_seleccionar_imagen")}
              </label>
              <p className="mt-2 truncate text-xs text-slate-500">{providerLogoName || mt("oferente_ninguna_imagen")}</p>
            </div>
          </div>
        </div>
        <div data-featured-type="1" key={featuredTypeFocusKey} style={{ position: "relative", zIndex: 9999995 }}>
          <SingleOptionSelect selectedValue={providerType} setSelectedValue={setProviderType} options={typeOptions} placeholder={mt("oferente_tipo_perfil")} emptyText={mt("oferente_sin_opciones")} />
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="text-sm font-semibold text-[#273166]">{mt("oferente_sede")}</div>
          {extraVenues.length < 4 ? (
            <button
              type="button"
              onClick={() => setExtraVenues((prev) => [...prev, { country: primaryVenue.country || destinationCountry || "", city: "", mapUrl: "" }])}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#007D92] transition hover:bg-[#EAF9FB]"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar otra sede
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
          <div style={{ position: "relative", zIndex: 9999995 }}>
            <label className="mb-1 block text-sm font-medium text-slate-700">{mt("oferente_pais_sede")}</label>
            <DestinationSelect
              destinationCountry={primaryVenue.country}
              setDestinationCountry={(country) => {
                const nextCountry = String(country ?? "").trim();
                if (autoFilledVenueCountryRef.current && normalize(nextCountry) !== normalize(autoFilledVenueCountryRef.current)) {
                  autoFilledVenueCountryRef.current = "";
                }
                setPrimaryVenue((prev) => ({ ...prev, country: nextCountry }));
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
        {extraVenues.length > 0 ? (
          <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3">
            <p className="text-xs font-semibold text-[#273166]">Sedes adicionales</p>
            {extraVenues.map((venue, idx) => (
              <div key={`extra-venue-${idx}`} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 md:grid-cols-[1fr_1fr_1fr_auto]">
                <input
                  value={venue.country}
                  onChange={(e) => setExtraVenues((prev) => prev.map((item, i) => i === idx ? { ...item, country: e.target.value } : item))}
                  placeholder="País"
                  className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                />
                <input
                  value={venue.city}
                  onChange={(e) => setExtraVenues((prev) => prev.map((item, i) => i === idx ? { ...item, city: e.target.value } : item))}
                  placeholder="Ciudad"
                  className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                />
                <input
                  value={venue.mapUrl}
                  onChange={(e) => setExtraVenues((prev) => prev.map((item, i) => i === idx ? { ...item, mapUrl: e.target.value } : item))}
                  placeholder="URL de Google Maps"
                  className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                />
                <button
                  type="button"
                  onClick={() => setExtraVenues((prev) => prev.filter((_, i) => i !== idx))}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        ) : null}
        <p className="mt-3 text-xs text-slate-500">{mt("oferente_sede_helper")}</p>
      </div>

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

      <div className="space-y-4">
        <MaterialTextarea value={included} setValue={setIncluded} placeholder={mt("oferente_incluye_placeholder")} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />
        <MaterialTextarea value={notIncluded} setValue={setNotIncluded} placeholder={mt("oferente_no_incluye_placeholder")} textCharsRestantes={t("caracteres_restantes")} textPerfecto={t("perfecto")} />
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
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

      <div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <label className="text-sm font-semibold text-[#273166]">{mt("oferente_precio_moneda")}</label>
          <button type="button" onClick={() => setPriceEntries((prev) => [...prev, { currency: "", amount: "" }])} disabled={priceNegotiable} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{mt("oferente_agregar_moneda")}</button>
        </div>
        <div className="space-y-2">
          {priceEntries.map((entry, index) => (
            <div key={`price-entry-${index}`} className="grid grid-cols-[110px_1fr_auto] gap-2">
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
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)] space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#0B8FA3]" />
          <label className="text-sm font-semibold text-[#273166]">Sobre tu marca y detalles clave (opcional)</label>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Sobre el oferente / trayectoria o respaldo</label>
          <textarea
            value={providerDescription}
            onChange={(e) => setProviderDescription(e.target.value.slice(0, 600))}
            rows={3}
            placeholder="Contá brevemente quiénes son, años de experiencia, acreditaciones o por qué elegirlos..."
            className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
          />
          <p className="mt-1 text-right text-[11px] text-slate-400">{providerDescription.length}/600</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Duración y fechas de inicio</label>
            <input
              value={durationSchedule}
              onChange={(e) => setDurationSchedule(e.target.value.slice(0, 200))}
              placeholder="Ej: Todo el año · Duración 3 a 6 meses"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Beneficio o diferencial destacado</label>
            <input
              value={highlightBenefit}
              onChange={(e) => setHighlightBenefit(e.target.value.slice(0, 200))}
              placeholder="Ej: Primera asesoría bonificada / 15% comunidad TravelGrin"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-[#0B8FA3]" />
            <label className="text-sm font-semibold text-[#273166]">Cómo empezar (hasta 3 pasos · opcional)</label>
          </div>
          {howToStartSteps.length < 3 ? (
            <button
              type="button"
              onClick={() => setHowToStartSteps((prev) => [...prev, ""])}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#007D92] transition hover:bg-[#EAF9FB]"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar paso
            </button>
          ) : null}
        </div>
        {howToStartSteps.length > 0 ? (
          <div className="mt-3 space-y-2">
            {howToStartSteps.map((stepText, idx) => (
              <div key={`how-step-${idx}`} className="flex items-center gap-2">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#EAF9FB] text-xs font-bold text-[#007D92]">
                  {idx + 1}
                </span>
                <input
                  value={stepText}
                  onChange={(e) => setHowToStartSteps((prev) => prev.map((item, i) => i === idx ? e.target.value.slice(0, 220) : item))}
                  placeholder={idx === 0 ? "Ej: Escribinos y contanos tu destino" : idx === 1 ? "Ej: Evaluamos tu perfil y requisitos" : "Ej: Confirmás tu vacante y comenzás"}
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                />
                <button
                  type="button"
                  onClick={() => setHowToStartSteps((prev) => prev.filter((_, i) => i !== idx))}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 px-2.5 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-500">Ayuda al viajero a entender rápidamente cuál es el proceso para contratarte o postularse.</p>
        )}
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[#0B8FA3]" />
            <label className="text-sm font-semibold text-[#273166]">Preguntas frecuentes (hasta 5 · opcional)</label>
          </div>
          {faqs.length < 5 ? (
            <button
              type="button"
              onClick={() => setFaqs((prev) => [...prev, { question: "", answer: "" }])}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#007D92] transition hover:bg-[#EAF9FB]"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar pregunta
            </button>
          ) : null}
        </div>
        {faqs.length > 0 ? (
          <div className="mt-3 space-y-2.5">
            {faqs.map((faq, idx) => (
              <div key={`faq-entry-${idx}`} className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <div className="flex items-center gap-2">
                  <input
                    value={faq.question}
                    onChange={(e) => setFaqs((prev) => prev.map((item, i) => i === idx ? { ...item, question: e.target.value.slice(0, 180) } : item))}
                    placeholder={`Pregunta ${idx + 1} (ej: ¿Necesito visa previa?)`}
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  />
                  <button
                    type="button"
                    onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== idx))}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  value={faq.answer}
                  onChange={(e) => setFaqs((prev) => prev.map((item, i) => i === idx ? { ...item, answer: e.target.value.slice(0, 450) } : item))}
                  rows={2}
                  placeholder="Respuesta clara y concisa..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-500">Se muestran en tu publicación destacada y ayudan al asistente IA a responder consultas de viajeros.</p>
        )}
      </div>

      <div className="mx-auto w-full max-w-[23rem]">
        <PlanCard
          title={paidPlanTitle}
          tone="featured"
          price={featuredPriceBreakdown.finalLabel}
          basePrice={featuredPriceBreakdown.baseLabel}
          showStrikethroughPrice={featuredPriceBreakdown.showStrikethrough}
          priceCaption={`Moneda: ${effectivePlanPricing.currency}`}
          items={featuredItems}
          buttonLabel="Ver vista previa antes de continuar"
          onClick={() => { void goPreview(); }}
          disabled={isLoading || isPaymentBusy || !turnstileToken}
          showPromo
          promoCode={promoCode}
          onPromoCodeChange={setPromoCode}
          onApplyPromo={() => { void applyPromoCode(); }}
          promoPlaceholder={mt("oferente_codigo_promocional")}
          promoApplyLabel={mt("oferente_promo_aplicar")}
          promoDisabled={isLoading || isPaymentBusy}
          promoStatusText={promoValidation.message}
          promoStatusError={promoValidation.error}
          compact
        />
      </div>
    </>
  );

  const previewPeriodLabel =
    pricePeriod === "week"
      ? mt("oferente_periodo_semana")
      : pricePeriod === "day"
        ? mt("oferente_periodo_dia")
        : pricePeriod === "year"
          ? mt("oferente_periodo_anio")
          : pricePeriod === "once"
            ? mt("oferente_periodo_unico")
            : mt("oferente_periodo_mes");

  const previewCleanPrices = priceNegotiable
    ? []
    : priceEntries.filter((entry) => entry.currency && entry.amount.trim());
  const previewAllVenues = [
    ...(primaryVenue.country.trim() || primaryVenue.city.trim() || primaryVenue.mapUrl.trim() ? [primaryVenue] : []),
    ...extraVenues.filter((v) => v.country.trim() || v.city.trim() || v.mapUrl.trim()),
  ];
  const previewCleanLinks = contactLinks.filter((entry) => entry.url.trim());
  const previewCleanSteps = howToStartSteps.map((s) => s.trim()).filter(Boolean);
  const previewCleanFaqs = faqs.filter((f) => f.question.trim() || f.answer.trim());
  const isZeroAmountPreview = (promoValidation.applied && promoValidation.discountedAmount === 0) || effectivePlanPricing.amount === 0;
  const previewConfirmButtonLabel = isLoading
    ? t("guardando")
    : isPublicationChangeRequestMode
      ? mt("oferente_solicitar_cambios")
      : resumeMode
        ? resumeSubmitLabel
        : isZeroAmountPreview
          ? mt("oferente_publicar_destacado_gratis")
          : selectedPlan === "monthly"
            ? `Confirmar y ${monthlySubmitLabel.toLowerCase()}`
            : "Confirmar y pasar al pago";

  const previewStep = (
    <>
      <div className="flex flex-col gap-3 rounded-2xl border border-[#BFEAF3] bg-[#EAF9FB]/85 p-4 text-sm text-[#1D3B58] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Eye className="mt-0.5 h-5 w-5 shrink-0 text-[#0B8FA3]" />
          <div>
            <p className="font-bold text-[#273166]">Vista previa de tu publicación destacada</p>
            <p className="mt-0.5 text-xs text-slate-600">
              Revisá toda la información antes de pasar al pago. Si querés perfeccionar textos o completar algo, podés editar o pedirle ayuda al asistente IA y ver el cambio aquí mismo.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsOpenModalAI(true)}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#273166] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1e2754]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Perfeccionar con IA
        </button>
      </div>

      {/* Mini vista previa de la tarjeta en el buscador */}
      <div className="overflow-hidden rounded-2xl border border-[#BFEAF3] bg-white shadow-[0_12px_36px_rgba(8,217,189,0.16)]">
        <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-[#0B8FA3]">
          Así se verá tu tarjeta en TravelGrin
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr]">
          <div className="relative h-44 bg-gradient-to-br from-[#EAF9FB] to-[#D8F3F0] sm:h-full">
            {serviceImages[0] ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={serviceImages[0]} alt={publicationTitle || "Portada"} className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full w-full place-items-center text-xs font-medium text-[#0B8FA3]">Sin imagen de portada</div>
            )}
            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-amber-950 shadow-sm">
              <Star className="h-3 w-3 fill-amber-950" /> Destacada
            </span>
          </div>
          <div className="flex flex-col justify-between gap-3 p-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                {providerLogo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={providerLogo} alt={profileName} className="h-7 w-7 rounded-full border border-slate-200 object-cover" />
                ) : null}
                <span className="text-xs font-semibold text-slate-500">{profileName || "Tu marca"}</span>
                {providerType ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{providerType}</span>
                ) : null}
              </div>
              <h3 className="text-base font-bold leading-snug text-[#273166]">{publicationTitle || "Título de tu publicación"}</h3>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF9FB] px-2.5 py-0.5 font-medium text-[#007D92]">
                  <MapPin className="h-3 w-3" />
                  {destinationCountry || primaryVenue.country || "Destino"}
                  {primaryVenue.city ? `, ${primaryVenue.city}` : ""}
                </span>
                {proposalCategories.slice(0, 2).map((cat) => (
                  <span key={cat} className="rounded-full bg-cyan-50 px-2.5 py-0.5 font-medium text-cyan-800">{cat}</span>
                ))}
              </div>
              {selectedFilterSummary.flatLabels.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedFilterSummary.flatLabels.slice(0, 5).map((label) => (
                    <span key={label} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600">
                      {label}
                    </span>
                  ))}
                  {selectedFilterSummary.flatLabels.length > 5 ? (
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-500">
                      +{selectedFilterSummary.flatLabels.length - 5} más
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <div className="text-sm font-bold text-[#273166]">
                {priceNegotiable || !previewCleanPrices.length
                  ? "A convenir"
                  : `${previewCleanPrices[0].currency} ${previewCleanPrices[0].amount} · ${previewPeriodLabel}`}
              </div>
              {languages.length > 0 ? (
                <span className="text-xs text-slate-500">Idiomas: {languages.join(", ")}</span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Resumen completo y ordenado */}
      <div className="space-y-4 rounded-2xl bg-white p-5 shadow-[0_12px_36px_rgba(8,217,189,0.12)]">
        <h4 className="text-sm font-bold text-[#273166]">Resumen completo de lo que cargaste</h4>

        <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50/80 p-3.5 text-xs sm:grid-cols-2">
          <div><span className="font-semibold text-slate-500">Título:</span> <p className="mt-0.5 font-medium text-slate-900">{publicationTitle || "-"}</p></div>
          <div><span className="font-semibold text-slate-500">Marca / Oferente:</span> <p className="mt-0.5 font-medium text-slate-900">{profileName || "-"}</p></div>
          <div><span className="font-semibold text-slate-500">Categorías:</span> <p className="mt-0.5 font-medium text-slate-900">{proposalCategories.join(", ") || "-"}</p></div>
          <div><span className="font-semibold text-slate-500">Rol:</span> <p className="mt-0.5 font-medium text-slate-900">{isOfrezco ? t("ofrezco_directamente") : isIntermediario ? t("intermediario") : "-"}</p></div>
          <div><span className="font-semibold text-slate-500">País destino:</span> <p className="mt-0.5 font-medium text-slate-900">{destinationCountry || "-"}</p></div>
          <div><span className="font-semibold text-slate-500">Idiomas:</span> <p className="mt-0.5 font-medium text-slate-900">{languages.join(", ") || "-"}</p></div>
          <div><span className="font-semibold text-slate-500">Pasaportes admitidos:</span> <p className="mt-0.5 font-medium text-slate-900">{passportCountries.length ? passportCountries.join(", ") : "Todos los pasaportes"}</p></div>
          <div><span className="font-semibold text-slate-500">Email de contacto:</span> <p className="mt-0.5 font-medium text-slate-900">{email || "-"}</p></div>
          <div><span className="font-semibold text-slate-500">Web / Red principal:</span> <p className="mt-0.5 break-all font-medium text-slate-900">{website || "-"}</p></div>
          {phone.trim() ? <div><span className="font-semibold text-slate-500">WhatsApp / Teléfono:</span> <p className="mt-0.5 font-medium text-slate-900">{phone}</p></div> : null}
          {applicationDeadline ? <div><span className="font-semibold text-slate-500">Fecha límite:</span> <p className="mt-0.5 font-medium text-slate-900">{applicationDeadline}</p></div> : null}
          {providerType ? <div><span className="font-semibold text-slate-500">Tipo de perfil:</span> <p className="mt-0.5 font-medium text-slate-900">{providerType}</p></div> : null}
        </div>

        {Object.keys(selectedFilterSummary.byGroup).length > 0 ? (
          <div className="border-t border-slate-100 pt-3">
            <p className="mb-2 text-xs font-bold text-[#273166]">Filtros seleccionados</p>
            <div className="space-y-1.5 text-xs">
              {Object.entries(selectedFilterSummary.byGroup).map(([groupName, labels]) => (
                <div key={groupName} className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-600">{groupName}:</span>
                  {labels.map((label) => (
                    <span key={label} className="rounded-full bg-[#EAF9FB] px-2.5 py-0.5 font-medium text-[#007D92]">{label}</span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {previewAllVenues.length > 0 ? (
          <div className="border-t border-slate-100 pt-3 text-xs">
            <p className="mb-1.5 font-bold text-[#273166]">Sedes ({previewAllVenues.length})</p>
            <ul className="space-y-1 text-slate-700">
              {previewAllVenues.map((v, idx) => (
                <li key={`prev-venue-${idx}`} className="flex flex-wrap items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#0B8FA3]" />
                  <span>{[v.country, v.city].filter(Boolean).join(" · ") || "Sede"}</span>
                  {v.mapUrl ? <span className="truncate text-[11px] text-[#007D92]">({v.mapUrl})</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="space-y-2.5 border-t border-slate-100 pt-3 text-xs">
          <div>
            <p className="font-bold text-[#273166]">Descripción</p>
            <p className="mt-1 whitespace-pre-line text-slate-700">{description || "-"}</p>
          </div>
          {included.trim() ? (
            <div>
              <p className="font-bold text-[#273166]">Qué incluye</p>
              <p className="mt-1 whitespace-pre-line text-slate-700">{included}</p>
            </div>
          ) : null}
          {notIncluded.trim() ? (
            <div>
              <p className="font-bold text-[#273166]">Qué no incluye / A tener en cuenta</p>
              <p className="mt-1 whitespace-pre-line text-slate-700">{notIncluded}</p>
            </div>
          ) : null}
          {providerDescription.trim() ? (
            <div>
              <p className="font-bold text-[#273166]">Sobre el oferente</p>
              <p className="mt-1 whitespace-pre-line text-slate-700">{providerDescription}</p>
            </div>
          ) : null}
          {durationSchedule.trim() ? (
            <div>
              <p className="font-bold text-[#273166]">Duración y fechas</p>
              <p className="mt-0.5 text-slate-700">{durationSchedule}</p>
            </div>
          ) : null}
          {highlightBenefit.trim() ? (
            <div>
              <p className="font-bold text-[#273166]">Beneficio diferencial</p>
              <p className="mt-0.5 text-slate-700">{highlightBenefit}</p>
            </div>
          ) : null}
        </div>

        {previewCleanSteps.length > 0 ? (
          <div className="border-t border-slate-100 pt-3 text-xs">
            <p className="mb-1.5 font-bold text-[#273166]">Cómo empezar</p>
            <ol className="space-y-1.5 text-slate-700">
              {previewCleanSteps.map((st, idx) => (
                <li key={`prev-step-${idx}`} className="flex items-start gap-2">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#EAF9FB] text-[11px] font-bold text-[#007D92]">{idx + 1}</span>
                  <span>{st}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        {previewCleanFaqs.length > 0 ? (
          <div className="border-t border-slate-100 pt-3 text-xs">
            <p className="mb-1.5 font-bold text-[#273166]">Preguntas frecuentes ({previewCleanFaqs.length})</p>
            <div className="space-y-2">
              {previewCleanFaqs.map((f, idx) => (
                <div key={`prev-faq-${idx}`} className="rounded-xl bg-slate-50 p-2.5">
                  <p className="font-semibold text-[#273166]">{f.question || `Pregunta ${idx + 1}`}</p>
                  {f.answer ? <p className="mt-0.5 text-slate-600">{f.answer}</p> : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
          <div>
            <p className="font-bold text-[#273166]">Precios</p>
            {priceNegotiable || !previewCleanPrices.length ? (
              <p className="mt-1 text-slate-700">A convenir ({previewPeriodLabel})</p>
            ) : (
              <ul className="mt-1 space-y-0.5 text-slate-700">
                {previewCleanPrices.map((p, idx) => (
                  <li key={`prev-price-${idx}`}>{p.currency} {p.amount} · {previewPeriodLabel}</li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="font-bold text-[#273166]">Links de contacto ({previewCleanLinks.length})</p>
            {previewCleanLinks.length ? (
              <ul className="mt-1 space-y-0.5 text-slate-700">
                {previewCleanLinks.map((lnk, idx) => (
                  <li key={`prev-link-${idx}`} className="truncate"><span className="font-semibold uppercase">{lnk.kind}:</span> {lnk.url}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-slate-500">Usará tu web/contacto principal.</p>
            )}
          </div>
        </div>

        {serviceImages.length > 0 || providerLogo ? (
          <div className="border-t border-slate-100 pt-3 text-xs">
            <p className="mb-2 font-bold text-[#273166]">Imágenes cargadas ({serviceImages.length}/5){providerLogo ? " + Logo" : ""}</p>
            <div className="flex flex-wrap gap-2">
              {providerLogo ? (
                <div className="relative h-16 w-16 overflow-hidden rounded-xl border-2 border-[#00A9C6]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={providerLogo} alt="Logo" className="h-full w-full object-cover" />
                  <span className="absolute bottom-0 inset-x-0 bg-[#00A9C6]/90 text-center text-[9px] font-bold text-white">Logo</span>
                </div>
              ) : null}
              {serviceImages.map((img, idx) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img key={`prev-img-${idx}`} src={img} alt={`Imagen ${idx + 1}`} className="h-16 w-20 rounded-xl border border-slate-200 object-cover" />
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Confirmación y botón al pago */}
      <div className="mx-auto w-full max-w-[23rem] space-y-3">
        <PlanCard
          title={paidPlanTitle}
          tone="featured"
          price={featuredPriceBreakdown.finalLabel}
          basePrice={featuredPriceBreakdown.baseLabel}
          showStrikethroughPrice={featuredPriceBreakdown.showStrikethrough}
          priceCaption={`Moneda: ${effectivePlanPricing.currency}`}
          items={featuredItems}
          buttonLabel={previewConfirmButtonLabel}
          onClick={() => submit(selectedPlan === "monthly" ? "monthly" : "featured")}
          disabled={isLoading || isPaymentBusy || !turnstileToken}
          showPromo
          promoCode={promoCode}
          onPromoCodeChange={setPromoCode}
          onApplyPromo={() => { void applyPromoCode(); }}
          promoPlaceholder={mt("oferente_codigo_promocional")}
          promoApplyLabel={mt("oferente_promo_aplicar")}
          promoDisabled={isLoading || isPaymentBusy}
          promoStatusText={promoValidation.message}
          promoStatusError={promoValidation.error}
          compact
        />
        <button
          type="button"
          onClick={() => {
            setStep("featured");
            window.requestAnimationFrame(() => modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" }));
          }}
          disabled={isPaymentBusy || isLoading}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-[#273166] shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a editar información
        </button>
      </div>
    </>
  );

  const handleApplyAiSuggestion = (field: AssistantFieldKey, value: AssistantSuggestion["value"]) => {
    switch (field) {
      case "publicationTitle":
        if (typeof value === "string") setPublicationTitle(value.slice(0, 120));
        break;
      case "description":
        if (typeof value === "string") setDescription(value.slice(0, 500));
        break;
      case "included":
        if (typeof value === "string") setIncluded(value.slice(0, 500));
        break;
      case "notIncluded":
        if (typeof value === "string") setNotIncluded(value.slice(0, 500));
        break;
      case "providerDescription":
        if (typeof value === "string") setProviderDescription(value.slice(0, 600));
        break;
      case "durationSchedule":
        if (typeof value === "string") setDurationSchedule(value.slice(0, 200));
        break;
      case "highlightBenefit":
        if (typeof value === "string") setHighlightBenefit(value.slice(0, 200));
        break;
      case "howToStartSteps":
        if (Array.isArray(value)) {
          const steps = value.map((s) => String(s ?? "").trim()).filter(Boolean).slice(0, 3);
          if (steps.length) setHowToStartSteps(steps);
        }
        break;
      case "faqs":
        if (Array.isArray(value)) {
          const nextFaqs = value
            .filter((item): item is { question: string; answer: string } => Boolean(item && typeof item === "object"))
            .map((item) => ({
              question: String(item.question ?? "").trim().slice(0, 180),
              answer: String(item.answer ?? "").trim().slice(0, 450),
            }))
            .filter((item) => item.question || item.answer)
            .slice(0, 5);
          if (nextFaqs.length) setFaqs(nextFaqs);
        }
        break;
    }
  };

  const modalContent = (
    <>
      <div className="fixed inset-0 bg-black/60" style={{ zIndex: 400 }} onClick={isPaymentBusy ? undefined : onClose} />
      <div className="fixed inset-0 flex items-start justify-center p-3 pt-2 sm:p-4 sm:pt-6" style={{ zIndex: 410, pointerEvents: "none" }}>
        <div
          className="relative flex max-h-[90vh] w-full max-w-[42rem] flex-col overflow-hidden rounded-[1.7rem] bg-white shadow-2xl"
          style={{ pointerEvents: "auto", zIndex: 1000000, isolation: "isolate" }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex-shrink-0 p-6 pb-4 border-b border-gray-100 bg-white">
            <div className="flex flex-row items-start justify-between">
              <Image src="/logo-degrade.png" width={200} height={200} className="object-cover w-[10rem] h-[5rem] mb-2" alt="logo degrade" />
              <div className="flex items-center gap-2">
                {step === "featured" || step === "preview" ? (
                  <button
                    type="button"
                    onClick={() => setStep(step === "preview" ? "featured" : "basic")}
                    disabled={isPaymentBusy}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {mt("oferente_volver_atras")}
                  </button>
                ) : null}
                <button onClick={onClose} disabled={isPaymentBusy} className="p-2 hover:bg-gray-100 rounded-full transition-colors duration-200 flex-shrink-0 disabled:cursor-not-allowed disabled:opacity-50">
                  <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
            </div>
            {step === "featured" || step === "preview" ? (
              <div className="mt-2 flex items-center justify-center gap-2 text-[11px] font-semibold">
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">1. Datos base ✓</span>
                <span className="text-slate-300">→</span>
                <span className={`rounded-full px-2.5 py-1 ${step === "featured" ? "bg-[#00A9C6] text-white" : "bg-emerald-50 text-emerald-700"}`}>
                  2. Destacado {step === "preview" ? "✓" : ""}
                </span>
                <span className="text-slate-300">→</span>
                <span className={`rounded-full px-2.5 py-1 ${step === "preview" ? "bg-[#00A9C6] text-white" : "bg-slate-100 text-slate-500"}`}>
                  3. Vista previa y pago
                </span>
              </div>
            ) : null}
          </div>

          <div ref={modalBodyRef} className="flex-1 overflow-y-auto bg-gradient-to-b from-[#F5FBFB] via-[#EEEEEE] to-[#F8FAFC] p-5 sm:p-6 space-y-6">
            <div className="flex items-center justify-center flex-col text-center">
              <h2 style={{ color: "#273166" }} className="text-xl font-semibold leading-tight text-gray-800 md:text-2xl">{t("conecta_con_viajeros")}</h2>
              <h2 className="mt-2" style={{ color: "#323232" }}>
                {step === "preview"
                  ? "Revisá tu publicación destacada antes de confirmar"
                  : step === "featured"
                    ? mt("oferente_destacado_heading")
                    : t("cambiamos_la_manera")}
              </h2>
            </div>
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
            {step === "basic" ? basicStep : step === "featured" ? featuredStep : previewStep}
            <div className="flex items-center justify-center gap-2 text-xs text-slate-600">
              <Globe2 className="h-4 w-4" />
              {mt("oferente_datos_seguros")}
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-4 right-4 z-[2147483000] h-16 w-16 md:h-14 md:w-14">
            <div className="pointer-events-auto relative h-full w-full">
              <FloatingAIButton is425w={false} onClick={() => setIsOpenModalAI(true)} isInFooter />
            </div>
          </div>
        </div>
      </div>

      {isOpenModalAI ? (
        <ModalAI
          onClose={() => setIsOpenModalAI(false)}
          description={step === "featured" ? included : description}
          setDescription={step === "featured" ? setIncluded : setDescription}
          typeProfile={providerType}
          selectedCategory={proposalCategories.join(", ")}
          isOfrezco={isOfrezco}
          isIntermediario={isIntermediario}
          destinationCountry={destinationCountry}
          contanos={description}
          website={website}
          country={selectedCountry}
          fieldTarget={aiFieldTarget}
          formContext={{
            step,
            publicationTitle,
            profileName,
            city: primaryVenue.city,
            languages,
            included,
            notIncluded,
            providerDescription,
            durationSchedule,
            highlightBenefit,
            howToStartSteps,
            faqs,
            filterLabels: selectedFilterSummary.flatLabels,
            priceSummary:
              priceNegotiable || !previewCleanPrices.length
                ? "A convenir"
                : `${previewCleanPrices[0].currency} ${previewCleanPrices[0].amount} (${previewPeriodLabel})`,
          }}
          onApplySuggestion={handleApplyAiSuggestion}
        />
      ) : null}
    </>
  );

  return createPortal(modalContent, document.body);
}

