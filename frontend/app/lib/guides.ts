export type GuideFaq = {
  question: string;
  answer: string;
};

export type GuideSection = {
  title: string;
  text: string;
};

export type TravelGuide = {
  slug: string;
  kind: "landing" | "guide";
  badge: string;
  title: string;
  description: string;
  query: string;
  /** Query string params passed to /api/publications to embed live relevant catalog listings */
  catalogParams: Record<string, string>;
  /** Query string params for the "Explorar en buscador" CTA */
  searchHref: string;
  reviewedAt: string;
  editorialOwner: string;
  checklistTitle: string;
  checklist: string[];
  sections: GuideSection[];
  faqs: GuideFaq[];
  relatedSlugs: string[];
};

export const guides: readonly TravelGuide[] = [
  {
    slug: "estudiar-en-argentina",
    kind: "landing",
    badge: "Destino · Educación",
    title: "Estudiar en Argentina: programas, requisitos y cómo elegir institución",
    description:
      "Compará carreras, cursos, universidades y centros de estudio en Argentina. Revisá requisitos académicos, costos, modalidad y pasos previos antes de viajar.",
    query: "Estudiar en Argentina",
    catalogParams: { destinationCountry: "Argentina", category: "Educación y centros de estudio" },
    searchHref: "/buscar?destinationCountry=Argentina&q=Estudiar+en+Argentina",
    reviewedAt: "2026-11-24",
    editorialOwner: "Equipo Editorial TravelGrin",
    checklistTitle: "Qué verificar antes de inscribirte para estudiar en Argentina",
    checklist: [
      "Confirmar si la cursada es presencial, híbrida o a distancia y en qué ciudad/sede exacta se dicta.",
      "Solicitar calendario académico vigente, fechas límite de inscripción y cupos para estudiantes extranjeros.",
      "Pedir detalle de matrícula, cuotas mensuales, moneda de cobro y posibles actualizaciones arancelarias.",
      "Verificar documentación académica apostillada (título secundario o universitario, analítico y traducciones).",
      "Separar la admisión académica del trámite migratorio o visa de estudiante según tu país de pasaporte.",
    ],
    sections: [
      {
        title: "Por qué tantos estudiantes internacionales eligen Argentina",
        text: "Argentina concentra una oferta amplia de universidades públicas y privadas, institutos terciarios, escuelas de idiomas y programas de posgrado en ciudades como Buenos Aires, Córdoba, Mendoza y Rosario. Comparar la propuesta académica junto con el costo de vida de cada ciudad te permite tomar una decisión realista antes de comprometer tu viaje.",
      },
      {
        title: "Cómo comparar instituciones y modalidades",
        text: "Más allá del nombre de la universidad o instituto, confirmá el plan de estudios completo, la carga horaria semanal, el idioma de dictado y si el título tiene validez oficial o certificación privada. Si necesitás convalidar materias o continuar estudios previos, pedí el procedimiento por escrito antes de pagar matrícula.",
      },
      {
        title: "Costos y servicios complementarios para instalarte",
        text: "Al presupuesto académico sumá alojamiento inicial, seguro de salud o cobertura médica, conectividad móvil y trámites de documentación local. En TravelGrin podés revisar publicaciones educativas y sumar prestaciones complementarias a tu plan de viaje.",
      },
    ],
    faqs: [
      {
        question: "¿La admisión en una institución garantiza la visa o residencia en Argentina?",
        answer:
          "No. La inscripción académica y el trámite migratorio son procesos separados. Siempre verificá los requisitos vigentes de ingreso y residencia según tu país de pasaporte.",
      },
      {
        question: "¿Puedo comparar programas presenciales y virtuales en una misma búsqueda?",
        answer:
          "Sí. En el buscador de TravelGrin podés filtrar por destino, modalidad, idioma y rango de precio para contrastar alternativas antes de contactar directamente al oferente.",
      },
      {
        question: "¿TravelGrin cobra comisión por contactar universidades o institutos?",
        answer:
          "No. El uso del buscador y el contacto directo con los oferentes publicados en TravelGrin es gratuito para los viajeros.",
      },
    ],
    relatedSlugs: ["cursos-de-espanol-en-buenos-aires", "ayuda-migratoria-en-argentina", "preparar-un-viaje-a-argentina"],
  },
  {
    slug: "cursos-de-espanol-en-buenos-aires",
    kind: "landing",
    badge: "Idiomas · Buenos Aires",
    title: "Cursos de español en Buenos Aires para extranjeros",
    description:
      "Encontrá escuelas y programas de español en Buenos Aires: clases intensivas, grupales o individuales, niveles, modalidades y servicios útiles para tu estadía.",
    query: "Cursos de español en Buenos Aires",
    catalogParams: { destinationCountry: "Argentina", city: "Buenos Aires", q: "español" },
    searchHref: "/buscar?destinationCountry=Argentina&q=Cursos+de+espa%C3%B1ol+en+Buenos+Aires",
    reviewedAt: "2026-11-24",
    editorialOwner: "Equipo Editorial TravelGrin",
    checklistTitle: "Checklist para elegir un curso de español en Buenos Aires",
    checklist: [
      "Consultar cantidad máxima de alumnos por aula y si incluyen examen de nivelación previo.",
      "Confirmar horas semanales (intensivo, semi-intensivo o clases particulares) y días de inicio.",
      "Verificar barrio y acceso en transporte público de la sede donde se dictan las clases.",
      "Preguntar si materiales, certificado de asistencia y actividades culturales están incluidos en el precio.",
      "Revisar política de reembolso, cambio de fechas y feriados locales.",
    ],
    sections: [
      {
        title: "Modalidades habituales de aprendizaje en la ciudad",
        text: "En Buenos Aires conviven cursos intensivos de 15 a 20 horas semanales pensados para estadías cortas, programas extensivos compatibles con trabajo remoto y clases individuales enfocadas en conversación, negocios o preparación de exámenes oficiales como CELU o DELE.",
      },
      {
        title: "Qué preguntar antes de reservar tu vacante",
        text: "Pedí por escrito la moneda del presupuesto, si el precio se cobra por semana o por mes, qué incluye la matrícula y con cuánta anticipación debés confirmar tu nivel. Si combinás el curso con alojamiento o actividades sociales, verificá que figure detallado en el comprobante.",
      },
      {
        title: "Complementos prácticos para tu llegada",
        text: "Para moverte desde el primer día en Buenos Aires conviene resolver conectividad móvil (eSIM o chip local), traslados desde el aeropuerto y seguro de asistencia al viajero antes de embarcar.",
      },
    ],
    faqs: [
      {
        question: "¿Necesito nivel previo de español para inscribirme?",
        answer:
          "La mayoría de las escuelas ofrece grupos desde nivel inicial absoluto (A1) hasta avanzado (C1/C2) con prueba de ubicación previa.",
      },
      {
        question: "¿Puedo tomar clases presenciales y continuar online después?",
        answer:
          "Muchas instituciones ofrecen modalidad híbrida o paquetes virtuales de seguimiento. Confirmalo directamente con el oferente antes de pagar.",
      },
    ],
    relatedSlugs: ["estudiar-en-argentina", "telefonia-e-internet-para-viajar", "preparar-un-viaje-a-argentina"],
  },
  {
    slug: "ayuda-migratoria-en-argentina",
    kind: "landing",
    badge: "Trámites · Visas y Migración",
    title: "Ayuda migratoria en Argentina: visas, residencia y documentación",
    description:
      "Orientación para comparar estudios jurídicos, gestores y asesorías migratorias en Argentina. Qué verificar antes de contratar acompañamiento para visas o residencias.",
    query: "Ayuda migratoria en Argentina",
    catalogParams: { destinationCountry: "Argentina", category: "Gestiones migratorias y visas" },
    searchHref: "/buscar?destinationCountry=Argentina&q=Ayuda+migratoria+y+visas+en+Argentina",
    reviewedAt: "2026-11-24",
    editorialOwner: "Equipo Editorial TravelGrin",
    checklistTitle: "Cómo evaluar un servicio de asesoría migratoria con seguridad",
    checklist: [
      "Verificar identidad profesional, matrícula o trayectoria comprobable del estudio o asesor.",
      "Confirmar si las tasas gubernamentales oficiales se abonan aparte de los honorarios profesionales.",
      "Desconfiar de cualquier promesa de aprobación garantizada: la decisión siempre depende de la autoridad migratoria.",
      "Pedir un detalle por escrito de las etapas incluidas, documentos requeridos y tiempos estimados.",
      "Contrastar los requisitos básicos siempre con las fuentes oficiales de la Dirección Nacional de Migraciones.",
    ],
    sections: [
      {
        title: "Qué tipos de gestiones suelen requerir acompañamiento",
        text: "Quienes viajan por estudios, trabajo remoto, empleo local, reunificación familiar o emprendimiento suelen consultar por residencia temporaria Mercosur o extra-Mercosur, visa de estudiante, visa de nómada digital, apostillas, antecedentes penales y tramitación de DNI y CUIL.",
      },
      {
        title: "Diferencia entre asesoría orientativa y representación legal",
        text: "Antes de contratar, aclará si el servicio cubre solo una consulta diagnóstica, preparación de carpeta y carga en sistema, o representación completa ante organismos oficiales y eventuales observaciones. Guardá siempre tu presupuesto y contrato de servicios.",
      },
      {
        title: "Documentación que conviene preparar en tu país de origen",
        text: "Certificados de antecedentes penales, partidas de nacimiento o matrimonio, títulos académicos y legalizaciones con Apostilla de La Haya suelen ser mucho más simples de gestionar antes de viajar. Confirmá la vigencia de cada documento porque algunos vencen a los 90 días.",
      },
    ],
    faqs: [
      {
        question: "¿Los requisitos migratorios cambian según mi país de pasaporte?",
        answer:
          "Sí. Existen regímenes distintos para ciudadanos del Mercosur y estados asociados frente a países extra-Mercosur. En TravelGrin podés indicar tu pasaporte al buscar.",
      },
      {
        question: "¿TravelGrin gestiona visas directamente?",
        answer:
          "No. TravelGrin es una plataforma de difusión que te permite comparar y contactar directamente a profesionales y organizaciones especializadas.",
      },
    ],
    relatedSlugs: ["estudiar-en-argentina", "preparar-un-viaje-a-argentina", "como-comparar-oportunidades"],
  },
  {
    slug: "telefonia-e-internet-para-viajar",
    kind: "landing",
    badge: "Prestaciones · Conectividad",
    title: "Telefonía e internet para viajar: cómo elegir SIM o eSIM",
    description:
      "Guía práctica para comparar planes de eSIM, chips locales y conectividad internacional según destino, duración del viaje, consumo de datos y compatibilidad de tu teléfono.",
    query: "Telefonía e internet eSIM para viajar",
    catalogParams: { primaryGroupKey: "prestacion", q: "telefonía internet eSIM" },
    searchHref: "/buscar?q=Telefon%C3%ADa+e+internet+para+viajar",
    reviewedAt: "2026-11-24",
    editorialOwner: "Equipo Editorial TravelGrin",
    checklistTitle: "Antes de comprar una eSIM o chip de viaje verificá estos puntos",
    checklist: [
      "Comprobar si tu celular está liberado de fábrica y soporta tecnología eSIM.",
      "Revisar si el plan es solo datos o incluye número local para llamadas y SMS (útil para bancos y trámites).",
      "Confirmar si permite compartir internet (hotspot/tethering) si trabajás o estudiás con notebook.",
      "Consultar política de uso justo en planes llamados 'ilimitados' y velocidad tras superar el tope diario.",
      "Verificar cobertura real en las ciudades o zonas específicas que vas a visitar y horario de soporte técnico.",
    ],
    sections: [
      {
        title: "eSIM internacional vs. chip local al llegar",
        text: "Una eSIM internacional te permite aterrizar con datos activos desde el minuto cero sin cambiar tu SIM física, ideal para viajes cortos o los primeros días de instalación. Si te quedás varios meses para estudiar o trabajar, combinar una eSIM inicial con una línea local suele reducir el costo mensual y facilita recibir códigos SMS locales.",
      },
      {
        title: "Cómo calcular los gigas que realmente necesitás",
        text: "Para mapas, mensajería y consultas ocasionales suelen alcanzar 3 a 5 GB por semana. Si hacés videollamadas, clases online o compartís internet con tu computadora, buscá planes de mayor capacidad o combiná con Wi-Fi estable en tu alojamiento o coworking.",
      },
    ],
    faqs: [
      {
        question: "¿Cuándo conviene activar la eSIM de viaje?",
        answer:
          "Generalmente podés instalar el perfil con Wi-Fi antes de salir y activar los datos al aterrizar, pero confirmá siempre si la vigencia corre desde la instalación o desde la primera conexión en destino.",
      },
      {
        question: "¿Pierdo mi número de WhatsApp al usar una eSIM de datos?",
        answer:
          "No. WhatsApp mantiene tu número habitual aunque los datos móviles provengan de una eSIM secundaria.",
      },
    ],
    relatedSlugs: ["servicios-para-completar-tu-viaje", "preparar-un-viaje-a-argentina", "cursos-de-espanol-en-buenos-aires"],
  },
  {
    slug: "preparar-un-viaje-a-argentina",
    kind: "landing",
    badge: "Planificación · Argentina",
    title: "Cómo preparar un viaje a Argentina por estudios, trabajo o estadía prolongada",
    description:
      "Hoja de ruta con los pasos esenciales para organizar tu viaje a Argentina: objetivo, documentación, presupuesto, conectividad, salud y oportunidades verificables.",
    query: "Oportunidades y servicios en Argentina",
    catalogParams: { destinationCountry: "Argentina" },
    searchHref: "/buscar?destinationCountry=Argentina",
    reviewedAt: "2026-11-24",
    editorialOwner: "Equipo Editorial TravelGrin",
    checklistTitle: "Hoja de ruta de 6 pasos antes de viajar a Argentina",
    checklist: [
      "Definir propósito principal (estudio, idiomas, trabajo, voluntariado o residencia) y ciudad objetivo.",
      "Revisar requisitos de entrada, pasaporte vigente y posibles visas según tu nacionalidad.",
      "Armar presupuesto en moneda estable contemplando alojamiento inicial, comida, transporte y matrícula.",
      "Contratar asistencia al viajero o seguro médico acorde a la duración total de tu estadía.",
      "Planificar conectividad (eSIM/chip) y medios de pago internacionales con respaldo.",
      "Guardar en Mi Plan las oportunidades y prestaciones que quieras comparar antes de confirmar.",
    ],
    sections: [
      {
        title: "Elegir ciudad según tu objetivo y presupuesto",
        text: "Buenos Aires concentra la mayor densidad de universidades, escuelas de español, coworkings y servicios internacionales. Córdoba, Mendoza, Rosario y La Plata ofrecen vida universitaria muy activa, escalas urbanas más manejables y estructuras de costos diferentes.",
      },
      {
        title: "Separar la oportunidad principal de las prestaciones de apoyo",
        text: "Un error frecuente es enfocarse solo en el curso o trabajo y dejar para último momento alojamiento, cobertura médica, trámites migratorios y telefonía. Organizar ambos frentes en paralelo evita contratiempos y sobrecostos en tu primera semana.",
      },
      {
        title: "Cómo usar TravelGrin para comparar opciones",
        text: "Indicá tu país de pasaporte y elegí Argentina como destino en el buscador. Podés describir exactamente lo que buscás en lenguaje natural, filtrar por categoría y guardar tus opciones favoritas para pedir presupuestos comparables.",
      },
    ],
    faqs: [
      {
        question: "¿Con cuánta anticipación conviene empezar a preparar el viaje?",
        answer:
          "Para cursos cortos o estadías sin visa especial, entre 1 y 3 meses suele ser suficiente. Para carreras universitarias o trámites de residencia con apostillas, conviene iniciar entre 4 y 6 meses antes.",
      },
      {
        question: "¿Las publicaciones en TravelGrin están disponibles en todo el país?",
        answer:
          "No necesariamente. Cada ficha indica la ciudad o alcance geográfico y si la modalidad es presencial o remota; verificá siempre ese dato antes de avanzar.",
      },
    ],
    relatedSlugs: ["estudiar-en-argentina", "ayuda-migratoria-en-argentina", "telefonia-e-internet-para-viajar"],
  },
  {
    slug: "como-comparar-oportunidades",
    kind: "guide",
    badge: "Guía práctica",
    title: "Cómo comparar oportunidades antes de viajar",
    description:
      "Una guía práctica para comparar propuestas, verificar al oferente y distinguir lo incluido de los servicios que vas a necesitar por separado.",
    query: "Oportunidades para preparar mi viaje",
    catalogParams: {},
    searchHref: "/buscar?q=Oportunidades+para+preparar+mi+viaje",
    reviewedAt: "2026-11-24",
    editorialOwner: "Equipo Editorial TravelGrin",
    checklistTitle: "Puntos clave al comparar dos propuestas",
    checklist: [
      "Confirmar si el oferente presta el servicio directamente o actúa como intermediario.",
      "Pedir detalle escrito de lo incluido, lo excluido, moneda y frecuencia de pago.",
      "Verificar web oficial, reputación externa y condiciones de cancelación.",
    ],
    sections: [
      {
        title: "Empezá por tu objetivo y destino",
        text: "Anotá qué querés hacer, en qué ciudad, cuándo podés empezar y cuánto tiempo tenés. En el buscador podés explicar tu necesidad con tus propias palabras. Indicá el país de tu pasaporte por separado del destino: son datos diferentes y pueden cambiar qué propuesta te sirve.",
      },
      {
        title: "Compará el alcance de cada propuesta",
        text: "Revisá si el oferente presta el servicio directamente o facilita el contacto. Pedí una descripción de lo incluido y de lo excluido, las fechas, la modalidad, la ubicación concreta y los requisitos. Una publicación sobre un país no confirma que todos sus servicios estén disponibles en todas las ciudades.",
      },
      {
        title: "Calculá el costo completo",
        text: "Además del precio publicado, consultá la moneda, la frecuencia del pago y los gastos que se abonan por separado. Un precio a convenir requiere una cotización. Pedí por escrito las condiciones de cancelación y devolución antes de comprometerte.",
      },
      {
        title: "Verificá al oferente antes de avanzar",
        text: "Visitá su web oficial y contrastá los datos de contacto y la oferta. Si algo no está explicado en la publicación, preguntalo. Guardá la respuesta y el presupuesto. El orden de los resultados o una etiqueta de destacado no sustituyen esta verificación.",
      },
    ],
    faqs: [
      {
        question: "¿Una publicación destacada significa que TravelGrin garantiza el servicio?",
        answer:
          "No. Destacado indica mayor visibilidad promocional en el catálogo; siempre conviene contrastar condiciones directamente con el oferente.",
      },
    ],
    relatedSlugs: ["elegir-programa-de-estudios", "servicios-para-completar-tu-viaje", "preparar-un-viaje-a-argentina"],
  },
  {
    slug: "elegir-programa-de-estudios",
    kind: "guide",
    badge: "Guía práctica",
    title: "Qué preguntar antes de elegir un programa de estudios",
    description:
      "Compará programas de estudios por carrera, sede, modalidad, fechas y costos antes de contactar a una institución.",
    query: "Busco programas de estudios y cursos",
    catalogParams: { category: "Educación y centros de estudio" },
    searchHref: "/buscar?q=Busco+programas+de+estudios+y+cursos",
    reviewedAt: "2026-11-24",
    editorialOwner: "Equipo Editorial TravelGrin",
    checklistTitle: "Preguntas esenciales para cualquier institución educativa",
    checklist: [
      "Nombre exacto del programa, sede, modalidad (presencial/virtual/mixta) e idioma.",
      "Calendario de inscripción, fecha de inicio, duración y requisitos de documentación.",
      "Presupuesto desglosado: matrícula, cuotas, materiales y política de actualización.",
    ],
    sections: [
      {
        title: "Confirmá el programa y la sede exactos",
        text: "El nombre de una institución no alcanza para confirmar una carrera. Preguntá el nombre completo del programa, la sede donde se dicta y si la cursada es presencial, virtual o mixta. Si buscás una carrera en una ciudad concreta, pedí que te confirmen ambas cosas juntas.",
      },
      {
        title: "Consultá ingreso, fechas y duración",
        text: "Solicitá el calendario de inscripción, el inicio de clases, la duración y los horarios. Pedí a la institución su lista actual de requisitos de ingreso y documentos. Separá los requisitos académicos de cualquier trámite de viaje: la admisión no confirma por sí sola que puedas viajar o residir en el destino.",
      },
      {
        title: "Pedí un presupuesto desglosado",
        text: "Consultá matrícula, cuotas, materiales y otros cargos, junto con la moneda y posibles actualizaciones. Si ofrecen alojamiento o actividades adicionales, verificá si están incluidos y en qué condiciones. Compará propuestas usando el mismo período de estudio.",
      },
      {
        title: "Usá el buscador con datos concretos",
        text: "Por ejemplo: quiero estudiar una carrera presencial, en una ciudad específica, y necesito información de alojamiento. Revisá las publicaciones encontradas y confirmá los puntos pendientes con el oferente; una coincidencia de búsqueda no equivale a una vacante o admisión garantizada.",
      },
    ],
    faqs: [
      {
        question: "¿Qué diferencia hay entre precio por mes y pago único en cursos?",
        answer:
          "Algunos programas cobran matrícula inicial más cuotas mensuales y otros un arancel total por curso o semestre. Pedí siempre el costo total del período que pensás cursar.",
      },
    ],
    relatedSlugs: ["estudiar-en-argentina", "cursos-de-espanol-en-buenos-aires", "como-comparar-oportunidades"],
  },
  {
    slug: "servicios-para-completar-tu-viaje",
    kind: "guide",
    badge: "Guía práctica",
    title: "Cómo identificar los servicios que faltan en tu viaje",
    description:
      "Organizá lo que incluye tu oportunidad y lo que necesitás resolver aparte: conectividad, alojamiento, traslados y acompañamiento.",
    query: "Servicios para completar mi viaje",
    catalogParams: { primaryGroupKey: "prestacion" },
    searchHref: "/buscar?q=Servicios+para+completar+mi+viaje",
    reviewedAt: "2026-11-24",
    editorialOwner: "Equipo Editorial TravelGrin",
    checklistTitle: "Servicios clave que suelen quedar fuera de la oportunidad principal",
    checklist: [
      "Conectividad móvil (eSIM / chip local) desde el día de llegada.",
      "Seguro de salud o asistencia al viajero por la duración total de la estadía.",
      "Alojamiento temporal inicial y acompañamiento migratorio o administrativo.",
    ],
    sections: [
      {
        title: "Separá tu oportunidad principal de los servicios adicionales",
        text: "Tu curso, programa o experiencia puede cubrir solo una parte del viaje. Armá una lista con tres columnas: incluido, no incluido y por confirmar. Usá las prestaciones publicadas para explorar lo que falta y verificá su disponibilidad para tu destino.",
      },
      {
        title: "Revisá la conectividad",
        text: "Antes de elegir una SIM o eSIM, consultá compatibilidad con tu dispositivo, cobertura concreta, datos disponibles, duración, activación y soporte. Confirmá si incluye llamadas o solo internet, y qué pasa cuando se agota el plan.",
      },
      {
        title: "Contrastá ubicación, fechas y condiciones",
        text: "Para cualquier servicio, especificá ciudad, fechas y cantidad de personas. Confirmá precio total, cómo se entrega o activa, contacto de soporte y condiciones de cancelación. No asumas que un servicio disponible en un país cubre todas sus localidades.",
      },
      {
        title: "Guardá las confirmaciones",
        text: "Reuní presupuestos, comprobantes y contactos en un lugar accesible. Antes de pagar, revisá que el prestador confirme por escrito lo que estás contratando y cómo solicitar ayuda. Si no encontrás una publicación adecuada, ajustá la búsqueda o consultá al oferente sin dar por disponible una prestación que no figura.",
      },
    ],
    faqs: [
      {
        question: "¿Qué son las prestaciones en TravelGrin?",
        answer:
          "Son servicios complementarios (como conectividad, asistencia, orientación o recursos prácticos) que podés sumar a tu oportunidad principal para viajar preparado.",
      },
    ],
    relatedSlugs: ["telefonia-e-internet-para-viajar", "ayuda-migratoria-en-argentina", "como-comparar-oportunidades"],
  },
] as const;
