import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useAction } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { Id } from '../../convex/_generated/dataModel';
import {
  Scale,
  Plus,
  Search,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  MessageSquare,
  Send,
  ArrowUp,
  ArrowDown,
  Loader2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  UserSearch,
  Eye,
  Save,
  Smartphone,
  PackagePlus,
  X,
  CheckCircle2,
  AlertCircle,
  Calculator,
} from 'lucide-react';
import { formatPhoneNumber } from '../utils/phone';
import { isLgCareCustomer } from './LgCustomerManagement';

interface CareOptionItem {
  cycle: string;
  type: string;
  p5Base: number;
  p5Discount: number;
  p6Base: number;
  p6Discount: number;
}

interface SpecItem {
  category?: string;
  name: string;
  value: string;
}

interface ComparisonProduct {
  id: string;
  name: string;
  model: string;
  category?: string;
  thumbnail: string;
  refUrl?: string;
  badge?: string;
  comment?: string;
  careService: string;
  period?: string;
  regularPrice5Year: number;
  discountPrice5Year: number;
  regularPrice6Year: number;
  discountPrice6Year: number;
  careOptions?: CareOptionItem[];
  specifications?: SpecItem[];
  isOfficialVerified?: boolean;
}

interface LgCompareManagementProps {
  channelId?: string;
  userType?: string;
  adminToken?: string;
}

const DEFAULT_GREETING =
  '고객님께서 문의하신 LG전자 공식 가전구독 제품의 정가 및 효원상조 결합 할인가 비교표입니다. 조건을 편하게 비교해 보세요.';

const BADGE_OPTIONS = ['', '추천', 'BEST', '인기', '최대할인', '신제품'];

function calc10PercentDiscount(price: number): number {
  if (!price || price <= 0) return 0;
  return Math.floor((price * 0.9) / 100) * 100;
}

function calcDiscountRate(regular: number, discount: number): number {
  if (!regular || regular <= 0 || !discount || discount >= regular) return 0;
  return Math.round(((regular - discount) / regular) * 100);
}

function formatWon(n: number): string {
  if (!n || isNaN(n)) return '0';
  return Math.round(n).toLocaleString('ko-KR');
}

