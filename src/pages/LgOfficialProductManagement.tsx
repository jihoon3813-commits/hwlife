import React, { useState, useMemo, useRef } from "react";
import {
  Plus,
  RefreshCw,
  Download,
  Upload,
  Search,
  ExternalLink,
  Eye,
  EyeOff,
  Edit,
  Copy,
  Trash2,
  GripVertical,
  LayoutGrid,
  List,
  ChevronDown,
  ChevronUp,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle2,
  X,
  CreditCard,
  History,
  Sparkles,
  ArrowUp,
  ArrowDown,
  FolderPlus,
  Database,
  Globe,
  ShieldAlert,
} from "lucide-react";
import { useQuery, useMutation, useAction } from "convex/react";
import * as XLSX from "xlsx";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import {
  calcHyowonFee,
  safeCalcHyowonFee,
  compareOfficialTotals,
  formatKrw,
  formatDigitsWithCommas,
  parseDigitsNumber,
} from "../utils/lgOfficialPricing";
import LgOfficialCardsTab from "../components/LgOfficialCardsTab";
import LgOfficialSyncTab from "../components/LgOfficialSyncTab";

interface LgOfficialProductManagementProps {
  adminToken?: string;
  userType?: string;
  title?: string;
  badgeLabel?: string;
  subtitle?: string;
  catalogApi?: any;
  syncApi?: any;
  landingPreviewUrl?: string;
  landingPreviewLabel?: string;
}

type SubTab = "products" | "cards" | "sync";

interface OptionDraft {
  months: 60 | 72;
  careCycle: string;
  careType: string;
  normalMonthly: number;
  isDefault?: boolean;
  isPopular?: boolean;
}

interface ProductDraft {
  id?: any;
  productGroupId: string;
  sku: string;
  name: string;
  brand: string;
  categoryKey: string;
  categoryName: string;
  meta: string;
  colorName: string;
  colorHex: string;
  image: string;
  officialUrl: string;
  reviewUrl: string;
  purchaseMaxBenefit: string;
  repCardKey: string;
  repCardName: string;
  repCardMinSpend: string;
  repCardDiscount: string;
  isDotcomOnly: boolean;
  isVisible: boolean;
  isOfficialVerified: boolean;
  rankStatus: string;
  options: OptionDraft[];
}

