import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { X, Search, ArrowUp, ArrowDown, Check, Sparkles } from 'lucide-react';

interface LgCatalogItem {
  id: string;
  name: string;
  model: string;
  category: string;
  image?: string;
}

const FINDER_CATEGORIES: { key: string; cats: string[] }[] = [
  { key: '냉장고', cats: ['냉장고', '김치냉장고'] },
  { key: '세탁·건조기', cats: ['워시타워', '세탁기', '워시콤보', '의류건조기'] },
  { key: '정수기', cats: ['정수기'] },
  { key: '주방가전', cats: ['식기세척기', '전기레인지', '광파오븐'] },
  { key: '스타일러', cats: ['스타일러', '슈케어'] },
  { key: '공기·냉방가전', cats: ['에어컨', '공기청정기', '정수가습기', '제습기', '바스에어시스템'] },
];

interface LgplusRecommendModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function LgplusRecommendModal({ isOpen, onClose }: LgplusRecommendModalProps) {
  const savedRecs = useQuery(api.settings.getLgplusRecommendations);
  const saveRecs = useMutation(api.settings.saveLgplusRecommendations);

  const [catalog, setCatalog] = useState<LgCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [activeCat, setActiveCat] = useState('냉장고');
  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const [search, setSearch] = useState('');
  const [onlyCategory, setOnlyCategory] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (savedRecs) {
      setDraft(savedRecs);
    }
  }, [isOpen, savedRecs]);

  useEffect(() => {
    if (!isOpen || catalog.length > 0) return;
    setLoadingCatalog(true);
    fetch('/lgplus/catalog/lg.json')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setCatalog(data);
      })
      .catch((err) => console.error('Failed to load lg.json', err))
      .finally(() => setLoadingCatalog(false));
  }, [isOpen, catalog.length]);

  const byModel = useMemo(() => {
    const map = new Map<string, LgCatalogItem>();
    catalog.forEach((p) => {
      if (p.model) map.set(p.model.trim().toUpperCase(), p);
    });
    return map;
  }, [catalog]);

  const currentList = draft[activeCat] || [];

  const filteredCatalog = useMemo(() => {
    const catInfo = FINDER_CATEGORIES.find((c) => c.key === activeCat);
    const q = search.trim().toLowerCase().replace(/\s+/g, '');
    return catalog.filter((p) => {
      if (onlyCategory && catInfo && !catInfo.cats.includes(p.category)) return false;
      if (!q) return true;
      const hay = `${p.name} ${p.model} ${p.category}`.toLowerCase().replace(/\s+/g, '');
      return hay.includes(q);
    });
  }, [catalog, activeCat, onlyCategory, search]);

  if (!isOpen) return null;

  const toggleModel = (model: string) => {
    const key = model.trim().toUpperCase();
    const exists = currentList.some((m) => m.trim().toUpperCase() === key);
    if (exists) {
      setDraft((prev) => ({
        ...prev,
        [activeCat]: (prev[activeCat] || []).filter((m) => m.trim().toUpperCase() !== key),
      }));
      return;
    }
    if (currentList.length >= 8) {
      alert('카테고리당 최대 8개까지 추천 모델을 선택할 수 있습니다.');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      [activeCat]: [...(prev[activeCat] || []), model.trim()],
    }));
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= currentList.length) return;
    const next = [...currentList];
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft((prev) => ({ ...prev, [activeCat]: next }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await saveRecs({ recommendations: draft });
      alert('추천 8개 모델 설정이 저장되었습니다.');
      onClose();
    } catch (err) {
      console.error(err);
      alert('저장 중 오류가 발생했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#dce4e0] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden text-[#15241e]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e5ebe7] bg-[#f7faf8]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#183d32]" />
            <div>
              <h2 className="text-[17px] font-bold text-[#15241e]">
                LG 추가구독 카테고리별 추천 8개 모델 설정
              </h2>
              <p className="text-[12px] text-[#5c6d66]">
                랜딩페이지(/lgplus) 각 카테고리 아이콘 클릭 시 아래에 노출되는 추천 모델(최대 8개)을 지정합니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5c6d66] hover:bg-[#e7eeea] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 px-6 py-3 border-b border-[#e5ebe7] overflow-x-auto bg-white">
          {FINDER_CATEGORIES.map((c) => {
            const count = (draft[c.key] || []).length;
            const isActive = activeCat === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setActiveCat(c.key)}
                className={`px-3.5 py-2 rounded-lg text-[13px] font-bold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[#183d32] text-white'
                    : 'bg-[#f4f7f5] text-[#45564d] hover:bg-[#e7eeea]'
                }`}
              >
                <span>{c.key}</span>
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white text-[#183d32]'
                  }`}
                >
                  {count}/8
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Selected 8 List */}
          <div className="flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14px] font-bold text-[#15241e]">
                선택된 추천 모델 ({currentList.length}/8)
              </h3>
              {currentList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, [activeCat]: [] }))}
                  className="text-[12px] text-red-600 hover:underline cursor-pointer"
                >
                  전체 비우기
                </button>
              )}
            </div>

            {currentList.length === 0 ? (
              <div className="border border-dashed border-[#cbd6cf] rounded-xl p-6 text-center text-[13px] text-[#5c6d66] bg-[#fafcfa]">
                선택된 모델이 없습니다.
                <br />
                우측 목록에서 최대 8개를 선택하세요. (미설정 시 기본 상위 8개 자동 노출)
              </div>
            ) : (
              <div className="space-y-2">
                {currentList.map((model, idx) => {
                  const item = byModel.get(model.trim().toUpperCase());
                  return (
                    <div
                      key={model}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#dce4e0] bg-[#f7faf8]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-[#183d32] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        {item?.image && (
                          <img
                            src={`/lgplus/${item.image}`}
                            alt=""
                            className="w-9 h-9 object-contain bg-white rounded-md border border-[#e5ebe7] shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-[#15241e] truncate">
                            {item?.name || model}
                          </div>
                          <div className="text-[11px] text-[#5c6d66]">
                            {model} {item?.category ? `· ${item.category}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded hover:bg-[#e5ebe7] disabled:opacity-30 cursor-pointer"
                          title="위로"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === currentList.length - 1}
                          className="p-1 rounded hover:bg-[#e5ebe7] disabled:opacity-30 cursor-pointer"
                          title="아래로"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleModel(model)}
                          className="p-1 rounded text-red-600 hover:bg-red-50 cursor-pointer"
                          title="제외"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Search & Pick */}
          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#5c6d66] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="모델명 또는 제품명 검색"
                  className="w-full pl-9 pr-3 py-2 text-[13px] border border-[#dce4e0] rounded-lg focus:outline-none focus:border-[#183d32]"
                />
              </div>
              <label className="flex items-center gap-1.5 text-[12px] text-[#45564d] whitespace-nowrap cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyCategory}
                  onChange={(e) => setOnlyCategory(e.target.checked)}
                  className="accent-[#183d32]"
                />
                해당 품목만
              </label>
            </div>

            <div className="border border-[#dce4e0] rounded-xl overflow-y-auto max-h-[380px] divide-y divide-[#edf1ee]">
              {loadingCatalog ? (
                <div className="p-6 text-center text-[13px] text-[#5c6d66]">
                  LG 제품 목록을 불러오는 중입니다...
                </div>
              ) : filteredCatalog.length === 0 ? (
                <div className="p-6 text-center text-[13px] text-[#5c6d66]">
                  검색 결과가 없습니다.
                </div>
              ) : (
                filteredCatalog.slice(0, 80).map((p) => {
                  const selected = currentList.some(
                    (m) => m.trim().toUpperCase() === p.model.trim().toUpperCase()
                  );
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleModel(p.model)}
                      className={`w-full flex items-center justify-between gap-2.5 p-2.5 text-left transition-colors cursor-pointer ${
                        selected ? 'bg-[#edf5ef]' : 'hover:bg-[#f7faf8]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {p.image && (
                          <img
                            src={`/lgplus/${p.image}`}
                            alt=""
                            className="w-9 h-9 object-contain bg-white rounded-md border border-[#e5ebe7] shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#15241e] truncate">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-[#5c6d66]">
                            {p.model} · {p.category}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#183d32] text-white'
                            : 'border border-[#cbd6cf] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-[#e5ebe7] bg-[#f7faf8]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#dce4e0] bg-white text-[13px] font-bold text-[#45564d] hover:bg-[#f0f4f2] cursor-pointer"
          >
            닫기
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-5 py-2 rounded-lg bg-[#183d32] text-white text-[13px] font-bold hover:bg-[#122f26] disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? '저장 중...' : '추천 8개 설정 저장'}
          </button>
        </div>
      </div>
    </div>
  );
}
