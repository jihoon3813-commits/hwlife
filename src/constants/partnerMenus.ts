export interface PartnerMenuOption {
  id: string;
  label: string;
  group: string;
}

export const PARTNER_MENU_OPTIONS: PartnerMenuOption[] = [
  { id: 'dashboard', label: '대시보드', group: 'WORKSPACE' },
  { id: 'customers', label: '고객 관리', group: '영업 관리' },
  { id: 'lg_customers', label: '고객 관리 (LG구독)', group: '영업 관리' },
  { id: 'lg_discount_customers', label: '고객 관리 (구독할인)', group: '영업 관리' },
  { id: 'consent', label: '구매동의 관리', group: '영업 관리' },
  { id: 'channels', label: '파트너 관리', group: '영업 관리' },
  { id: 'products', label: '제품 관리', group: '운영 관리' },
  { id: 'lg_products', label: 'LG구독 제품관리', group: '운영 관리' },
  { id: 'discount_codes', label: '할인코드 관리', group: '운영 관리' },
  { id: 'landings', label: '랜딩페이지 관리', group: '운영 관리' },
  { id: 'gifts', label: '사은품 관리', group: '운영 관리' },
  { id: 'statistics', label: '통계분석', group: '운영 관리' },
];

export const DEFAULT_PARTNER_MENUS: string[] = [
  'dashboard',
  'customers',
  'landings',
  'statistics',
];