export default function LgOfficialProductManagement({
  adminToken,
  userType,
  title = "LG구독 제품관리(공홈)",
  badgeLabel = "총괄어드민 전용",
  subtitle = "기존 ‘LG구독 제품관리(/lgplus)’와 완전히 분리된 공홈 기준 전용 카탈로그 · 정상가 10% 할인(100원 미만 절사) · 제휴카드 분리 관리",
  catalogApi = api.lgOfficialCatalog,
  syncApi = api.lgOfficialSync,
  landingPreviewUrl = "/lg-members",
  landingPreviewLabel = "회원 랜딩 미리보기",
}: LgOfficialProductManagementProps) {
  const [subTab, setSubTab] = useState<SubTab>("products");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [verificationFilter, setVerificationFilter] = useState<string>("all");
  const [visibilityFilter, setVisibilityFilter] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [viewMode, setViewMode] = useState<"table" | "card">("table");
  const [pageSize, setPageSize] = useState<number>(30);
  const [page, setPage] = useState<number>(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [moveTargetCat, setMoveTargetCat] = useState<string>("");
  const [toast, setToast] = useState<{ type: "ok" | "warn"; text: string } | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isImportingSample, setIsImportingSample] = useState(false);
  const [isDeletingSample, setIsDeletingSample] = useState(false);
  const [draggingProductId, setDraggingProductId] = useState<string | null>(null);
  const [draggingCatKey, setDraggingCatKey] = useState<string | null>(null);

  // Modals
  const [editingProduct, setEditingProduct] = useState<ProductDraft | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [catModal, setCatModal] = useState<{
    open: boolean;
    key: string;
    name: string;
    icon: string;
    isDefault: boolean;
    isNew: boolean;
  } | null>(null);
  const [excelErrors, setExcelErrors] = useState<Array<{ rowNumber: number; sku: string; reason: string }> | null>(null);

  const excelInputRef = useRef<HTMLInputElement>(null);

  const token = adminToken || "";
  const overview = useQuery(
    catalogApi.adminGetOverview,
    token ? { adminToken: token } : "skip"
  ) as any;
  const categories = (useQuery(
    catalogApi.adminGetCategories,
    token ? { adminToken: token } : "skip"
  ) ?? []) as any[];
  const allProducts = (useQuery(
    catalogApi.adminListProducts,
    token
      ? {
          adminToken: token,
          categoryKey: selectedCategory,
          verificationFilter,
          visibilityFilter,
          search,
        }
      : "skip"
  ) ?? []) as any[];
  const cards = (useQuery(
    catalogApi.adminListCards,
    token ? { adminToken: token } : "skip"
  ) ?? []) as any[];
  const syncRuns = (useQuery(
    catalogApi.adminListSyncRuns,
    token ? { adminToken: token } : "skip"
  ) ?? []) as any[];
  const exclusions = (useQuery(
    catalogApi.adminGetExclusions,
    token ? { adminToken: token } : "skip"
  ) ?? []) as any[];
  const applications = (useQuery(
    catalogApi.adminListApplications,
    token ? { adminToken: token } : "skip"
  ) ?? []) as any[];

  const upsertProduct = useMutation(catalogApi.upsertProduct);
  const cloneProduct = useMutation(catalogApi.cloneProduct);
  const deleteProductWithExclusion = useMutation(catalogApi.deleteProductWithExclusion);
  const toggleVisibility = useMutation(catalogApi.toggleVisibility);
  const batchToggleVisibility = useMutation(catalogApi.batchToggleVisibility);
  const batchMoveCategory = useMutation(catalogApi.batchMoveCategory);
  const hideUnverified = useMutation(catalogApi.hideUnverified);
  const reorderProducts = useMutation(catalogApi.reorderProducts);
  const toggleFieldLock = useMutation(catalogApi.toggleFieldLock);
  const batchImportExcel = useMutation(catalogApi.batchImportExcel);
  const saveCategory = useMutation(catalogApi.saveCategory);
  const reorderCategories = useMutation(catalogApi.reorderCategories);
  const deleteCategory = useMutation(catalogApi.deleteCategory);
  const triggerManualSync = useMutation(catalogApi.triggerManualSync);
  const syncFromOfficialSite = useAction(syncApi.syncFromOfficialSite);
  const clearAllSampleProducts = useMutation(catalogApi.clearAllSampleProducts);
  const importSampleCatalog = useMutation(catalogApi.importSampleCatalog);
  const deleteSampleCatalog = useMutation(catalogApi.deleteSampleCatalog);

  const notify = (text: string, type: "ok" | "warn" = "ok") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  // All products count per category (unfiltered query only for sidebar badges when needed)
  const fullList = (useQuery(
    catalogApi.adminListProducts,
    token ? { adminToken: token } : "skip"
  ) ?? []) as any[];

  const catCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of fullList) {
      map[p.categoryKey] = (map[p.categoryKey] || 0) + 1;
    }
    return map;
  }, [fullList]);

  const pagedProducts = useMemo(() => {
    if (pageSize <= 0) return allProducts;
    const start = (page - 1) * pageSize;
    return allProducts.slice(start, start + pageSize);
  }, [allProducts, page, pageSize]);

  const totalPages = pageSize <= 0 ? 1 : Math.max(1, Math.ceil(allProducts.length / pageSize));

  if (userType !== "admin" || !adminToken) {
    return (
      <div className="adm-panel p-10 text-center">
        <ShieldAlert className="w-8 h-8 text-[#c0392b] mx-auto mb-3" />
        <h2 className="text-[16px] font-bold text-[#263d36]">총괄관리자 전용 메뉴입니다</h2>
        <p className="text-[12.5px] text-[#6a7870] mt-1">
          {title}는 서버 인증된 총괄관리자 세션에서만 접근할 수 있습니다.
        </p>
      </div>
    );
  }

  const handleTriggerSync = async (
    targetType: "products" | "cards" | "retry_failed",
    scopeLabel: string,
    categoryKey?: string
  ) => {
    setIsSyncing(true);
    try {
      if (targetType === "products" || targetType === "retry_failed") {
        notify("LG전자 공홈 베스트랭킹 및 옵션별 정상 월 구독료를 수집 중입니다... (전체 약 30~60초 소요)", "ok");
        const res = await syncFromOfficialSite({
          adminToken,
          categoryKey,
          scopeLabel,
        });
        notify(res.summary, res.status === "completed" ? "ok" : "warn");
      } else {
        const res = await triggerManualSync({ adminToken, targetType, scopeLabel });
        notify(res.summary, res.status === "completed" ? "ok" : "warn");
      }
    } catch (err: any) {
      notify(err?.message || "동기화 실행 오류", "warn");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLoadSample = async () => {
    if (
      !confirm(
        "첨부 시안(Hyowon-LG-v2)의 검수용 샘플(36제품·44모델·188옵션·9카드)을 신규 공홈 전용 테이블에만 불러옵니다.\n기존 LG구독 제품관리 데이터(/lgplus)에는 전혀 영향을 주지 않습니다. 진행할까요?"
      )
    ) {
      return;
    }
    setIsImportingSample(true);
    try {
      const sampleMod = await import("../data/lgOfficialSample.json");
      const payload = (sampleMod.default || sampleMod) as any;
      const res = await importSampleCatalog({
        adminToken,
        products: payload.products,
        cards: payload.cards,
      });
      notify(
        `샘플 불러오기 완료: 모델 신규 ${res.createdCount} / 갱신 ${res.updatedCount} / 제외유지 ${res.excludedCount} · 카드 신규 ${res.cardCreated}`
      );
    } catch (err: any) {
      notify(err?.message || "샘플 불러오기 실패", "warn");
    } finally {
      setIsImportingSample(false);
    }
  };

  const handleDeleteSample = async () => {
    if (
      !confirm(
        "불러온 시안 샘플 모델만 삭제할까요?\n실제 공홈 동기화 모델과 제휴카드 정책, 기존 LG구독 제품관리(/lgplus) 데이터는 유지됩니다."
      )
    ) {
      return;
    }
    setIsDeletingSample(true);
    try {
      const sampleMod = await import("../data/lgOfficialSample.json");
      const payload = (sampleMod.default || sampleMod) as any;
      const skus = Array.isArray(payload?.products)
        ? payload.products.map((p: any) => String(p.sku || "")).filter(Boolean)
        : [];
      const res = await deleteSampleCatalog({
        adminToken,
        skus,
      });
      notify(
        `시안 샘플 삭제 완료: ${res.deletedCount}건 삭제${
          res.skippedSynced > 0 ? ` · 실제 동기화 동일 SKU ${res.skippedSynced}건 보존` : ""
        }`
      );
    } catch (err: any) {
      notify(err?.message || "시안 샘플 삭제 실패", "warn");
    } finally {
      setIsDeletingSample(false);
    }
  };

  const openProductModal = (prod?: any) => {
    if (!prod) {
      const firstCat = categories[0];
      setEditingProduct({
        productGroupId: "",
        sku: "",
        name: "",
        brand: "LG전자",
        categoryKey: selectedCategory !== "all" ? selectedCategory : firstCat?.key || "dishwasher",
        categoryName:
          selectedCategory !== "all"
            ? categories.find((c: any) => c.key === selectedCategory)?.name || "식기세척기"
            : firstCat?.name || "식기세척기",
        meta: "",
        colorName: "기본",
        colorHex: "#8b95a1",
        image: "",
        officialUrl: "",
        reviewUrl: "",
        purchaseMaxBenefit: "",
        repCardKey: "lotte-enloca",
        repCardName: "롯데 LG구독엔로카",
        repCardMinSpend: "400,000",
        repCardDiscount: "20,000",
        isDotcomOnly: false,
        isVisible: false,
        isOfficialVerified: true,
        rankStatus: "active",
        options: [
          { months: 72, careCycle: "12개월", careType: "라이트", normalMonthly: 0, isDefault: true },
        ],
      });
      return;
    }
    setEditingProduct({
      id: prod._id,
      productGroupId: prod.productGroupId || prod.sku,
      sku: prod.sku,
      name: prod.name,
      brand: prod.brand || "LG전자",
      categoryKey: prod.categoryKey,
      categoryName: prod.categoryName,
      meta: prod.meta || "",
      colorName: prod.colorName || "기본",
      colorHex: prod.colorHex || "#8b95a1",
      image: prod.image || "",
      officialUrl: prod.officialUrl || "",
      reviewUrl: prod.reviewUrl || "",
      purchaseMaxBenefit: prod.purchaseMaxBenefit ? formatDigitsWithCommas(prod.purchaseMaxBenefit) : "",
      repCardKey: prod.repCardKey || "",
      repCardName: prod.repCardName || "",
      repCardMinSpend: prod.repCardMinSpend ? formatDigitsWithCommas(prod.repCardMinSpend) : "",
      repCardDiscount: prod.repCardDiscount ? formatDigitsWithCommas(prod.repCardDiscount) : "",
      isDotcomOnly: Boolean(prod.isDotcomOnly),
      isVisible: Boolean(prod.isVisible),
      isOfficialVerified: Boolean(prod.isOfficialVerified),
      rankStatus: prod.rankStatus || "active",
      options: (prod.options || []).map((o: any) => ({
        months: o.months === 60 ? 60 : 72,
        careCycle: o.careCycle || "-",
        careType: o.careType || "",
        normalMonthly: o.normalMonthly || 0,
        isDefault: Boolean(o.isDefault),
        isPopular: Boolean(o.isPopular),
      })),
    });
  };

  const handleSaveProduct = async () => {
    if (!editingProduct) return;
    if (!editingProduct.sku.trim() || !editingProduct.name.trim()) {
      alert("전체 모델명(SKU)과 제품명은 필수입니다.");
      return;
    }
    const validOpts = editingProduct.options.filter(
      (o) => (o.months === 60 || o.months === 72) && Number.isSafeInteger(Number(o.normalMonthly)) && Number(o.normalMonthly) > 0
    );
    if (validOpts.length === 0) {
      alert("유효한 5년(60개월) 또는 6년(72개월) 정상 월 구독료를 1개 이상 입력해 주세요.");
      return;
    }
    setSavingProduct(true);
    try {
      const purchaseNum = parseDigitsNumber(editingProduct.purchaseMaxBenefit);
      const repMinNum = parseDigitsNumber(editingProduct.repCardMinSpend);
      const repDiscNum = parseDigitsNumber(editingProduct.repCardDiscount);
      await upsertProduct({
        adminToken,
        id: editingProduct.id,
        productGroupId: editingProduct.productGroupId.trim() || editingProduct.sku.trim().toUpperCase(),
        sku: editingProduct.sku.trim().toUpperCase(),
        name: editingProduct.name.trim(),
        brand: editingProduct.brand.trim() || "LG전자",
        categoryKey: editingProduct.categoryKey,
        categoryName:
          categories.find((c: any) => c.key === editingProduct.categoryKey)?.name ||
          editingProduct.categoryName,
        meta: editingProduct.meta.trim() || undefined,
        colorName: editingProduct.colorName.trim() || "기본",
        colorHex: editingProduct.colorHex || undefined,
        image: editingProduct.image.trim(),
        officialUrl: editingProduct.officialUrl.trim() || `https://www.lge.co.kr/search/result?search=${editingProduct.sku.trim()}`,
        reviewUrl: editingProduct.reviewUrl.trim() || undefined,
        purchaseMaxBenefit: purchaseNum > 0 ? purchaseNum : null,
        repCardKey: editingProduct.repCardKey.trim() || undefined,
        repCardName: editingProduct.repCardName.trim() || undefined,
        repCardMinSpend: repMinNum > 0 ? repMinNum : undefined,
        repCardDiscount: repDiscNum > 0 ? repDiscNum : undefined,
        isDotcomOnly: editingProduct.isDotcomOnly,
        isVisible: editingProduct.isVisible,
        isOfficialVerified: editingProduct.isOfficialVerified,
        rankStatus: editingProduct.rankStatus,
        options: validOpts.map((o) => ({
          months: o.months,
          careCycle: o.careCycle.trim() || "-",
          careType: o.careType.trim(),
          normalMonthly: Number(o.normalMonthly),
          hyowonMonthly: calcHyowonFee(Number(o.normalMonthly)),
          isDefault: Boolean(o.isDefault),
          isPopular: Boolean(o.isPopular),
        })),
      });
      notify(editingProduct.id ? "제품 정보가 저장되었습니다." : "신규 제품이 등록되었습니다.");
      setEditingProduct(null);
    } catch (err: any) {
      alert(err?.message || "제품 저장 오류");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDownloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      {
        productGroupId: "684",
        sku: "DUE6GLE",
        name: "LG 디오스 오브제컬렉션 식기세척기",
        categoryKey: "dishwasher",
        categoryName: "식기세척기",
        colorName: "솔리드 그린",
        colorHex: "#5f7a6d",
        months: 72,
        careCycle: "12개월",
        careType: "라이트",
        normalMonthly: 46900,
        purchaseMaxBenefit: 1897200,
        officialUrl: "https://www.lge.co.kr/product/dishwashers/due6gle",
      },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "공홈옵션조합");
    XLSX.writeFile(wb, "LG구독_공홈_일괄등록_양식.xlsx");
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet);
      const rows = rawRows.map((r, idx) => ({
        rowNumber: idx + 2,
        productGroupId: String(r.productGroupId || r.제품군ID || r.sku || r.모델코드 || ""),
        sku: String(r.sku || r.모델코드 || "").trim().toUpperCase(),
        name: String(r.name || r.제품명 || "").trim(),
        categoryKey: String(r.categoryKey || r.카테고리키 || "water").trim(),
        categoryName: String(r.categoryName || r.카테고리 || "정수기").trim(),
        colorName: String(r.colorName || r.색상 || "기본").trim(),
        colorHex: r.colorHex ? String(r.colorHex) : undefined,
        months: Number(r.months || r.약정개월 || 0),
        careCycle: String(r.careCycle || r.케어주기 || "-").trim(),
        careType: String(r.careType || r.케어유형 || "").trim(),
        normalMonthly: Number(r.normalMonthly || r.정상월구독료 || 0),
        purchaseMaxBenefit: r.purchaseMaxBenefit ? Number(r.purchaseMaxBenefit) : null,
        officialUrl: String(r.officialUrl || r.공홈URL || "").trim(),
        image: r.image ? String(r.image) : undefined,
      }));
      const res = await batchImportExcel({ adminToken, rows });
      if (res.errors.length > 0) setExcelErrors(res.errors);
      notify(
        `엑셀 처리 완료: 신규 ${res.createdCount} / 수정 ${res.updatedCount} / 제외 ${res.excludedCount} / 오류 ${res.errors.length}`,
        res.errors.length > 0 ? "warn" : "ok"
      );
    } catch (err: any) {
      notify(err?.message || "엑셀 처리 실패", "warn");
    }
  };

  const handleMoveProductOrder = async (indexInFull: number, dir: -1 | 1) => {
    const targetIdx = indexInFull + dir;
    if (targetIdx < 0 || targetIdx >= allProducts.length) return;
    const swapped = [...allProducts];
    [swapped[indexInFull], swapped[targetIdx]] = [swapped[targetIdx], swapped[indexInFull]];
    const orders = swapped.map((item, idx) => ({ id: item._id, order: idx }));
    try {
      await reorderProducts({ adminToken, orders });
      notify("제품 순서가 저장되었습니다.");
    } catch (err: any) {
      notify(err?.message || "순서 저장 실패 — 원래 위치로 복구됩니다.", "warn");
    }
  };

  const handleDropProduct = async (targetId: string) => {
    if (!draggingProductId || draggingProductId === targetId) {
      setDraggingProductId(null);
      return;
    }
    const fromIdx = allProducts.findIndex((p) => String(p._id) === draggingProductId);
    const toIdx = allProducts.findIndex((p) => String(p._id) === targetId);
    setDraggingProductId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...allProducts];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    try {
      await reorderProducts({
        adminToken,
        orders: next.map((p, idx) => ({ id: p._id, order: idx })),
      });
      notify("드래그 순서가 저장되었습니다.");
    } catch (err: any) {
      notify(err?.message || "순서 저장 실패", "warn");
    }
  };

  const handleDropCategory = async (targetKey: string) => {
    if (!draggingCatKey || draggingCatKey === targetKey) {
      setDraggingCatKey(null);
      return;
    }
    const keys = categories.map((c: any) => c.key);
    const fromIdx = keys.indexOf(draggingCatKey);
    const toIdx = keys.indexOf(targetKey);
    setDraggingCatKey(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = keys.splice(fromIdx, 1);
    keys.splice(toIdx, 0, moved);
    await reorderCategories({ adminToken, orderedKeys: keys });
    notify("카테고리 순서가 저장되었습니다.");
  };

  const handleSaveCategory = async () => {
    if (!catModal) return;
    try {
      const res = await saveCategory({
        adminToken,
        key: catModal.key,
        name: catModal.name,
        icon: catModal.icon,
        isDefault: catModal.isDefault,
      });
      if (res.duplicateNameWarning) {
        notify("동일한 이름의 카테고리가 이미 존재합니다. 구분을 위해 이름을 확인해 주세요.", "warn");
      } else {
        notify("카테고리가 저장되었습니다.");
      }
      setCatModal(null);
    } catch (err: any) {
      alert(err?.message || "카테고리 저장 실패");
    }
  };

  const handleDeleteCategory = async (key: string, name: string) => {
    const count = catCounts[key] || 0;
    let moveTo: string | undefined;
    if (count > 0) {
      const alternatives = categories.filter((c: any) => c.key !== key);
      if (alternatives.length === 0) {
        alert("이동할 대상 카테고리가 없어 삭제할 수 없습니다.");
        return;
      }
      const fallback = alternatives[0];
      const ok = confirm(
        `'${name}' 카테고리에 ${count}개 모델이 있습니다.\n'${fallback.name}'(으)로 모두 이동한 후 삭제하시겠습니까?`
      );
      if (!ok) return;
      moveTo = fallback.key;
    } else {
      if (!confirm(`'${name}' 카테고리를 삭제하시겠습니까?`)) return;
    }
    try {
      await deleteCategory({ adminToken, key, moveToCategoryKey: moveTo });
      if (selectedCategory === key) setSelectedCategory("all");
      notify(`카테고리가 삭제되었습니다.${moveTo ? " 하위 모델은 안전하게 이동되었습니다." : ""}`);
    } catch (err: any) {
      alert(err?.message || "카테고리 삭제 실패");
    }
  };

  const toggleSelectAllPage = () => {
    const pageIds = pagedProducts.map((p) => String(p._id));
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds(selectedIds.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...pageIds])));
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={excelInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={handleExcelUpload}
      />

      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[22px] font-bold text-[#263d36] tracking-tight">
              {title}
            </h1>
            <span className="adm-pill green">{badgeLabel}</span>
          </div>
          <p className="text-[12.5px] text-[#6a7870] mt-1">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              if (!confirm("현재 등록된 공홈 모델 목록(샘플 포함)을 모두 비울까요?\n기존 LG구독 제품관리(/lgplus) 및 제휴카드 정책에는 영향이 없습니다.")) return;
              const res = await clearAllSampleProducts({ adminToken });
              notify(`공홈 모델 ${res.deleted}건을 비웠습니다. '수동 갱신'으로 실제 공홈 제품을 수집할 수 있습니다.`);
            }}
            className="adm-btn small"
            title="현재 공홈 모델 목록 비우기"
          >
            <Trash2 className="w-3.5 h-3.5" />
            목록 비우기
          </button>
          <button
            type="button"
            onClick={handleLoadSample}
            disabled={isImportingSample || isDeletingSample}
            className="adm-btn small"
            title="개발/검수용 첨부 시안 36제품·44모델·188옵션·9카드 불러오기"
          >
            <Database className={`w-3.5 h-3.5 ${isImportingSample ? "animate-pulse" : ""}`} />
            {isImportingSample ? "불러오는 중..." : "시안 샘플 불러오기 (검수용)"}
          </button>
          <button
            type="button"
            onClick={handleDeleteSample}
            disabled={isDeletingSample || isImportingSample}
            className="adm-btn small text-[#b42318] border-[#f2cbc7] hover:bg-[#fef3f2]"
            title="불러온 시안 샘플 모델만 삭제 (실제 동기화 모델 및 제휴카드 보존)"
          >
            <Trash2 className={`w-3.5 h-3.5 ${isDeletingSample ? "animate-pulse" : ""}`} />
            {isDeletingSample ? "삭제 중..." : "시안 샘플 삭제"}
          </button>
          <a
            href={landingPreviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="adm-btn primary small"
          >
            <Globe className="w-3.5 h-3.5" />
            {landingPreviewLabel}
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`flex items-center justify-between px-4 py-2.5 rounded-[10px] border text-[12.5px] font-medium ${
            toast.type === "ok"
              ? "bg-[#eef5f0] border-[#cde0d3] text-[#264b3c]"
              : "bg-[#fdf7eb] border-[#eeddb7] text-[#7a5b1f]"
          }`}
        >
          <span className="flex items-center gap-2">
            {toast.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {toast.text}
          </span>
          <button onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top KPI Cards & Sync Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="adm-panel p-4">
          <div className="text-[11px] font-semibold text-[#6a7870]">전체 모델 (SKU)</div>
          <div className="text-[24px] font-bold text-[#263d36] mt-1">
            {overview?.counts.total ?? 0}
          </div>
          <div className="text-[10.5px] text-[#86918a] mt-0.5">
            현재 필터: {allProducts.length}건
          </div>
        </div>
        <div className="adm-panel p-4">
          <div className="text-[11px] font-semibold text-[#6a7870]">랜딩 노출</div>
          <div className="text-[24px] font-bold text-[#295e52] mt-1">
            {overview?.counts.visible ?? 0}
          </div>
          <div className="text-[10.5px] text-[#86918a] mt-0.5">
            닷컴전용 보류: {overview?.counts.dotcomHold ?? 0}건
          </div>
        </div>
        <div className="adm-panel p-4">
          <div className="text-[11px] font-semibold text-[#6a7870]">공홈 확인</div>
          <div className="text-[24px] font-bold text-[#263d36] mt-1">
            {overview?.counts.verified ?? 0}
          </div>
          <div className="text-[10.5px] text-[#86918a] mt-0.5">
            가격차이 검수: {overview?.counts.diffPending ?? 0}건
          </div>
        </div>
        <div className="adm-panel p-4">
          <div className="text-[11px] font-semibold text-[#6a7870]">미확인 / 제외키</div>
          <div className="text-[24px] font-bold text-[#b8621c] mt-1">
            {overview?.counts.unverified ?? 0}
          </div>
          <div className="text-[10.5px] text-[#86918a] mt-0.5">
            삭제 제외키: {overview?.counts.excluded ?? 0}건
          </div>
        </div>
        <div className="adm-panel p-4 col-span-2 lg:col-span-1 flex flex-col justify-between">
          <div>
            <div className="text-[11px] font-semibold text-[#6a7870]">동기화 상태</div>
            <div className="text-[11.5px] font-bold text-[#263d36] mt-1">
              {overview?.lastProductSyncAt
                ? new Date(overview.lastProductSyncAt).toLocaleString("ko-KR", {
                    month: "numeric",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "미실행"}
            </div>
            <div className="text-[10px] text-[#86918a]">
              제품 {overview?.nextProductSyncText || "매일 03:00"}
            </div>
          </div>
          <div className="flex items-center gap-1.5 mt-2">
            <button
              type="button"
              disabled={isSyncing}
              onClick={() =>
                handleTriggerSync(
                  "products",
                  selectedCategory !== "all"
                    ? `공홈 실시간 동기화 (${categories.find((c: any) => c.key === selectedCategory)?.name || selectedCategory})`
                    : "공홈 전체 베스트랭킹 실시간 동기화",
                  selectedCategory !== "all" ? selectedCategory : undefined
                )
              }
              className="adm-btn small flex-1 justify-center"
              title={
                selectedCategory !== "all"
                  ? "선택한 카테고리의 실제 공홈 베스트랭킹 제품을 즉시 수집합니다."
                  : "LG전자 공홈 전체 + 품목별 베스트랭킹 제품을 즉시 수집합니다."
              }
            >
              <RefreshCw className={`w-3 h-3 ${isSyncing ? "animate-spin" : ""}`} />
              {isSyncing ? "수집중..." : selectedCategory !== "all" ? "카테고리 갱신" : "수동 갱신"}
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => handleTriggerSync("retry_failed", "실패 건 재시도")}
              className="adm-btn small"
              title="실패만 재시도"
            >
              재시도
            </button>
          </div>
        </div>
      </div>

      {/* 3 Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-[#e2e7df]">
        {[
          { id: "products" as SubTab, label: `제품 리스트 (${overview?.counts.total ?? 0})`, icon: Sparkles },
          { id: "cards" as SubTab, label: `제휴카드 할인 정책 (${overview?.counts.cardsTotal ?? 0})`, icon: CreditCard },
          { id: "sync" as SubTab, label: `동기화 이력 · 접수 (${syncRuns.length})`, icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-bold border-b-2 transition-colors cursor-pointer ${
                active
                  ? "border-[#295e52] text-[#295e52]"
                  : "border-transparent text-[#6a7870] hover:text-[#263d36]"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {subTab === "cards" && (
        <LgOfficialCardsTab
          adminToken={adminToken}
          cards={cards}
          isSyncing={isSyncing}
          catalogApi={catalogApi}
          onRefreshSync={() => handleTriggerSync("cards", "제휴카드 수동 동기화")}
        />
      )}

      {subTab === "sync" && (
        <LgOfficialSyncTab
          adminToken={adminToken}
          runs={syncRuns}
          exclusions={exclusions}
          applications={applications}
          isSyncing={isSyncing}
          catalogApi={catalogApi}
          onTriggerSync={handleTriggerSync}
        />
      )}

      {subTab === "products" && (
        <div className="grid grid-cols-1 xl:grid-cols-[240px_1fr] gap-4 items-start">
          {/* Left Category Sidebar */}
          <aside className="adm-panel p-3 space-y-2">
            <div className="flex items-center justify-between px-1 pb-2 border-b border-[#edf0e8]">
              <span className="text-[12.5px] font-bold text-[#263d36]">카테고리</span>
              <button
                type="button"
                onClick={() =>
                  setCatModal({
                    open: true,
                    key: `cat_${Date.now()}`,
                    name: "",
                    icon: "📦",
                    isDefault: false,
                    isNew: true,
                  })
                }
                className="text-[11px] font-bold text-[#295e52] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" /> 추가
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedCategory("all");
                setPage(1);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-[8px] text-[12.5px] font-semibold transition-colors cursor-pointer ${
                selectedCategory === "all"
                  ? "bg-[#295e52] text-white"
                  : "text-[#45554e] hover:bg-[#f4f6f2]"
              }`}
            >
              <span>✨ 전체 모델</span>
              <span className="text-[11px] opacity-80">{fullList.length}</span>
            </button>

            <div className="space-y-0.5 max-h-[560px] overflow-y-auto pr-0.5">
              {categories.map((cat: any) => {
                const active = selectedCategory === cat.key;
                return (
                  <div
                    key={cat.key}
                    draggable
                    onDragStart={() => setDraggingCatKey(cat.key)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropCategory(cat.key)}
                    className={`group flex items-center gap-1 rounded-[8px] px-1.5 py-1.5 text-[12px] transition-colors ${
                      active ? "bg-[#e7efe9] text-[#1d453b] font-bold" : "text-[#45554e] hover:bg-[#f4f6f2]"
                    }`}
                  >
                    <GripVertical className="w-3 h-3 text-[#aab5ae] cursor-grab shrink-0" />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.key);
                        setPage(1);
                      }}
                      className="flex-1 flex items-center gap-1.5 text-left truncate cursor-pointer"
                    >
                      <span>{cat.icon}</span>
                      <span className="truncate">{cat.name}</span>
                      {cat.isDefault && (
                        <span className="text-[9px] px-1 rounded bg-[#295e52] text-white">기본</span>
                      )}
                    </button>
                    <span className="text-[11px] text-[#7c8a82] shrink-0">
                      {catCounts[cat.key] || 0}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCatModal({
                          open: true,
                          key: cat.key,
                          name: cat.name,
                          icon: cat.icon,
                          isDefault: Boolean(cat.isDefault),
                          isNew: false,
                        })
                      }
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-[#5c6d64] hover:text-[#295e52] cursor-pointer"
                      title="수정"
                    >
                      <Edit className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat.key, cat.name)}
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-[#a94442] cursor-pointer"
                      title="삭제"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right Product List */}
          <div className="space-y-3 min-w-0">
            {/* Toolbar */}
            <div className="adm-panel p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openProductModal()}
                  className="adm-btn primary small"
                >
                  <Plus className="w-3.5 h-3.5" /> 개별 등록
                </button>
                <button type="button" onClick={handleDownloadTemplate} className="adm-btn small">
                  <Download className="w-3.5 h-3.5" /> 양식 다운로드
                </button>
                <button
                  type="button"
                  onClick={() => excelInputRef.current?.click()}
                  className="adm-btn small"
                >
                  <Upload className="w-3.5 h-3.5" /> 엑셀 일괄 등록
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm("미확인 및 닷컴 전용 보류 모델을 일괄 숨김 처리할까요?")) return;
                    const res = await hideUnverified({ adminToken });
                    notify(`미확인 모델 ${res.hiddenCount}건을 숨김 처리했습니다.`);
                  }}
                  className="adm-btn small"
                >
                  <EyeOff className="w-3.5 h-3.5" /> 미확인 일괄 숨김
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-2 py-1.5 text-[12px] border border-[#d6ddd4] rounded-[7px] bg-white"
                >
                  <option value={20}>20개</option>
                  <option value={30}>30개</option>
                  <option value={50}>50개</option>
                  <option value={100}>100개</option>
                  <option value={0}>전체</option>
                </select>
                <div className="flex items-center border border-[#d6ddd4] rounded-[7px] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    className={`p-1.5 cursor-pointer ${viewMode === "table" ? "bg-[#295e52] text-white" : "bg-white text-[#45554e]"}`}
                    title="표 보기"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("card")}
                    className={`p-1.5 cursor-pointer ${viewMode === "card" ? "bg-[#295e52] text-white" : "bg-white text-[#45554e]"}`}
                    title="카드 보기"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="adm-panel p-3 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-[#86918a] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="제품명, 모델코드(SKU), 색상 검색..."
                  className="w-full pl-9 pr-3 py-1.5 text-[12.5px] border border-[#d6ddd4] rounded-[8px]"
                />
              </div>
              <select
                value={verificationFilter}
                onChange={(e) => {
                  setVerificationFilter(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 text-[12px] border border-[#d6ddd4] rounded-[8px] bg-white"
              >
                <option value="all">검증 전체</option>
                <option value="verified">공홈 확인</option>
                <option value="unverified">미확인</option>
                <option value="diff">가격차이 검수</option>
                <option value="dotcom">닷컴전용 보류</option>
                <option value="out_of_rank">순위 이탈</option>
              </select>
              <select
                value={visibilityFilter}
                onChange={(e) => {
                  setVisibilityFilter(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 text-[12px] border border-[#d6ddd4] rounded-[8px] bg-white"
              >
                <option value="all">노출 전체</option>
                <option value="visible">노출 중</option>
                <option value="hidden">비노출</option>
              </select>
            </div>

            {/* Batch Action Bar */}
            {selectedIds.length > 0 && (
              <div className="px-4 py-2.5 rounded-[10px] bg-[#e9f1ec] border border-[#c3d9cb] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="font-bold text-[#1f473c]">
                  {selectedIds.length}개 모델 선택됨
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={moveTargetCat}
                    onChange={(e) => setMoveTargetCat(e.target.value)}
                    className="px-2 py-1 rounded-[6px] bg-white border border-[#bfd0c5]"
                  >
                    <option value="">이동할 카테고리 선택</option>
                    {categories.map((c: any) => (
                      <option key={c.key} value={c.key}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!moveTargetCat}
                    onClick={async () => {
                      await batchMoveCategory({
                        adminToken,
                        ids: selectedIds as Id<"lg_official_products">[],
                        targetCategoryKey: moveTargetCat,
                      });
                      setSelectedIds([]);
                      notify("선택 모델의 카테고리를 이동했습니다.");
                    }}
                    className="adm-btn small"
                  >
                    이동
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await batchToggleVisibility({
                        adminToken,
                        ids: selectedIds as Id<"lg_official_products">[],
                        isVisible: true,
                      });
                      setSelectedIds([]);
                      notify(`노출 ${res.updated}건 (제외/보류 ${res.skipped}건)`);
                    }}
                    className="adm-btn small"
                  >
                    일괄 노출
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await batchToggleVisibility({
                        adminToken,
                        ids: selectedIds as Id<"lg_official_products">[],
                        isVisible: false,
                      });
                      setSelectedIds([]);
                      notify(`숨김 ${res.updated}건 완료`);
                    }}
                    className="adm-btn small"
                  >
                    일괄 숨김
                  </button>
                </div>
              </div>
            )}

            {/* Table View */}
            {viewMode === "table" ? (
              <div className="adm-panel overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-[12px]">
                    <thead className="bg-[#f7f8f5] border-b border-[#e6eae3] text-[#45554e]">
                      <tr>
                        <th className="py-2.5 px-2 text-center w-14">순서</th>
                        <th className="py-2.5 px-2 text-center w-9">
                          <input
                            type="checkbox"
                            checked={
                              pagedProducts.length > 0 &&
                              pagedProducts.every((p) => selectedIds.includes(String(p._id)))
                            }
                            onChange={toggleSelectAllPage}
                          />
                        </th>
                        <th className="py-2.5 px-3 text-left font-bold">제품 / 모델 / 링크</th>
                        <th className="py-2.5 px-2 text-center font-bold">색상</th>
                        <th className="py-2.5 px-3 text-left font-bold">5년 / 6년 요금 (정상가 → 효원가)</th>
                        <th className="py-2.5 px-2 text-center font-bold">구매가 비교</th>
                        <th className="py-2.5 px-2 text-center font-bold">노출</th>
                        <th className="py-2.5 px-3 text-center font-bold">관리</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf0e8]">
                      {pagedProducts.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-16 text-center text-[#86918a]">
                            <p className="font-semibold text-[#45554e] mb-2">
                              표시할 공홈 모델이 없습니다.
                            </p>
                            <p className="text-[12px] mb-4">
                              상단의 &lsquo;시안 샘플 불러오기 (검수용)&rsquo; 버튼으로 36개 제품·44개 모델·9개 카드를 바로 확인하거나 개별 등록/엑셀 업로드할 수 있습니다.
                            </p>
                            <button
                              type="button"
                              onClick={handleLoadSample}
                              disabled={isImportingSample}
                              className="adm-btn primary small"
                            >
                              <Database className="w-3.5 h-3.5" />
                              시안 샘플 불러오기 (검수용)
                            </button>
                          </td>
                        </tr>
                      ) : (
                        pagedProducts.map((prod) => {
                          const idxInAll = allProducts.findIndex((p) => String(p._id) === String(prod._id));
                          const opt5 = prod.options.find((o: any) => o.months === 60);
                          const opt6 = prod.options.find((o: any) => o.months === 72);
                          const isExpanded = expandedRowId === String(prod._id);
                          const isPriceLocked = (prod.lockedFields || []).some((l: any) => l.field === "options");
                          const refOpt = opt6 || opt5;
                          const policyRepCard =
                            cards.find(
                              (c: any) =>
                                c.status === "유효" &&
                                c.channelEligible &&
                                c.isRepresentativeEligible &&
                                c.tiers?.length > 0
                            ) || null;
                          const policyRepDiscount = policyRepCard
                            ? [...policyRepCard.tiers].sort((a: any, b: any) => a.minSpend - b.minSpend)[0]
                                ?.totalDiscount ?? 0
                            : 0;
                          const effectiveRepDisc = prod.repCardDiscount || policyRepDiscount;
                          const compare = refOpt
                            ? compareOfficialTotals(
                                prod.purchaseMaxBenefit ?? null,
                                refOpt.hyowonMonthly * refOpt.months,
                                effectiveRepDisc > 0
                                  ? Math.max(0, refOpt.hyowonMonthly - effectiveRepDisc) * refOpt.months
                                  : null
                              )
                            : null;

                          return (
                            <React.Fragment key={prod._id}>
                              <tr
                                draggable
                                onDragStart={() => setDraggingProductId(String(prod._id))}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={() => handleDropProduct(String(prod._id))}
                                className="hover:bg-[#fafbf9]"
                              >
                                <td className="py-3 px-2 text-center align-top">
                                  <div className="flex flex-col items-center gap-0.5 text-[#9aa59e]">
                                    <GripVertical className="w-3.5 h-3.5 cursor-grab" />
                                    <div className="flex items-center">
                                      <button
                                        type="button"
                                        onClick={() => handleMoveProductOrder(idxInAll, -1)}
                                        className="p-0.5 hover:text-[#295e52] cursor-pointer"
                                        title="위로"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleMoveProductOrder(idxInAll, 1)}
                                        className="p-0.5 hover:text-[#295e52] cursor-pointer"
                                        title="아래로"
                                      >
                                        <ArrowDown className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-2 text-center align-top">
                                  <input
                                    type="checkbox"
                                    checked={selectedIds.includes(String(prod._id))}
                                    onChange={() => {
                                      const id = String(prod._id);
                                      setSelectedIds((prev) =>
                                        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                                      );
                                    }}
                                  />
                                </td>
                                <td className="py-3 px-3">
                                  <div className="flex items-start gap-3">
                                    <div className="w-16 h-16 rounded-[9px] bg-[#f3f4f2] flex items-center justify-center overflow-hidden shrink-0">
                                      {prod.image ? (
                                        <img
                                          src={prod.image}
                                          alt={prod.name}
                                          className="w-full h-full object-contain mix-blend-multiply"
                                        />
                                      ) : (
                                        <span className="text-[10px] text-[#9aa59e]">No Img</span>
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="px-1.5 py-0.5 rounded bg-[#edf1eb] text-[10px] font-bold text-[#3f554c]">
                                          {prod.categoryName}
                                        </span>
                                        {prod.releaseYear && (
                                          <span className="px-1.5 py-0.5 rounded bg-[#f1f5f9] text-[10px] font-bold text-[#475569]">
                                            {prod.releaseYear}년형
                                          </span>
                                        )}
                                        {prod.isOfficialVerified ? (
                                          <span className="adm-pill green">공홈 확인</span>
                                        ) : (
                                          <span className="adm-pill orange">미확인</span>
                                        )}
                                        {prod.isDotcomOnly && (
                                          <span className="adm-pill red">닷컴전용 보류</span>
                                        )}
                                        {prod.isManualClone && (
                                          <span className="adm-pill gray">복제본</span>
                                        )}
                                        {prod.hasPendingDiff && (
                                          <span className="adm-pill orange">가격차이</span>
                                        )}
                                      </div>
                                      <div className="font-bold text-[#263d36] mt-1 leading-snug">
                                        {prod.name}
                                      </div>
                                      <div className="text-[11px] text-[#6a7870] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                        <span className="font-mono font-semibold text-[#263d36]">
                                          {prod.sku}
                                        </span>
                                        {prod.meta && <span>{prod.meta}</span>}
                                        <span>갤러리 {prod.galleryImages?.length ?? 0}장</span>
                                        {prod.galleryClips?.length > 0 && (
                                          <span>영상 {prod.galleryClips.length}</span>
                                        )}
                                        <span>상세 {prod.detailSections?.length ?? 0}</span>
                                      </div>
                                      <div className="flex items-center gap-2.5 mt-1 text-[11px]">
                                        <a
                                          href={prod.officialUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-[#295e52] font-semibold hover:underline flex items-center gap-0.5"
                                        >
                                          공홈 바로가기 <ExternalLink className="w-3 h-3" />
                                        </a>
                                        <a
                                          href={prod.reviewUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-[#5a6c64] hover:underline flex items-center gap-0.5"
                                        >
                                          리뷰 탭 <ExternalLink className="w-3 h-3" />
                                        </a>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-2 text-center align-top whitespace-nowrap">
                                  <div className="flex flex-col items-center gap-1">
                                    <span
                                      className="w-5 h-5 rounded-full border border-black/15"
                                      style={{ background: prod.colorHex || "#d1d6db" }}
                                    />
                                    <span className="text-[11px] text-[#45554e]">{prod.colorName}</span>
                                  </div>
                                </td>
                                <td className="py-3 px-3 align-top">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10.5px] font-bold text-[#6a7870] w-7">5년</span>
                                      {opt5 ? (
                                        <span>
                                          <span className="text-[#86918a] line-through mr-1">
                                            {opt5.normalMonthly.toLocaleString("ko-KR")}
                                          </span>
                                          <strong className="text-[#295e52]">
                                            {opt5.hyowonMonthly.toLocaleString("ko-KR")}원
                                          </strong>
                                        </span>
                                      ) : (
                                        <span className="text-[#9aa59e]">제공 안 함</span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10.5px] font-bold text-[#6a7870] w-7">6년</span>
                                      {opt6 ? (
                                        <span>
                                          <span className="text-[#86918a] line-through mr-1">
                                            {opt6.normalMonthly.toLocaleString("ko-KR")}
                                          </span>
                                          <strong className="text-[#295e52]">
                                            {opt6.hyowonMonthly.toLocaleString("ko-KR")}원
                                          </strong>
                                        </span>
                                      ) : (
                                        <span className="text-[#9aa59e]">제공 안 함</span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedRowId(isExpanded ? null : String(prod._id))
                                      }
                                      className="text-[10.5px] text-[#295e52] font-semibold flex items-center gap-0.5 hover:underline cursor-pointer"
                                    >
                                      조합 {prod.options.length}개 상세
                                      {isExpanded ? (
                                        <ChevronUp className="w-3 h-3" />
                                      ) : (
                                        <ChevronDown className="w-3 h-3" />
                                      )}
                                    </button>
                                  </div>
                                </td>
                                <td className="py-3 px-2 text-center align-top whitespace-nowrap">
                                  {compare?.mode === "purchase" ? (
                                    <div>
                                      <span className="adm-pill green">구매 비교</span>
                                      <div className="text-[10.5px] font-bold text-[#295e52] mt-1">
                                        -{compare.savings?.toLocaleString("ko-KR")}원
                                      </div>
                                    </div>
                                  ) : compare?.mode === "subscription" ? (
                                    <div>
                                      <span className="adm-pill gray">구독 총액</span>
                                      <div className="text-[10px] text-[#86918a] mt-1">
                                        {prod.purchaseMaxBenefit ? "구매가 더 낮음" : "구매가 없음"}
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="adm-pill gray">구독 총액</span>
                                  )}
                                </td>
                                <td className="py-3 px-2 text-center align-top">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await toggleVisibility({
                                          adminToken,
                                          id: prod._id,
                                          isVisible: !prod.isVisible,
                                        });
                                      } catch (err: any) {
                                        notify(err?.message || "노출 변경 불가", "warn");
                                      }
                                    }}
                                    className={`p-1.5 rounded-[7px] cursor-pointer ${
                                      prod.isVisible
                                        ? "bg-[#e7f2eb] text-[#295e52]"
                                        : "bg-[#f2f3f0] text-[#86918a]"
                                    }`}
                                    title={prod.isVisible ? "노출 중 (클릭 시 숨김)" : "비노출 (클릭 시 노출)"}
                                  >
                                    {prod.isVisible ? (
                                      <Eye className="w-4 h-4" />
                                    ) : (
                                      <EyeOff className="w-4 h-4" />
                                    )}
                                  </button>
                                </td>
                                <td className="py-3 px-3 text-center align-top whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await toggleFieldLock({
                                          adminToken,
                                          id: prod._id,
                                          field: "options",
                                          lock: !isPriceLocked,
                                          reason: isPriceLocked ? undefined : "운영자 요금 잠금",
                                        });
                                        notify(isPriceLocked ? "요금 잠금을 해제했습니다." : "요금 필드를 잠갔습니다.");
                                      }}
                                      className={`p-1.5 rounded-[7px] cursor-pointer ${
                                        isPriceLocked
                                          ? "bg-[#faf0df] text-[#9b6b19]"
                                          : "hover:bg-[#eef2ee] text-[#6a7870]"
                                      }`}
                                      title={isPriceLocked ? "요금 잠금 해제" : "자동 동기화 시 요금 잠금"}
                                    >
                                      {isPriceLocked ? (
                                        <Lock className="w-3.5 h-3.5" />
                                      ) : (
                                        <Unlock className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openProductModal(prod)}
                                      className="p-1.5 rounded-[7px] hover:bg-[#eef2ee] text-[#295e52] cursor-pointer"
                                      title="수정"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await cloneProduct({ adminToken, id: prod._id });
                                        notify("복제본이 비노출 상태로 생성되었습니다.");
                                      }}
                                      className="p-1.5 rounded-[7px] hover:bg-[#eef2ee] text-[#45554e] cursor-pointer"
                                      title="복제 (비노출 생성)"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (
                                          !confirm(
                                            `${prod.sku} 모델을 삭제하시겠습니까?\n삭제 시 제외 키로 기록되어 자동 동기화에서 다시 생성되지 않습니다.`
                                          )
                                        ) {
                                          return;
                                        }
                                        await deleteProductWithExclusion({ adminToken, id: prod._id });
                                        notify(`${prod.sku} 삭제 및 제외 키 등록 완료`);
                                      }}
                                      className="p-1.5 rounded-[7px] hover:bg-[#fdeaea] text-[#a94442] cursor-pointer"
                                      title="삭제 (제외 키 등록)"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                              {isExpanded && (
                                <tr className="bg-[#f8faf7]">
                                  <td colSpan={8} className="px-6 py-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11.5px]">
                                      <span className="font-bold text-[#263d36]">
                                        {prod.sku} ({prod.colorName}) 실제 판매 조합 상세 · 대표 카드: {prod.repCardName || "미지정"} ({prod.repCardDiscount ? `월 -${prod.repCardDiscount.toLocaleString("ko-KR")}원` : "확인 필요"})
                                      </span>
                                      <span className="text-[#6a7870]">
                                        최대혜택 구매가(P):{" "}
                                        <strong>
                                          {prod.purchaseMaxBenefit ? formatKrw(prod.purchaseMaxBenefit) : "없음 (구독 총액 비교)"}
                                        </strong>
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {prod.options.map((opt: any, oIdx: number) => {
                                        const cardNet = prod.repCardDiscount
                                          ? Math.max(0, opt.hyowonMonthly - prod.repCardDiscount)
                                          : null;
                                        return (
                                          <div
                                            key={oIdx}
                                            className="p-2.5 rounded-[8px] bg-white border border-[#e3e8e0] flex items-center justify-between text-[11.5px]"
                                          >
                                            <div>
                                              <div className="font-bold text-[#263d36]">
                                                {opt.months === 60 ? "5년(60회)" : "6년(72회)"} · {opt.careCycle}
                                                {opt.careType ? ` · ${opt.careType}` : ""}
                                              </div>
                                              <div className="text-[10.5px] text-[#86918a]">
                                                정상가 {formatKrw(opt.normalMonthly)}
                                              </div>
                                            </div>
                                            <div className="text-right">
                                              <div className="font-bold text-[#295e52]">
                                                효원 {formatKrw(opt.hyowonMonthly)}
                                              </div>
                                              {cardNet !== null && (
                                                <div className="text-[10.5px] font-semibold text-[#c0392b]">
                                                  대표카드 {formatKrw(cardNet)}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {pageSize > 0 && totalPages > 1 && (
                  <div className="px-4 py-3 border-t border-[#e6eae3] flex items-center justify-between text-[12px]">
                    <span className="text-[#6a7870]">
                      총 {allProducts.length}건 중 {pagedProducts.length}건 표시 ({page} / {totalPages} 페이지)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage(page - 1)}
                        className="adm-btn small"
                      >
                        이전
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage(page + 1)}
                        className="adm-btn small"
                      >
                        다음
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Card Grid View */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
                {pagedProducts.map((prod) => {
                  const opt6 = prod.options.find((o: any) => o.months === 72) || prod.options[0];
                  return (
                    <div key={prod._id} className="adm-panel p-3 flex flex-col gap-2.5">
                      <div className="h-36 rounded-[10px] bg-[#f3f4f2] flex items-center justify-center overflow-hidden">
                        {prod.image ? (
                          <img
                            src={prod.image}
                            alt={prod.name}
                            className="w-full h-full object-contain mix-blend-multiply"
                          />
                        ) : (
                          <span className="text-[11px] text-[#9aa59e]">이미지 없음</span>
                        )}
                      </div>
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-[#edf1eb] text-[10px] font-bold">
                            {prod.categoryName}
                          </span>
                          <span className={`adm-pill ${prod.isVisible ? "green" : "gray"}`}>
                            {prod.isVisible ? "노출" : "숨김"}
                          </span>
                        </div>
                        <div className="font-bold text-[#263d36] text-[13px] line-clamp-2">
                          {prod.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#6a7870]">
                          {prod.sku} · {prod.colorName}
                        </div>
                        {opt6 && (
                          <div className="text-[12px] pt-1">
                            <span className="line-through text-[#86918a] mr-1.5">
                              {opt6.normalMonthly.toLocaleString("ko-KR")}
                            </span>
                            <strong className="text-[#295e52]">
                              월 {opt6.hyowonMonthly.toLocaleString("ko-KR")}원
                            </strong>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-end gap-1 pt-2 border-t border-[#edf0e8]">
                        <button
                          type="button"
                          onClick={() => openProductModal(prod)}
                          className="adm-btn small"
                        >
                          편집
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Product Edit/Create Modal (real-time 10% floor-100 recalculation) */}
      {editingProduct && (
        <div className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[16px] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-[#e6eae3] flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-[#263d36]">
                {editingProduct.id ? `모델 편집 (${editingProduct.sku})` : "개별 공홈 모델 등록"}
              </h3>
              <button onClick={() => setEditingProduct(null)} className="p-1.5 rounded-lg hover:bg-[#f2f4f0] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-[12.5px] bg-[#eef2ef]">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-[12px] bg-white border border-[#d6dfd8] shadow-sm">
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">전체 모델코드 (SKU)*</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px] font-mono uppercase"
                    value={editingProduct.sku}
                    onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                    placeholder="DUE6GLE"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">제품군 ID (색상 그룹)</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px] font-mono"
                    value={editingProduct.productGroupId}
                    onChange={(e) => setEditingProduct({ ...editingProduct, productGroupId: e.target.value })}
                    placeholder="684"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">카테고리</span>
                  <select
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editingProduct.categoryKey}
                    onChange={(e) => {
                      const cat = categories.find((c: any) => c.key === e.target.value);
                      setEditingProduct({
                        ...editingProduct,
                        categoryKey: e.target.value,
                        categoryName: cat?.name || e.target.value,
                      });
                    }}
                  >
                    {categories.map((c: any) => (
                      <option key={c.key} value={c.key}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="space-y-1 md:col-span-2">
                  <span className="font-semibold text-[#45554e]">제품명*</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">색상명 / 칩</span>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      className="w-10 h-9 border border-[#d6ddd4] rounded-[6px]"
                      value={editingProduct.colorHex || "#8b95a1"}
                      onChange={(e) => setEditingProduct({ ...editingProduct, colorHex: e.target.value })}
                    />
                    <input
                      className="flex-1 px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                      value={editingProduct.colorName}
                      onChange={(e) => setEditingProduct({ ...editingProduct, colorName: e.target.value })}
                    />
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">공홈 상세 URL</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editingProduct.officialUrl}
                    onChange={(e) => setEditingProduct({ ...editingProduct, officialUrl: e.target.value })}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">대표 이미지 URL</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editingProduct.image}
                    onChange={(e) => setEditingProduct({ ...editingProduct, image: e.target.value })}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">최대혜택 구매가(P)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px] tabular-nums"
                    value={formatDigitsWithCommas(editingProduct.purchaseMaxBenefit, { allowZero: false })}
                    placeholder="미확인 시 비움"
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        purchaseMaxBenefit: formatDigitsWithCommas(e.target.value, { allowZero: false }),
                      })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">대표 카드 키</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px] font-mono text-[11.5px]"
                    value={editingProduct.repCardKey}
                    onChange={(e) => setEditingProduct({ ...editingProduct, repCardKey: e.target.value })}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">대표 카드 실적하한</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px] tabular-nums"
                    value={formatDigitsWithCommas(editingProduct.repCardMinSpend, { allowZero: false })}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        repCardMinSpend: formatDigitsWithCommas(e.target.value, { allowZero: false }),
                      })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">대표 카드 할인액</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px] tabular-nums"
                    value={formatDigitsWithCommas(editingProduct.repCardDiscount, { allowZero: false })}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        repCardDiscount: formatDigitsWithCommas(e.target.value, { allowZero: false }),
                      })
                    }
                  />
                </label>
              </div>

              {/* Option Matrix (instant hyowon fee recalc!) */}
              <div className="space-y-2 p-3.5 rounded-[10px] bg-[#f7f8f5] border border-[#e6eae3]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#263d36]">
                    실제 판매 조합 (정상가 입력 즉시 효원가 10% 절사 자동 계산)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingProduct({
                        ...editingProduct,
                        options: [
                          ...editingProduct.options,
                          { months: 72, careCycle: "12개월", careType: "라이트", normalMonthly: 0 },
                        ],
                      })
                    }
                    className="adm-btn small"
                  >
                    <Plus className="w-3 h-3" /> 조합 추가
                  </button>
                </div>

                {editingProduct.options.map((opt, idx) => {
                  const hyowonPreview = safeCalcHyowonFee(Number(opt.normalMonthly));
                  const repDisc = parseDigitsNumber(editingProduct.repCardDiscount);
                  const netPreview =
                    hyowonPreview !== null && repDisc > 0
                      ? Math.max(0, hyowonPreview - repDisc)
                      : null;
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-2 md:grid-cols-[90px_110px_120px_120px_1fr_36px] gap-2 items-center bg-white p-2 rounded-[8px] border border-[#e2e7df]"
                    >
                      <select
                        className="px-2 py-1.5 border border-[#d6ddd4] rounded-[6px]"
                        value={opt.months}
                        onChange={(e) => {
                          const next = [...editingProduct.options];
                          next[idx] = { ...opt, months: Number(e.target.value) as 60 | 72 };
                          setEditingProduct({ ...editingProduct, options: next });
                        }}
                      >
                        <option value={60}>5년 (60회)</option>
                        <option value={72}>6년 (72회)</option>
                      </select>
                      <input
                        className="px-2 py-1.5 border border-[#d6ddd4] rounded-[6px]"
                        value={opt.careCycle}
                        placeholder="12개월/자가관리/-"
                        onChange={(e) => {
                          const next = [...editingProduct.options];
                          next[idx] = { ...opt, careCycle: e.target.value };
                          setEditingProduct({ ...editingProduct, options: next });
                        }}
                      />
                      <input
                        className="px-2 py-1.5 border border-[#d6ddd4] rounded-[6px]"
                        value={opt.careType}
                        placeholder="유형(없으면 빈칸)"
                        onChange={(e) => {
                          const next = [...editingProduct.options];
                          next[idx] = { ...opt, careType: e.target.value };
                          setEditingProduct({ ...editingProduct, options: next });
                        }}
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        className="px-2 py-1.5 border border-[#d6ddd4] rounded-[6px] font-bold tabular-nums"
                        value={formatDigitsWithCommas(opt.normalMonthly, { allowZero: false })}
                        placeholder="정상 월구독료"
                        onChange={(e) => {
                          const next = [...editingProduct.options];
                          next[idx] = { ...opt, normalMonthly: parseDigitsNumber(e.target.value) };
                          setEditingProduct({ ...editingProduct, options: next });
                        }}
                      />
                      <div className="text-[11.5px] leading-tight">
                        <div>
                          효원가:{" "}
                          <strong className="text-[#295e52]">
                            {hyowonPreview !== null ? formatKrw(hyowonPreview) : "입력 필요"}
                          </strong>
                        </div>
                        {netPreview !== null && (
                          <div className="text-[10.5px] text-[#c0392b]">
                            대표카드 적용 시 {formatKrw(netPreview)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            ...editingProduct,
                            options: editingProduct.options.filter((_, i) => i !== idx),
                          })
                        }
                        className="p-1.5 text-[#a94442] hover:bg-[#fdeaea] rounded-[6px] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.isVisible}
                    onChange={(e) => setEditingProduct({ ...editingProduct, isVisible: e.target.checked })}
                  />
                  <span className="font-semibold">회원 랜딩 노출</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.isOfficialVerified}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isOfficialVerified: e.target.checked })
                    }
                  />
                  <span className="font-semibold">공홈 실존 확인됨</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.isDotcomOnly}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isDotcomOnly: e.target.checked })
                    }
                  />
                  <span className="font-semibold text-[#c0392b]">닷컴 전용 모델 (미노출 보류)</span>
                </label>
              </div>
            </div>
            <div className="px-6 py-3.5 border-t border-[#e6eae3] flex items-center justify-end gap-2 bg-[#f9faf8]">
              <button type="button" onClick={() => setEditingProduct(null)} className="adm-btn">
                취소
              </button>
              <button type="button" onClick={handleSaveProduct} disabled={savingProduct} className="adm-btn primary">
                {savingProduct ? "저장 중..." : "저장하기"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Category Edit Modal */}
      {catModal?.open && (
        <div className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[14px] w-full max-w-md p-5 space-y-3 shadow-2xl">
            <h3 className="text-[15px] font-bold text-[#263d36]">
              {catModal.isNew ? "카테고리 추가" : "카테고리 수정"}
            </h3>
            <label className="block space-y-1 text-[12px]">
              <span className="font-semibold text-[#45554e]">아이콘 (이모지)</span>
              <input
                className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                value={catModal.icon}
                onChange={(e) => setCatModal({ ...catModal, icon: e.target.value })}
              />
            </label>
            <label className="block space-y-1 text-[12px]">
              <span className="font-semibold text-[#45554e]">카테고리 이름</span>
              <input
                className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                value={catModal.name}
                onChange={(e) => setCatModal({ ...catModal, name: e.target.value })}
              />
            </label>
            <label className="flex items-center gap-2 text-[12px] cursor-pointer">
              <input
                type="checkbox"
                checked={catModal.isDefault}
                onChange={(e) => setCatModal({ ...catModal, isDefault: e.target.checked })}
              />
              <span>회원 랜딩 기본 탭으로 지정</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCatModal(null)} className="adm-btn small">
                취소
              </button>
              <button type="button" onClick={handleSaveCategory} className="adm-btn primary small">
                저장
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel Row Error Modal */}
      {excelErrors && (
        <div className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[14px] w-full max-w-lg max-h-[80vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-[#e6eae3] flex items-center justify-between">
              <h3 className="font-bold text-[#a94442]">엑셀 검증 오류 ({excelErrors.length}행)</h3>
              <button onClick={() => setExcelErrors(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-1.5 text-[12px] bg-[#eef2ef]">
              {excelErrors.map((er, i) => (
                <div key={i} className="p-2 rounded bg-[#fdf2f2] border border-[#f5d2d2]">
                  <strong>행 {er.rowNumber}</strong> ({er.sku || "SKU 없음"}) — {er.reason}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
