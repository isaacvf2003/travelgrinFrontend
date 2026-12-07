"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, X } from "lucide-react";
import { pickI18nText, type I18nRecord } from "@/app/lib/i18nContent";
import { useAdminData, useRequireAdminResources } from "../shared/AdminDataContext";
import { api } from "../shared/api";
import {
  fileToUploadAsset,
  firstNonEmpty,
  formatAdminBlockLabel,
  formatAdminTaxonomyTypeLabel,
  normalizeBlockKey,
  normalizeComparable,
  normalizeTaxonomyTypeAlias,
  slugifyFilterValue,
} from "../shared/helpers";
import { renderLangTabs } from "../shared/LangTabs";
import {
  IMAGE_FILE_ACCEPT,
  LANGS,
  type BlockCategoryDraft,
  type Category,
  type FilterGroup,
  type FilterOption,
  type Lang,
} from "../shared/types";

const PRICE_SYMBOL_BY_CURRENCY: Record<string, string> = {
  ARS: "$",
  USD: "US$",
  EUR: "€",
  BRL: "R$",
  JPY: "¥",
  GBP: "£",
};

export default function CategoriesSection() {
  const {
    categories,
    setCategories,
    filterGroups,
    setFilterGroups,
    refreshResources,
    setConfirmDeleteModal,
    isResourceFailed,
  } = useAdminData();

  useRequireAdminResources(["categories", "filters"]);

  const [catLang, setCatLang] = useState<Lang>("es");
  const [catI18n, setCatI18n] = useState<I18nRecord>({ es: "" });
  const [catTaxonomyType, setCatTaxonomyType] = useState("inherit");
  const [catBlockId, setCatBlockId] = useState<string>("");
  const [catParentId, setCatParentId] = useState<string>("");
  const [catError, setCatError] = useState("");
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({});
  const [categoryModalMode, setCategoryModalMode] = useState<"category" | "block">("category");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [catPriceMin, setCatPriceMin] = useState("");
  const [catPriceMax, setCatPriceMax] = useState("");
  const [catPriceCurrency, setCatPriceCurrency] = useState("ARS");
  const [catIsPublicVisible, setCatIsPublicVisible] = useState(true);
  const [catIsPrimaryCategory, setCatIsPrimaryCategory] = useState(false);
  const [catIconImageUrl, setCatIconImageUrl] = useState("");
  const [catCardImageUrl, setCatCardImageUrl] = useState("");
  const [catIconImageTouched, setCatIconImageTouched] = useState(false);
  const [catCardImageTouched, setCatCardImageTouched] = useState(false);

  const [blockLang, setBlockLang] = useState<Lang>("es");
  const [blockLabelI18n, setBlockLabelI18n] = useState<I18nRecord>({ es: "" });
  const [blockImageUrl, setBlockImageUrl] = useState("");
  const [blockTaxonomyType, setBlockTaxonomyType] = useState("categoria");
  const [blockIsPublicVisible, setBlockIsPublicVisible] = useState(true);
  const [blockVisibleInCard, setBlockVisibleInCard] = useState(false);
  const [blockError, setBlockError] = useState("");
  const [blockCategoryDrafts, setBlockCategoryDrafts] = useState<BlockCategoryDraft[]>([]);

  const [savingCategory, setSavingCategory] = useState(false);
  const [savingFilterGroup, setSavingFilterGroup] = useState(false);
  const categoryLockRef = useRef(false);
  const editingCategoryVersionRef = useRef<string | null>(null);
  const filterGroupLockRef = useRef(false);

  useEffect(() => {
    if (catParentId) {
      setCatTaxonomyType("inherit");
      const parentCategory = categories.find((c) => c.id === catParentId);
      if (parentCategory?.blockId) setCatBlockId(parentCategory.blockId);
      return;
    }
    if (catTaxonomyType === "inherit") setCatTaxonomyType("inherit");
  }, [catParentId, categories, catTaxonomyType]);

  const roots = useMemo(() => categories.filter((c) => !c.parentId), [categories]);
  const categoryBlocks = useMemo(
    () => [...filterGroups].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [filterGroups],
  );
  const rootCategoriesByBlock = useMemo(() => {
    const map = new Map<string, Category[]>();
    roots.forEach((category) => {
      const key = category.blockId ?? "__unassigned__";
      map.set(key, [...(map.get(key) ?? []), category]);
    });
    for (const [key, value] of map) {
      map.set(
        key,
        [...value].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.description || "").localeCompare(b.description || "")),
      );
    }
    return map;
  }, [roots]);

  const filterGroupById = useMemo(() => {
    const map = new Map<string, FilterGroup>();
    filterGroups.forEach((group) => map.set(group.id, group));
    return map;
  }, [filterGroups]);

  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((category) => map.set(category.id, category));
    return map;
  }, [categories]);

  const childrenBy = useMemo(() => {
    const m = new Map<string, Category[]>();
    for (const c of categories) {
      if (c.parentId) m.set(c.parentId, [...(m.get(c.parentId) ?? []), c]);
    }
    for (const [, arr] of m) {
      arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.description || "").localeCompare(b.description || ""));
    }
    return m;
  }, [categories]);

  const parentSelectedTaxonomyType = useMemo(() => {
    if (!catParentId) return "";
    return categories.find((c) => c.id === catParentId)?.taxonomyType ?? "";
  }, [catParentId, categories]);

  const showCategoryParentSelector = useMemo(() => {
    if (catParentId) return true;
    if (!editingCategoryId) return false;
    const editingCategory = categories.find((category) => category.id === editingCategoryId);
    return Boolean(editingCategory?.parentId);
  }, [catParentId, editingCategoryId, categories]);

  const resolveCategoryBlockId = (category: Category, seen = new Set<string>()): string | null => {
    if (seen.has(category.id)) return null;
    seen.add(category.id);
    if (category.blockId) return filterGroupById.has(category.blockId) ? category.blockId : null;
    if (category.parentId) {
      const parent = categoryById.get(category.parentId);
      if (!parent) return null;
      return resolveCategoryBlockId(parent, seen);
    }
    return null;
  };

  const resolveCategoryTaxonomyType = (category: Category, seen = new Set<string>()): string | null => {
    if (seen.has(category.id)) return "categoria";
    seen.add(category.id);
    const ownTaxonomyType = normalizeTaxonomyTypeAlias(category.taxonomyType || "predeterminado");
    if (ownTaxonomyType && !["", "default", "inherit", "predeterminado"].includes(ownTaxonomyType)) return ownTaxonomyType;
    if (category.parentId) {
      const parent = categoryById.get(category.parentId);
      if (parent) return resolveCategoryTaxonomyType(parent, seen);
    }
    const effectiveBlockId = resolveCategoryBlockId(category);
    if (effectiveBlockId) {
      const block = filterGroupById.get(effectiveBlockId);
      const blockTaxonomyType = normalizeTaxonomyTypeAlias(block?.taxonomyType || "predeterminado");
      if (blockTaxonomyType && !["", "default", "predeterminado"].includes(blockTaxonomyType)) return blockTaxonomyType;
      const blockLabelNorm = String(block?.label ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
      if (blockLabelNorm.includes("categor") || blockLabelNorm.includes("proposito")) return "categoria";
      if (blockLabelNorm.includes("actividad") || blockLabelNorm.includes("sector")) return "actividad";
      if (blockLabelNorm.includes("tipo") || blockLabelNorm.includes("perfil")) return "tipo";
      if (blockLabelNorm.includes("modalidad")) return "modalidad";
      if (blockLabelNorm.includes("prestacion")) return "prestacion";
      if (blockLabelNorm.includes("idioma")) return "idiomas";
      const hasChildren = (childrenBy.get(category.id) ?? []).length > 0;
      if (!hasChildren) return "filtro";
    }
    return "categoria";
  };

  const resolveInheritedCategoryTaxonomyType = (category: Category): string | null => {
    if (category.parentId) {
      const parent = categoryById.get(category.parentId);
      if (parent) return resolveCategoryTaxonomyType(parent);
    }
    const effectiveBlockId = resolveCategoryBlockId(category);
    if (effectiveBlockId) {
      const block = filterGroupById.get(effectiveBlockId);
      const blockTaxonomyType = normalizeTaxonomyTypeAlias(block?.taxonomyType || "predeterminado");
      if (blockTaxonomyType && !["", "default", "predeterminado"].includes(blockTaxonomyType)) return blockTaxonomyType;
      const blockLabelNorm = String(block?.label ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
      if (blockLabelNorm.includes("categor") || blockLabelNorm.includes("proposito")) return "categoria";
      if (blockLabelNorm.includes("actividad") || blockLabelNorm.includes("sector")) return "actividad";
      if (blockLabelNorm.includes("tipo") || blockLabelNorm.includes("perfil")) return "tipo";
      if (blockLabelNorm.includes("modalidad")) return "modalidad";
      if (blockLabelNorm.includes("prestacion")) return "prestacion";
      if (blockLabelNorm.includes("idioma")) return "idiomas";
      const hasChildren = (childrenBy.get(category.id) ?? []).length > 0;
      if (!hasChildren) return "filtro";
    }
    return "categoria";
  };

  const getCategoryCustomTaxonomyNotice = (category: Category): string | null => {
    const resolved = resolveCategoryTaxonomyType(category);
    const inherited = resolveInheritedCategoryTaxonomyType(category);
    if (!resolved || !inherited || resolved === inherited) return null;
    return `Tipo de filtro propio: ${resolved} (no hereda el tipo de filtro del bloque)`;
  };

  const createEmptyBlockCategoryDraft = (parentDraftId = "", visibleInCardDefault = false): BlockCategoryDraft => ({
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    lang: "es",
    parentDraftId,
    taxonomyType: "inherit",
    isPublicVisible: true,
    isPrimaryCategory: false,
    visibleInCard: !parentDraftId && visibleInCardDefault,
    iconImageUrl: "",
    cardImageUrl: "",
    nameI18n: { es: "", en: "", pt: "", it: "" },
  });

  const addBlockCategoryDraft = (parentDraftId = "") => {
    setBlockCategoryDrafts((prev) => [...prev, createEmptyBlockCategoryDraft(parentDraftId, blockVisibleInCard)]);
  };

  const updateBlockCategoryDraft = (draftId: string, updater: (prev: BlockCategoryDraft) => BlockCategoryDraft) => {
    setBlockCategoryDrafts((prev) => prev.map((item) => (item.id === draftId ? updater(item) : item)));
  };

  const removeBlockCategoryDraft = (draftId: string) => {
    setBlockCategoryDrafts((prev) => {
      const descendantIds = new Set<string>([draftId]);
      let changed = true;
      while (changed) {
        changed = false;
        prev.forEach((item) => {
          if (!descendantIds.has(item.id) && item.parentDraftId && descendantIds.has(item.parentDraftId)) {
            descendantIds.add(item.id);
            changed = true;
          }
        });
      }
      return prev.filter((item) => !descendantIds.has(item.id));
    });
  };

  const blockDraftChildrenByParent = useMemo(() => {
    const map = new Map<string, BlockCategoryDraft[]>();
    blockCategoryDrafts.forEach((draft) => {
      const key = draft.parentDraftId || "__root__";
      map.set(key, [...(map.get(key) ?? []), draft]);
    });
    return map;
  }, [blockCategoryDrafts]);

  const blockRootDrafts = useMemo(
    () => blockCategoryDrafts.filter((draft) => !draft.parentDraftId),
    [blockCategoryDrafts],
  );

  const persistFilterGroupOrder = async (nextGroups: FilterGroup[]) => {
    setFilterGroups(nextGroups);
    await Promise.all(
      nextGroups.map((group, index) =>
        api(`/api/admin/filter-groups/${group.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ order: index }),
        }),
      ),
    );
  };

  const moveFilterGroup = async (groupId: string, direction: -1 | 1) => {
    const movable = [...categoryBlocks];
    const currentIndex = movable.findIndex((group) => group.id === groupId);
    if (currentIndex === -1) return;
    const nextIndex = currentIndex + direction;
    if (nextIndex < 0 || nextIndex >= movable.length) return;
    const nextMovable = [...movable];
    [nextMovable[currentIndex], nextMovable[nextIndex]] = [nextMovable[nextIndex], nextMovable[currentIndex]];
    const normalized = nextMovable.map((group, index) => ({ ...group, order: index }));
    await persistFilterGroupOrder(normalized);
  };

  const persistCategoryOrder = async (nextCategories: Category[]) => {
    // Reordering must not resend names or other data from an older browser snapshot.
    try {
      for (const category of nextCategories) {
        await api(`/api/admin/categories/${encodeURIComponent(category.id)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ order: category.order ?? 0 }),
        });
      }
    } finally {
      await refreshResources(["categories", "filters", "publications", "travelServices"]);
    }
  };

  const moveCategory = async (categoryId: string, direction: -1 | 1) => {
    const target = categories.find((category) => category.id === categoryId);
    if (!target) return;
    const siblings = categories
      .filter(
        (category) =>
          (category.parentId ?? null) === (target.parentId ?? null) &&
          (category.blockId ?? null) === (target.blockId ?? null),
      )
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.description || "").localeCompare(b.description || ""));
    const currentIndex = siblings.findIndex((category) => category.id === categoryId);
    if (currentIndex === -1) return;
    const nextIndex = currentIndex + direction;
    if (nextIndex < 0 || nextIndex >= siblings.length) return;
    const reordered = [...siblings];
    [reordered[currentIndex], reordered[nextIndex]] = [reordered[nextIndex], reordered[currentIndex]];
    const normalized = reordered.map((category, index) => ({ ...category, order: index }));
    await persistCategoryOrder(normalized);
  };

  async function addCategory() {
    if (savingCategory || categoryLockRef.current) return;
    categoryLockRef.current = true;
    const baseDescription = firstNonEmpty(catI18n.es);
    if (!baseDescription) {
      setCatError("El nombre en Español es obligatorio.");
      categoryLockRef.current = false;
      return;
    }
    const selectedBlockId = catBlockId;
    if (!catParentId && !selectedBlockId) {
      setCatError("Tenés que seleccionar un bloque para la categoría.");
      categoryLockRef.current = false;
      return;
    }
    setCatError("");
    setSavingCategory(true);

    const parentId = catParentId || null;
    const parentCategory = parentId ? categories.find((c) => c.id === parentId) : null;
    const resolvedBlockId = parentCategory?.blockId ?? (selectedBlockId || null);
    const resolvedBlockTaxonomyType = resolvedBlockId
      ? String(filterGroupById.get(resolvedBlockId)?.taxonomyType ?? "").trim()
      : "";

    let taxonomyType = catTaxonomyType;
    if (parentId) {
      taxonomyType =
        catTaxonomyType === "inherit" ? parentSelectedTaxonomyType || resolvedBlockTaxonomyType || "categoria" : catTaxonomyType;
    }
    if (["inherit", "default", "predeterminado", ""].includes(String(taxonomyType ?? "").trim().toLowerCase())) {
      taxonomyType = parentSelectedTaxonomyType || resolvedBlockTaxonomyType || "categoria";
    }

    try {
      const resolvedCatIconImageUrl = catIsPrimaryCategory ? catIconImageUrl.trim() || null : null;
      const resolvedCatCardImageUrl = catIsPrimaryCategory ? catCardImageUrl.trim() || null : null;
      const payload = {
        description: baseDescription,
        descriptionI18n: { ...catI18n, es: baseDescription },
        taxonomyType,
        parentId,
        blockId: resolvedBlockId,
        order: editingCategoryId
          ? (categories.find((category) => category.id === editingCategoryId)?.order ?? 0)
          : (() => {
              const siblingMax = categories
                .filter(
                  (category) =>
                    (category.parentId ?? null) === parentId && (category.blockId ?? null) === (resolvedBlockId ?? null),
                )
                .reduce((max, category) => Math.max(max, Number(category.order ?? 0)), -1);
              return siblingMax + 1;
            })(),
        isPublicVisible: catIsPublicVisible,
        isPrimaryCategory: catIsPrimaryCategory,
        visibleInCard: catIsPrimaryCategory,
        iconImageUrl: editingCategoryId
          ? catIsPrimaryCategory
            ? catIconImageTouched
              ? resolvedCatIconImageUrl
              : undefined
            : null
          : resolvedCatIconImageUrl,
        cardImageUrl: editingCategoryId
          ? catIsPrimaryCategory
            ? catCardImageTouched
              ? resolvedCatCardImageUrl
              : undefined
            : null
          : resolvedCatCardImageUrl,
      };

      if (editingCategoryId) {
        if (!editingCategoryVersionRef.current) throw new Error("Recarga la categoría antes de editarla para obtener su versión actual.");
        await api(`/api/admin/categories/${encodeURIComponent(editingCategoryId)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...payload, expectedUpdatedAt: editingCategoryVersionRef.current }),
        });
      } else {
        await api("/api/admin/categories", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });

        try {
          const selectedBlock = resolvedBlockId ? filterGroupById.get(resolvedBlockId) : null;
          if (selectedBlock?.key === "price" && catPriceMin && catPriceMax) {
            const min = Number(catPriceMin);
            const max = Number(catPriceMax);
            if (Number.isFinite(min) && Number.isFinite(max) && min <= max) {
              const currency = String(catPriceCurrency || "ARS").trim().toUpperCase();
              const symbol = PRICE_SYMBOL_BY_CURRENCY[currency] ?? `${currency} `;
              await api("/api/admin/filter-options", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  groupId: selectedBlock.id,
                  label: `${symbol}${min} - ${symbol}${max}`,
                  labelI18n: { es: `${symbol}${min} - ${symbol}${max}` },
                  value: `${min}-${max}`,
                }),
              });

              const currencyOptionValue = `currency:${currency}`;
              const existsCurrencyOption = (selectedBlock.options ?? []).some(
                (option) => option.value.toLowerCase() === currencyOptionValue.toLowerCase(),
              );
              if (!existsCurrencyOption) {
                await api("/api/admin/filter-options", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({
                    groupId: selectedBlock.id,
                    label: currency,
                    labelI18n: { es: currency },
                    value: currencyOptionValue,
                  }),
                });
              }
            }
          } else if (selectedBlock) {
            const parentOptionId = parentCategory
              ? ((selectedBlock.options ?? []).find((option) => option.label === parentCategory.description)?.id ?? "")
              : "";
            const alreadyExists = (selectedBlock.options ?? []).some(
              (option) => option.label === baseDescription && (option.parentId ?? "") === parentOptionId,
            );
            if (!alreadyExists) {
              const fallback = Date.now().toString(36);
              const baseValue = slugifyFilterValue(baseDescription) || `opt-${fallback}`;
              const siblingValues = new Set(
                (selectedBlock.options ?? [])
                  .filter((option) => (option.parentId ?? "") === parentOptionId)
                  .map((option) => String(option.value ?? "").toLowerCase()),
              );
              let value = baseValue;
              let suffix = 2;
              while (siblingValues.has(value.toLowerCase())) {
                value = `${baseValue}-${suffix}`;
                suffix += 1;
              }
              await api("/api/admin/filter-options", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  groupId: selectedBlock.id,
                  label: baseDescription,
                  labelI18n: { ...catI18n, es: baseDescription },
                  value,
                  parentId: parentOptionId || null,
                }),
              });
            }
          }
        } catch (syncError) {
          console.warn("Categoría creada, pero no se pudo sincronizar la opción en el bloque.", syncError);
        }
      }

      setCatI18n({ es: "" });
      setCatParentId("");
      setCatBlockId("");
      setEditingCategoryId(null);
      setCatPriceMin("");
      setCatPriceMax("");
      setCatPriceCurrency("ARS");
      setCatIsPublicVisible(true);
      setCatIsPrimaryCategory(false);
      setCatIconImageUrl("");
      setCatCardImageUrl("");
      setCatIconImageTouched(false);
      setCatCardImageTouched(false);
      setShowCategoryModal(false);
      await refreshResources(["categories", "filters", "publications", "travelServices"]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo guardar la categoría.";
      setCatError(message);
    } finally {
      setSavingCategory(false);
      categoryLockRef.current = false;
    }
  }

  async function saveBlockFromModal() {
    if (savingFilterGroup || filterGroupLockRef.current) return;
    filterGroupLockRef.current = true;
    const label = firstNonEmpty(blockLabelI18n.es).replace(/^(¿|¡)(\p{L})/u, (_, mark, letter) => mark + letter.toUpperCase());
    if (!label) {
      setBlockError("El nombre del bloque en Español es obligatorio.");
      filterGroupLockRef.current = false;
      return;
    }
    setBlockError("");
    setSavingFilterGroup(true);

    try {
      const normalizedKey = normalizeBlockKey(label);
      const blockType = normalizedKey === "price" ? "range" : "multi";
      let savedBlockId = editingBlockId ?? "";
      if (editingBlockId) {
        await api(`/api/admin/filter-groups/${encodeURIComponent(editingBlockId)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            label,
            labelI18n: { ...blockLabelI18n, es: label },
            imageUrl: blockImageUrl.trim() || null,
            taxonomyType: blockTaxonomyType,
            isPublicVisible: blockIsPublicVisible,
            visibleInCard: blockVisibleInCard,
            type: blockType,
          }),
        });
        savedBlockId = editingBlockId;
      } else {
        const maxOrder = filterGroups.reduce((acc, group) => Math.max(acc, group.order ?? 0), 0);
        const createdGroup = await api<{ ok: true; group: FilterGroup }>("/api/admin/filters", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            key: normalizedKey,
            label,
            labelI18n: { ...blockLabelI18n, es: label },
            imageUrl: blockImageUrl.trim() || null,
            type: blockType,
            taxonomyType: blockTaxonomyType,
            isPublicVisible: blockIsPublicVisible,
            visibleInCard: blockVisibleInCard,
            order: maxOrder + 1,
          }),
        });
        savedBlockId = createdGroup.group.id;
      }

      if (!editingBlockId && savedBlockId && blockCategoryDrafts.length) {
        const normalizedDrafts = blockCategoryDrafts.map((draft) => ({
          ...draft,
          visibleInCard: blockVisibleInCard ? draft.visibleInCard : false,
        }));
        const draftById = new Map(normalizedDrafts.map((draft) => [draft.id, draft]));
        const draftIdsByParent = new Map<string, string[]>();
        normalizedDrafts.forEach((draft) => {
          const key = draft.parentDraftId || "__root__";
          draftIdsByParent.set(key, [...(draftIdsByParent.get(key) ?? []), draft.id]);
        });
        const createdCategoryIdByDraftId = new Map<string, string>();
        const createdTaxonomyTypeByDraftId = new Map<string, string>();
        const createdFilterOptionIdByDraftId = new Map<string, string>();
        const siblingValuesByParent = new Map<string, Set<string>>();
        const pendingDraftIds = new Set(blockCategoryDrafts.map((draft) => draft.id));
        const isPriceBlock = normalizedKey === "price";

        for (let guard = 0; guard < 200 && pendingDraftIds.size > 0; guard += 1) {
          let progressed = false;
          for (const draftId of Array.from(pendingDraftIds)) {
            const draft = draftById.get(draftId);
            if (!draft) {
              pendingDraftIds.delete(draftId);
              continue;
            }
            const baseDescription = firstNonEmpty(draft.nameI18n.es);
            if (!baseDescription) {
              pendingDraftIds.delete(draftId);
              continue;
            }
            const parentDraftId = draft.parentDraftId || "";
            if (parentDraftId && !createdCategoryIdByDraftId.has(parentDraftId)) continue;

            const parentId = parentDraftId ? (createdCategoryIdByDraftId.get(parentDraftId) ?? null) : null;
            const siblingKey = parentDraftId || "__root__";
            const siblingDraftIds = draftIdsByParent.get(siblingKey) ?? [];
            const order = Math.max(0, siblingDraftIds.indexOf(draftId));
            const normalizedDraftTaxonomy = normalizeTaxonomyTypeAlias(draft.taxonomyType || "");
            const inheritedTaxonomy = parentDraftId
              ? createdTaxonomyTypeByDraftId.get(parentDraftId) || blockTaxonomyType || "categoria"
              : blockTaxonomyType || "categoria";
            const taxonomyType = ["inherit", "default", "predeterminado", ""].includes(normalizedDraftTaxonomy)
              ? inheritedTaxonomy
              : normalizedDraftTaxonomy;

            const createdCategory = await api<{ ok: true; item: Category }>("/api/admin/categories", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                description: baseDescription,
                descriptionI18n: { ...draft.nameI18n, es: baseDescription },
                taxonomyType,
                parentId,
                blockId: savedBlockId,
                order,
                isPublicVisible: draft.isPublicVisible,
                isPrimaryCategory: draft.isPrimaryCategory,
                visibleInCard: draft.visibleInCard,
                iconImageUrl: draft.visibleInCard ? draft.iconImageUrl.trim() || null : null,
                cardImageUrl: draft.visibleInCard ? draft.cardImageUrl.trim() || null : null,
              }),
            });

            createdCategoryIdByDraftId.set(draftId, createdCategory.item.id);
            createdTaxonomyTypeByDraftId.set(draftId, taxonomyType);

            if (!isPriceBlock) {
              const parentOptionId = parentDraftId ? (createdFilterOptionIdByDraftId.get(parentDraftId) ?? "") : "";
              const optSiblingKey = parentOptionId || "__root__";
              if (!siblingValuesByParent.has(optSiblingKey)) siblingValuesByParent.set(optSiblingKey, new Set());
              const siblingValues = siblingValuesByParent.get(optSiblingKey)!;
              const fallback = Date.now().toString(36);
              const baseValue = slugifyFilterValue(baseDescription) || `opt-${fallback}`;
              let value = baseValue;
              let suffix = 2;
              while (siblingValues.has(value.toLowerCase())) {
                value = `${baseValue}-${suffix}`;
                suffix += 1;
              }
              siblingValues.add(value.toLowerCase());

              const createdOption = await api<{ ok: true; option: FilterOption }>("/api/admin/filter-options", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  groupId: savedBlockId,
                  label: baseDescription,
                  labelI18n: { ...draft.nameI18n, es: baseDescription },
                  value,
                  parentId: parentOptionId || null,
                }),
              });
              createdFilterOptionIdByDraftId.set(draftId, createdOption.option.id);
            }

            pendingDraftIds.delete(draftId);
            progressed = true;
          }
          if (!progressed) break;
        }
      }

      setBlockLabelI18n({ es: "" });
      setBlockImageUrl("");
      setBlockTaxonomyType("categoria");
      setBlockIsPublicVisible(true);
      setBlockVisibleInCard(false);
      setBlockCategoryDrafts([]);
      setEditingBlockId(null);
      setShowCategoryModal(false);
      await refreshResources(["categories", "filters", "publications", "travelServices"]);
    } catch (error) {
      setBlockError(error instanceof Error ? error.message : "No se pudo guardar el bloque.");
    } finally {
      setSavingFilterGroup(false);
      filterGroupLockRef.current = false;
    }
  }

  async function deleteCategory(id: string) {
    const category = categories.find((item) => item.id === id);
    const name = category?.description ? `"${category.description}"` : "esta categoría";
    setConfirmDeleteModal({
      isOpen: true,
      title: "Eliminar categoría",
      message: `¿Seguro que querés eliminar la categoría ${name}? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        await api(`/api/admin/categories/${encodeURIComponent(id)}`, { method: "DELETE" });
        await refreshResources(["categories", "filters", "publications", "travelServices"]);
      },
    });
  }

  async function deleteFilterGroup(id: string) {
    const block = filterGroups.find((group) => group.id === id);
    if (block?.key === "price") {
      window.alert("El bloque Precio es obligatorio y no se puede eliminar.");
      return;
    }
    const name = block?.label ? `"${block.label}"` : "este bloque";
    setConfirmDeleteModal({
      isOpen: true,
      title: "Eliminar bloque",
      message: `¿Seguro que querés eliminar el bloque ${name}? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        await api(`/api/admin/filters?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        await refreshResources(["categories", "filters", "publications", "travelServices"]);
      },
    });
  }

  async function deleteFilterOption(id: string) {
    setConfirmDeleteModal({
      isOpen: true,
      title: "Eliminar opción de filtro",
      message: "¿Seguro que querés eliminar esta opción de filtro? Esta acción no se puede deshacer.",
      onConfirm: async () => {
        await api(`/api/admin/filter-options?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        await refreshResources(["categories", "filters", "publications", "travelServices"]);
      },
    });
  }

  const openCreateCategoryModal = (parentId = "", blockId = "") => {
    const shouldStartAsPrimaryCategory = Boolean(
      blockId &&
        !parentId &&
        categories.some(
          (category) => category.blockId === blockId && (category.visibleInCard ?? category.isPrimaryCategory) === true,
        ),
    );
    setCategoryModalMode("category");
    setCatError("");
    setEditingCategoryId(null);
    setEditingBlockId(null);
    setCatParentId(parentId);
    setCatBlockId(blockId);
    setCatTaxonomyType("inherit");
    setCatI18n({ es: "", en: "", pt: "", it: "" });
    setCatPriceMin("");
    setCatPriceMax("");
    setCatPriceCurrency("ARS");
    setCatIsPublicVisible(true);
    setCatIsPrimaryCategory(shouldStartAsPrimaryCategory);
    setCatIconImageUrl("");
    setCatCardImageUrl("");
    setCatIconImageTouched(false);
    setCatCardImageTouched(false);
    setShowCategoryModal(true);
  };

  const openCreateBlockModal = () => {
    setCategoryModalMode("block");
    setEditingCategoryId(null);
    setEditingBlockId(null);
    setBlockError("");
    setBlockLabelI18n({ es: "", en: "", pt: "", it: "" });
    setBlockImageUrl("");
    setBlockTaxonomyType("categoria");
    setBlockIsPublicVisible(true);
    setBlockVisibleInCard(false);
    setBlockCategoryDrafts([]);
    setShowCategoryModal(true);
  };

  const openEditCategoryModal = (category: Category) => {
    editingCategoryVersionRef.current = category.updatedAt ?? null;
    setCategoryModalMode("category");
    setEditingCategoryId(category.id);
    setEditingBlockId(null);
    setCatParentId(category.parentId ?? "");
    setCatBlockId(category.blockId ?? "");
    setCatTaxonomyType(category.taxonomyType || "inherit");
    setCatI18n((category.descriptionI18n as I18nRecord) ?? { es: category.description });
    setCatPriceMin("");
    setCatPriceMax("");
    setCatPriceCurrency("ARS");
    setCatIsPublicVisible(category.isPublicVisible !== false);
    setCatIsPrimaryCategory(category.isPrimaryCategory === true);
    setCatIconImageUrl(category.iconImageUrl ?? "");
    setCatCardImageUrl(category.cardImageUrl ?? "");
    setCatIconImageTouched(false);
    setCatCardImageTouched(false);
    setShowCategoryModal(true);
  };

  const openEditBlockModal = (group: FilterGroup) => {
    setCategoryModalMode("block");
    setEditingBlockId(group.id);
    setEditingCategoryId(null);
    setBlockLang("es");
    const nextBlockLabelI18n = {
      es: "",
      en: "",
      pt: "",
      it: "",
      ...((group.labelI18n as I18nRecord) ?? { es: group.label }),
    };
    const rawSpanishLabel = String(nextBlockLabelI18n.es || group.label || "").trim();
    const taxonomyAlias = normalizeTaxonomyTypeAlias(group.taxonomyType ?? "categoria");
    if (normalizeComparable(rawSpanishLabel) === normalizeComparable(taxonomyAlias)) {
      nextBlockLabelI18n.es = formatAdminTaxonomyTypeLabel(taxonomyAlias);
    }
    setBlockLabelI18n(nextBlockLabelI18n);
    setBlockImageUrl(group.imageUrl ?? "");
    setBlockTaxonomyType(group.taxonomyType ?? "categoria");
    setBlockIsPublicVisible(group.isPublicVisible !== false);
    setBlockVisibleInCard(group.visibleInCard === true);
    setBlockCategoryDrafts([]);
    setShowCategoryModal(true);
  };

  if (isResourceFailed("categories") || isResourceFailed("filters")) return null;

  return (
    <div className="grid gap-8">
      <section className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {renderLangTabs(catLang, setCatLang)}
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <button
                type="button"
                onClick={openCreateBlockModal}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                Nuevo bloque
              </button>
              <button
                type="button"
                onClick={() => openCreateCategoryModal()}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                Nueva categoría
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-4 sm:px-5">
              <h3 className="text-sm font-semibold text-slate-700">Árbol de bloques y categorías</h3>
              <span className="text-xs text-slate-400">
                {categoryBlocks.length} bloques · {categories.length} categorías
              </span>
            </div>

            {!categoryBlocks.length ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">No hay bloques todavía.</div>
            ) : (
              <div className="space-y-4 px-2 py-3 sm:px-4 sm:py-4">
                {categoryBlocks.map((block, blockIndex) => {
                  const rootsInBlock = rootCategoriesByBlock.get(block.id) ?? [];
                  const optionRoots = (block.options ?? [])
                    .filter((option) => !option.parentId)
                    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
                  const optionChildrenByParent = new Map<string, FilterOption[]>();
                  (block.options ?? []).forEach((option) => {
                    if (!option.parentId) return;
                    optionChildrenByParent.set(option.parentId, [
                      ...(optionChildrenByParent.get(option.parentId) ?? []),
                      option,
                    ]);
                  });
                  optionChildrenByParent.forEach((arr, key) => {
                    optionChildrenByParent.set(
                      key,
                      [...arr].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
                    );
                  });
                  const isBlockOpen = expandedBlocks[block.id] ?? false;
                  const hasBlockContent = rootsInBlock.length > 0 || optionRoots.length > 0;
                  const isBlockVisibleOnCard = block.visibleInCard === true;

                  return (
                    <div key={block.id} className="rounded-2xl border border-slate-100 bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-3 py-3 sm:px-4">
                        <button
                          type="button"
                          onClick={() => hasBlockContent && setExpandedBlocks((prev) => ({ ...prev, [block.id]: !isBlockOpen }))}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span className="flex h-5 w-5 items-center justify-center text-slate-400">
                            {hasBlockContent ? (
                              isBlockOpen ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )
                            ) : (
                              <span className="h-4 w-4" />
                            )}
                          </span>
                          <span>
                            <p className="text-sm font-semibold text-slate-900">
                              {formatAdminBlockLabel(
                                pickI18nText(block.labelI18n ?? null, catLang, block.label),
                                block.taxonomyType ?? "categoria",
                              )}
                            </p>
                            <p className="text-xs text-slate-500">
                              Tipo de filtro: {formatAdminTaxonomyTypeLabel(block.taxonomyType ?? "categoria")}
                            </p>
                            {block.isPublicVisible === false ? (
                              <p className="mt-1 text-xs font-medium text-amber-600">Este bloque es invisible</p>
                            ) : null}
                            {isBlockVisibleOnCard ? (
                              <p className="mt-1 text-xs font-semibold text-indigo-600">Visible en tarjeta</p>
                            ) : null}
                          </span>
                        </button>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => moveFilterGroup(block.id, -1)}
                            disabled={blockIndex === 0}
                            title="Subir bloque"
                            aria-label="Subir bloque"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveFilterGroup(block.id, 1)}
                            disabled={blockIndex === categoryBlocks.length - 1}
                            title="Bajar bloque"
                            aria-label="Bajar bloque"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditBlockModal(block)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteFilterGroup(block.id)}
                            disabled={block.key === "price"}
                            className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => openCreateCategoryModal("", block.id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            + Categoría
                          </button>
                        </div>
                      </div>

                      {isBlockOpen
                        ? (() => {
                            const normalizeTreeLabel = (value: string) => normalizeBlockKey(value || "").trim();
                            const rootNames = new Set(
                              rootsInBlock.map((root) =>
                                normalizeTreeLabel(pickI18nText(root.descriptionI18n ?? null, catLang, root.description)),
                              ),
                            );
                            const fallbackOptionRoots = optionRoots.filter((option) => {
                              const optionName = normalizeTreeLabel(
                                pickI18nText(option.labelI18n ?? null, catLang, option.label),
                              );
                              return !rootNames.has(optionName);
                            });

                            if (!rootsInBlock.length && !fallbackOptionRoots.length) {
                              return <div className="px-4 py-4 text-xs text-slate-500">Sin categorías en este bloque.</div>;
                            }

                            return (
                              <div className="divide-y divide-slate-50">
                                {rootsInBlock.map((root) => {
                                  const children = childrenBy.get(root.id) ?? [];
                                  const rootIndex = rootsInBlock.findIndex((category) => category.id === root.id);
                                  const rootName = normalizeTreeLabel(
                                    pickI18nText(root.descriptionI18n ?? null, catLang, root.description),
                                  );
                                  const matchingOptionRoot = optionRoots.find(
                                    (option) =>
                                      normalizeTreeLabel(pickI18nText(option.labelI18n ?? null, catLang, option.label)) ===
                                      rootName,
                                  );
                                  const fallbackChildren = (
                                    matchingOptionRoot ? (optionChildrenByParent.get(matchingOptionRoot.id) ?? []) : []
                                  ).filter((optionChild) => {
                                    const optionChildName = normalizeTreeLabel(
                                      pickI18nText(optionChild.labelI18n ?? null, catLang, optionChild.label),
                                    );
                                    return !children.some(
                                      (categoryChild) =>
                                        normalizeTreeLabel(
                                          pickI18nText(categoryChild.descriptionI18n ?? null, catLang, categoryChild.description),
                                        ) === optionChildName,
                                    );
                                  });
                                  const isOpen = expandedCategories[root.id] ?? false;
                                  const hasChildren = children.length > 0 || fallbackChildren.length > 0;

                                  return (
                                    <div key={root.id}>
                                      <div className="group flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            hasChildren && setExpandedCategories((prev) => ({ ...prev, [root.id]: !isOpen }))
                                          }
                                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                        >
                                          <span className="flex h-5 w-5 items-center justify-center text-slate-400 hover:text-slate-600">
                                            {hasChildren ? (
                                              isOpen ? (
                                                <ChevronDown className="h-4 w-4" />
                                              ) : (
                                                <ChevronRight className="h-4 w-4" />
                                              )
                                            ) : (
                                              <span className="h-4 w-4" />
                                            )}
                                          </span>
                                          <span className="min-w-0 flex-1">
                                            <p className="text-sm font-semibold text-slate-900">
                                              {pickI18nText(root.descriptionI18n ?? null, catLang, root.description)}
                                              {root.isPrimaryCategory ? (
                                                <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">
                                                  Principal
                                                </span>
                                              ) : null}
                                            </p>
                                            {root.isPublicVisible === false ? (
                                              <p className="mt-1 text-xs font-medium text-amber-600">
                                                Esta categoría es invisible
                                              </p>
                                            ) : null}
                                            {getCategoryCustomTaxonomyNotice(root) ? (
                                              <p className="mt-1 text-xs font-medium text-indigo-600">
                                                {getCategoryCustomTaxonomyNotice(root)}
                                              </p>
                                            ) : null}
                                          </span>
                                        </button>
                                        <div className="flex flex-wrap items-center justify-end gap-2">
                                          <button
                                            type="button"
                                            onClick={() => moveCategory(root.id, -1)}
                                            disabled={rootIndex === 0}
                                            title="Subir categoría"
                                            aria-label="Subir categoría"
                                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"
                                          >
                                            <ArrowUp className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => moveCategory(root.id, 1)}
                                            disabled={rootIndex === rootsInBlock.length - 1}
                                            title="Bajar categoría"
                                            aria-label="Bajar categoría"
                                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"
                                          >
                                            <ArrowDown className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => openCreateCategoryModal(root.id, block.id)}
                                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                                          >
                                            + Sub
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => openEditCategoryModal(root)}
                                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                                          >
                                            Editar
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => deleteCategory(root.id)}
                                            className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                                          >
                                            Eliminar
                                          </button>
                                        </div>
                                      </div>

                                      {isOpen ? (
                                        <>
                                          {children.map((child, childIndex) => (
                                            <div
                                              key={child.id}
                                              className="group flex items-center gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 pl-14 hover:bg-slate-50"
                                            >
                                              <div className="h-px w-4 bg-slate-200" />
                                              <div className="min-w-0 flex-1">
                                                <div className="text-sm font-medium text-slate-800">
                                                  {pickI18nText(child.descriptionI18n ?? null, catLang, child.description)}
                                                  {child.isPrimaryCategory ? (
                                                    <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">
                                                      Principal
                                                    </span>
                                                  ) : null}
                                                </div>
                                                {child.isPublicVisible === false ? (
                                                  <div className="mt-1 text-xs font-medium text-amber-600">
                                                    Esta categoría es invisible
                                                  </div>
                                                ) : null}
                                                {getCategoryCustomTaxonomyNotice(child) ? (
                                                  <div className="mt-1 text-xs font-medium text-indigo-600">
                                                    {getCategoryCustomTaxonomyNotice(child)}
                                                  </div>
                                                ) : null}
                                              </div>
                                              <div className="flex flex-wrap items-center justify-end gap-2">
                                                <button
                                                  type="button"
                                                  onClick={() => moveCategory(child.id, -1)}
                                                  disabled={childIndex === 0}
                                                  title="Subir subcategoría"
                                                  aria-label="Subir subcategoría"
                                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"
                                                >
                                                  <ArrowUp className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => moveCategory(child.id, 1)}
                                                  disabled={childIndex === children.length - 1}
                                                  title="Bajar subcategoría"
                                                  aria-label="Bajar subcategoría"
                                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"
                                                >
                                                  <ArrowDown className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => openEditCategoryModal(child)}
                                                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-white"
                                                >
                                                  Editar
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => deleteCategory(child.id)}
                                                  className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                                                >
                                                  Eliminar
                                                </button>
                                              </div>
                                            </div>
                                          ))}

                                          {fallbackChildren.map((optionChild) => (
                                            <div
                                              key={optionChild.id}
                                              className="group flex items-center gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 pl-14 hover:bg-slate-50"
                                            >
                                              <div className="h-px w-4 bg-slate-200" />
                                              <div className="min-w-0 flex-1">
                                                <div className="text-sm font-medium text-slate-800">
                                                  {pickI18nText(optionChild.labelI18n ?? null, catLang, optionChild.label)}
                                                </div>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => deleteFilterOption(optionChild.id)}
                                                className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                                              >
                                                Eliminar
                                              </button>
                                            </div>
                                          ))}
                                        </>
                                      ) : null}
                                    </div>
                                  );
                                })}

                                {fallbackOptionRoots.map((rootOption) => {
                                  const children = optionChildrenByParent.get(rootOption.id) ?? [];
                                  const optionStateKey = `option-${rootOption.id}`;
                                  const isOptionOpen = expandedCategories[optionStateKey] ?? false;
                                  return (
                                    <div key={rootOption.id}>
                                      <div className="group flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            children.length &&
                                            setExpandedCategories((prev) => ({ ...prev, [optionStateKey]: !isOptionOpen }))
                                          }
                                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                        >
                                          <span className="flex h-5 w-5 items-center justify-center text-slate-400">
                                            {children.length ? (
                                              isOptionOpen ? (
                                                <ChevronDown className="h-4 w-4" />
                                              ) : (
                                                <ChevronRight className="h-4 w-4" />
                                              )
                                            ) : (
                                              <span className="h-4 w-4" />
                                            )}
                                          </span>
                                          <span className="min-w-0 flex-1">
                                            <p className="text-sm font-semibold text-slate-900">
                                              {pickI18nText(rootOption.labelI18n ?? null, catLang, rootOption.label)}
                                            </p>
                                          </span>
                                        </button>
                                        <div className="flex flex-wrap items-center justify-end gap-2">
                                          <button
                                            type="button"
                                            onClick={() => deleteFilterOption(rootOption.id)}
                                            className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                                          >
                                            Eliminar
                                          </button>
                                        </div>
                                      </div>
                                      {isOptionOpen
                                        ? children.map((child) => (
                                            <div
                                              key={child.id}
                                              className="group flex items-center gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 pl-14 hover:bg-slate-50"
                                            >
                                              <div className="h-px w-4 bg-slate-200" />
                                              <div className="min-w-0 flex-1">
                                                <div className="text-sm font-medium text-slate-800">
                                                  {pickI18nText(child.labelI18n ?? null, catLang, child.label)}
                                                </div>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => deleteFilterOption(child.id)}
                                                className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                                              >
                                                Eliminar
                                              </button>
                                            </div>
                                          ))
                                        : null}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()
                        : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {showCategoryModal ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-3 py-4 sm:px-4 sm:py-8">
            <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-3 shadow-2xl sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setCategoryModalMode("category")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${categoryModalMode === "category" ? "bg-white text-slate-900 shadow" : "text-slate-500"}`}
                  >
                    Categoría
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryModalMode("block")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${categoryModalMode === "block" ? "bg-white text-slate-900 shadow" : "text-slate-500"}`}
                  >
                    Bloque
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {categoryModalMode === "category" ? (
                <div className="space-y-4">
                  <h3 className="text-2xl font-semibold text-slate-900">
                    {editingCategoryId ? "Editar categoría" : catParentId ? "Nueva subcategoría" : "Nueva categoría"}
                  </h3>
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">
                      Nombre (multilenguaje)
                    </label>
                    <div className="space-y-2">
                      {LANGS.map((lang) => (
                        <div key={lang} className="flex items-center gap-2">
                          <span className="w-6 text-xs font-bold uppercase text-slate-400">{lang}</span>
                          <input
                            value={catI18n[lang] ?? ""}
                            onChange={(e) => setCatI18n((prev) => ({ ...prev, [lang]: e.target.value }))}
                            className="h-11 flex-1 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300"
                            placeholder={`Nombre en ${lang.toUpperCase()}`}
                          />
                        </div>
                      ))}
                    </div>
                    {catError ? <p className="mt-2 text-xs text-red-500">{catError}</p> : null}
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">Bloque</label>
                    <select
                      value={catBlockId}
                      onChange={(e) => setCatBlockId(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300"
                      disabled={Boolean(catParentId)}
                    >
                      <option value="">Seleccionar bloque</option>
                      {categoryBlocks.map((block) => (
                        <option key={block.id} value={block.id}>
                          {formatAdminBlockLabel(
                            pickI18nText(block.labelI18n ?? null, catLang, block.label),
                            block.taxonomyType ?? "categoria",
                          )}
                        </option>
                      ))}
                    </select>
                  </div>

                  {showCategoryParentSelector ? (
                    <div>
                      <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">
                        Categoría padre
                      </label>
                      <select
                        value={catParentId}
                        onChange={(e) => setCatParentId(e.target.value)}
                        className="h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300"
                      >
                        <option value="">(Ninguna, categoría raíz)</option>
                        {roots
                          .filter((root) => (!catBlockId ? true : root.blockId === catBlockId))
                          .map((root) => (
                            <option key={root.id} value={root.id}>
                              {pickI18nText(root.descriptionI18n ?? null, catLang, root.description)}
                            </option>
                          ))}
                      </select>
                    </div>
                  ) : null}

                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">
                      Tipo de filtro
                    </label>
                    <select
                      value={catTaxonomyType}
                      onChange={(e) => setCatTaxonomyType(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300"
                    >
                      <option value="inherit">Predeterminado (hereda el tipo de filtro del padre)</option>
                      <option value="categoria">Categoría</option>
                      <option value="prestacion">Prestación</option>
                      <option value="idiomas">Idiomas</option>
                      <option value="modalidad">Modalidad</option>
                      <option value="actividad">Actividad</option>
                      <option value="tipos">Tipos</option>
                    </select>
                  </div>

                  <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={catIsPublicVisible}
                      onChange={(e) => setCatIsPublicVisible(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                    />
                    <span>Visible al público</span>
                  </label>
                  <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={catIsPrimaryCategory}
                      onChange={(e) => setCatIsPrimaryCategory(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                    />
                    <span>Esta categoría es principal (buscador de inicio)</span>
                  </label>

                  {catIsPrimaryCategory ? (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <label className="block text-xs font-semibold uppercase tracking-widest text-slate-500">
                        Ícono de categoría principal (opcional)
                      </label>
                      <input
                        value={catIconImageUrl.startsWith("data:image/") ? "" : catIconImageUrl}
                        onChange={(e) => {
                          setCatIconImageTouched(true);
                          setCatIconImageUrl(e.target.value);
                        }}
                        className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                        placeholder="URL de ícono (opcional)"
                      />
                      <input
                        type="file"
                        accept={IMAGE_FILE_ACCEPT}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void fileToUploadAsset(file)
                            .then((asset) => {
                              setCatIconImageTouched(true);
                              setCatIconImageUrl(asset.url);
                            })
                            .catch(() => null);
                          e.currentTarget.value = "";
                        }}
                        className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-600"
                      />
                      {catIconImageUrl ? (
                        <div className="flex items-center gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={catIconImageUrl}
                            alt="Preview ícono de categoría"
                            className="h-16 w-16 rounded-lg border border-slate-200 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setCatIconImageTouched(true);
                              setCatIconImageUrl("");
                            }}
                            className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                          >
                            Eliminar
                          </button>
                        </div>
                      ) : null}
                      <p className="text-[11px] text-slate-500">
                        Este ícono se muestra junto al nombre en los buscadores de categorías principales.
                      </p>
                      <label className="mt-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">
                        Imagen de card principal (opcional)
                      </label>
                      <input
                        value={catCardImageUrl.startsWith("data:image/") ? "" : catCardImageUrl}
                        onChange={(e) => {
                          setCatCardImageTouched(true);
                          setCatCardImageUrl(e.target.value);
                        }}
                        className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                        placeholder="URL de imagen para card (opcional)"
                      />
                      <input
                        type="file"
                        accept={IMAGE_FILE_ACCEPT}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void fileToUploadAsset(file)
                            .then((asset) => {
                              setCatCardImageTouched(true);
                              setCatCardImageUrl(asset.url);
                            })
                            .catch(() => null);
                          e.currentTarget.value = "";
                        }}
                        className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-600"
                      />
                      {catCardImageUrl ? (
                        <div className="space-y-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={catCardImageUrl}
                            alt="Preview imagen de card principal"
                            className="h-20 w-full rounded-lg border border-slate-200 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setCatCardImageTouched(true);
                              setCatCardImageUrl("");
                            }}
                            className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                          >
                            Eliminar
                          </button>
                        </div>
                      ) : null}
                      <p className="text-[11px] text-slate-500">
                        Esta imagen se usa como fondo en las cards del bloque &quot;Categorías con propósito&quot;.
                      </p>
                    </div>
                  ) : null}

                  {(() => {
                    const block = catBlockId ? filterGroupById.get(catBlockId) : null;
                    const isPriceBlock = block?.key === "price";
                    if (!isPriceBlock || editingCategoryId) return null;
                    return (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">
                          Rango de precio para filtros
                        </label>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            value={catPriceMin}
                            onChange={(e) => setCatPriceMin(e.target.value.replace(/[^0-9]/g, ""))}
                            placeholder="Mínimo"
                            className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                          />
                          <input
                            value={catPriceMax}
                            onChange={(e) => setCatPriceMax(e.target.value.replace(/[^0-9]/g, ""))}
                            placeholder="Máximo"
                            className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                          />
                        </div>
                        <div className="mt-2">
                          <select
                            value={catPriceCurrency}
                            onChange={(e) => setCatPriceCurrency(e.target.value)}
                            className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                          >
                            <option value="ARS">ARS</option>
                            <option value="USD">USD</option>
                            <option value="EUR">EUR</option>
                            <option value="BRL">BRL</option>
                            <option value="JPY">JPY</option>
                            <option value="GBP">GBP</option>
                          </select>
                        </div>
                        <p className="mt-2 text-xs text-slate-500">
                          Al crear la categoría, también se agregará una opción de rango de precio y la moneda al bloque &quot;price&quot;.
                        </p>
                      </div>
                    );
                  })()}

                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowCategoryModal(false)}
                      className="h-10 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={addCategory}
                      disabled={savingCategory}
                      className="h-10 rounded-xl bg-indigo-500 px-5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-60"
                    >
                      {savingCategory ? "Guardando..." : editingCategoryId ? "Actualizar categoría" : "Crear categoría"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <h3 className="text-2xl font-semibold text-slate-900">{editingBlockId ? "Editar título" : "Nuevo título"}</h3>
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">
                      Título del bloque (multilenguaje)
                    </label>
                    {renderLangTabs(blockLang, setBlockLang)}
                    <input
                      value={blockLabelI18n[blockLang] ?? ""}
                      onChange={(e) => setBlockLabelI18n((prev) => ({ ...prev, [blockLang]: e.target.value }))}
                      className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300"
                      placeholder="Título del bloque"
                    />
                    {blockError ? <p className="mt-2 text-xs text-red-500">{blockError}</p> : null}
                  </div>
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">
                      Tipo de filtro
                    </label>
                    <select
                      value={blockTaxonomyType}
                      onChange={(e) => setBlockTaxonomyType(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300"
                    >
                      <option value="categoria">Categoría</option>
                      <option value="prestacion">Prestación</option>
                      <option value="idiomas">Idiomas</option>
                      <option value="modalidad">Modalidad</option>
                      <option value="actividad">Actividad</option>
                      <option value="tipos">Tipos</option>
                    </select>
                  </div>

                  <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={blockIsPublicVisible}
                      onChange={(e) => setBlockIsPublicVisible(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                    />
                    <span>Visible al público</span>
                  </label>
                  <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={blockVisibleInCard}
                      onChange={(e) => setBlockVisibleInCard(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                    />
                    <span>Visible en la tarjeta (aplica al bloque completo)</span>
                  </label>

                  {!editingBlockId ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                            Categorías iniciales del título
                          </div>
                          <div className="text-xs text-slate-500">
                            Opcional: creá categorías y subcategorías al mismo tiempo que el título.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => addBlockCategoryDraft("")}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          + Nueva categoría
                        </button>
                      </div>
                      <div className="space-y-3">
                        {blockRootDrafts.map((draft, draftIndex) => {
                          const subDrafts = blockDraftChildrenByParent.get(draft.id) ?? [];
                          return (
                            <div key={draft.id} className="rounded-xl border border-slate-200 bg-white p-3">
                              <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
                                Categoría {draftIndex + 1}
                              </div>
                              <div className="mb-2">
                                {renderLangTabs(draft.lang, (lang) =>
                                  updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, lang })),
                                )}
                              </div>
                              <div className="mb-2 grid gap-2 sm:grid-cols-[1fr_auto]">
                                <input
                                  value={draft.nameI18n[draft.lang] ?? ""}
                                  onChange={(e) =>
                                    updateBlockCategoryDraft(draft.id, (prev) => ({
                                      ...prev,
                                      nameI18n: { ...prev.nameI18n, [prev.lang]: e.target.value },
                                    }))
                                  }
                                  className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                                  placeholder={`Nombre en ${draft.lang.toUpperCase()}`}
                                />
                                <button
                                  type="button"
                                  onClick={() => removeBlockCategoryDraft(draft.id)}
                                  className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                                >
                                  Eliminar
                                </button>
                              </div>
                              <div className={`grid gap-2 ${blockVisibleInCard ? "sm:grid-cols-2" : "sm:grid-cols-1"}`}>
                                <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={draft.isPublicVisible}
                                    onChange={(e) =>
                                      updateBlockCategoryDraft(draft.id, (prev) => ({
                                        ...prev,
                                        isPublicVisible: e.target.checked,
                                      }))
                                    }
                                    className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                  />
                                  Visible al público
                                </label>
                                {blockVisibleInCard ? (
                                  <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                    <input
                                      type="checkbox"
                                      checked={draft.visibleInCard}
                                      onChange={(e) =>
                                        updateBlockCategoryDraft(draft.id, (prev) => ({
                                          ...prev,
                                          visibleInCard: e.target.checked,
                                        }))
                                      }
                                      className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                    />
                                    Visible en la tarjeta
                                  </label>
                                ) : null}
                              </div>
                              <label className="mt-2 flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={draft.isPrimaryCategory}
                                  onChange={(e) =>
                                    updateBlockCategoryDraft(draft.id, (prev) => ({
                                      ...prev,
                                      isPrimaryCategory: e.target.checked,
                                    }))
                                  }
                                  className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                />
                                Categoría principal del bloque
                              </label>
                              {draft.visibleInCard ? (
                                <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                                  <label className="block text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                                    Ícono de categoría principal (opcional)
                                  </label>
                                  <input
                                    value={draft.iconImageUrl}
                                    onChange={(e) =>
                                      updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, iconImageUrl: e.target.value }))
                                    }
                                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                    placeholder="URL del ícono"
                                  />
                                  <input
                                    type="file"
                                    accept={IMAGE_FILE_ACCEPT}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      void fileToUploadAsset(file)
                                        .then((asset) =>
                                          updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, iconImageUrl: asset.url })),
                                        )
                                        .catch(() => null);
                                      e.currentTarget.value = "";
                                    }}
                                    className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-white file:px-2 file:py-1 file:text-xs file:font-semibold file:text-slate-600"
                                  />
                                  {draft.iconImageUrl ? (
                                    <div className="flex items-center gap-2">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={draft.iconImageUrl}
                                        alt="Preview ícono categoría principal"
                                        className="h-10 w-10 rounded border border-slate-200 object-cover"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, iconImageUrl: "" }))
                                        }
                                        className="rounded-lg border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                                      >
                                        Eliminar
                                      </button>
                                    </div>
                                  ) : null}
                                  <label className="block text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                                    Imagen de card principal (opcional)
                                  </label>
                                  <input
                                    value={draft.cardImageUrl}
                                    onChange={(e) =>
                                      updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, cardImageUrl: e.target.value }))
                                    }
                                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                    placeholder="URL de imagen de card"
                                  />
                                  <input
                                    type="file"
                                    accept={IMAGE_FILE_ACCEPT}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      void fileToUploadAsset(file)
                                        .then((asset) =>
                                          updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, cardImageUrl: asset.url })),
                                        )
                                        .catch(() => null);
                                      e.currentTarget.value = "";
                                    }}
                                    className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-white file:px-2 file:py-1 file:text-xs file:font-semibold file:text-slate-600"
                                  />
                                  {draft.cardImageUrl ? (
                                    <div className="space-y-2">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={draft.cardImageUrl}
                                        alt="Preview imagen card principal"
                                        className="h-16 w-full rounded border border-slate-200 object-cover"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, cardImageUrl: "" }))
                                        }
                                        className="rounded-lg border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                                      >
                                        Eliminar
                                      </button>
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}
                              <div className="mt-2">
                                <button
                                  type="button"
                                  onClick={() => addBlockCategoryDraft(draft.id)}
                                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  + Subcategoría
                                </button>
                              </div>
                              <div className="mt-2">
                                <select
                                  value={draft.taxonomyType}
                                  onChange={(e) =>
                                    updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, taxonomyType: e.target.value }))
                                  }
                                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                >
                                  <option value="inherit">Predeterminado (hereda tipo de filtro del padre o del bloque)</option>
                                  <option value="categoria">categoria</option>
                                  <option value="prestacion">prestacion</option>
                                  <option value="idiomas">idiomas</option>
                                  <option value="modalidad">modalidad</option>
                                  <option value="actividad">actividad</option>
                                  <option value="tipos">tipos</option>
                                </select>
                              </div>

                              {subDrafts.length ? (
                                <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                                  {subDrafts.map((subDraft, subIndex) => (
                                    <div key={subDraft.id} className="rounded-lg border border-slate-200 bg-white p-2">
                                      <div className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                                        Subcategoría {draftIndex + 1}.{subIndex + 1}
                                      </div>
                                      <div className="mb-2">
                                        {renderLangTabs(subDraft.lang, (lang) =>
                                          updateBlockCategoryDraft(subDraft.id, (prev) => ({ ...prev, lang })),
                                        )}
                                      </div>
                                      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                                        <input
                                          value={subDraft.nameI18n[subDraft.lang] ?? ""}
                                          onChange={(e) =>
                                            updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                              ...prev,
                                              nameI18n: { ...prev.nameI18n, [prev.lang]: e.target.value },
                                            }))
                                          }
                                          className="h-9 rounded-lg border border-slate-200 px-3 text-sm"
                                          placeholder={`Nombre en ${subDraft.lang.toUpperCase()}`}
                                        />
                                        <button
                                          type="button"
                                          onClick={() => removeBlockCategoryDraft(subDraft.id)}
                                          className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                                        >
                                          Eliminar
                                        </button>
                                      </div>
                                      <div
                                        className={`mt-2 grid gap-2 ${blockVisibleInCard ? "sm:grid-cols-2" : "sm:grid-cols-1"}`}
                                      >
                                        <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                          <input
                                            type="checkbox"
                                            checked={subDraft.isPublicVisible}
                                            onChange={(e) =>
                                              updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                                ...prev,
                                                isPublicVisible: e.target.checked,
                                              }))
                                            }
                                            className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                          />
                                          Visible al público
                                        </label>
                                        {blockVisibleInCard ? (
                                          <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                            <input
                                              type="checkbox"
                                              checked={subDraft.visibleInCard}
                                              onChange={(e) =>
                                                updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                                  ...prev,
                                                  visibleInCard: e.target.checked,
                                                }))
                                              }
                                              className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                            />
                                            Visible en la tarjeta
                                          </label>
                                        ) : null}
                                      </div>
                                      <label className="mt-2 flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                        <input
                                          type="checkbox"
                                          checked={subDraft.isPrimaryCategory}
                                          onChange={(e) =>
                                            updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                              ...prev,
                                              isPrimaryCategory: e.target.checked,
                                            }))
                                          }
                                          className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                        />
                                        Categoría principal del bloque
                                      </label>
                                      {subDraft.visibleInCard ? (
                                        <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                                          <label className="block text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                                            Ícono de categoría principal (opcional)
                                          </label>
                                          <input
                                            value={subDraft.iconImageUrl}
                                            onChange={(e) =>
                                              updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                                ...prev,
                                                iconImageUrl: e.target.value,
                                              }))
                                            }
                                            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                            placeholder="URL del ícono"
                                          />
                                          <input
                                            type="file"
                                            accept={IMAGE_FILE_ACCEPT}
                                            onChange={(e) => {
                                              const file = e.target.files?.[0];
                                              if (!file) return;
                                              void fileToUploadAsset(file)
                                                .then((asset) =>
                                                  updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                                    ...prev,
                                                    iconImageUrl: asset.url,
                                                  })),
                                                )
                                                .catch(() => null);
                                              e.currentTarget.value = "";
                                            }}
                                            className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-white file:px-2 file:py-1 file:text-xs file:font-semibold file:text-slate-600"
                                          />
                                          {subDraft.iconImageUrl ? (
                                            <div className="flex items-center gap-2">
                                              {/* eslint-disable-next-line @next/next/no-img-element */}
                                              <img
                                                src={subDraft.iconImageUrl}
                                                alt="Preview ícono subcategoría principal"
                                                className="h-10 w-10 rounded border border-slate-200 object-cover"
                                              />
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                                    ...prev,
                                                    iconImageUrl: "",
                                                  }))
                                                }
                                                className="rounded-lg border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                                              >
                                                Eliminar
                                              </button>
                                            </div>
                                          ) : null}
                                          <label className="block text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                                            Imagen de card principal (opcional)
                                          </label>
                                          <input
                                            value={subDraft.cardImageUrl}
                                            onChange={(e) =>
                                              updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                                ...prev,
                                                cardImageUrl: e.target.value,
                                              }))
                                            }
                                            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                            placeholder="URL de imagen de card"
                                          />
                                          <input
                                            type="file"
                                            accept={IMAGE_FILE_ACCEPT}
                                            onChange={(e) => {
                                              const file = e.target.files?.[0];
                                              if (!file) return;
                                              void fileToUploadAsset(file)
                                                .then((asset) =>
                                                  updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                                    ...prev,
                                                    cardImageUrl: asset.url,
                                                  })),
                                                )
                                                .catch(() => null);
                                              e.currentTarget.value = "";
                                            }}
                                            className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-white file:px-2 file:py-1 file:text-xs file:font-semibold file:text-slate-600"
                                          />
                                          {subDraft.cardImageUrl ? (
                                            <div className="space-y-2">
                                              {/* eslint-disable-next-line @next/next/no-img-element */}
                                              <img
                                                src={subDraft.cardImageUrl}
                                                alt="Preview imagen card subcategoría principal"
                                                className="h-16 w-full rounded border border-slate-200 object-cover"
                                              />
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                                    ...prev,
                                                    cardImageUrl: "",
                                                  }))
                                                }
                                                className="rounded-lg border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                                              >
                                                Eliminar
                                              </button>
                                            </div>
                                          ) : null}
                                        </div>
                                      ) : null}
                                      <div className="mt-2">
                                        <select
                                          value={subDraft.taxonomyType}
                                          onChange={(e) =>
                                            updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                              ...prev,
                                              taxonomyType: e.target.value,
                                            }))
                                          }
                                          className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                        >
                                          <option value="inherit">Predeterminado</option>
                                          <option value="categoria">categoria</option>
                                          <option value="prestacion">prestacion</option>
                                          <option value="idiomas">idiomas</option>
                                          <option value="modalidad">modalidad</option>
                                          <option value="actividad">actividad</option>
                                          <option value="tipos">tipos</option>
                                        </select>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                        {!blockCategoryDrafts.length ? (
                          <div className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-xs text-slate-500">
                            Sin categorías iniciales. Podés crearlas luego con <b>+ Nueva categoría</b>.
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowCategoryModal(false)}
                      className="h-10 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={saveBlockFromModal}
                      disabled={savingFilterGroup}
                      className="h-10 rounded-xl bg-indigo-500 px-5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-60"
                    >
                      {savingFilterGroup ? "Guardando..." : editingBlockId ? "Actualizar bloque" : "Crear bloque"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

