import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  X,
  Trash2,
  Save,
  Send,
  Copy,
  MessageCircle,
  History,
  Paperclip,
  Upload,
  FileText,
  Image as ImageIcon,
  ExternalLink,
  Loader2,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  Users,
  Recycle,
  CheckCircle2,
  AlertCircle,
  Phone,
  Sparkles,
} from 'lucide-react';
import { useQuery, useMutation, useAction } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { Id } from '../../convex/_generated/dataModel';
import { RecentSmsCell, LatestSmsSummary } from '../components/RecentSmsCell';
import CardColumnToggle, { useCardColumns } from '../components/CardColumnToggle';
import LgDiscountInviteSmsModal, {
  LgDiscountSmsCell,
  LG_DISCOUNT_SMS_DEFAULT_TITLE,
  buildLgDiscountInviteSmsMessage,
} from '../components/LgDiscountInviteSmsModal';
import { formatPhoneNumber } from '../utils/phone';
import {
  getInquiryActivityBadge,
  getInquiryActivityTime,
  useNowTick,
} from '../utils/inquiryActivity';

interface LgDiscountCustomerManagementProps {
  channelId?: string;
  userType?: 'admin' | 'channel' | 'head_office';
}

const formatFileSize = (bytes?: number): string => {
  if (!bytes || !Number.isFinite(bytes)) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatDateTime = (ts?: number): string => {
  if (!ts) return '-';
  const d = new Date(ts + 9 * 60 * 60 * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd} ${hh}:${min}`;
};

const formatBirthHyphen = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
};

const isImageFile = (contentType?: string, fileName?: string): boolean => {
  if (contentType && contentType.startsWith('image/')) return true;
  if (!fileName) return false;
  return /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif)$/i.test(fileName);
};

export default function LgDiscountCustomerManagement({
  channelId,
  userType = 'admin',
}: LgDiscountCustomerManagementProps) {
  const isMasterAdmin = userType === 'admin';
  const nowTick = useNowTick(60_000);
  const [cardColumns, setCardColumns] = useCardColumns();

  const settings = useQuery(api.settings.get);
  const channels = useQuery(api.channels.get);
  const subChannelIds = useQuery(
    api.channels.getSubChannelIds,
    channelId ? { subdomain: channelId } : 'skip'
  );
  const inquiries = useQuery(
    api.inquiries.list,
    channelId ? (subChannelIds ? { channelIds: subChannelIds } : 'skip') : {}
  );

  const updateInquiry = useMutation(api.inquiries.update);
  const removeInquiry = useMutation(api.inquiries.remove);
  const generateProofFileUploadUrl = useMutation(api.inquiries.generateProofFileUploadUrl);
  const attachProofFile = useMutation(api.inquiries.attachProofFile);
  const removeProofFile = useMutation(api.inquiries.removeProofFile);

  const sendCustomGuideSms = useAction(api.sms.sendCustomGuideSms);
  const retrySmsLog = useAction(api.sms.retrySmsLog);
  const markInboundRead = useMutation(api.sms.markInboundRead);

  // 총괄 관리자 전용 문자 내역 조회
  const unreadSmsCounts = useQuery(api.sms.getUnreadInboundCounts, isMasterAdmin ? {} : 'skip') ?? {};
  const latestSmsMap = (useQuery(
    api.sms.getLatestSmsByInquiry,
    isMasterAdmin ? {} : 'skip'
  ) ?? {}) as Record<string, LatestSmsSummary>;

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [memberTypeFilter, setMemberTypeFilter] = useState<'all' | 'admin_member' | 'hyowon_existing' | 'guest'>('all');
  const [proofFilter, setProofFilter] = useState<'all' | 'attached' | 'missing'>('all');
  const [applyTypeFilter, setApplyTypeFilter] = useState<'all' | 'consult' | 'direct'>('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Drawer & modal state
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [drawerTab, setDrawerTab] = useState<'sms' | 'info' | 'history'>(isMasterAdmin ? 'sms' : 'info');
  const [discountSmsTarget, setDiscountSmsTarget] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);
  const proofFileInputRef = useRef<HTMLInputElement | null>(null);

  // Editable form state
  const [editStatus, setEditStatus] = useState('대기');
  const [editLgStatus, setEditLgStatus] = useState('');
  const [editMemo, setEditMemo] = useState('');
  const [editData, setEditData] = useState<any>({});

  // SMS tab state (Total Admin only)
  const [selectedTpl, setSelectedTpl] = useState<'invite' | 'consult' | 'followup' | 'custom'>('invite');
  const [smsTitle, setSmsTitle] = useState(LG_DISCOUNT_SMS_DEFAULT_TITLE);
  const [smsDraft, setSmsDraft] = useState('');
  const [sendingSms, setSendingSms] = useState(false);
  const [quickReply, setQuickReply] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      if (discountSmsTarget) return;
      if (selectedCustomer) {
        e.preventDefault();
        setSelectedCustomer(null);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [discountSmsTarget, selectedCustomer]);

  const smsLogs = useQuery(
    api.sms.listByInquiry,
    isMasterAdmin && selectedCustomer?._id ? { inquiryId: selectedCustomer._id } : 'skip'
  );
  const proofFiles = useQuery(
    api.inquiries.getProofFiles,
    selectedCustomer?._id ? { inquiryId: selectedCustomer._id } : 'skip'
  );

  // All discount customers (source === 'lg_official_member')
  const discountCustomers = useMemo(() => {
    if (!inquiries) return [];
    return inquiries
      .filter((i: any) => i.source === 'lg_official_member')
      .sort((a: any, b: any) => getInquiryActivityTime(b) - getInquiryActivityTime(a));
  }, [inquiries]);

  const companyPhone = (settings as any)?.footer?.phone || (settings as any)?.sms?.sender || '';
  const senderDisplayName = channelId
    ? channels?.find((c) => c.subdomain === channelId)?.channelName || channelId
    : '본사 관리자';

  const getMemberType = (c: any): 'admin_member' | 'hyowon_existing' | 'guest' => {
    if (c?.lgDiscountMemberType === 'admin_member') return 'admin_member';
    if (c?.lgDiscountMemberType === 'guest') return 'guest';
    return 'hyowon_existing';
  };

  const renderMemberTypeBadge = (type: 'admin_member' | 'hyowon_existing' | 'guest', compact = true) => {
    const cls = compact
      ? 'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap'
      : 'px-2 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap';
    if (type === 'admin_member') {
      return <span className={`${cls} bg-[#e6effa] text-[#1f4d82] border-[#c7daf2]`}>어드민 고객</span>;
    }
    if (type === 'guest') {
      return <span className={`${cls} bg-[#f1effb] text-[#5142a1] border-[#d8d2f4]`}>비회원 고객</span>;
    }
    return <span className={`${cls} bg-[#e8f4ee] text-[#22594a] border-[#c8e1d5]`}>기존 효원고객</span>;
  };

  const getApplyType = (c: any): 'consult' | 'direct' | null => {
    const raw = c?.lgOfficialSummary?.applyType;
    if (raw === 'consult' || raw === 'direct') return raw;
    return null;
  };

  const renderApplyTypeBadge = (type: 'consult' | 'direct' | null, compact = true) => {
    if (!type) return null;
    const cls = compact
      ? 'inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap'
      : 'inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap';
    if (type === 'consult') {
      return (
        <span className={`${cls} bg-[#e6f0fb] text-[#1d4f8a] border-[#c4dbf5]`}>
          상담받고 신청
        </span>
      );
    }
    return (
      <span className={`${cls} bg-[#fdecef] text-[#b4183d] border-[#f4c6d0]`}>
        다이렉트 접수
      </span>
    );
  };

  const getProofCount = (c: any): number =>
    Array.isArray(c?.hyowonProofFiles) ? c.hyowonProofFiles.length : 0;

  const summary = useMemo(() => {
    const total = discountCustomers.length;
    const adminMember = discountCustomers.filter((c) => getMemberType(c) === 'admin_member').length;
    const guest = discountCustomers.filter((c) => getMemberType(c) === 'guest').length;
    const hyowonExisting = total - adminMember - guest;
    const proofAttached = discountCustomers.filter((c) => getProofCount(c) > 0).length;
    return { total, adminMember, hyowonExisting, guest, proofAttached };
  }, [discountCustomers]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return discountCustomers.filter((c: any) => {
      if (memberTypeFilter !== 'all' && getMemberType(c) !== memberTypeFilter) return false;
      if (proofFilter === 'attached' && getProofCount(c) === 0) return false;
      if (proofFilter === 'missing' && getProofCount(c) > 0) return false;
      if (applyTypeFilter !== 'all' && getApplyType(c) !== applyTypeFilter) return false;
      if (statusFilter !== 'all' && (c.status || '대기') !== statusFilter) return false;
      if (q) {
        const hay = [
          c.name,
          c.phone,
          c.productName,
          c.appliance,
          c.lgOfficialReceiptNo,
          c.lgSubscribeModel,
          c.message,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [discountCustomers, memberTypeFilter, proofFilter, applyTypeFilter, statusFilter, searchQuery]);

  const statusOptions = useMemo(() => {
    const raw = (settings as any)?.statuses;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.filter((s: any) => s.isUsed !== false);
    }
    return [
      { name: '대기', color: '#8a6022' },
      { name: '상담완료', color: '#295e52' },
      { name: '거절', color: '#a94442' },
    ];
  }, [settings]);

  const getStatusStyle = (statusName?: string) => {
    const s = statusName || '대기';
    if (s === '상담완료' || s === '완료' || s === '계약완료') return { bg: '#e6f4ec', text: '#1d6844' };
    if (s === '거절' || s === '취소' || s === '불가') return { bg: '#fdeceb', text: '#b03a2e' };
    if (s === '부재중' || s === '보류') return { bg: '#fff4e5', text: '#a35d00' };
    return { bg: '#edf1ed', text: '#4a5a52' };
  };

  const buildTemplateMessage = (
    tpl: 'invite' | 'consult' | 'followup' | 'custom',
    customer: any
  ): { title: string; body: string } => {
    const name = customer?.name || '고객';
    const offSum = customer?.lgOfficialSummary;
    const prod = customer?.lgSubscribeProduct;
    const modelLabel = prod?.name
      ? `${prod.name}${prod.model ? ` (${prod.model})` : ''}`
      : customer?.appliance || 'LG 가전구독';

    if (tpl === 'invite') {
      return {
        title: LG_DISCOUNT_SMS_DEFAULT_TITLE,
        body: buildLgDiscountInviteSmsMessage(name, companyPhone),
      };
    }
    if (tpl === 'consult') {
      return {
        title: '[효원상조] LG 가전구독 10% 할인 신청 안내',
        body: `[효원상조] ${name}님, LG 가전구독 10% 할인 신청 안내드립니다.

신청 내역: ${modelLabel}${
          offSum?.hyowonMonthly
            ? `\n효원 할인가: 월 ${Number(offSum.hyowonMonthly).toLocaleString('ko-KR')}원`
            : ''
        }${customer?.lgOfficialReceiptNo ? `\n접수번호: ${customer.lgOfficialReceiptNo}` : ''}

담당 상담사가 순차적으로 연락드려 자세한 조건과 혜택을 안내드리겠습니다.
${companyPhone ? `문의: 효원상조 ${companyPhone}` : ''}`.trim(),
      };
    }
    if (tpl === 'followup') {
      return {
        title: '[효원상조] 상담 연결 안내',
        body: `안녕하세요, ${name}님. 효원상조 LG 가전구독 전담 상담센터입니다.

신청해 주신 구독할인 상담 안내차 연락드렸으나 부재중이어서 문자 남깁니다.
통화 가능하신 시간대를 편하게 회신해 주시면 맞춰서 다시 연락드리겠습니다.

${companyPhone ? `문의: 효원상조 ${companyPhone}` : ''}`.trim(),
      };
    }
    return { title: '[효원상조] 구독할인 안내', body: '' };
  };

  // Sync drawer when opening a customer
  useEffect(() => {
    if (!selectedCustomer) return;
    const offSum = selectedCustomer.lgOfficialSummary || {};
    setEditStatus(selectedCustomer.status || '대기');
    setEditLgStatus(selectedCustomer.lgSubscribeStatus || '');
    setEditMemo('');
    setProofError(null);
    setDrawerTab(isMasterAdmin ? 'sms' : 'info');
    setEditData({
      name: selectedCustomer.name || '',
      phone: formatPhoneNumber(selectedCustomer.phone || ''),
      gender: selectedCustomer.gender || '',
      birth: selectedCustomer.birth ? formatBirthHyphen(selectedCustomer.birth) : '',
      address: selectedCustomer.address || '',
      detailAddress: selectedCustomer.detailAddress || '',
      contractorAddress: offSum.contractorAddress || '',
      sameAsContractor: offSum.sameAsContractor !== undefined ? Boolean(offSum.sameAsContractor) : true,
      recipientName: offSum.recipientName || selectedCustomer.name || '',
      recipientPhone: formatPhoneNumber(offSum.recipientPhone || selectedCustomer.phone || ''),
      deliveryAddress: offSum.deliveryAddress || '',
      deliveryRequest: offSum.deliveryRequest || '',
      oldAppliancePickup: Boolean(offSum.oldAppliancePickup),
      appliance: selectedCustomer.appliance || '',
      lgDiscountMemberType: getMemberType(selectedCustomer),
    });

    const initial = buildTemplateMessage('invite', selectedCustomer);
    setSelectedTpl('invite');
    setSmsTitle(initial.title);
    setSmsDraft(initial.body);
    setQuickReply('');

    if (isMasterAdmin && (unreadSmsCounts[String(selectedCustomer._id)] || 0) > 0) {
      markInboundRead({ inquiryId: selectedCustomer._id }).catch(() => {});
    }
  }, [selectedCustomer?._id, isMasterAdmin]);

  // Keep selectedCustomer refreshed when inquiries live query updates
  useEffect(() => {
    if (!selectedCustomer || !inquiries) return;
    const fresh = inquiries.find((i: any) => i._id === selectedCustomer._id);
    if (fresh && fresh !== selectedCustomer) {
      setSelectedCustomer(fresh);
    }
  }, [inquiries]);

  const handleSelectTpl = (tpl: 'invite' | 'consult' | 'followup' | 'custom') => {
    setSelectedTpl(tpl);
    if (!selectedCustomer) return;
    const built = buildTemplateMessage(tpl, selectedCustomer);
    setSmsTitle(built.title);
    setSmsDraft(built.body);
  };

  const handleSave = async () => {
    if (!selectedCustomer) return;
    setSaving(true);
    try {
      const prevSum = selectedCustomer.lgOfficialSummary;
      const updates: any = {
        id: selectedCustomer._id,
        name: editData.name.trim() || selectedCustomer.name,
        phone: editData.phone.trim() || selectedCustomer.phone,
        gender: editData.gender || undefined,
        birth: editData.birth || undefined,
        address: editData.address || undefined,
        detailAddress: editData.detailAddress || undefined,
        appliance: editData.appliance || undefined,
        status: editStatus,
        lgSubscribeStatus: editLgStatus || undefined,
      };
      if (prevSum) {
        const same = Boolean(editData.sameAsContractor);
        updates.lgOfficialSummary = {
          ...prevSum,
          sameAsContractor: same,
          contractorAddress: editData.contractorAddress || prevSum.contractorAddress,
          recipientName: same ? updates.name : editData.recipientName || updates.name,
          recipientPhone: same ? updates.phone : editData.recipientPhone || updates.phone,
          deliveryAddress: editData.deliveryAddress || `${updates.address || ''} ${updates.detailAddress || ''}`.trim(),
          deliveryRequest: editData.deliveryRequest || undefined,
          oldAppliancePickup: Boolean(editData.oldAppliancePickup),
        };
      }
      if (editMemo.trim()) {
        const prevHist = Array.isArray(selectedCustomer.memoHistory) ? selectedCustomer.memoHistory : [];
        updates.memoHistory = [
          ...prevHist,
          {
            date: formatDateTime(Date.now()),
            status: editStatus,
            memo: editMemo.trim(),
            writer: senderDisplayName,
          },
        ];
      }
      await updateInquiry(updates);
      setEditMemo('');
      setSelectedCustomer(null);
      setSavedToast('수정사항이 저장되었습니다.');
      setTimeout(() => setSavedToast(null), 2600);
    } catch (err: any) {
      alert(err?.message || '저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedCustomer) return;
    if (!confirm(`'${selectedCustomer.name}' 고객의 구독할인 신청 내역을 삭제하시겠습니까?`)) return;
    try {
      await removeInquiry({ id: selectedCustomer._id });
      setSelectedIds((prev) => prev.filter((id) => id !== String(selectedCustomer._id)));
      setSelectedCustomer(null);
      setSavedToast('고객 내역이 삭제되었습니다.');
      setTimeout(() => setSavedToast(null), 2600);
    } catch (err: any) {
      alert(err?.message || '삭제 중 오류가 발생했습니다.');
    }
  };

  const visibleIds = useMemo(() => filteredList.map((c: any) => String(c._id)), [filteredList]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds(visibleIds);
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0 || bulkDeleting) return;
    if (!confirm(`선택한 ${selectedIds.length}명의 구독할인 신청 내역을 삭제하시겠습니까?`)) return;
    setBulkDeleting(true);
    try {
      const targetIds = [...selectedIds];
      for (const id of targetIds) {
        await removeInquiry({ id: id as Id<'inquiries'> });
      }
      if (selectedCustomer && targetIds.includes(String(selectedCustomer._id))) {
        setSelectedCustomer(null);
      }
      setSelectedIds([]);
      setSavedToast(`선택한 ${targetIds.length}건이 삭제되었습니다.`);
      setTimeout(() => setSavedToast(null), 2600);
    } catch (err: any) {
      alert(err?.message || '선택 삭제 중 오류가 발생했습니다.');
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleProofFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = Array.from(e.target.files ?? []) as File[];
    e.target.value = '';
    if (!selectedCustomer || files.length === 0) return;

    const oversized = files.find((f) => f.size > 20 * 1024 * 1024);
    if (oversized) {
      setProofError(`'${oversized.name}' 파일이 20MB를 초과합니다.`);
      return;
    }

    setUploadingProof(true);
    setProofError(null);
    try {
      for (const file of files) {
        const postUrl = await generateProofFileUploadUrl({});
        const res = await fetch(postUrl, {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        });
        if (!res.ok) throw new Error(`'${file.name}' 업로드 실패`);
        const { storageId } = await res.json();
        await attachProofFile({
          inquiryId: selectedCustomer._id,
          storageId,
          fileName: file.name,
          contentType: file.type || 'application/octet-stream',
          size: file.size,
          uploadedBy: senderDisplayName,
        });
      }
    } catch (err: any) {
      setProofError(err?.message || '증빙 파일 업로드 중 오류가 발생했습니다.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleRemoveProofFile = async (storageId: Id<'_storage'>, fileName: string) => {
    if (!selectedCustomer) return;
    if (!confirm(`효원계약 증빙 '${fileName}' 파일을 삭제하시겠습니까?`)) return;
    try {
      await removeProofFile({ inquiryId: selectedCustomer._id, storageId });
    } catch (err: any) {
      alert(err?.message || '파일 삭제 중 오류가 발생했습니다.');
    }
  };

  const handleSendDrawerSms = async () => {
    if (!selectedCustomer || !smsDraft.trim()) return;
    setSendingSms(true);
    try {
      const res = await sendCustomGuideSms({
        inquiryId: selectedCustomer._id,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        smsType: selectedTpl === 'invite' ? '구독할인안내' : '상품안내',
        senderName: senderDisplayName,
        title: smsTitle.trim() || LG_DISCOUNT_SMS_DEFAULT_TITLE,
        message: smsDraft.trim(),
      });
      alert(res?.message || '문자를 발송했습니다.');
    } catch (err: any) {
      alert(err?.message || '문자 발송 실패');
    } finally {
      setSendingSms(false);
    }
  };

  const handleSendQuickReply = async () => {
    if (!selectedCustomer || !quickReply.trim()) return;
    setSendingReply(true);
    try {
      await sendCustomGuideSms({
        inquiryId: selectedCustomer._id,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        smsType: '자유문자',
        senderName: senderDisplayName,
        title: '[효원상조] 상담 답변',
        message: quickReply.trim(),
      });
      setQuickReply('');
    } catch (err: any) {
      alert(err?.message || '답장 발송 실패');
    } finally {
      setSendingReply(false);
    }
  };

  const isSelectedDiffInstaller = useMemo(() => {
    if (!selectedCustomer?.lgOfficialSummary) return false;
    return selectedCustomer.lgOfficialSummary.sameAsContractor === false;
  }, [selectedCustomer]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[#1f332c] tracking-tight flex items-center gap-2">
            고객 관리 (구독할인)
            <span className="text-[12px] font-bold px-2 py-0.5 rounded-full bg-[#e8f1ed] text-[#295e52]">
              효원 회원전용
            </span>
          </h1>
          <p className="text-[12.5px] text-[#6d7c74] mt-1">
            효원 회원전용 할인 랜딩 신청 고객(기존 효원고객 / 어드민 고객 / 비회원 고객)과 효원계약 증빙 파일을 관리합니다.
          </p>
        </div>
        {savedToast && (
          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#eaf7f0] border border-[#a9dbb9] text-[12.5px] font-bold text-[#175e38]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {savedToast}
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="adm-panel p-4 bg-white">
          <div className="flex items-center justify-between text-[12px] text-[#68776f] font-semibold">
            <span>전체 신청</span>
            <Users className="w-4 h-4 text-[#295e52]" />
          </div>
          <div className="text-[24px] font-extrabold text-[#1f332c] mt-1.5 tabular-nums">
            {summary.total}
            <span className="text-[12.5px] font-semibold text-[#7a877f] ml-1">명</span>
          </div>
        </div>
        <div className="adm-panel p-4 !bg-[#f5f8fd] !border-[#d4e0f0]">
          <div className="flex items-center justify-between text-[12px] text-[#2f5580] font-semibold">
            <span>어드민 고객</span>
            <UserCheck className="w-4 h-4 text-[#2f5580]" />
          </div>
          <div className="text-[24px] font-extrabold text-[#1d3e63] mt-1.5 tabular-nums">
            {summary.adminMember}
            <span className="text-[12.5px] font-semibold text-[#557394] ml-1">명</span>
          </div>
        </div>
        <div className="adm-panel p-4 !bg-[#f3f8f5] !border-[#cfe0d5]">
          <div className="flex items-center justify-between text-[12px] text-[#295e52] font-semibold">
            <span>기존 효원고객</span>
            <ShieldCheck className="w-4 h-4 text-[#295e52]" />
          </div>
          <div className="text-[24px] font-extrabold text-[#1e463b] mt-1.5 tabular-nums">
            {summary.hyowonExisting}
            <span className="text-[12.5px] font-semibold text-[#567a6e] ml-1">명</span>
          </div>
        </div>
        <div className="adm-panel p-4 !bg-[#f6f4fc] !border-[#ddd7f2]">
          <div className="flex items-center justify-between text-[12px] text-[#5142a1] font-semibold">
            <span>비회원 고객</span>
            <Users className="w-4 h-4 text-[#5142a1]" />
          </div>
          <div className="text-[24px] font-extrabold text-[#3c2f80] mt-1.5 tabular-nums">
            {summary.guest}
            <span className="text-[12.5px] font-semibold text-[#7669bd] ml-1">명</span>
          </div>
        </div>
        <div className="adm-panel p-4 !bg-[#fdf9f0] !border-[#e8dcc0]">
          <div className="flex items-center justify-between text-[12px] text-[#8a601b] font-semibold">
            <span>효원계약 증빙</span>
            <Paperclip className="w-4 h-4 text-[#8a601b]" />
          </div>
          <div className="text-[24px] font-extrabold text-[#6b4810] mt-1.5 tabular-nums">
            {summary.proofAttached}
            <span className="text-[12.5px] font-semibold text-[#9a7942] ml-1">/ {summary.total}</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="adm-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-[380px]">
            <Search className="w-4 h-4 text-[#86918a] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="고객명, 연락처, 접수번호, 제품명 검색"
              className="w-full pl-9 pr-3 py-2 border border-[#d6ddd4] rounded-[8px] text-[12.5px] outline-none focus:border-[#295e52]"
            />
          </div>

          <div className="inline-flex bg-[#f1f4f1] p-1 rounded-[9px] gap-1 flex-wrap">
            {(
              [
                { id: 'all', label: `전체 (${summary.total})` },
                { id: 'admin_member', label: `어드민 고객 (${summary.adminMember})` },
                { id: 'hyowon_existing', label: `기존 효원고객 (${summary.hyowonExisting})` },
                { id: 'guest', label: `비회원 고객 (${summary.guest})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMemberTypeFilter(tab.id)}
                className={`px-3 py-1.5 rounded-[7px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  memberTypeFilter === tab.id
                    ? 'bg-[#295e52] text-white'
                    : 'text-[#4f5e56] hover:bg-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={applyTypeFilter}
            onChange={(e) => setApplyTypeFilter(e.target.value as any)}
            className="px-3 py-2 border border-[#d6ddd4] rounded-[8px] text-[12.5px] bg-white"
          >
            <option value="all">접수유형: 전체</option>
            <option value="consult">상담받고 신청</option>
            <option value="direct">다이렉트 접수</option>
          </select>

          <select
            value={proofFilter}
            onChange={(e) => setProofFilter(e.target.value as any)}
            className="px-3 py-2 border border-[#d6ddd4] rounded-[8px] text-[12.5px] bg-white"
          >
            <option value="all">증빙: 전체</option>
            <option value="attached">증빙 첨부됨</option>
            <option value="missing">증빙 미첨부</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-[#d6ddd4] rounded-[8px] text-[12.5px] bg-white"
          >
            <option value="all">진행상태: 전체</option>
            {statusOptions.map((s: any) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="adm-bulk-bar">
          <div className="text-[12.5px] font-semibold">
            현재 <strong className="text-white">{selectedIds.length}명</strong>의 구독할인 고객이 선택되었습니다.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              disabled={bulkDeleting}
              className="adm-btn small"
            >
              선택 해제
            </button>
            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={bulkDeleting}
              className="adm-btn danger small"
            >
              <Trash2 />
              <span>{bulkDeleting ? '삭제 중...' : `선택 삭제 (${selectedIds.length})`}</span>
            </button>
          </div>
        </div>
      )}

      {/* Discount Customer Cards (No Horizontal Scroll) */}
      <div className="adm-panel overflow-hidden">
        {/* Card Select-All Bar */}
        <div className="px-4 py-2.5 bg-[#f9faf7] border-b border-[#e6eae3] flex items-center justify-between gap-3 flex-wrap text-[12px]">
          <label className="inline-flex items-center gap-2 font-semibold text-[#263d36] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAll}
              aria-label="전체 선택"
              className="w-4 h-4 rounded cursor-pointer"
            />
            <span>전체 선택 ({selectedIds.length} / {filteredList.length}건)</span>
          </label>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-[11.5px] text-[#7d8879]">
              좌측 띠: <span className="text-[#e11d48] font-bold">신규</span> · <span className="text-[#2563eb] font-bold">최근 수정</span> (24시간 이내)
            </span>
            <CardColumnToggle value={cardColumns} onChange={setCardColumns} />
          </div>
        </div>

        {/* 1열 Desktop Column Header Bar */}
        {cardColumns === 1 && inquiries && filteredList.length > 0 && (
          <div className="adm-k-col-head grid-discount">
            <span>선택 · 회원구분</span>
            <span>고객 · 연락처</span>
            <span>접수일시 · 증빙</span>
            <span>신청제품 · 구독조건</span>
            <span>구분옵션 · 효원월액</span>
            <span className="text-center">진행상태</span>
            <span className="text-right">구독할인문자</span>
          </div>
        )}

        {!inquiries ? (
          <div className="py-16 text-center text-[13px] text-[#86918a] bg-[#f4f6f2]">
            불러오는 중...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="py-16 text-center text-[13px] text-[#86918a] bg-[#f4f6f2]">
            조건에 일치하는 구독할인 신청 고객이 없습니다.
          </div>
        ) : (
          <div className={`adm-card-grid cols-${cardColumns}`}>
            {filteredList.map((customer: any, idx: number) => {
              const mType = getMemberType(customer);
              const offSum = customer.lgOfficialSummary;
              const lgProd = customer.lgSubscribeProduct;
              const proofCount = getProofCount(customer);
              const isQuickConsult = !offSum && String(customer.productName || '').includes('빠른 상담');
              const unreadCount = isMasterAdmin ? unreadSmsCounts[String(customer._id)] || 0 : 0;
              const activityBadge = getInquiryActivityBadge(customer, nowTick);
              const isRowSelected = selectedIds.includes(String(customer._id));
              const statusStyle = getStatusStyle(customer.status);
              const latestSms = isMasterAdmin ? latestSmsMap[String(customer._id)] : undefined;
              const productTitle = lgProd?.name || customer.appliance || customer.productName || '-';
              const conditionText = isQuickConsult
                ? '빠른 상담 · 상담 시 선택'
                : [
                    customer.lgSubscribeModel || lgProd?.model || '',
                    customer.subscriptionPeriod || '',
                    customer.careCycle || '',
                    customer.careType || '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || '-';

              const renderProofBadge = () =>
                proofCount > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fdf3df] text-[#8a5d10] border border-[#ebd3a1] text-[10.5px] font-bold whitespace-nowrap">
                    <Paperclip className="w-3 h-3" />
                    증빙 {proofCount}건
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#f3f5f3] text-[#89948d] text-[10.5px] whitespace-nowrap">
                    증빙 미첨부
                  </span>
                );

              const renderOptionBadges = () => (
                <div className="flex items-center gap-1 flex-wrap min-w-0">
                  {renderApplyTypeBadge(getApplyType(customer))}
                  {offSum?.oldAppliancePickup !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${
                        offSum.oldAppliancePickup
                          ? 'bg-[#fff2e2] text-[#b45309]'
                          : 'bg-[#f1f3ef] text-[#7a847b]'
                      }`}
                    >
                      {offSum.oldAppliancePickup ? '폐가전 수거' : '수거 미요청'}
                    </span>
                  )}
                  {offSum?.sameAsContractor === false && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#eaf2fc] text-[#1f4d82] whitespace-nowrap">
                      신청자≠설치자
                    </span>
                  )}
                  {offSum?.isDevMock && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#fdf3d7] text-[#8a6022] whitespace-nowrap">
                      모의
                    </span>
                  )}
                </div>
              );

              return (
                <article
                  key={customer._id}
                  title={
                    activityBadge === 'updated'
                      ? '최근 수정됨 (24시간 이내)'
                      : activityBadge === 'new'
                        ? '신규 등록 (24시간 이내)'
                        : undefined
                  }
                  onClick={() => setSelectedCustomer(customer)}
                  className={`adm-k-card ${
                    activityBadge === 'updated'
                      ? 'adm-card-updated'
                      : activityBadge === 'new'
                        ? 'adm-card-new'
                        : ''
                  } ${isRowSelected ? 'is-selected' : unreadCount > 0 ? 'is-unread' : ''}`}
                >
                  {/* 2열 / 3열 (및 태블릿·모바일) 정렬형 카드 레이아웃 */}
                  <div className="adm-k-hdr">
                    <div className="adm-k-hdr-left">
                      <span className="inline-flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isRowSelected}
                          onChange={() => toggleSelectOne(String(customer._id))}
                          aria-label={`${customer.name} 선택`}
                          className="w-4 h-4 rounded cursor-pointer"
                        />
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#7d8879] shrink-0 tabular-nums">
                        #{filteredList.length - idx}
                      </span>
                      {renderMemberTypeBadge(mType)}
                    </div>
                    <div className="adm-k-hdr-right">
                      <span className="text-[10.5px] font-mono text-[#7d8879] tabular-nums whitespace-nowrap">
                        {formatDateTime(customer.createdAt)}
                      </span>
                      <span
                        className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-[5px] whitespace-nowrap min-w-[54px] text-center"
                        style={{
                          backgroundColor: statusStyle.bg,
                          color: statusStyle.text,
                        }}
                      >
                        {customer.status || '대기'}
                      </span>
                    </div>
                  </div>

                  <div className="adm-k-person">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#dff0e6] text-[#22594a] font-bold text-[12.5px] grid place-items-center shrink-0">
                        {(customer.name || '?').slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <strong className="text-[14px] font-bold text-[#1f342d] truncate">
                            {customer.name}
                          </strong>
                          {isMasterAdmin && unreadCount > 0 && (
                            <span className="inline-flex items-center justify-center min-w-[17px] h-[17px] px-1 rounded-full bg-[#c96453] text-white text-[10px] font-bold shrink-0">
                              {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[12px] text-[#45554e] mt-0.5 whitespace-nowrap">
                          {formatPhoneNumber(customer.phone || '')}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0">{renderProofBadge()}</div>
                  </div>

                  <div className="adm-k-specs">
                    <span className="adm-k-label">신청제품</span>
                    <div className="adm-k-val">
                      <span className="font-bold text-[#1f342d] truncate min-w-0" title={productTitle}>
                        {productTitle}
                      </span>
                    </div>

                    <span className="adm-k-label">구독조건</span>
                    <div className="adm-k-val">
                      {isQuickConsult ? (
                        <span className="px-1.5 py-0.5 rounded bg-[#eef1f4] text-[#4c5560] font-bold text-[10px]">
                          빠른 상담 · 상담 시 선택
                        </span>
                      ) : (
                        <span className="text-[#5e6b62] text-[11.5px] truncate min-w-0" title={conditionText}>
                          {conditionText}
                        </span>
                      )}
                    </div>

                    <span className="adm-k-label">구분옵션</span>
                    <div className="adm-k-val">{renderOptionBadges()}</div>

                    <span className="adm-k-label">효원월액</span>
                    <div className="adm-k-val justify-end">
                      {offSum?.hyowonMonthly ? (
                        <span className="text-[#c0264e] font-extrabold tabular-nums">
                          월 {Number(offSum.hyowonMonthly).toLocaleString('ko-KR')}원
                        </span>
                      ) : (
                        <span className="text-[#8a968e] font-normal text-[11.5px]">상담 시 안내</span>
                      )}
                    </div>
                  </div>

                  <div className="adm-k-actions">
                    <span className="text-[11px] font-medium text-[#7d8879] truncate">
                      {activityBadge === 'updated'
                        ? '● 최근 수정됨'
                        : activityBadge === 'new'
                          ? '● 신규 접수'
                          : '상세보기'}
                    </span>
                    <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                      <LgDiscountSmsCell
                        customer={customer}
                        onOpen={(c) => setDiscountSmsTarget(c)}
                        compact
                      />
                    </div>
                  </div>

                  {/* 1열 데스크톱 전용(≥1240px) 정밀 행/열 정렬 레이아웃 */}
                  <div className="adm-k-1col-only grid-discount">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isRowSelected}
                            onChange={() => toggleSelectOne(String(customer._id))}
                            aria-label={`${customer.name} 선택`}
                            className="w-4 h-4 rounded cursor-pointer"
                          />
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#7d8879] tabular-nums">
                          #{filteredList.length - idx}
                        </span>
                      </div>
                      <div className="truncate">{renderMemberTypeBadge(mType)}</div>
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <strong className="text-[13.5px] font-bold text-[#1f342d] truncate">
                          {customer.name}
                        </strong>
                        {isMasterAdmin && unreadCount > 0 && (
                          <span className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-[#c96453] text-white text-[9.5px] font-bold shrink-0">
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11.5px] text-[#4f5d55] truncate">
                        {formatPhoneNumber(customer.phone || '')}
                      </div>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="text-[11px] font-mono text-[#526058] tabular-nums whitespace-nowrap">
                        {formatDateTime(customer.createdAt)}
                      </div>
                      <div>{renderProofBadge()}</div>
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[12px] font-bold text-[#1f342d] truncate" title={productTitle}>
                        {productTitle}
                      </div>
                      <div className="text-[11px] text-[#5e6b62] truncate" title={conditionText}>
                        {conditionText}
                      </div>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div>{renderOptionBadges()}</div>
                      <div className="text-[12px] tabular-nums">
                        {offSum?.hyowonMonthly ? (
                          <span className="text-[#c0264e] font-extrabold">
                            월 {Number(offSum.hyowonMonthly).toLocaleString('ko-KR')}원
                          </span>
                        ) : (
                          <span className="text-[#8a968e] text-[11px]">상담 시 안내</span>
                        )}
                      </div>
                    </div>

                    <div className="text-center">
                      <span
                        className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-[5px] whitespace-nowrap min-w-[56px] text-center"
                        style={{
                          backgroundColor: statusStyle.bg,
                          color: statusStyle.text,
                        }}
                      >
                        {customer.status || '대기'}
                      </span>
                    </div>

                    <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                      <LgDiscountSmsCell
                        customer={customer}
                        onOpen={(c) => setDiscountSmsTarget(c)}
                        compact
                      />
                    </div>
                  </div>

                  {/* 맨 밑행: 총괄어드민 전용 최근 문자 내역 */}
                  {isMasterAdmin && (
                    <div
                      className={`adm-k-sms-bar ${
                        unreadCount > 0 ? 'is-unread' : !latestSms ? 'is-empty' : ''
                      }`}
                    >
                      <RecentSmsCell
                        latestSms={latestSms}
                        unreadCount={unreadCount}
                        inline
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        <div className="adm-table-foot">
          <span>
            전체 {discountCustomers.length}건 중 검색 결과{' '}
            <strong className="text-[#263d36]">{filteredList.length}</strong>건
          </span>
          <span>
            {isMasterAdmin
              ? '카드를 클릭하면 우측 드로어에서 문자 관리 · 효원계약 증빙 첨부 · 상세 정보를 관리할 수 있습니다. (ESC 닫기)'
              : '카드를 클릭하면 우측 드로어에서 효원계약 증빙 첨부 및 고객 정보를 관리할 수 있습니다. (ESC 닫기)'}
          </span>
        </div>
      </div>

      {/* Slide-over Detail Drawer */}
      {selectedCustomer && (
        <div className="adm-drawer-overlay">
          <div className="adm-drawer !max-w-[820px]" onClick={(e) => e.stopPropagation()}>
            {/* Drawer Header */}
            <div className="adm-drawer-head">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2>구독할인 고객 상세 관리</h2>
                  <span
                    className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-[5px]"
                    style={{
                      backgroundColor: getStatusStyle(editStatus).bg,
                      color: getStatusStyle(editStatus).text,
                    }}
                  >
                    {editStatus}
                  </span>
                  {renderMemberTypeBadge(getMemberType(selectedCustomer))}
                  {renderApplyTypeBadge(getApplyType(selectedCustomer), false)}
                </div>
                <p>
                  효원 회원전용 · 접수일시 {formatDateTime(selectedCustomer.createdAt)}
                  {selectedCustomer.lgOfficialReceiptNo
                    ? ` · ${selectedCustomer.lgOfficialReceiptNo}`
                    : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDelete}
                  className="adm-btn small !text-[#a94442] !border-[#eccbc8] hover:!bg-[#fdeeee]"
                >
                  <Trash2 className="w-3.5 h-3.5" /> 삭제
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="p-1.5 rounded-lg hover:bg-[#eef2ee] cursor-pointer"
                >
                  <X className="w-5 h-5 text-[#45554e]" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="adm-drawer-tabs">
              {isMasterAdmin && (
                <button
                  type="button"
                  onClick={() => setDrawerTab('sms')}
                  className={`adm-drawer-tab ${drawerTab === 'sms' ? 'active' : ''}`}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  카톡 · 문자 안내 & 대화창
                  <span className="px-1.5 py-0.5 rounded-full bg-[#e6ece7] text-[#3a4d44] text-[10px] font-bold">
                    {smsLogs?.length || 0}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDrawerTab('info')}
                className={`adm-drawer-tab ${drawerTab === 'info' ? 'active' : ''}`}
              >
                <Paperclip className="w-3.5 h-3.5" />
                고객 · 증빙 · 구독 정보
                <span className="px-1.5 py-0.5 rounded-full bg-[#f5e7c8] text-[#7a520c] text-[10px] font-bold">
                  증빙 {getProofCount(selectedCustomer)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('history')}
                className={`adm-drawer-tab ${drawerTab === 'history' ? 'active' : ''}`}
              >
                <History className="w-3.5 h-3.5" />
                상태 변경 이력
                <span className="px-1.5 py-0.5 rounded-full bg-[#e6ece7] text-[#3a4d44] text-[10px] font-bold">
                  {selectedCustomer.memoHistory?.length || 0}
                </span>
              </button>
            </div>

            {/* Scroll Body with subtle shaded canvas */}
            <div className="adm-drawer-scroll space-y-4">
              {/* Top Summary Card (always visible) */}
              <div className="rounded-[14px] border border-[#cfe0d5] bg-[#f4f9f6] p-4 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#dff0e6] text-[#22594a] font-black text-[15px] flex items-center justify-center shrink-0">
                      {(selectedCustomer.name || '?').slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="text-[15px] font-extrabold text-[#1f342d]">
                          {selectedCustomer.name}
                        </strong>
                        <span className="text-[12.5px] font-mono text-[#4f5f57]">
                          {formatPhoneNumber(selectedCustomer.phone || '')}
                        </span>
                        {getMemberType(selectedCustomer) === 'admin_member' && (
                          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#e6effa] text-[#1f4d82]">
                            어드민 고객 · 기존 고객관리 연동
                          </span>
                        )}
                        {renderApplyTypeBadge(getApplyType(selectedCustomer), false)}
                      </div>
                      <div className="text-[12px] text-[#55645c] mt-0.5 truncate">
                        {selectedCustomer.appliance || selectedCustomer.productName || '-'}
                      </div>
                    </div>
                  </div>
                </div>

                {selectedCustomer.lgOfficialSummary && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[#dde8e1] text-[12px]">
                    <div className="rounded-[10px] bg-white border border-[#e3ebe5] px-3 py-2">
                      <div className="text-[10.5px] text-[#7a877f]">효원 계약 월액</div>
                      <div className="font-extrabold text-[#d61844] text-[13.5px] mt-0.5 tabular-nums">
                        월 {Number(selectedCustomer.lgOfficialSummary.hyowonMonthly || 0).toLocaleString('ko-KR')}원
                      </div>
                    </div>
                    <div className="rounded-[10px] bg-white border border-[#e3ebe5] px-3 py-2">
                      <div className="text-[10.5px] text-[#7a877f]">약정 총액</div>
                      <div className="font-bold text-[#263d36] mt-0.5 tabular-nums">
                        {Number(selectedCustomer.lgOfficialSummary.contractTotal || 0).toLocaleString('ko-KR')}원
                      </div>
                    </div>
                    <div className="rounded-[10px] bg-white border border-[#e3ebe5] px-3 py-2">
                      <div className="text-[10.5px] text-[#7a877f]">구독 옵션</div>
                      <div
                        className="font-bold text-[#263d36] mt-0.5 leading-snug break-keep"
                        title={[
                          selectedCustomer.subscriptionPeriod,
                          selectedCustomer.careCycle,
                          selectedCustomer.careType,
                        ]
                          .filter((v) => v && v !== '-')
                          .join(' · ')}
                      >
                        {[
                          selectedCustomer.subscriptionPeriod,
                          selectedCustomer.careCycle,
                          selectedCustomer.careType,
                        ]
                          .filter((v) => v && v !== '-')
                          .join(' · ') || '-'}
                      </div>
                    </div>
                    <div
                      className={`rounded-[10px] border px-3 py-2 ${
                        selectedCustomer.lgOfficialSummary.oldAppliancePickup
                          ? 'bg-[#fff5e8] border-[#f0d8b6]'
                          : 'bg-white border-[#e3ebe5]'
                      }`}
                    >
                      <div className="text-[10.5px] text-[#7a877f] flex items-center gap-1">
                        <Recycle className="w-3 h-3" /> 폐가전 수거
                      </div>
                      <div
                        className={`font-bold mt-0.5 ${
                          selectedCustomer.lgOfficialSummary.oldAppliancePickup
                            ? 'text-[#b45309]'
                            : 'text-[#55645c]'
                        }`}
                      >
                        {selectedCustomer.lgOfficialSummary.oldAppliancePickup ? '수거 요청' : '미요청'}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Status & Memo Quick Bar */}
              <div className="rounded-[14px] border border-[#d6ddd6] bg-white p-4 shadow-sm space-y-2.5">
                <div className="text-[12px] font-bold text-[#263d36]">진행상태 변경 및 상담 메모</div>
                <div className="grid grid-cols-1 sm:grid-cols-[135px_145px_1fr] gap-2.5">
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="px-3 py-2 border border-[#d6ddd4] rounded-[8px] text-[12.5px] bg-[#fafbfa]"
                    aria-label="진행상태"
                  >
                    {statusOptions.map((s: any) => (
                      <option key={s.name} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editLgStatus}
                    onChange={(e) => setEditLgStatus(e.target.value)}
                    className="px-3 py-2 border border-[#d6ddd4] rounded-[8px] text-[12.5px] bg-[#fafbfa]"
                    aria-label="구독 진행상태"
                  >
                    <option value="">구독상태: 미지정</option>
                    <option value="LG 전달 대기">LG 전달 대기</option>
                    <option value="안내중">안내중</option>
                    <option value="구독진행">구독진행</option>
                    <option value="배송완료">배송완료</option>
                    <option value="구독불가">구독불가</option>
                    <option value="구독취소">구독취소</option>
                  </select>
                  <input
                    value={editMemo}
                    onChange={(e) => setEditMemo(e.target.value)}
                    placeholder="변경 사유 또는 상담 메모 입력 (우측 하단 저장 시 반영)"
                    className="px-3 py-2 border border-[#d6ddd4] rounded-[8px] text-[12.5px] bg-[#fafbfa]"
                  />
                </div>
              </div>

              {/* TAB: SMS (Total Admin Only) */}
              {isMasterAdmin && drawerTab === 'sms' && (
                <div className="space-y-4">
                  {/* Send Card */}
                  <div className="rounded-[14px] border border-[#cfe0d5] bg-[#f8fbf9] p-4 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[13.5px] font-bold text-[#1f342d]">카톡 · 문자 안내 발송</div>
                        <div className="text-[11px] text-[#6d7c74]">
                          템플릿 문구를 복사하거나 LMS 문자로 즉시 발송합니다. (총괄관리자 전용)
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(smsDraft);
                            setCopiedMsg(true);
                            setTimeout(() => setCopiedMsg(false), 1800);
                          }}
                          className="adm-btn small"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {copiedMsg ? '복사됨' : '문구 복사 (카톡용)'}
                        </button>
                        <button
                          type="button"
                          disabled={sendingSms || !smsDraft.trim()}
                          onClick={handleSendDrawerSms}
                          className="adm-btn primary small"
                        >
                          {sendingSms ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          LMS 문자 발송
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 bg-[#eaf0ec] p-1.5 rounded-[10px]">
                      {(
                        [
                          { id: 'invite', label: '① 구독할인 10% 안내 (2안)' },
                          { id: 'consult', label: '② 신청 접수 확인 안내' },
                          { id: 'followup', label: '③ 통화 전 / 부재중 팔로업' },
                          { id: 'custom', label: '자유문자 직접 작성' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSelectTpl(t.id)}
                          className={`px-3 py-1.5 rounded-[7px] text-[11.5px] font-bold cursor-pointer transition-colors ${
                            selectedTpl === t.id
                              ? 'bg-white text-[#1f342d] shadow-sm'
                              : 'text-[#55645c] hover:text-[#1f342d]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    <input
                      value={smsTitle}
                      onChange={(e) => setSmsTitle(e.target.value)}
                      placeholder="LMS 제목"
                      className="w-full px-3 py-2 bg-white border border-[#d6ddd4] rounded-[8px] text-[12.5px] font-semibold"
                    />
                    <textarea
                      value={smsDraft}
                      onChange={(e) => setSmsDraft(e.target.value)}
                      rows={7}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#d6ddd4] rounded-[10px] text-[12.5px] leading-relaxed resize-y"
                    />
                  </div>

                  {/* Conversation History Card */}
                  <div className="rounded-[14px] border border-[#d6dce4] bg-[#f5f7fa] p-4 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-[13px] font-bold text-[#1f342d]">
                        <MessageCircle className="w-4 h-4 text-[#295e52]" />
                        양방향 문자 대화 내역
                        <span className="px-2 py-0.5 rounded-full bg-white text-[10.5px] font-bold text-[#4a5a52] border border-[#dce2e8]">
                          {smsLogs?.length || 0}건
                        </span>
                      </div>
                      <span className="text-[11px] text-[#7a877f]">좌측: 고객 답장 · 우측: 발신 문자</span>
                    </div>

                    <div className="rounded-[10px] bg-white border border-[#e0e5ec] p-3.5 max-h-[280px] overflow-y-auto space-y-2.5">
                      {!smsLogs || smsLogs.length === 0 ? (
                        <div className="text-center py-8 text-[12px] text-[#86918a]">
                          아직 주고받은 문자 내역이 없습니다.
                        </div>
                      ) : (
                        [...smsLogs].reverse().map((log: any) => {
                          const isInbound = log.direction === 'inbound';
                          return (
                            <div
                              key={log._id}
                              className={`flex flex-col ${isInbound ? 'items-start' : 'items-end'}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-[12px] px-3.5 py-2.5 text-[12px] whitespace-pre-wrap leading-relaxed border ${
                                  isInbound
                                    ? 'bg-[#f4f6f8] border-[#dde2e8] text-[#1f2933]'
                                    : log.status === '실패'
                                      ? 'bg-[#fdf0ef] border-[#f0c7c3] text-[#8f2d24]'
                                      : 'bg-[#eef6f1] border-[#cde2d5] text-[#1d3b2f]'
                                }`}
                              >
                                {log.title && !isInbound && (
                                  <div className="font-bold text-[11.5px] mb-1">{log.title}</div>
                                )}
                                {log.message}
                              </div>
                              <div className="text-[10px] text-[#86918a] mt-1 flex items-center gap-1.5">
                                <span>{log.smsType}</span>
                                <span>·</span>
                                <span className="tabular-nums">{formatDateTime(log.createdAt)}</span>
                                <span>·</span>
                                <span
                                  className={
                                    log.status === '실패'
                                      ? 'text-[#c0392b] font-bold'
                                      : 'text-[#295e52] font-semibold'
                                  }
                                >
                                  {log.status}
                                </span>
                                {log.status === '실패' && (
                                  <button
                                    type="button"
                                    disabled={retryingLogId === String(log._id)}
                                    onClick={async () => {
                                      setRetryingLogId(String(log._id));
                                      try {
                                        await retrySmsLog({ smsLogId: log._id });
                                      } catch (err: any) {
                                        alert(err?.message || '재발송 실패');
                                      } finally {
                                        setRetryingLogId(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-0.5 text-[#295e52] font-bold hover:underline cursor-pointer"
                                  >
                                    <RotateCcw className="w-2.5 h-2.5" /> 재시도
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="flex gap-2">
                      <textarea
                        value={quickReply}
                        onChange={(e) => setQuickReply(e.target.value)}
                        rows={2}
                        placeholder="고객에게 바로 보낼 빠른 답장 내용을 입력하세요..."
                        className="flex-1 px-3 py-2 bg-white border border-[#d6ddd4] rounded-[8px] text-[12.5px] resize-none"
                      />
                      <button
                        type="button"
                        disabled={sendingReply || !quickReply.trim()}
                        onClick={handleSendQuickReply}
                        className="adm-btn primary px-4 shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" /> 답장 전송
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: Info & Hyowon Proof Files */}
              {drawerTab === 'info' && (
                <div className="space-y-4">
                  {/* Proof Upload Section (soft amber shading) */}
                  <div className="rounded-[14px] border border-[#e6d5ab] bg-[#fdf9ee] p-4 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[13.5px] font-bold text-[#6e4c11] flex items-center gap-1.5">
                          <Paperclip className="w-4 h-4" />
                          효원계약 증빙
                          <span className="px-2 py-0.5 rounded-full bg-[#f4e5bd] text-[#6e4c11] text-[10.5px] font-bold">
                            {proofFiles?.length ?? getProofCount(selectedCustomer)}건
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8a6d36] mt-0.5">
                          이미지, PDF, 문서 등 모든 형식 첨부 가능 (파일당 최대 20MB · 최대 20건)
                        </div>
                      </div>
                      <input
                        ref={proofFileInputRef}
                        type="file"
                        multiple
                        className="hidden"
                        onChange={handleProofFileUpload}
                      />
                      <button
                        type="button"
                        disabled={uploadingProof}
                        onClick={() => proofFileInputRef.current?.click()}
                        className="adm-btn small !bg-[#8a5d10] !border-[#8a5d10] !text-white hover:!bg-[#6f4a0c]"
                      >
                        {uploadingProof ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        {uploadingProof ? '업로드 중...' : '파일 첨부'}
                      </button>
                    </div>

                    {proofError && (
                      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#a93b32] bg-[#fdeeee] px-3 py-2 rounded-[8px] border border-[#f0c7c3]">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {proofError}
                      </div>
                    )}

                    {!proofFiles || proofFiles.length === 0 ? (
                      <div className="rounded-[10px] border border-dashed border-[#dcc690] bg-white/75 py-6 text-center text-[12px] text-[#8a7549]">
                        첨부된 효원계약 증빙 파일이 없습니다. 우측 상단 <strong>파일 첨부</strong> 버튼을 눌러 추가하세요.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {proofFiles.map((f: any) => {
                          const isImg = isImageFile(f.contentType, f.fileName);
                          return (
                            <div
                              key={f.storageId}
                              className="rounded-[10px] bg-white border border-[#e6d7b2] p-2.5 flex items-center gap-3"
                            >
                              {isImg && f.url ? (
                                <a
                                  href={f.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-14 h-14 rounded-[8px] overflow-hidden border border-[#ece3c8] bg-[#faf7ee] shrink-0"
                                >
                                  <img
                                    src={f.url}
                                    alt={f.fileName}
                                    className="w-full h-full object-cover"
                                  />
                                </a>
                              ) : (
                                <div className="w-14 h-14 rounded-[8px] border border-[#ece3c8] bg-[#faf6e8] flex items-center justify-center shrink-0 text-[#8a5d10]">
                                  {isImg ? (
                                    <ImageIcon className="w-5 h-5" />
                                  ) : (
                                    <FileText className="w-5 h-5" />
                                  )}
                                </div>
                              )}
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="text-[12px] font-bold text-[#263d36] truncate" title={f.fileName}>
                                  {f.fileName}
                                </div>
                                <div className="text-[10.5px] text-[#7a877f] tabular-nums">
                                  {formatFileSize(f.size)} · {formatDateTime(f.uploadedAt)}
                                </div>
                                <div className="flex items-center gap-2.5 pt-0.5">
                                  {f.url && (
                                    <a
                                      href={f.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#295e52] hover:underline"
                                    >
                                      <ExternalLink className="w-3 h-3" /> 열기/다운로드
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveProofFile(f.storageId, f.fileName)}
                                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#a94442] hover:underline cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" /> 삭제
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Applicant Info (soft blue-slate shading) */}
                  <div className="rounded-[14px] border border-[#d2dfee] bg-[#f4f8fc] p-4 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="text-[13px] font-bold text-[#1d3e63]">신청자 (계약자) 정보</div>
                      {renderMemberTypeBadge(getMemberType(selectedCustomer), false)}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-[#4a627c]">고객명</span>
                        <input
                          value={editData.name || ''}
                          onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-[#cddbe9] rounded-[8px]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-[#4a627c]">연락처</span>
                        <input
                          value={editData.phone || ''}
                          onChange={(e) =>
                            setEditData({ ...editData, phone: formatPhoneNumber(e.target.value) })
                          }
                          inputMode="numeric"
                          maxLength={13}
                          className="w-full px-3 py-2 bg-white border border-[#cddbe9] rounded-[8px] font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-[#4a627c]">성별</span>
                        <select
                          value={editData.gender || ''}
                          onChange={(e) => setEditData({ ...editData, gender: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-[#cddbe9] rounded-[8px]"
                        >
                          <option value="">미입력</option>
                          <option value="여성">여성</option>
                          <option value="남성">남성</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-[#4a627c]">생년월일</span>
                        <input
                          value={editData.birth || ''}
                          onChange={(e) =>
                            setEditData({ ...editData, birth: formatBirthHyphen(e.target.value) })
                          }
                          inputMode="numeric"
                          maxLength={10}
                          placeholder="1988-06-12"
                          className="w-full px-3 py-2 bg-white border border-[#cddbe9] rounded-[8px] tabular-nums"
                        />
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-bold text-[#4a627c]">계약자 주소</span>
                        <input
                          value={editData.contractorAddress || ''}
                          onChange={(e) => setEditData({ ...editData, contractorAddress: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-[#cddbe9] rounded-[8px]"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Installer & Delivery Info (soft mint-teal shading) */}
                  <div className="rounded-[14px] border border-[#cde0d8] bg-[#f3f9f6] p-4 shadow-sm space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-[13px] font-bold text-[#1f4c3f]">설치자 (인수자) · 배송 정보</div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          isSelectedDiffInstaller || !editData.sameAsContractor
                            ? 'bg-[#e6effa] text-[#1f4d82]'
                            : 'bg-[#e1efe8] text-[#22594a]'
                        }`}
                      >
                        {editData.sameAsContractor ? '신청자와 동일' : '신청자 ≠ 설치자'}
                      </span>
                    </div>
                    <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#2d4f43] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editData.sameAsContractor)}
                        onChange={(e) => setEditData({ ...editData, sameAsContractor: e.target.checked })}
                      />
                      신청자(계약자) 정보와 동일
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-[#3f6457]">설치자 이름</span>
                        <input
                          value={editData.sameAsContractor ? editData.name || '' : editData.recipientName || ''}
                          disabled={Boolean(editData.sameAsContractor)}
                          onChange={(e) => setEditData({ ...editData, recipientName: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-[#cce0d7] rounded-[8px] disabled:bg-[#ebf2ee]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-[#3f6457]">설치자 연락처</span>
                        <input
                          value={editData.sameAsContractor ? editData.phone || '' : editData.recipientPhone || ''}
                          disabled={Boolean(editData.sameAsContractor)}
                          onChange={(e) =>
                            setEditData({ ...editData, recipientPhone: formatPhoneNumber(e.target.value) })
                          }
                          inputMode="numeric"
                          maxLength={13}
                          className="w-full px-3 py-2 bg-white border border-[#cce0d7] rounded-[8px] font-mono disabled:bg-[#ebf2ee]"
                        />
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-bold text-[#3f6457]">배송 주소</span>
                        <input
                          value={editData.deliveryAddress || editData.address || ''}
                          onChange={(e) => setEditData({ ...editData, deliveryAddress: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-[#cce0d7] rounded-[8px]"
                        />
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-bold text-[#3f6457]">배송 요청사항</span>
                        <input
                          value={editData.deliveryRequest || ''}
                          onChange={(e) => setEditData({ ...editData, deliveryRequest: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-[#cce0d7] rounded-[8px]"
                        />
                      </label>
                      <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#8a5210] cursor-pointer sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={Boolean(editData.oldAppliancePickup)}
                          onChange={(e) => setEditData({ ...editData, oldAppliancePickup: e.target.checked })}
                        />
                        폐가전 무료 수거 요청
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: History */}
              {drawerTab === 'history' && (
                <div className="rounded-[14px] border border-[#d6ddd6] bg-white p-4 shadow-sm space-y-2.5">
                  <div className="text-[13px] font-bold text-[#263d36]">상태 변경 및 상담 메모 이력</div>
                  {!selectedCustomer.memoHistory || selectedCustomer.memoHistory.length === 0 ? (
                    <div className="text-center py-8 text-[12px] text-[#86918a]">
                      저장된 변경 이력이 없습니다.
                    </div>
                  ) : (
                    [...selectedCustomer.memoHistory].reverse().map((h: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-3 rounded-[10px] bg-[#f6f8f6] border border-[#e1e6e1] text-[12px] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#263d36]">{h.status}</span>
                          <span className="text-[11px] text-[#7a877f] tabular-nums">
                            {h.date} {h.writer ? `· ${h.writer}` : ''}
                          </span>
                        </div>
                        <div className="text-[#45554e] whitespace-pre-wrap">{h.memo}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="adm-drawer-foot">
              <span className="adm-caption">고객 정보 및 진행상태 변경 후 저장하기를 눌러주세요.</span>
              <button type="button" onClick={() => setSelectedCustomer(null)} className="adm-btn">
                닫기
              </button>
              <button type="button" onClick={handleSave} disabled={saving} className="adm-btn primary">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                수정사항 저장하기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Discount Invite SMS Modal */}
      <LgDiscountInviteSmsModal
        customer={discountSmsTarget}
        companyPhone={companyPhone}
        senderName={senderDisplayName}
        onClose={() => setDiscountSmsTarget(null)}
      />
    </div>
  );
}