function makeProductId(): string {
  return `prod_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function LgCompareManagement({ channelId, userType, adminToken }: LgCompareManagementProps) {
  const comparisons =
    useQuery(
      api.lgComparisons.list,
      adminToken ? (channelId ? { adminToken, channelId } : { adminToken }) : 'skip'
    ) || [];
  const lgProducts = useQuery(api.lgProducts.getAll) || [];
  const inquiries = useQuery(api.inquiries.list, {}) || [];

  const createComparison = useMutation(api.lgComparisons.create);
  const updateComparison = useMutation(api.lgComparisons.update);
  const removeComparison = useMutation(api.lgComparisons.remove);
  const recordSend = useMutation(api.lgComparisons.recordSend);

  const scrapeLgCareProductAction = useAction(api.crawler.scrapeLgCareProduct);
  const sendCustomGuideSms = useAction(api.sms.sendCustomGuideSms);

  // List state
  const [listSearch, setListSearch] = useState('');
  const [selectedId, setSelectedId] = useState<Id<'lg_comparisons'> | null>(null);

  // Form state
  const [title, setTitle] = useState('LG 가전구독 맞춤 비교표');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [inquiryId, setInquiryId] = useState<Id<'inquiries'> | undefined>(undefined);
  const [greeting, setGreeting] = useState(DEFAULT_GREETING);
  const [defaultPeriod, setDefaultPeriod] = useState<'5년' | '6년'>('6년');
  const [products, setProducts] = useState<ComparisonProduct[]>([]);

  // Model scraping state
  const [modelInput, setModelInput] = useState('');
  const [isScraping, setIsScraping] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState<string | null>(null);
  const [scrapeError, setScrapeError] = useState<string | null>(null);

  // UI state
  const [expandedProductIds, setExpandedProductIds] = useState<Record<string, boolean>>({});
  const [expandedSpecIds, setExpandedSpecIds] = useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'link' | 'kakao' | null>(null);

  // Modals
  const [isCustomerPickerOpen, setIsCustomerPickerOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [isCatalogPickerOpen, setIsCatalogPickerOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');

  // SMS Modal
  const [isSmsModalOpen, setIsSmsModalOpen] = useState(false);
  const [smsReceiver, setSmsReceiver] = useState('');
  const [smsCustomerId, setSmsCustomerId] = useState<Id<'inquiries'> | undefined>(undefined);
  const [smsCustomerName, setSmsCustomerName] = useState('');
  const [smsCustomerSearch, setSmsCustomerSearch] = useState('');
  const [isSmsCustomerListOpen, setIsSmsCustomerListOpen] = useState(false);
  const [smsCompareUrl, setSmsCompareUrl] = useState('');
  const [smsTitle, setSmsTitle] = useState('[효원상조 × LG가전구독] 맞춤 비교표 안내');
  const [smsMessage, setSmsMessage] = useState('');
  const [isSendingSms, setIsSendingSms] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2800);
  };

  const activeComparison = useMemo(
    () => comparisons.find((c) => c._id === selectedId) || null,
    [comparisons, selectedId]
  );

  const filteredComparisons = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return comparisons;
    return comparisons.filter((c) => {
      const matchTitle = c.title.toLowerCase().includes(q);
      const matchName = (c.customerName || '').toLowerCase().includes(q);
      const matchPhone = (c.customerPhone || '').includes(q);
      const matchSentTo =
        (c.lastSentToName || '').toLowerCase().includes(q) ||
        (c.lastSentToPhone || '').includes(q) ||
        (c.sentHistory || []).some(
          (h: any) =>
            (h.customerName || '').toLowerCase().includes(q) ||
            (h.customerPhone || '').includes(q)
        );
      const matchModel = c.products.some(
        (p) => p.model.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
      );
      return matchTitle || matchName || matchPhone || matchSentTo || matchModel;
    });
  }, [comparisons, listSearch]);

  const smsSelectableCustomers = useMemo(() => {
    const sorted = [...inquiries].sort((a, b) => {
      const aLg = isLgCareCustomer(a) ? 0 : 1;
      const bLg = isLgCareCustomer(b) ? 0 : 1;
      if (aLg !== bLg) return aLg - bLg;
      return (b._creationTime || 0) - (a._creationTime || 0);
    });
    const q = smsCustomerSearch.trim().toLowerCase();
    if (!q) return sorted.slice(0, 40);
    return sorted
      .filter(
        (i) =>
          (i.name || '').toLowerCase().includes(q) ||
          (i.phone || '').includes(q) ||
          (i.productName || '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [inquiries, smsCustomerSearch]);

  const lgCustomers = useMemo(() => {
    const list = inquiries.filter((i) => isLgCareCustomer(i));
    const q = customerSearch.trim().toLowerCase();
    if (!q) return list.slice(0, 50);
    return list
      .filter(
        (i) =>
          (i.name || '').toLowerCase().includes(q) ||
          (i.phone || '').includes(q) ||
          (i.productName || '').toLowerCase().includes(q)
      )
      .slice(0, 50);
  }, [inquiries, customerSearch]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return lgProducts.slice(0, 40);
    return lgProducts
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.model.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [lgProducts, catalogSearch]);

  const handleResetNew = () => {
    setSelectedId(null);
    setTitle('LG 가전구독 맞춤 비교표');
    setCustomerName('');
    setCustomerPhone('');
    setInquiryId(undefined);
    setGreeting(DEFAULT_GREETING);
    setDefaultPeriod('6년');
    setProducts([]);
    setScrapeError(null);
    setScrapeStatus(null);
    setExpandedProductIds({});
    setExpandedSpecIds({});
  };

  const handleSelectComparison = (comp: any) => {
    setSelectedId(comp._id);
    setTitle(comp.title || 'LG 가전구독 맞춤 비교표');
    setCustomerName(comp.customerName || '');
    setCustomerPhone(comp.customerPhone || '');
    setInquiryId(comp.inquiryId);
    setGreeting(comp.greeting || DEFAULT_GREETING);
    setDefaultPeriod(comp.defaultPeriod || '6년');
    setProducts(comp.products || []);
    setScrapeError(null);
    setScrapeStatus(null);
    const expanded: Record<string, boolean> = {};
    (comp.products || []).forEach((p: ComparisonProduct) => {
      expanded[p.id] = true;
    });
    setExpandedProductIds(expanded);
    setExpandedSpecIds({});
  };

  const handleScrapeModels = async () => {
    const raw = modelInput.trim();
    if (!raw) return;

    const models = raw
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (models.length === 0) return;

    setIsScraping(true);
    setScrapeError(null);
    const newlyAdded: ComparisonProduct[] = [];
    const failedModels: string[] = [];

    for (let i = 0; i < models.length; i++) {
      const rawEntry = models[i];
      let targetModel = rawEntry;
      let targetRefUrl: string | undefined = undefined;

      if (rawEntry.startsWith('http://') || rawEntry.startsWith('https://')) {
        try {
          const parsedUrl = new URL(rawEntry);
          const pathParts = parsedUrl.pathname.split('/').filter(Boolean);
          if (pathParts.length > 0) {
            targetModel = pathParts[pathParts.length - 1].toUpperCase();
          }
          targetRefUrl = rawEntry;
        } catch {
          // keep rawEntry
        }
      }

      setScrapeStatus(
        models.length > 1
          ? `LG 공식홈페이지에서 조회 중... (${i + 1}/${models.length}: ${targetModel})`
          : `LG 공식홈페이지에서 [${targetModel}] 정보를 불러오는 중...`
      );
      try {
        const res = await scrapeLgCareProductAction({
          model: targetModel,
          refUrl: targetRefUrl,
        });
        if (res && res.success) {
          const careOpts: CareOptionItem[] = (res.careOptions || []).map((o: any) => ({
            cycle: o.cycle || '6개월',
            type: o.type || '방문케어',
            p5Base: Number(o.p5Base) || 0,
            p5Discount: Number(o.p5Discount) || calc10PercentDiscount(Number(o.p5Base) || 0),
            p6Base: Number(o.p6Base) || 0,
            p6Discount: Number(o.p6Discount) || calc10PercentDiscount(Number(o.p6Base) || 0),
          }));

          const defaultOpt = careOpts[0];
          const careServiceText = defaultOpt
            ? `${defaultOpt.type} (${defaultOpt.cycle})`
            : '방문케어 (6개월)';

          const p5Reg = Number(res.rentalPrice5Year) || defaultOpt?.p5Base || 0;
          const p5Disc = Number(res.discountPrice5Year) || defaultOpt?.p5Discount || calc10PercentDiscount(p5Reg);
          const p6Reg = Number(res.rentalPrice6Year) || defaultOpt?.p6Base || 0;
          const p6Disc = Number(res.discountPrice6Year) || defaultOpt?.p6Discount || calc10PercentDiscount(p6Reg);

          const prodId = makeProductId();
          newlyAdded.push({
            id: prodId,
            name: res.name || `LG ${targetModel.toUpperCase()}`,
            model: (res.model || targetModel).toUpperCase(),
            category: res.category || '가전',
            thumbnail: res.image || (res.images && res.images[0]) || '',
            refUrl: res.refUrl || '',
            badge: '',
            comment: '',
            careService: careServiceText,
            period: '5년·6년',
            regularPrice5Year: p5Reg,
            discountPrice5Year: p5Disc,
            regularPrice6Year: p6Reg,
            discountPrice6Year: p6Disc,
            careOptions: careOpts,
            specifications: (res.specifications || []).map((s: any) => ({
              category: s.category || '기본 스펙',
              name: s.name || '',
              value: s.value || '',
            })),
            isOfficialVerified: Boolean(res.isOfficialVerified),
          });
        } else {
          failedModels.push(targetModel);
        }
      } catch (err) {
        console.error('Scrape error:', err);
        failedModels.push(targetModel);
      }
    }

    if (newlyAdded.length > 0) {
      setProducts((prev) => [...prev, ...newlyAdded]);
      setExpandedProductIds((prev) => {
        const next = { ...prev };
        newlyAdded.forEach((p) => {
          next[p.id] = true;
        });
        return next;
      });
      setModelInput('');
      showToast(`${newlyAdded.length}개 제품을 LG 공식홈페이지에서 불러왔습니다.`);
    }

    if (failedModels.length > 0) {
      setScrapeError(
        `LG 공홈에서 찾지 못한 모델: ${failedModels.join(', ')} (직접 입력 추가 또는 모델명 확인 후 재시도)`
      );
    }

    setScrapeStatus(null);
    setIsScraping(false);
  };

  const handleAddFromCatalog = (item: any) => {
    const careOpts: CareOptionItem[] = (item.careOptions || []).map((o: any) => ({
      cycle: o.cycle || '6개월',
      type: o.type || '방문케어',
      p5Base: Number(o.p5Base) || 0,
      p5Discount: Number(o.p5Discount) || calc10PercentDiscount(Number(o.p5Base) || 0),
      p6Base: Number(o.p6Base) || 0,
      p6Discount: Number(o.p6Discount) || calc10PercentDiscount(Number(o.p6Base) || 0),
    }));
    const defaultOpt = careOpts[0];
    const prodId = makeProductId();
    const newProd: ComparisonProduct = {
      id: prodId,
      name: item.name,
      model: item.model,
      category: item.category || '가전',
      thumbnail: item.image || '',
      refUrl: item.refUrl || '',
      badge: '',
      comment: '',
      careService: defaultOpt
        ? `${defaultOpt.type} (${defaultOpt.cycle})`
        : `${(item.careTypes && item.careTypes[0]) || '방문케어'} (${(item.careCycles && item.careCycles[0]) || '6개월'})`,
      period: '5년·6년',
      regularPrice5Year: Number(item.rentalPrice5Year) || 0,
      discountPrice5Year: Number(item.discountPrice5Year) || 0,
      regularPrice6Year: Number(item.rentalPrice6Year) || 0,
      discountPrice6Year: Number(item.discountPrice6Year) || 0,
      careOptions: careOpts,
      specifications: item.specifications || [],
      isOfficialVerified: Boolean(item.isOfficialVerified),
    };
    setProducts((prev) => [...prev, newProd]);
    setExpandedProductIds((prev) => ({ ...prev, [prodId]: true }));
    setIsCatalogPickerOpen(false);
    showToast(`[${item.model}] 제품을 추가했습니다.`);
  };

  const handleAddManualProduct = () => {
    const prodId = makeProductId();
    const newProd: ComparisonProduct = {
      id: prodId,
      name: '',
      model: '',
      category: '가전',
      thumbnail: '',
      refUrl: '',
      badge: '',
      comment: '',
      careService: '방문케어 (6개월)',
      period: '5년·6년',
      regularPrice5Year: 0,
      discountPrice5Year: 0,
      regularPrice6Year: 0,
      discountPrice6Year: 0,
      careOptions: [],
      specifications: [],
      isOfficialVerified: false,
    };
    setProducts((prev) => [...prev, newProd]);
    setExpandedProductIds((prev) => ({ ...prev, [prodId]: true }));
  };

  const updateProductField = (id: string, patch: Partial<ComparisonProduct>) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const moveProduct = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= products.length) return;
    setProducts((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(targetIndex, 0, item);
      return next;
    });
  };

  const removeProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSelectCareOption = (prod: ComparisonProduct, optIdx: number) => {
    const opt = prod.careOptions?.[optIdx];
    if (!opt) return;
    updateProductField(prod.id, {
      careService: `${opt.type} (${opt.cycle})`,
      regularPrice5Year: opt.p5Base,
      discountPrice5Year: opt.p5Discount || calc10PercentDiscount(opt.p5Base),
      regularPrice6Year: opt.p6Base,
      discountPrice6Year: opt.p6Discount || calc10PercentDiscount(opt.p6Base),
    });
  };

  const handleSave = async (): Promise<{ id: Id<'lg_comparisons'>; shortId: string } | null> => {
    if (!title.trim()) {
      alert('비교표 제목을 입력해 주세요.');
      return null;
    }
    if (products.length === 0) {
      alert('최소 1개 이상의 제품을 추가해 주세요.');
      return null;
    }

    if (!adminToken) {
      alert('총괄관리자 인증 세션이 없습니다. 다시 로그인해 주세요.');
      return null;
    }

    setIsSaving(true);
    try {
      const sanitizedProducts = products.map((p) => ({
        ...p,
        name: p.name.trim() || p.model.trim() || 'LG 가전구독 제품',
        model: p.model.trim() || '-',
        thumbnail: p.thumbnail.trim(),
        careService: p.careService.trim() || '방문케어',
        regularPrice5Year: Number(p.regularPrice5Year) || 0,
        discountPrice5Year: Number(p.discountPrice5Year) || 0,
        regularPrice6Year: Number(p.regularPrice6Year) || 0,
        discountPrice6Year: Number(p.discountPrice6Year) || 0,
      }));

      if (selectedId) {
        const res = await updateComparison({
          adminToken,
          id: selectedId,
          title: title.trim(),
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          inquiryId,
          greeting: greeting.trim() || undefined,
          defaultPeriod,
          products: sanitizedProducts,
        });
        showToast('비교표가 저장되었습니다.');
        return res;
      } else {
        const res = await createComparison({
          adminToken,
          title: title.trim(),
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          inquiryId,
          channelId: channelId || undefined,
          greeting: greeting.trim() || undefined,
          defaultPeriod,
          products: sanitizedProducts,
        });
        setSelectedId(res.id);
        showToast('새 비교표가 생성되었습니다.');
        return res;
      }
    } catch (err: any) {
      alert(`저장 실패: ${err?.message || '알 수 없는 오류'}`);
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const getCompareUrl = (shortId: string) => {
    return `${window.location.origin}/lg-compare/${shortId}`;
  };

  const ensureSavedAndGetShortId = async (): Promise<{ id: Id<'lg_comparisons'>; shortId: string } | null> => {
    if (activeComparison?.shortId && selectedId) {
      // Save latest changes automatically before sharing/previewing
      return await handleSave();
    }
    return await handleSave();
  };

  const handleCopyLink = async () => {
    const saved = await ensureSavedAndGetShortId();
    if (!saved) return;
    const url = getCompareUrl(saved.shortId);
    await navigator.clipboard.writeText(url);
    if (adminToken) {
      await recordSend({
        adminToken,
        id: saved.id,
        method: 'link',
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
      });
    }
    setCopiedType('link');
    setTimeout(() => setCopiedType(null), 2000);
    showToast('고객용 비교표 링크가 복사되었습니다.');
  };

  const buildShareText = (url: string, targetName?: string) => {
    const resolvedName = (targetName !== undefined ? targetName : customerName).trim();
    const namePrefix = resolvedName ? `${resolvedName} 고객님, ` : '';
    const periodKey = defaultPeriod === '5년' ? '5년' : '6년';
    const lines = products.slice(0, 5).map((p, idx) => {
      const reg = defaultPeriod === '5년' ? p.regularPrice5Year : p.regularPrice6Year;
      const disc = defaultPeriod === '5년' ? p.discountPrice5Year : p.discountPrice6Year;
      return `${idx + 1}. ${p.name} (${p.model})\n   · ${p.careService} / ${periodKey}\n   · 정가 월 ${formatWon(reg)}원 → 할인가 월 ${formatWon(disc)}원`;
    });
    const moreText = products.length > 5 ? `\n외 ${products.length - 5}개 제품 포함` : '';

    return `[효원상조 × LG전자 공식 가전구독]\n${namePrefix}요청하신 LG 구독제품 맞춤 비교표입니다.\n\n${lines.join('\n\n')}${moreText}\n\n▼ 모바일에서 한눈에 비교하기 ▼\n${url}`;
  };

  const handleCopyKakaoText = async () => {
    const saved = await ensureSavedAndGetShortId();
    if (!saved) return;
    const url = getCompareUrl(saved.shortId);
    const text = buildShareText(url);
    await navigator.clipboard.writeText(text);
    if (adminToken) {
      await recordSend({
        adminToken,
        id: saved.id,
        method: 'kakao',
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
      });
    }
    setCopiedType('kakao');
    setTimeout(() => setCopiedType(null), 2000);
    showToast('카카오톡 공유 문구가 복사되었습니다. 카톡창에 붙여넣기 하세요!');
  };

  const findInquiryByPhone = (rawPhone: string) => {
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 10) return undefined;
    return inquiries.find((i) => (i.phone || '').replace(/\D/g, '') === digits);
  };

  const handleOpenSmsModal = async () => {
    const saved = await ensureSavedAndGetShortId();
    if (!saved) return;
    const url = getCompareUrl(saved.shortId);
    const matched = !inquiryId && customerPhone ? findInquiryByPhone(customerPhone) : undefined;
    const resolvedInquiryId = inquiryId || matched?._id;
    const resolvedName = customerName || matched?.name || '';
    const resolvedPhone = customerPhone || (matched?.phone ? formatPhoneNumber(matched.phone) : '');

    setSmsCompareUrl(url);
    setSmsCustomerId(resolvedInquiryId);
    setSmsCustomerName(resolvedName);
    setSmsCustomerSearch('');
    setIsSmsCustomerListOpen(!resolvedInquiryId);
    setSmsReceiver(resolvedPhone);
    setSmsTitle(`[효원상조 × LG구독] ${resolvedName ? `${resolvedName}님 ` : ''}맞춤 비교표 안내`);
    setSmsMessage(buildShareText(url, resolvedName));
    setIsSmsModalOpen(true);
  };

  const handleSendSms = async () => {
    const cleanPhone = smsReceiver.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      alert('올바른 수신자 휴대폰 번호를 입력해 주세요.');
      return;
    }
    if (!smsMessage.trim()) {
      alert('발송할 문자 내용을 입력해 주세요.');
      return;
    }
    const matchedByPhone = !smsCustomerId ? findInquiryByPhone(cleanPhone) : undefined;
    const finalInquiryId = smsCustomerId || matchedByPhone?._id;
    const finalCustomerName = (smsCustomerName || matchedByPhone?.name || customerName).trim() || undefined;

    setIsSendingSms(true);
    try {
      const res = await sendCustomGuideSms({
        inquiryId: finalInquiryId,
        customerName: finalCustomerName,
        customerPhone: cleanPhone,
        smsType: 'LG구독비교',
        senderName: userType === 'channel' ? channelId : '본사관리자',
        title: smsTitle.trim() || '[효원상조 × LG구독] 맞춤 비교표',
        message: smsMessage.trim(),
      });
      if (selectedId && adminToken) {
        await recordSend({
          adminToken,
          id: selectedId,
          method: 'sms',
          customerName: finalCustomerName,
          customerPhone: formatPhoneNumber(cleanPhone),
        });
      }
      setIsSmsModalOpen(false);
      showToast(
        finalInquiryId
          ? `${res?.message || '문자가 발송되었습니다.'} (고객관리 문자내역에 기록됨)`
          : res?.message || '비교표 문자가 발송되었습니다.'
      );
    } catch (err: any) {
      alert(`문자 발송 오류: ${err?.message || '발송에 실패했습니다.'}`);
    } finally {
      setIsSendingSms(false);
    }
  };

  const handlePreviewMobile = async () => {
    const saved = await ensureSavedAndGetShortId();
    if (!saved) return;
    window.open(getCompareUrl(saved.shortId), '_blank');
  };

  const handleDeleteComparison = async (id: Id<'lg_comparisons'>, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!adminToken) {
      alert('총괄관리자 인증 세션이 없습니다. 다시 로그인해 주세요.');
      return;
    }
    if (!confirm('이 비교표를 삭제하시겠습니까?')) return;
    await removeComparison({ adminToken, id });
    if (selectedId === id) {
      handleResetNew();
    }
    showToast('비교표가 삭제되었습니다.');
  };

  return (
    <div className="space-y-5">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1e352b] text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-[13px] font-semibold animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-2xl border border-[#e3e7e3] shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[#A50034]/10 text-[#A50034] flex items-center justify-center">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-[18px] font-extrabold text-[#1c2621]">LG구독 비교 관리</h1>
              <p className="text-[12.5px] text-[#5e6e65]">
                모델명 입력 시 LG 공식홈페이지에서 제품 정보·스펙·구독료를 자동 수집해 고객 맞춤 모바일 비교표를 생성합니다.
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleResetNew}
          className="px-4 py-2.5 rounded-xl bg-[#295e52] hover:bg-[#1f493f] text-white text-[13px] font-bold flex items-center gap-2 transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>새 비교표 만들기</span>
        </button>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Saved Comparisons List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#e3e7e3] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#edf0ed]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[14px] font-bold text-[#1c2621]">
                저장된 비교표 <span className="text-[#295e52]">({comparisons.length})</span>
              </h2>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#7c8c83] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="고객명, 연락처, 모델명 검색..."
                className="w-full pl-9 pr-3 py-2 text-[12.5px] bg-[#f7f8f6] border border-[#e1e5e1] rounded-xl focus:outline-none focus:border-[#295e52]"
              />
            </div>
          </div>

          <div className="max-h-[680px] overflow-y-auto divide-y divide-[#f0f2f0]">
            {filteredComparisons.length === 0 ? (
              <div className="p-8 text-center text-[12.5px] text-[#7c8c83]">
                저장된 비교표가 없습니다.
                <br />
                우측에서 모델명을 입력해 비교표를 만들어보세요!
              </div>
            ) : (
              filteredComparisons.map((comp) => {
                const isSelected = comp._id === selectedId;
                return (
                  <div
                    key={comp._id}
                    onClick={() => handleSelectComparison(comp)}
                    className={`p-3.5 cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#eef5f2] border-l-4 border-l-[#295e52]' : 'hover:bg-[#f9faf9]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#A50034]/10 text-[#A50034]">
                            {comp.products?.length || 0}개 제품
                          </span>
                          {comp.customerName && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#e9eeeb] text-[#35463d]">
                              {comp.customerName}
                            </span>
                          )}
                          {(comp.viewCount ?? 0) > 0 && (
                            <span className="text-[10.5px] text-[#6d7e75] flex items-center gap-0.5">
                              <Eye className="w-3 h-3" /> {comp.viewCount}
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] font-bold text-[#1c2621] truncate">{comp.title}</p>
                        <p className="text-[11.5px] text-[#6d7e75] truncate mt-0.5">
                          {comp.products?.map((p: any) => p.model).join(', ') || '제품 없음'}
                        </p>
                        <div className="flex items-center gap-2 mt-1.5 text-[10.5px] text-[#8a9890] flex-wrap">
                          <span>{new Date(comp.createdAt).toLocaleDateString('ko-KR')}</span>
                          {comp.lastSentMethod && (
                            <span className="text-[#295e52] font-semibold">
                              · {comp.lastSentMethod === 'sms' ? '문자발송됨' : comp.lastSentMethod === 'kakao' ? '카톡복사됨' : '링크복사됨'}
                            </span>
                          )}
                        </div>
                        {(comp.lastSentAt || (comp.sentHistory && comp.sentHistory.length > 0)) && (() => {
                          const history = comp.sentHistory || [];
                          const uniqueRecipients: string[] = [];
                          for (const h of history) {
                            const label = h.customerName
                              ? h.customerPhone
                                ? `${h.customerName}(${h.customerPhone})`
                                : h.customerName
                              : h.customerPhone || '';
                            if (label && !uniqueRecipients.includes(label)) {
                              uniqueRecipients.push(label);
                            }
                          }
                          const fallbackLabel = comp.lastSentToName
                            ? comp.lastSentToPhone
                              ? `${comp.lastSentToName}(${comp.lastSentToPhone})`
                              : comp.lastSentToName
                            : comp.lastSentToPhone || (comp.customerName ? `${comp.customerName}${comp.customerPhone ? `(${comp.customerPhone})` : ''}` : '');

                          const displayRecipients = uniqueRecipients.length > 0
                            ? uniqueRecipients
                            : fallbackLabel
                              ? [fallbackLabel]
                              : [];

                          if (displayRecipients.length === 0) return null;
                          return (
                            <div className="mt-1.5 px-2 py-1 rounded-md bg-[#eef5f2] text-[#1f493f] text-[10.5px] font-semibold truncate">
                              발송 고객: {displayRecipients.slice(0, 2).join(', ')}
                              {displayRecipients.length > 2 ? ` 외 ${displayRecipients.length - 2}명` : ''}
                            </div>
                          );
                        })()}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title="고객 화면 열기"
                          onClick={(e) => {
                            e.stopPropagation();
                            window.open(getCompareUrl(comp.shortId), '_blank');
                          }}
                          className="p-1.5 rounded-lg text-[#5e6e65] hover:bg-white hover:text-[#295e52]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="삭제"
                          onClick={(e) => handleDeleteComparison(comp._id, e)}
                          className="p-1.5 rounded-lg text-[#8a9890] hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Comparison Editor */}
        <div className="lg:col-span-8 space-y-4">
          {/* Action & Share Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-[#e3e7e3] shadow-sm flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`text-[11.5px] font-bold px-2.5 py-1 rounded-full ${
                  selectedId ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                }`}
              >
                {selectedId ? `편집 중 · /lg-compare/${activeComparison?.shortId || ''}` : '새 비교표 작성 중'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="px-3.5 py-2 rounded-xl bg-[#295e52] hover:bg-[#1f493f] text-white text-[12.5px] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>저장하기</span>
              </button>
              <button
                type="button"
                onClick={handlePreviewMobile}
                disabled={isSaving || products.length === 0}
                className="px-3 py-2 rounded-xl bg-[#f3f5f3] hover:bg-[#e7ebe7] text-[#26332c] text-[12.5px] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>모바일 미리보기</span>
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                disabled={isSaving || products.length === 0}
                className="px-3 py-2 rounded-xl bg-[#f3f5f3] hover:bg-[#e7ebe7] text-[#26332c] text-[12.5px] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {copiedType === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>링크 복사</span>
              </button>
              <button
                type="button"
                onClick={handleCopyKakaoText}
                disabled={isSaving || products.length === 0}
                className="px-3 py-2 rounded-xl bg-[#FEE500] hover:bg-[#f5dc00] text-[#191919] text-[12.5px] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {copiedType === 'kakao' ? <Check className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />}
                <span>카톡 문구 복사</span>
              </button>
              <button
                type="button"
                onClick={handleOpenSmsModal}
                disabled={isSaving || products.length === 0}
                className="px-3.5 py-2 rounded-xl bg-[#A50034] hover:bg-[#8a002b] text-white text-[12.5px] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>문자 발송</span>
              </button>
            </div>
          </div>

          {/* Basic Info Card */}
          <div className="bg-white p-5 rounded-2xl border border-[#e3e7e3] shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold text-[#1c2621]">1. 고객 및 비교표 기본 정보</h3>
              <button
                type="button"
                onClick={() => setIsCustomerPickerOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-[#eef5f2] hover:bg-[#dfece6] text-[#295e52] text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <UserSearch className="w-3.5 h-3.5" />
                <span>LG구독 고객 불러오기</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label className="block text-[11.5px] font-semibold text-[#5e6e65] mb-1">고객명 (선택)</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomerName(val);
                    if (!selectedId && (!title || title === 'LG 가전구독 맞춤 비교표' || title.endsWith('고객님 LG 가전구독 맞춤 비교표'))) {
                      setTitle(val.trim() ? `${val.trim()} 고객님 LG 가전구독 맞춤 비교표` : 'LG 가전구독 맞춤 비교표');
                    }
                  }}
                  placeholder="예: 홍길동"
                  className="w-full px-3 py-2 text-[13px] border border-[#dce1dc] rounded-xl focus:outline-none focus:border-[#295e52]"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-[11.5px] font-semibold text-[#5e6e65] mb-1">연락처 (선택)</label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(formatPhoneNumber(e.target.value))}
                  placeholder="010-0000-0000"
                  className="w-full px-3 py-2 text-[13px] border border-[#dce1dc] rounded-xl focus:outline-none focus:border-[#295e52]"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-[11.5px] font-semibold text-[#5e6e65] mb-1">기본 구독 기간</label>
                <div className="grid grid-cols-2 gap-1.5 bg-[#f4f6f4] p-1 rounded-xl">
                  {(['6년', '5년'] as const).map((period) => (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setDefaultPeriod(period)}
                      className={`py-1.5 rounded-lg text-[12.5px] font-bold transition-colors cursor-pointer ${
                        defaultPeriod === period
                          ? 'bg-white text-[#295e52] shadow-sm'
                          : 'text-[#6d7e75] hover:text-[#1c2621]'
                      }`}
                    >
                      {period} ({period === '6년' ? '72개월' : '60개월'})
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11.5px] font-semibold text-[#5e6e65] mb-1">비교표 제목 *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 홍길동 고객님 LG 가전구독 맞춤 비교표"
                className="w-full px-3 py-2 text-[13px] font-semibold border border-[#dce1dc] rounded-xl focus:outline-none focus:border-[#295e52]"
              />
            </div>

            <div>
              <label className="block text-[11.5px] font-semibold text-[#5e6e65] mb-1">고객 안내 문구</label>
              <textarea
                rows={2}
                value={greeting}
                onChange={(e) => setGreeting(e.target.value)}
                className="w-full px-3 py-2 text-[12.5px] border border-[#dce1dc] rounded-xl focus:outline-none focus:border-[#295e52] resize-none"
              />
            </div>
          </div>

          {/* Model Lookup & Add Box */}
          <div className="bg-white p-5 rounded-2xl border border-[#e3e7e3] shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-bold text-[#1c2621]">
                  2. 비교 제품 추가 <span className="text-[#A50034]">({products.length}개)</span>
                </h3>
                <p className="text-[11.5px] text-[#6d7e75]">
                  모델명을 입력하면 LG 공식홈페이지(lge.co.kr)에서 썸네일, 제품명, 케어서비스, 정가/할인가, 스펙을 자동으로 불러옵니다.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCatalogPickerOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-[#f3f5f3] hover:bg-[#e7ebe7] text-[#26332c] text-[12px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  <span>등록 제품 선택</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddManualProduct}
                  className="px-3 py-1.5 rounded-lg bg-[#f3f5f3] hover:bg-[#e7ebe7] text-[#26332c] text-[12px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>직접 입력 추가</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#7c8c83] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={modelInput}
                  onChange={(e) => setModelInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleScrapeModels();
                    }
                  }}
                  disabled={isScraping}
                  placeholder="LG 모델명 입력 (여러 개는 쉼표로 구분: 예) WD507ACB, S5MB, FX25KN)"
                  className="w-full pl-10 pr-4 py-2.5 text-[13px] border border-[#cdd5cd] rounded-xl focus:outline-none focus:border-[#A50034] bg-[#fbfcfb]"
                />
              </div>
              <button
                type="button"
                onClick={handleScrapeModels}
                disabled={isScraping || !modelInput.trim()}
                className="px-5 py-2.5 rounded-xl bg-[#A50034] hover:bg-[#8a002b] text-white text-[13px] font-bold flex items-center justify-center gap-2 disabled:opacity-50 shrink-0 cursor-pointer"
              >
                {isScraping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isScraping ? '공홈 조회 중...' : 'LG 공홈 불러오기'}</span>
              </button>
            </div>

            {scrapeStatus && (
              <div className="p-3 rounded-xl bg-blue-50 text-blue-700 text-[12.5px] font-medium flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{scrapeStatus}</span>
              </div>
            )}

            {scrapeError && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[12.5px] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{scrapeError}</span>
              </div>
            )}

            {/* Product Cards */}
            {products.length === 0 ? (
              <div className="border-2 border-dashed border-[#e1e5e1] rounded-2xl p-10 text-center text-[#7c8c83] text-[13px]">
                아직 추가된 제품이 없습니다. 위 입력창에 LG 모델명을 입력해 제품을 추가해 주세요.
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                {products.map((prod, idx) => {
                  const isExpanded = expandedProductIds[prod.id] ?? true;
                  const isSpecExpanded = expandedSpecIds[prod.id] ?? false;
                  const rate5 = calcDiscountRate(prod.regularPrice5Year, prod.discountPrice5Year);
                  const rate6 = calcDiscountRate(prod.regularPrice6Year, prod.discountPrice6Year);

                  return (
                    <div
                      key={prod.id}
                      className="border border-[#dce1dc] rounded-2xl overflow-hidden bg-[#fcfdfc]"
                    >
                      {/* Product Card Header */}
                      <div
                        onClick={() =>
                          setExpandedProductIds((prev) => ({ ...prev, [prod.id]: !isExpanded }))
                        }
                        className="p-3.5 bg-[#f5f7f5] flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-[#295e52] text-white text-[11.5px] font-bold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          {prod.thumbnail ? (
                            <img
                              src={prod.thumbnail}
                              alt={prod.name}
                              className="w-11 h-11 rounded-lg object-contain bg-white border border-[#e3e7e3] shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-white border border-[#e3e7e3] flex items-center justify-center text-[10px] text-[#9aa69f] shrink-0">
                              이미지
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[13.5px] font-bold text-[#1c2621] truncate">
                                {prod.name || '새 제품'}
                              </span>
                              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#dce1dc] text-[#5e6e65]">
                                {prod.model || '모델명 미입력'}
                              </span>
                              {prod.isOfficialVerified && (
                                <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                                  공홈연동
                                </span>
                              )}
                              {prod.badge && (
                                <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-[#A50034] text-white">
                                  {prod.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-[11.5px] text-[#5e6e65] mt-0.5">
                              {prod.careService} · 6년 월 {formatWon(prod.discountPrice6Year)}원 ({rate6}%↓) · 5년 월{' '}
                              {formatWon(prod.discountPrice5Year)}원 ({rate5}%↓)
                            </p>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => moveProduct(idx, -1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded-lg hover:bg-white text-[#5e6e65] disabled:opacity-30"
                            title="위로 이동"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveProduct(idx, 1)}
                            disabled={idx === products.length - 1}
                            className="p-1.5 rounded-lg hover:bg-white text-[#5e6e65] disabled:opacity-30"
                            title="아래로 이동"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeProduct(prod.id)}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-red-500"
                            title="삭제"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedProductIds((prev) => ({ ...prev, [prod.id]: !isExpanded }))
                            }
                            className="p-1.5 rounded-lg hover:bg-white text-[#5e6e65]"
                          >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* Product Editable Body */}
                      {isExpanded && (
                        <div className="p-4 space-y-4 bg-white">
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-[#5e6e65] mb-1">제품명</label>
                              <input
                                type="text"
                                value={prod.name}
                                onChange={(e) => updateProductField(prod.id, { name: e.target.value })}
                                className="w-full px-3 py-1.5 text-[12.5px] border border-[#dce1dc] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#5e6e65] mb-1">모델명</label>
                              <input
                                type="text"
                                value={prod.model}
                                onChange={(e) => updateProductField(prod.id, { model: e.target.value })}
                                className="w-full px-3 py-1.5 text-[12.5px] font-mono border border-[#dce1dc] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#5e6e65] mb-1">카테고리</label>
                              <input
                                type="text"
                                value={prod.category || ''}
                                onChange={(e) => updateProductField(prod.id, { category: e.target.value })}
                                className="w-full px-3 py-1.5 text-[12.5px] border border-[#dce1dc] rounded-lg"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-[#5e6e65] mb-1">
                                썸네일 이미지 URL
                              </label>
                              <input
                                type="text"
                                value={prod.thumbnail}
                                onChange={(e) => updateProductField(prod.id, { thumbnail: e.target.value })}
                                placeholder="https://..."
                                className="w-full px-3 py-1.5 text-[12px] border border-[#dce1dc] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#5e6e65] mb-1">추천 배지</label>
                              <select
                                value={prod.badge || ''}
                                onChange={(e) => updateProductField(prod.id, { badge: e.target.value })}
                                className="w-full px-3 py-1.5 text-[12.5px] border border-[#dce1dc] rounded-lg bg-white"
                              >
                                {BADGE_OPTIONS.map((b) => (
                                  <option key={b || 'none'} value={b}>
                                    {b || '배지 없음'}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#5e6e65] mb-1">
                                한줄 코멘트 (선택)
                              </label>
                              <input
                                type="text"
                                value={prod.comment || ''}
                                onChange={(e) => updateProductField(prod.id, { comment: e.target.value })}
                                placeholder="예: 가성비 최고 인기 모델!"
                                className="w-full px-3 py-1.5 text-[12.5px] border border-[#dce1dc] rounded-lg"
                              />
                            </div>
                          </div>

                          {/* Care Service & Pricing */}
                          <div className="p-3.5 rounded-xl bg-[#f8faf8] border border-[#e5ebe5] space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {prod.careOptions && prod.careOptions.length > 0 && (
                                <div>
                                  <label className="block text-[11px] font-semibold text-[#295e52] mb-1">
                                    공홈 케어서비스 프리셋 선택 (요금 자동 반영)
                                  </label>
                                  <select
                                    onChange={(e) => handleSelectCareOption(prod, Number(e.target.value))}
                                    className="w-full px-3 py-1.5 text-[12.5px] border border-[#b9ccc2] rounded-lg bg-white"
                                  >
                                    {prod.careOptions.map((opt, oIdx) => (
                                      <option key={oIdx} value={oIdx}>
                                        {opt.type} ({opt.cycle}) — 6년 {formatWon(opt.p6Base)}원 / 5년{' '}
                                        {formatWon(opt.p5Base)}원
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                              <div className={prod.careOptions && prod.careOptions.length > 0 ? '' : 'sm:col-span-2'}>
                                <label className="block text-[11px] font-semibold text-[#5e6e65] mb-1">
                                  표시 케어서비스명
                                </label>
                                <input
                                  type="text"
                                  value={prod.careService}
                                  onChange={(e) => updateProductField(prod.id, { careService: e.target.value })}
                                  placeholder="예: 방문케어 (6개월)"
                                  className="w-full px-3 py-1.5 text-[12.5px] border border-[#dce1dc] rounded-lg bg-white"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <div>
                                <label className="block text-[11px] font-semibold text-[#5e6e65] mb-1">
                                  6년 정가 (월)
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="0"
                                  value={prod.regularPrice6Year ? prod.regularPrice6Year.toLocaleString('ko-KR') : ''}
                                  onChange={(e) => {
                                    const num = Number(e.target.value.replace(/[^\d]/g, '')) || 0;
                                    updateProductField(prod.id, { regularPrice6Year: num });
                                  }}
                                  className="w-full px-3 py-1.5 text-[12.5px] border border-[#dce1dc] rounded-lg bg-white text-right"
                                />
                              </div>
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[11px] font-bold text-[#A50034]">
                                    6년 할인가 ({rate6}%↓)
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateProductField(prod.id, {
                                        discountPrice6Year: calc10PercentDiscount(prod.regularPrice6Year),
                                      })
                                    }
                                    className="text-[10px] text-[#295e52] hover:underline flex items-center gap-0.5"
                                  >
                                    <Calculator className="w-2.5 h-2.5" /> 10%
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="0"
                                  value={prod.discountPrice6Year ? prod.discountPrice6Year.toLocaleString('ko-KR') : ''}
                                  onChange={(e) => {
                                    const num = Number(e.target.value.replace(/[^\d]/g, '')) || 0;
                                    updateProductField(prod.id, { discountPrice6Year: num });
                                  }}
                                  className="w-full px-3 py-1.5 text-[12.5px] font-bold text-[#A50034] border border-[#e3b5c3] rounded-lg bg-white text-right"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-[#5e6e65] mb-1">
                                  5년 정가 (월)
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="0"
                                  value={prod.regularPrice5Year ? prod.regularPrice5Year.toLocaleString('ko-KR') : ''}
                                  onChange={(e) => {
                                    const num = Number(e.target.value.replace(/[^\d]/g, '')) || 0;
                                    updateProductField(prod.id, { regularPrice5Year: num });
                                  }}
                                  className="w-full px-3 py-1.5 text-[12.5px] border border-[#dce1dc] rounded-lg bg-white text-right"
                                />
                              </div>
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[11px] font-bold text-[#A50034]">
                                    5년 할인가 ({rate5}%↓)
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateProductField(prod.id, {
                                        discountPrice5Year: calc10PercentDiscount(prod.regularPrice5Year),
                                      })
                                    }
                                    className="text-[10px] text-[#295e52] hover:underline flex items-center gap-0.5"
                                  >
                                    <Calculator className="w-2.5 h-2.5" /> 10%
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="0"
                                  value={prod.discountPrice5Year ? prod.discountPrice5Year.toLocaleString('ko-KR') : ''}
                                  onChange={(e) => {
                                    const num = Number(e.target.value.replace(/[^\d]/g, '')) || 0;
                                    updateProductField(prod.id, { discountPrice5Year: num });
                                  }}
                                  className="w-full px-3 py-1.5 text-[12.5px] font-bold text-[#A50034] border border-[#e3b5c3] rounded-lg bg-white text-right"
                                />
                              </div>
                            </div>
                          </div>

                          {/* Specs Editor Toggle */}
                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSpecIds((prev) => ({ ...prev, [prod.id]: !isSpecExpanded }))
                              }
                              className="text-[12px] font-bold text-[#295e52] hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              {isSpecExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              <span>상세 스펙 편집 ({prod.specifications?.length || 0}개 항목)</span>
                            </button>

                            {isSpecExpanded && (
                              <div className="mt-2.5 space-y-2 border border-[#e5ebe5] rounded-xl p-3 bg-[#fafbfa]">
                                {(prod.specifications || []).map((spec, sIdx) => (
                                  <div key={sIdx} className="grid grid-cols-12 gap-2 items-center">
                                    <input
                                      type="text"
                                      value={spec.name}
                                      placeholder="항목명 (예: 크기)"
                                      onChange={(e) => {
                                        const nextSpecs = [...(prod.specifications || [])];
                                        nextSpecs[sIdx] = { ...nextSpecs[sIdx], name: e.target.value };
                                        updateProductField(prod.id, { specifications: nextSpecs });
                                      }}
                                      className="col-span-4 px-2.5 py-1 text-[12px] border border-[#dce1dc] rounded-lg bg-white"
                                    />
                                    <input
                                      type="text"
                                      value={spec.value}
                                      placeholder="스펙 내용"
                                      onChange={(e) => {
                                        const nextSpecs = [...(prod.specifications || [])];
                                        nextSpecs[sIdx] = { ...nextSpecs[sIdx], value: e.target.value };
                                        updateProductField(prod.id, { specifications: nextSpecs });
                                      }}
                                      className="col-span-7 px-2.5 py-1 text-[12px] border border-[#dce1dc] rounded-lg bg-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextSpecs = (prod.specifications || []).filter((_, i) => i !== sIdx);
                                        updateProductField(prod.id, { specifications: nextSpecs });
                                      }}
                                      className="col-span-1 p-1 text-red-500 hover:bg-red-50 rounded flex justify-center"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextSpecs = [
                                      ...(prod.specifications || []),
                                      { category: '주요 스펙', name: '', value: '' },
                                    ];
                                    updateProductField(prod.id, { specifications: nextSpecs });
                                  }}
                                  className="text-[11.5px] font-bold text-[#295e52] flex items-center gap-1 pt-1"
                                >
                                  <Plus className="w-3.5 h-3.5" /> 스펙 항목 추가
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Customer Picker Modal */}
      {isCustomerPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#edf0ed] flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[#1c2621]">LG구독 고객 선택</h3>
              <button type="button" onClick={() => setIsCustomerPickerOpen(false)} className="p-1 text-[#7c8c83]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="고객명, 연락처, 문의제품 검색..."
                className="w-full px-3.5 py-2 text-[13px] border border-[#dce1dc] rounded-xl"
              />
              <div className="max-h-80 overflow-y-auto divide-y divide-[#f0f2f0]">
                {lgCustomers.map((c) => (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => {
                      setCustomerName(c.name || '');
                      setCustomerPhone(formatPhoneNumber(c.phone || ''));
                      setInquiryId(c._id);
                      if (c.name) {
                        setTitle(`${c.name} 고객님 LG 가전구독 맞춤 비교표`);
                      }
                      setIsCustomerPickerOpen(false);
                    }}
                    className="w-full text-left p-3 hover:bg-[#f4f7f5] flex items-center justify-between"
                  >
                    <div>
                      <p className="text-[13px] font-bold text-[#1c2621]">
                        {c.name} <span className="font-normal text-[#5e6e65]">({c.phone})</span>
                      </p>
                      <p className="text-[11.5px] text-[#7c8c83] truncate">
                        {c.productName || c.message || 'LG구독 문의'}
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-[#295e52] shrink-0">선택</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Catalog Picker Modal */}
      {isCatalogPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#edf0ed] flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[#1c2621]">등록된 LG구독 제품에서 선택</h3>
              <button type="button" onClick={() => setIsCatalogPickerOpen(false)} className="p-1 text-[#7c8c83]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="제품명, 모델명, 카테고리 검색..."
                className="w-full px-3.5 py-2 text-[13px] border border-[#dce1dc] rounded-xl"
              />
              <div className="max-h-96 overflow-y-auto divide-y divide-[#f0f2f0]">
                {filteredCatalog.map((item) => (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => handleAddFromCatalog(item)}
                    className="w-full text-left p-3 hover:bg-[#f4f7f5] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.image && (
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-11 h-11 rounded-lg object-contain bg-white border border-[#e3e7e3] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-[#1c2621] truncate">{item.name}</p>
                        <p className="text-[11.5px] text-[#5e6e65]">
                          {item.model} · {item.category} · 6년 할인가 월 {formatWon(item.discountPrice6Year)}원
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#eef5f2] text-[#295e52] text-[11.5px] font-bold shrink-0">
                      + 추가
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SMS Send Modal */}
      {isSmsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#edf0ed] flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[#1c2621]">고객에게 비교표 문자(LMS) 발송</h3>
              <button type="button" onClick={() => setIsSmsModalOpen(false)} className="p-1 text-[#7c8c83]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3 max-h-[82vh] overflow-y-auto">
              {/* 발송 고객 선택 (고객관리 문자연동) */}
              <div className="p-3 rounded-xl bg-[#f6f8f6] border border-[#dfe5df] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-bold text-[#1c2621]">
                    발송 고객 선택 <span className="text-[#295e52] font-normal">(고객관리 문자내역 연동)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSmsCustomerListOpen((v) => !v)}
                    className="text-[11.5px] font-bold text-[#295e52] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <UserSearch className="w-3.5 h-3.5" />
                    <span>{isSmsCustomerListOpen ? '목록 접기' : smsCustomerId ? '고객 변경' : '고객 선택하기'}</span>
                  </button>
                </div>

                {smsCustomerId ? (
                  <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-emerald-200">
                    <div className="text-[12px] text-[#1c2621] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>
                        <strong>{smsCustomerName}</strong> ({smsReceiver}) — 고객관리 문자관리에 자동 기록됩니다
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSmsCustomerId(undefined);
                        setSmsCustomerName('');
                      }}
                      className="text-[11px] text-[#7c8c83] hover:text-red-500 shrink-0"
                    >
                      연동해제
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#6d7e75]">
                    고객을 선택하면 발송한 문자가 <strong>고객관리 &gt; 문자관리</strong> 내역에 함께 저장됩니다.
                  </p>
                )}

                {isSmsCustomerListOpen && (
                  <div className="space-y-1.5 pt-1">
                    <input
                      type="text"
                      value={smsCustomerSearch}
                      onChange={(e) => setSmsCustomerSearch(e.target.value)}
                      placeholder="고객명, 연락처, 문의상품 검색..."
                      className="w-full px-3 py-1.5 text-[12px] border border-[#dce1dc] rounded-lg bg-white"
                    />
                    <div className="max-h-40 overflow-y-auto bg-white border border-[#e3e7e3] rounded-lg divide-y divide-[#f0f2f0]">
                      {smsSelectableCustomers.length === 0 ? (
                        <div className="p-3 text-center text-[11.5px] text-[#7c8c83]">검색 결과가 없습니다.</div>
                      ) : (
                        smsSelectableCustomers.map((c) => {
                          const isLg = isLgCareCustomer(c);
                          return (
                            <button
                              key={c._id}
                              type="button"
                              onClick={() => {
                                const formatted = formatPhoneNumber(c.phone || '');
                                setSmsCustomerId(c._id);
                                setSmsCustomerName(c.name || '');
                                setSmsReceiver(formatted);
                                setSmsTitle(
                                  `[효원상조 × LG구독] ${c.name ? `${c.name}님 ` : ''}맞춤 비교표 안내`
                                );
                                if (smsCompareUrl) {
                                  setSmsMessage(buildShareText(smsCompareUrl, c.name || ''));
                                }
                                setIsSmsCustomerListOpen(false);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-[#eef5f2] flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  {isLg && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#A50034]/10 text-[#A50034]">
                                      LG구독
                                    </span>
                                  )}
                                  <span className="text-[12.5px] font-bold text-[#1c2621]">{c.name}</span>
                                  <span className="text-[11.5px] text-[#5e6e65]">{c.phone}</span>
                                </div>
                                <p className="text-[11px] text-[#7c8c83] truncate">
                                  {c.productName || c.message || '문의 고객'}
                                </p>
                              </div>
                              <span className="text-[11px] font-bold text-[#295e52] shrink-0">선택</span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-[#5e6e65] mb-1">수신자 연락처</label>
                <input
                  type="text"
                  value={smsReceiver}
                  onChange={(e) => {
                    const formatted = formatPhoneNumber(e.target.value);
                    setSmsReceiver(formatted);
                    const matched = findInquiryByPhone(formatted);
                    if (matched) {
                      setSmsCustomerId(matched._id);
                      setSmsCustomerName(matched.name || '');
                    } else {
                      setSmsCustomerId(undefined);
                      setSmsCustomerName('');
                    }
                  }}
                  placeholder="010-0000-0000"
                  className="w-full px-3 py-2 text-[13px] border border-[#dce1dc] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#5e6e65] mb-1">문자 제목</label>
                <input
                  type="text"
                  value={smsTitle}
                  onChange={(e) => setSmsTitle(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#dce1dc] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#5e6e65] mb-1">문자 내용</label>
                <textarea
                  rows={9}
                  value={smsMessage}
                  onChange={(e) => setSmsMessage(e.target.value)}
                  className="w-full px-3 py-2 text-[12.5px] border border-[#dce1dc] rounded-xl leading-relaxed"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSmsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#f3f5f3] text-[#45554e] text-[13px] font-bold"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleSendSms}
                  disabled={isSendingSms}
                  className="px-5 py-2 rounded-xl bg-[#A50034] hover:bg-[#8a002b] text-white text-[13px] font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSendingSms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>발송하기</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
