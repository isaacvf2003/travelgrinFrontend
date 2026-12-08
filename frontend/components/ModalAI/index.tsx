import toast from "react-hot-toast";
import ButtonSolid from "../ButtonSolid";
import { useTranslation } from "@/app/hooks/useTranslation";
import { createPortal } from "react-dom";
import { useState, useEffect, useRef } from "react";

type AssistantField = "title" | "description" | "included" | "notIncluded";

function assistantLanguageTag(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 35) return null;
  const tag = value.trim().toLowerCase();
  return /^[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|\d{3}))?$/.test(tag) && !/^(?:und|mul|zxx)(?:-|$)/.test(tag) ? tag : null;
}

export default function ModalAI({
  onClose,
  description: initialDescription,
  setDescription: setInitialDescription,
  publicationTitle,
  setPublicationTitle,
  baseDescriptionSetter,
  serviceLanguages,
  includedValue,
  setIncludedValue,
  notIncludedValue,
  setNotIncludedValue,
  // Props del formulario de oferente
  typeProfile,
  selectedCategory,
  isOfrezco,
  isIntermediario,
  destinationCountry,
  contanos,
  website,
  country,
  fieldTarget: initialFieldTarget = "description",
  includedContext,
  reviewMode = false,
}: {
  onClose: () => void;
  description?: string;
  setDescription?: (desc: string) => void;
  publicationTitle?: string;
  setPublicationTitle?: (title:string) => void;
  baseDescriptionSetter?: (text:string) => void;
  serviceLanguages?: string[];
  includedValue?: string;
  setIncludedValue?: (text:string) => void;
  notIncludedValue?: string;
  setNotIncludedValue?: (text:string) => void;
  // Tipos para los props del formulario
  typeProfile?: string;
  selectedCategory?: string;
  isOfrezco?: boolean;
  isIntermediario?: boolean;
  destinationCountry?: string;
  contanos?: string;
  website?: string;
  country?: string;
  fieldTarget?: AssistantField;
  includedContext?: string;
  reviewMode?: boolean;
}) {
  const { t, locale } = useTranslation();
  const [fieldTarget,setFieldTarget] = useState(initialFieldTarget);
  const fields: Record<AssistantField,{value?:string;apply?: (value:string)=>void}> = {
    title:{value:publicationTitle,apply:setPublicationTitle},
    description:{value:contanos ?? (initialFieldTarget === "description" ? initialDescription : ""),apply:baseDescriptionSetter ?? (initialFieldTarget === "description" ? setInitialDescription : undefined)},
    included:{value:includedValue ?? (initialFieldTarget === "included" ? initialDescription : includedContext),apply:setIncludedValue ?? (initialFieldTarget === "included" ? setInitialDescription : undefined)},
    notIncluded:{value:notIncludedValue ?? (initialFieldTarget === "notIncluded" ? initialDescription : ""),apply:setNotIncludedValue ?? (initialFieldTarget === "notIncluded" ? setInitialDescription : undefined)},
  };
  const availableFields = (Object.keys(fields) as AssistantField[]).filter(key=>Boolean(fields[key].apply));
  const isAvailable = (value:unknown): value is AssistantField => typeof value === "string" && availableFields.includes(value as AssistantField);
  const description = fields[fieldTarget].value;
  const titleCopy = ({
    es:{action:"Crear o mejorar el título",request:"Propón un título para mi publicación usando los datos que ya completé.",ask:"Contame qué servicio ofrecés para poder proponerte un título.",draft:"Te propongo este título:",accept:"Usar este título",success:"Actualicé el título de tu publicación.",back:"Mejorar la descripción",again:"Proponé otro título sin cambiar los datos.",field:"Título de la publicación",included:"Mejorar qué incluye",notIncluded:"Mejorar qué no incluye"},
    en:{action:"Create or improve the title",request:"Suggest a title using the information already entered.",ask:"Tell me what service you offer so I can suggest a title.",draft:"Here is a suggested title:",accept:"Use this title",success:"Your publication title was updated.",back:"Improve the description",again:"Suggest another title using the same facts.",field:"Publication title",included:"Improve what's included",notIncluded:"Improve what's not included"},
    pt:{action:"Criar ou melhorar o título",request:"Sugira um título com os dados já preenchidos.",ask:"Conte qual serviço oferece para que eu possa sugerir um título.",draft:"Sugiro este título:",accept:"Usar este título",success:"O título da publicação foi atualizado.",back:"Melhorar a descrição",again:"Sugira outro título sem alterar os dados.",field:"Título da publicação",included:"Melhorar o que está incluído",notIncluded:"Melhorar o que não está incluído"},
    it:{action:"Crea o migliora il titolo",request:"Proponi un titolo usando i dati già inseriti.",ask:"Descrivi il servizio che offri per ricevere un titolo.",draft:"Ti propongo questo titolo:",accept:"Usa questo titolo",success:"Il titolo della pubblicazione è stato aggiornato.",back:"Migliora la descrizione",again:"Proponi un altro titolo usando gli stessi dati.",field:"Titolo della pubblicazione",included:"Migliora cosa è incluso",notIncluded:"Migliora cosa non è incluso"}
  } as const)[locale as "es"|"en"|"pt"|"it"] || {action:"Crear o mejorar el título",request:"Propón un título para mi publicación.",ask:"Contame qué servicio ofrecés.",draft:"Te propongo este título:",accept:"Usar este título",success:"Actualicé el título de tu publicación.",back:"Mejorar la descripción",again:"Proponé otro título sin cambiar los datos.",field:"Título de la publicación",included:"Mejorar qué incluye",notIncluded:"Mejorar qué no incluye"};
  const fieldActionLabel = initialFieldTarget === "included" ? titleCopy.included : initialFieldTarget === "notIncluded" ? titleCopy.notIncluded : titleCopy.back;
  const [userInput, setUserInput] = useState("");
  const [currentStep, setCurrentStep] = useState("initial"); // initial, qualification, description
  const [showDescriptionInput, setShowDescriptionInput] = useState(true);
  const generationLock = useRef(false);
  const replyLanguageRef = useRef<string | null>(null);
  const draftLanguagesRef = useRef<Partial<Record<AssistantField,string>>>({});
  const [messages, setMessages] = useState<any[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  // Ref para el contenedor de mensajes para auto-scroll
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Función para hacer scroll al final
  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ 
        behavior: "smooth",
        block: "end"
      });
    }
  };

  // Auto-scroll cuando cambian los mensajes o se está generando
  useEffect(() => {
    const timer = setTimeout(() => {
      scrollToBottom();
    }, 100); // Pequeño delay para asegurar que el DOM se haya actualizado

    return () => clearTimeout(timer);
  }, [messages, isGenerating, showDescriptionInput]);

  // Función para generar timestamp dinámico
  const getCurrentTimestamp = () => {
    return new Date()
      .toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
      .toLowerCase();
  };

  // Keep conversations isolated to the currently open form/field, not shared browser storage.
  const reviewGreeting = ({es:"¡Hola! ¿Qué necesitas mejorar de tu publicación antes de confirmar? Puedes pedirme que revise el título, la descripción, lo que incluye o lo que no incluye. También puedo orientarte sobre los otros campos.",en:"Hi! What would you like to improve in your publication before confirming? Ask me to review the title, description, inclusions or exclusions, or for guidance on the other fields.",pt:"Olá! O que você gostaria de melhorar na sua publicação antes de confirmar? Posso revisar o título, a descrição, o que está ou não incluído e orientar sobre os outros campos.",it:"Ciao! Cosa vuoi migliorare nella tua pubblicazione prima di confermare? Posso rivedere il titolo, la descrizione, cosa è incluso o escluso e aiutarti con gli altri campi."} as const)[locale as "es"|"en"|"pt"|"it"] || "¿Qué necesitas mejorar de tu publicación antes de confirmar?";
  const initialMessages = () => [{
    id: 1, type: "bot", content: reviewMode ? reviewGreeting : t("hola_ia_inicial"), timestamp: getCurrentTimestamp(), showInitialButtons: !reviewMode,
  }];
  const [waitingForFields, setWaitingForFields] = useState(false);
  useEffect(() => { setMessages(initialMessages()); }, []);

  // Efecto para detectar cambios en los campos del formulario y continuar el flujo automáticamente
  useEffect(() => {
    // Solo ejecutar si estamos esperando que se completen los campos
    if (!waitingForFields) return;

    // Verificar si ahora ya tiene los campos completos
    const requiresTypeProfile = fieldTarget === "included" || fieldTarget === "notIncluded";
    const hasRequiredFields = selectedCategory && (isOfrezco || isIntermediario) && (!requiresTypeProfile || typeProfile);
    
    if (hasRequiredFields) {
      // Los campos están completos, continuar automáticamente
      const botResponse = {
        id: Date.now(),
        type: "bot",
        content: description && description.trim() 
          ? t("perfecto_todos_campos").replace(
            "{{description}}",
            description
          )
          : t("perfecto_ya_tienes"),
        timestamp: getCurrentTimestamp(),
        showDescriptionInput: true,
      };

      setMessages((prev) => [...prev, botResponse]);
      setShowDescriptionInput(true);
      setWaitingForFields(false); // Resetear el estado
      setUserInput(description ?? "")
    }
  }, [description, fieldTarget, isIntermediario, isOfrezco, selectedCategory, typeProfile, waitingForFields]);

  const restartChat = () => {
    if (generationLock.current) return;
    replyLanguageRef.current = null;
    draftLanguagesRef.current = {};
    setMessages(initialMessages());
    setFieldTarget(initialFieldTarget);
    setShowDescriptionInput(true);
    setCurrentStep("initial");
    setWaitingForFields(false);
    setUserInput("");
  };

  const handleQualificationDubt = () => {
    const question = t("tengo_dudas");
    setMessages(prev => [...prev, { id: Date.now(), type: "user", content: question, timestamp: getCurrentTimestamp() }]);
    setCurrentStep("qualification");
    void generateDescription(question, true);
  };
  const handleExperience = (hasExperience: boolean) => {
    void generateDescription(hasExperience ? t("si") : t("no"), true);
  };
  const handleCategoryResponse = (hasCategory: boolean) => {
    void generateDescription(hasCategory ? t("si") : t("no"), true);
  };

  // Función para mejorar descripción
  const handleDescriptionImprovement = () => {
    if (generationLock.current) return;
    setFieldTarget(initialFieldTarget);
    const originalValue = fields[initialFieldTarget].value;
    const userMessage = {
      id: messages.length + 1,
      type: "user",
      content: t("mejora_description"),
      timestamp: getCurrentTimestamp(),
    };

    let botResponse;

    // Verificar si tiene los campos requeridos: Tipo de perfil, Categoría y Actúo como
    const requiresTypeProfile = initialFieldTarget === "included" || initialFieldTarget === "notIncluded";
    const hasRequiredFields =
      selectedCategory && (isOfrezco || isIntermediario) && (!requiresTypeProfile || typeProfile);

    if (hasRequiredFields) {
      // A) Ya completó los campos requeridos - ir directo al input
      if (originalValue && originalValue.trim()) {
        botResponse = {
          id: messages.length + 2,
          type: "bot",
         content: t("detecte"), 
         timestamp: getCurrentTimestamp(),
          showDescriptionInput: true,
        };
        setUserInput(originalValue ?? "")
      } else {
        botResponse = {
          id: messages.length + 2,
          type: "bot",
          content: t("contame_con_tus_palabras"),
          timestamp: getCurrentTimestamp(),
          showDescriptionInput: true,
        };
      }
      setShowDescriptionInput(true);
    } else {
      // B) No completó los campos requeridos - mostrar qué falta y activar detección
      const missingFields = [];
      if (requiresTypeProfile && !typeProfile) missingFields.push("• " + t("tipo_perfil"));
      if (!selectedCategory) missingFields.push("• " + t("categoria"));
      if (!isOfrezco && !isIntermediario) missingFields.push("• " + t("actuo_como"));

      botResponse = {
        id: messages.length + 2,
        type: "bot",
        //todo
        content: t("para_mejorar").replace(
          "{{missingFields}}",
          missingFields.join("\n")
        ),
        //content: `Para poder mejorar tu descripción, necesito que completes estos campos en el formulario:\n\n${missingFields.join("\n")}\n\nUna vez que los completes, el chat continuará automáticamente.`,
        timestamp: getCurrentTimestamp(),
      };

      // Activar la detección automática
      setWaitingForFields(true);
    }

    setMessages((prev) => [...prev, userMessage, botResponse]);
    setCurrentStep("description");
  };

  // Función para generar descripción con IA (límites del backend y validación del formulario)
  const generateDescription = async (userMessage?: string, guidance = false, target: AssistantField = fieldTarget, automatic = false, retryLanguage?: string) => {
    if (generationLock.current) return;
    // The backend enforces bounded per-IP, global, and shared AI budget limits.
    // Do not permanently block an honest provider in a browser session.
    const currentValue = fields[target].value;
    const messageToSend = (userMessage || userInput || currentValue || "").trim();
    const requiresTypeProfile = target === "included" || target === "notIncluded";
    const hasRequiredContext = Boolean(
      target === "title" || (selectedCategory && (isOfrezco || isIntermediario) && (!requiresTypeProfile || typeProfile))
    );
    if (messageToSend.length < 2) {
      toast.error(
        locale === "en"
          ? "Please complete the required form fields and a brief description first."
          : "Completa primero los campos requeridos del formulario y una breve descripción antes de generar."
      );
      return;
    }

    generationLock.current = true;
    setWaitingForFields(false);
    setIsGenerating(true);

    try {
      // Preparar los datos para el prompt
      const actingAs =
        isOfrezco && isIntermediario
          ? "Ambos"
          : isOfrezco
          ? "Directo"
          : isIntermediario
          ? "Intermediario"
          : "No especificado";

      const response = await fetch("/api/generate-description", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-TG-Assistant-Context": "modal-oferente",
        },
        body: JSON.stringify({
          typeProfile,
          selectedCategory,
          actingAs,
          userMessage: messageToSend.slice(0, 1500),
          language: locale, // Interface language, used only as a fallback.
          languageMode: "conversation",
          messageSource: automatic ? "typed" : "shortcut",
          previousReplyLanguage: replyLanguageRef.current,
          preferredDraftLanguage: assistantLanguageTag(retryLanguage) || draftLanguagesRef.current[target] || null,
          currentDescription: currentValue,
          fieldTarget: target,
          publicationTitle,
          destinationCountry,
          serviceLanguages,
          baseDescription: contanos,
          mode: automatic ? "auto" : !guidance && hasRequiredContext ? "draft" : "guidance",
          availableFields,
          includedContext: fields.included.value,
          notIncludedContext: fields.notIncluded.value,
          history: messages.filter(message => message.type === "user" || message.type === "bot").slice(-8).map(message => ({ role: message.type === "user" ? "user" : "assistant", content: String(message.content ?? "").slice(0, 500) })),
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const code = String(data?.code || "");
        const messagesByLocale = {
          es: {
            limit: "Demasiadas solicitudes. Espera unos minutos antes de volver a intentar.",
            fields: "Completa los campos requeridos y describe brevemente tu propuesta.",
            auth: "El asistente no pudo validar esta sesión. Recarga la página e intenta nuevamente.",
            unavailable: "El asistente está temporalmente no disponible. Tu formulario no se modificó.",
            connection: "No pudimos conectar con el asistente. Intenta nuevamente.",
          },
          en: {
            limit: "Too many requests. Please wait a few minutes before trying again.",
            fields: "Complete the required fields and briefly describe your offer.",
            auth: "The assistant could not validate this session. Reload the page and try again.",
            unavailable: "The assistant is temporarily unavailable. Your form was not changed.",
            connection: "Could not connect to the assistant. Please try again.",
          },
          pt: {
            limit: "Muitas solicitações. Aguarde alguns minutos e tente novamente.",
            fields: "Preencha os campos obrigatórios e descreva brevemente sua oferta.",
            auth: "Não foi possível validar a sessão. Recarregue a página e tente novamente.",
            unavailable: "O assistente está temporariamente indisponível. Seu formulário não foi alterado.",
            connection: "Não foi possível conectar ao assistente. Tente novamente.",
          },
          it: {
            limit: "Troppe richieste. Attendi alcuni minuti e riprova.",
            fields: "Compila i campi obbligatori e descrivi brevemente la tua offerta.",
            auth: "Impossibile verificare la sessione. Ricarica la pagina e riprova.",
            unavailable: "L'assistente è temporaneamente indisponibile. Il modulo non è stato modificato.",
            connection: "Impossibile connettersi all'assistente. Riprova.",
          },
        };
        const copy = messagesByLocale[locale as keyof typeof messagesByLocale] || messagesByLocale.es;
        const message = response.status === 429 || code === "ASSISTANT_PROVIDER_LIMIT" ? copy.limit
          : response.status === 400 ? copy.fields
          : [401, 403].includes(response.status) ? copy.auth
          : [502, 504].includes(response.status) ? copy.connection : copy.unavailable;
        console.warn("[provider-assistant]", { status: response.status, code });
        toast.error(message);
        setMessages(prev => [...prev, { id: Date.now(), type: "bot", content: message, timestamp: getCurrentTimestamp() }]);
        return;
      }
      if (!data || typeof data !== "object") throw new Error("Invalid assistant response");
      const replyLanguage = assistantLanguageTag(data.replyLanguage);
      const draftLanguage = assistantLanguageTag(data.draftLanguage);
      if (data.kind === "answer" && typeof data.answer === "string" && data.answer.trim()) {
        if (replyLanguage) replyLanguageRef.current = replyLanguage;
        if (automatic && isAvailable(data.fieldTarget)) setFieldTarget(data.fieldTarget);
        setMessages(prev => [...prev, { id: Date.now(), type: "bot", content: data.answer, language: replyLanguage || undefined, timestamp: getCurrentTimestamp() }]);
        setUserInput("");
        setShowDescriptionInput(true);
        return;
      }
      const newDescription = data.description;
      const resolvedTarget = automatic ? data.fieldTarget : target;
      if (data.kind !== "draft" || !isAvailable(resolvedTarget) || (data.fieldTarget && data.fieldTarget !== resolvedTarget) || typeof newDescription !== "string" || !newDescription.trim() || newDescription.length > (resolvedTarget === "title" ? 120 : 500) || (resolvedTarget === "title" && (data.fieldTarget !== "title" || /[\r\n]/.test(newDescription)))) throw new Error("Invalid assistant draft");
      if (replyLanguage) replyLanguageRef.current = replyLanguage;
      if (draftLanguage) draftLanguagesRef.current[resolvedTarget] = draftLanguage;
      setFieldTarget(resolvedTarget);
      setCurrentStep("description");

      // Agregar mensaje del bot con la descripción generada
      const newBotMessage = {
        id: messages.length + 1,
        type: "bot",
        language: draftLanguage || undefined,
        // The draft itself is already in the requested language. Keep UI labels localized separately.
        content: draftLanguage ? newDescription : resolvedTarget === "title" ? `${titleCopy.draft}\n\n${newDescription}` : resolvedTarget === "included" || resolvedTarget === "notIncluded" ? `${resolvedTarget === "included" ? titleCopy.included : titleCopy.notIncluded}:\n\n${newDescription}` : t("he_creado").replace("{{newDescription}}",newDescription),
        timestamp: getCurrentTimestamp(),
        showDescriptionButtons: true,
        draft: newDescription,
        draftTarget: resolvedTarget,
        draftBase: fields[resolvedTarget].value ?? "",
      };

      setMessages((prev) => [...prev, newBotMessage]);
      setUserInput("");
      setShowDescriptionInput(true);
    } catch (error) {
      console.warn("[provider-assistant]", error instanceof Error ? error.name : "unknown");
      toast.error(t("error_desc"));

      const errorMessage = {
        id: messages.length + 1,
        type: "bot",
        content:
          t("disculpa"),
        timestamp: getCurrentTimestamp(),
      };

      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      generationLock.current = false;
      setIsGenerating(false);
    }
  };

  // Función para aceptar la descripción sugerida
  const acceptDescription = (draft: string, target: AssistantField, base: string) => {
    if (generationLock.current || !isAvailable(target) || !draft || (fields[target].value ?? "") !== base) return;
    const apply = fields[target].apply;
    if (apply) {
      apply(draft);
      toast.success(target === "title" ? titleCopy.success : t("success_desc"));

      const confirmMessage = {
        id: messages.length + 1,
        type: "bot",
        content:target === "title" ? titleCopy.success : t("perfecto_actualize"),
        timestamp: getCurrentTimestamp(),
      };

      setMessages((prev) => [...prev, confirmMessage]);


    }
  };

  // Función para generar otra descripción
  const generateAnother = (target: AssistantField = fieldTarget, draftLanguage?: string) => {
    if (!isAvailable(target) || generationLock.current) return;
    setFieldTarget(target);
    const requestMessage = {
      id: messages.length + 1,
      type: "user",
      content: target === "title" ? titleCopy.again : t("dame_otra"),
      timestamp: getCurrentTimestamp(),
    };

    setMessages((prev) => [...prev, requestMessage]);
    generateDescription(target === "title" ? titleCopy.again : t("dame_otra"), false, target, false, draftLanguage);
  };

  const selectTitle = () => {
    if (!setPublicationTitle || generationLock.current) return;
    setFieldTarget("title");
    setWaitingForFields(false);
    setShowDescriptionInput(true);
    setUserInput("");
    setCurrentStep("description");
    const entry = {id:Date.now(),type:"user",content:titleCopy.action,timestamp:getCurrentTimestamp()};
    if (publicationTitle?.trim() || contanos?.trim()) {
      setMessages(prev=>[...prev,entry]);
      void generateDescription(titleCopy.request,false,"title");
    } else {
      setMessages(prev=>[...prev,entry,{id:Date.now()+1,type:"bot",content:titleCopy.ask,timestamp:getCurrentTimestamp()}]);
    }
  };
  const selectOriginalField = () => {
    if (generationLock.current) return;
    setFieldTarget(initialFieldTarget);
    setWaitingForFields(false);
    setShowDescriptionInput(true);
  };

  // Función para enviar mensaje del usuario en input de descripción
  const sendDescriptionMessage = () => {
    if (!generationLock.current && userInput.trim()) {
      const userMessage = {
        id: Date.now(),
        type: "user",
        content: userInput,
        timestamp: getCurrentTimestamp(),
      };

      setMessages((prev) => [...prev, userMessage]);
      void generateDescription(userInput,false,fieldTarget,true);
      // Scroll inmediato después de agregar mensaje del usuario
      setTimeout(() => scrollToBottom(), 50);
    }
  };

  // Manejar Enter en el input
  const handleKeyPress = (e: any) => {
    if (e.key === "Enter" && !isGenerating && showDescriptionInput) {
      sendDescriptionMessage();
    }
  };

 

  // Función para manejar clic fuera del modal (cerrar)
  const handleOutsideClick = () => {
    onClose();
  };

  const modalAIContent = (
    <>
      {/* Backdrop para detectar clics fuera */}
      <div
        className="fixed inset-0 bg-transparent z-[9999999998]"
        onClick={handleOutsideClick}
      />

      {/* Chat flotante en bottom right - sin backdrop */}
      <div
        className="fixed bottom-4 right-4"
        style={{
          zIndex: 9999999999,
          pointerEvents: "auto",
          // Removemos transform y propiedades de renderizado que causan transparencia
        }}
      >
        {/* AI Modal content - Chat style más pequeño */}
        <div
          className="bg-white rounded-2xl shadow-2xl w-80 h-96 flex flex-col"
          style={{
            zIndex: 10000000000,
            // Propiedades críticas para texto sólido en iOS
            WebkitFontSmoothing: "antialiased",
            MozOsxFontSmoothing: "grayscale",
            fontSmooth: "always",
            textRendering: "optimizeLegibility",
            // Forzamos compositing layers sin afectar transparencia
            willChange: "auto",
            // Removemos todas las propiedades que pueden causar transparencia
            // transform, backfaceVisibility, isolation removidas
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Chat Header */}
          <div 
            className="flex-shrink-0 bg-blue-600 text-white p-3 rounded-t-2xl relative"
            style={{
              // Aseguramos texto sólido en el header
              WebkitFontSmoothing: "antialiased",
              MozOsxFontSmoothing: "grayscale",
              color: "#ffffff", // Color explícito
              backgroundColor: "#2563eb", // Color explícito
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div 
                  className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center"
                  style={{
                    backgroundColor: "rgba(255, 255, 255, 0.2)",
                  }}
                >
                  <span 
                    className="text-sm"
                    style={{
                      WebkitFontSmoothing: "antialiased",
                      MozOsxFontSmoothing: "grayscale",
                      color: "#ffffff",
                    }}
                  >
                    🤖
                  </span>
                </div>
                <div>
                  <h3 
                    className="font-semibold text-sm"
                    style={{
                      WebkitFontSmoothing: "antialiased",
                      MozOsxFontSmoothing: "grayscale",
                      color: "#ffffff",
                      fontWeight: "600",
                    }}
                  >
                    {t("asistente_ia")}
                  </h3>
                  <p 
                    className="text-xs text-blue-100"
                    style={{
                      WebkitFontSmoothing: "antialiased",
                      MozOsxFontSmoothing: "grayscale",
                      color: "#dbeafe",
                    }}
                  >
                    {t("en_linea")}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => {
                    restartChat();
                    toast.success(t("chat_limpio"));
                  }}
                  className="text-white hover:bg-white/20 rounded-full p-1 transition-colors duration-200"
                  disabled={isGenerating}
                  title="Limpiar chat"
                  style={{
                    color: "#ffffff",
                  }}
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                </button>

                <button
                  onClick={onClose}
                  className="text-white hover:bg-white/20 rounded-full p-1 transition-colors duration-200"
                  style={{
                    color: "#ffffff",
                  }}
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          {/* Chat Messages Area */}
          <div 
            ref={chatContainerRef}
            className="flex-1 overflow-y-auto p-3 bg-gray-50 space-y-3"
            style={{
              backgroundColor: "#f9fafb",
              WebkitFontSmoothing: "antialiased",
              MozOsxFontSmoothing: "grayscale",
              // Scroll suave en iOS
              WebkitOverflowScrolling: "touch",
            }}
          >
            {messages.map((message) => (
              <div key={message.id} className="flex items-start space-x-2">
                {message.type === "bot" && (
                  <div 
                    className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center flex-shrink-0"
                    style={{
                      backgroundColor: "#3b82f6",
                    }}
                  >
                    <span 
                      className="text-white text-xs"
                      style={{
                        WebkitFontSmoothing: "antialiased",
                        MozOsxFontSmoothing: "grayscale",
                        color: "#ffffff",
                      }}
                    >
                      🤖
                    </span>
                  </div>
                )}

                <div
                  className={`rounded-lg p-2 shadow-sm max-w-[80%] ${
                    message.type === "bot"
                      ? "bg-white rounded-tl-none"
                      : "bg-blue-500 text-white rounded-tr-none ml-auto"
                  }`}
                  style={{
                    backgroundColor: message.type === "bot" ? "#ffffff" : "#3b82f6",
                    color: message.type === "bot" ? "#111827" : "#ffffff",
                    WebkitFontSmoothing: "antialiased",
                    MozOsxFontSmoothing: "grayscale",
                    textRendering: "optimizeLegibility",
                  }}
                >
                  <p 
                    lang={message.language || undefined}
                    dir="auto"
                    className="text-xs whitespace-pre-line"
                    style={{
                      WebkitFontSmoothing: "antialiased",
                      MozOsxFontSmoothing: "grayscale",
                      color: message.type === "bot" ? "#111827" : "#ffffff",
                      fontSize: "12px",
                      lineHeight: "1.4",
                    }}
                  >
                    {message.content}
                  </p>

                  {/* Botones iniciales */}
                  {message.showInitialButtons && (
                    <div className="flex flex-col space-y-2 mt-3">
                      <button
                        onClick={handleQualificationDubt}
                        className="bg-orange-500 hover:bg-orange-600 text-white px-3 py-1.5 rounded-full text-xs transition-colors duration-200"
                        style={{
                          backgroundColor: "#f97316",
                          color: "#ffffff",
                          WebkitFontSmoothing: "antialiased",
                          MozOsxFontSmoothing: "grayscale",
                          fontSize: "12px",
                          fontWeight: "500",
                        }}
                      >
                        {t("dudas_califico")}
                      </button>
                      <button
                        onClick={handleDescriptionImprovement}
                        className="bg-green-500 hover:bg-green-600 text-white px-3 py-1.5 rounded-full text-xs transition-colors duration-200"
                        style={{
                          backgroundColor: "#10b981",
                          color: "#ffffff",
                          WebkitFontSmoothing: "antialiased",
                          MozOsxFontSmoothing: "grayscale",
                          fontSize: "12px",
                          fontWeight: "500",
                        }}
                      >
                        {initialFieldTarget === "description" ? t("mejorar_descripcion") : fieldActionLabel}
                      </button>
                      {setPublicationTitle && <button type="button" disabled={isGenerating} onClick={selectTitle} className="bg-[#007D92] hover:bg-[#00677A] text-white px-3 py-1.5 rounded-full text-xs transition-colors duration-200">{titleCopy.action}</button>}
                    </div>
                  )}

                  {/* Botones de experiencia */}
                  {message.showExperienceButtons && (
                    <div className="flex flex-row space-x-2 mt-3">
                      <button
                        onClick={() => handleExperience(true)}
                        className="bg-green-500 hover:bg-green-600 text-white px-3 py-1 rounded-full text-xs transition-colors duration-200"
                        style={{
                          backgroundColor: "#10b981",
                          color: "#ffffff",
                          WebkitFontSmoothing: "antialiased",
                          MozOsxFontSmoothing: "grayscale",
                          fontSize: "12px",
                          fontWeight: "500",
                        }}
                      >
                        {t("si")}
                      </button>
                      <button
                        onClick={() => handleExperience(false)}
                        className="bg-red-500 hover:bg-red-600 text-white px-3 py-1 rounded-full text-xs transition-colors duration-200"
                        style={{
                          backgroundColor: "#ef4444",
                          color: "#ffffff",
                          WebkitFontSmoothing: "antialiased",
                          MozOsxFontSmoothing: "grayscale",
                          fontSize: "12px",
                          fontWeight: "500",
                        }}
                      >
                        {t("no")}
                      </button>
                    </div>
                  )}

                  {/* Botones de categoría */}
                  {message.showCategoryButtons && (
                    <div className="flex flex-row space-x-2 mt-3">
                      <button
                        onClick={() => handleCategoryResponse(true)}
                        className="bg-green-500 hover:bg-green-600 text-white px-3 py-1 rounded-full text-xs transition-colors duration-200"
                        style={{
                          backgroundColor: "#10b981",
                          color: "#ffffff",
                          WebkitFontSmoothing: "antialiased",
                          MozOsxFontSmoothing: "grayscale",
                          fontSize: "12px",
                          fontWeight: "500",
                        }}
                      >
                         {t("si")}
                      </button>
                      <button
                        onClick={() => handleCategoryResponse(false)}
                        className="bg-red-500 hover:bg-red-600 text-white px-3 py-1 rounded-full text-xs transition-colors duration-200"
                        style={{
                          backgroundColor: "#ef4444",
                          color: "#ffffff",
                          WebkitFontSmoothing: "antialiased",
                          MozOsxFontSmoothing: "grayscale",
                          fontSize: "12px",
                          fontWeight: "500",
                        }}
                      >
                       {t("no")}
                      </button>
                    </div>
                  )}

                  {/* Botones de descripción */}
                  {message.showDescriptionButtons && (
                    <div className="flex flex-col space-y-2 mt-3">
                      <button
                        onClick={() => acceptDescription(message.draft,message.draftTarget,message.draftBase)}
                        disabled={isGenerating || !message.draft || !isAvailable(message.draftTarget) || (fields[message.draftTarget as AssistantField]?.value ?? "") !== message.draftBase}
                        className="bg-green-500 hover:bg-green-600 text-white px-3 py-1 rounded-full text-xs transition-colors duration-200"
                        style={{
                          backgroundColor: "#10b981",
                          color: "#ffffff",
                          WebkitFontSmoothing: "antialiased",
                          MozOsxFontSmoothing: "grayscale",
                          fontSize: "12px",
                          fontWeight: "500",
                        }}
                      >
                        {message.draftTarget === "title" ? titleCopy.accept : message.draftTarget === "included" || message.draftTarget === "notIncluded" ? ({es:"Usar este texto",en:"Use this text",pt:"Usar este texto",it:"Usa questo testo"}[locale as "es"|"en"|"pt"|"it"] || "Usar este texto") : t("aceptar_descripcion")}
                      </button>
                      <button
                        onClick={()=>generateAnother(message.draftTarget,message.language)}
                        className="bg-orange-500 hover:bg-orange-600 text-white px-3 py-1 rounded-full text-xs transition-colors duration-200"
                        disabled={isGenerating}
                        style={{
                          backgroundColor: "#f97316",
                          color: "#ffffff",
                          WebkitFontSmoothing: "antialiased",
                          MozOsxFontSmoothing: "grayscale",
                          fontSize: "12px",
                          fontWeight: "500",
                        }}
                      >
                        {t("dame_otra_opcion")}
                      </button>
                    </div>
                  )}

                  <span 
                    className="text-xs text-gray-500 mt-1 block"
                    style={{
                      WebkitFontSmoothing: "antialiased",
                      MozOsxFontSmoothing: "grayscale",
                      color: "#6b7280",
                      fontSize: "11px",
                    }}
                  >
                    {message.timestamp}
                  </span>
                </div>
              </div>
            ))}

            {fieldTarget === "title" && (
              <div className="flex justify-center py-1">
                <button type="button" disabled={isGenerating} onClick={selectOriginalField} className="text-xs font-medium text-[#007D92] hover:underline disabled:opacity-50">{fieldActionLabel}</button>
              </div>
            )}
            {/* Typing indicator */}
            {isGenerating && (
              <div className="flex items-start space-x-2">
                <div 
                  className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{
                    backgroundColor: "#3b82f6",
                  }}
                >
                  <span 
                    className="text-white text-xs"
                    style={{
                      WebkitFontSmoothing: "antialiased",
                      MozOsxFontSmoothing: "grayscale",
                      color: "#ffffff",
                    }}
                  >
                    🤖
                  </span>
                </div>
                <div 
                  className="bg-white rounded-lg rounded-tl-none p-2 shadow-sm"
                  style={{
                    backgroundColor: "#ffffff",
                  }}
                >
                  <p 
                    className="text-xs text-gray-600 mb-1"
                    style={{
                      WebkitFontSmoothing: "antialiased",
                      MozOsxFontSmoothing: "grayscale",
                      color: "#4b5563",
                      fontSize: "12px",
                    }}
                  >
                    {t("pensando")}
                  </p>
                  <div className="flex space-x-1">
                    <div className="w-1 h-1 bg-gray-400 rounded-full animate-bounce"></div>
                    <div
                      className="w-1 h-1 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: "0.1s" }}
                    ></div>
                    <div
                      className="w-1 h-1 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: "0.2s" }}
                    ></div>
                  </div>
                </div>
              </div>
            )}

            {/* Elemento invisible para hacer scroll al final */}
            <div ref={messagesEndRef} style={{ height: '1px' }} />
          </div>

          {/* Input de descripción cuando corresponde */}
          {showDescriptionInput && (
            <div 
              className="flex-shrink-0 p-3 bg-white border-t border-gray-200 rounded-b-2xl"
              style={{
                backgroundColor: "#ffffff",
                borderTopColor: "#e5e7eb",
              }}
            >
              <p className="mb-2 text-[11px] text-slate-500">{locale === "en" ? "Do not share passwords or sensitive personal information." : locale === "pt" ? "Não compartilhe senhas ou dados pessoais sensíveis." : locale === "it" ? "Non condividere password o dati personali sensibili." : "No compartas contraseñas ni datos personales sensibles."}</p>
              <div className="flex items-center space-x-2">
                <div className="flex-1 relative">
                  <input
                    type="text"
                    maxLength={1500}
                    value={userInput}
                    onChange={(e) => setUserInput(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder={locale === "es" ? "Pregunta o describe tu servicio..." : t("describe_servicio")}
                    disabled={isGenerating}
                    className="w-full px-3 py-1.5 text-xs border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100"
                    style={{
                      WebkitFontSmoothing: "antialiased",
                      MozOsxFontSmoothing: "grayscale",
                      color: "#111827",
                      backgroundColor: "#ffffff",
                      borderColor: "#d1d5db",
                      fontSize: "12px",
                      textRendering: "optimizeLegibility",
                    }}
                  />
                </div>

                <button
                  onClick={sendDescriptionMessage}
                  disabled={isGenerating || !userInput.trim()}
                  className="bg-blue-500 hover:bg-blue-600 text-white rounded-full p-1.5 transition-colors duration-200 flex-shrink-0 disabled:bg-gray-400"
                  style={{
                    backgroundColor: isGenerating || !userInput.trim() ? "#9ca3af" : "#3b82f6",
                    color: "#ffffff",
                  }}
                >
                  <svg
                    className="w-3 h-3"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                    />
                  </svg>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );

  return createPortal(modalAIContent, document.body);
}
