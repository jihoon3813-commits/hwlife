import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  channels: defineTable({
    accountId: v.string(),
    password: v.string(),
    subdomain: v.string(),
    status: v.string(), // "승인대기", "정상", "정지"
    channelName: v.string(),
    managerName: v.string(),
    managerContact: v.string(),
    landingPage: v.optional(v.string()), // Legacy field
    landingPages: v.optional(v.array(v.string())), // Multiple landing pages
    parentChannelId: v.optional(v.string()), // Subdomain of the parent channel
    allowedMenus: v.optional(v.array(v.string())), // Visible menu IDs for partner workspace
  }).index("by_accountId", ["accountId"])
    .index("by_subdomain", ["subdomain"])
    .index("by_parent", ["parentChannelId"]),


  landings: defineTable({
    name: v.string(),
    path: v.string(), // e.g., "/", "/living"
    thumbnail: v.optional(v.string()),
    description: v.optional(v.string()),
    isActive: v.boolean(),
  }),
  products: defineTable({
    category: v.string(),
    planId: v.number(),
    brand: v.string(),
    model: v.string(),
    name: v.string(),
    price: v.string(),
    discountPrice: v.optional(v.string()),
    image: v.optional(v.string()),
    images: v.optional(v.array(v.string())),
    tag: v.optional(v.string()),
    priceLabel: v.optional(v.string()),
    shippingFee: v.optional(v.string()),
    detailImage: v.optional(v.string()),
    detailImages: v.optional(v.array(v.string())),
    isVisible: v.boolean(),
    showOnMain: v.optional(v.boolean()),
    showOnHero: v.optional(v.boolean()),
    landingPages: v.optional(v.array(v.string())),
    accountCount: v.optional(v.string()),
    comparisons: v.array(
      v.object({
        company: v.string(),
        target: v.string(),
        price: v.string(),
        period: v.string(),
        isOurs: v.boolean(),
        benefit: v.optional(v.string()),
      })
    ),
    specifications: v.optional(
      v.array(
        v.object({
          category: v.optional(v.string()),
          name: v.string(),
          value: v.string(),
        })
      )
    ),
    isSmartRegistered: v.optional(v.boolean()),
    supplyPrice: v.optional(v.string()),
    supplier: v.optional(v.string()),
    giftText: v.optional(v.string()),
    order: v.optional(v.number()),
    subscriptionOptions: v.optional(
      v.object({
        contractTerms: v.array(
          v.object({
            value: v.string(),
            label: v.string(),
            available: v.optional(v.boolean()),
          })
        ),
        careServiceCycles: v.array(
          v.object({
            value: v.string(),
            label: v.string(),
            available: v.optional(v.boolean()),
          })
        ),
        careServiceTypes: v.array(
          v.object({
            value: v.string(),
            label: v.string(),
            accentLabel: v.optional(v.string()),
            description: v.optional(v.string()),
            available: v.optional(v.boolean()),
          })
        ),
        priceMap: v.any(), // Record of option key (e.g. "72_12_007") -> { monthlyPrice, originalPrice, etc. }
        currentSelection: v.optional(v.string()),
      })
    ),
  }),
  inquiries: defineTable({
    name: v.string(),
    phone: v.string(),
    productName: v.string(),
    message: v.optional(v.string()),
    status: v.string(), // "대기", "상담완료", "거절"
    createdAt: v.number(),
    
    // Additional Detail Fields
    gender: v.optional(v.string()),
    birth: v.optional(v.string()),
    address: v.optional(v.string()),
    detailAddress: v.optional(v.string()),
    
    // Schedule Fields
    newRegDate: v.optional(v.string()),
    cardPaymentDate: v.optional(v.string()),
    purchaseConsentDate: v.optional(v.string()),
    sangjoContractDate: v.optional(v.string()),
    rentalContractDate: v.optional(v.string()),
    cancelDate: v.optional(v.string()),
    terminationDate: v.optional(v.string()),
    deliveryDate: v.optional(v.string()),
    consentStatus: v.optional(v.string()), // "미발송", "발송완료", "서명완료"
    consentFileUrl: v.optional(v.string()),
    consentSentDate: v.optional(v.string()),
    note: v.optional(v.string()),
    
    // Product Details
    account: v.optional(v.string()),
    appliance: v.optional(v.string()),
    supplier: v.optional(v.string()),
    subscriptionPeriod: v.optional(v.string()),
    careCycle: v.optional(v.string()),
    careType: v.optional(v.string()),
    
    // History
    memoHistory: v.optional(v.array(
      v.object({
        date: v.string(),
        status: v.string(),
        memo: v.string(),
        writer: v.optional(v.string())
      })
    )),
    channelId: v.optional(v.string()),
    source: v.optional(v.string()), // "homepage", "direct", "lg_care", "daangn"
    inflow: v.optional(v.string()), // "landing", "direct", "daangn"
    trafficChannel: v.optional(v.string()),
    trafficLabel: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    utmTerm: v.optional(v.string()),
    referrer: v.optional(v.string()),
    deviceType: v.optional(v.string()),
    requestKey: v.optional(v.string()),
    receipt: v.optional(v.string()),
    payloadHash: v.optional(v.string()),
    consentVersion: v.optional(v.string()),
    googleContactsSyncedAt: v.optional(v.number()),
    selectedGift: v.optional(v.string()),
    selectedGiftId: v.optional(v.string()),
    lgSubscribeConsult: v.optional(v.string()), // "네" | "아니오"
    lgSubscribeStatus: v.optional(v.string()), // "안내중" | "구독진행" | "배송완료" | "구독불가" | "구독취소"
    lgSubscribeModel: v.optional(v.string()),
    lgSubscribeProduct: v.optional(
      v.object({
        name: v.string(),
        model: v.string(),
        category: v.optional(v.string()),
        thumbnail: v.optional(v.string()),
        regularPrice5Year: v.optional(v.number()),
        discountPrice5Year: v.optional(v.number()),
        regularPrice6Year: v.optional(v.number()),
        discountPrice6Year: v.optional(v.number()),
        careService: v.optional(v.string()),
        refUrl: v.optional(v.string()),
      })
    ),
  }).index("by_requestKey", ["requestKey"]),
  shorts: defineTable({
    title: v.string(),
    length: v.string(),
    tag: v.string(),
    thumbnail: v.optional(v.string()),
    videoUrl: v.string(),
    order: v.number(),
  }),
  competitors: defineTable({
    name: v.string(),
    logo: v.optional(v.string()),
    type: v.string(), // "자사", "타사"
    months: v.number(),
  }),
  settings: defineTable({
    statuses: v.array(v.object({ name: v.string(), isUsed: v.boolean(), color: v.optional(v.string()) })),
    brands: v.array(v.string()),
    categories: v.array(v.string()),
    footer: v.object({
      companyName: v.string(),
      representative: v.string(),
      businessNumber: v.string(),
      phone: v.string(),
      address: v.string(),
      email: v.string(),
      notice: v.string(),
    }),
    sms: v.optional(v.object({
      provider: v.optional(v.union(v.literal("aligo"), v.literal("phone_bridge"))),
      apiKey: v.optional(v.string()),
      userId: v.optional(v.string()),
      sender: v.optional(v.string()),
      consentMessage: v.optional(v.string()),
      consentPageUrl: v.optional(v.string()),
      bridgeSecret: v.optional(v.string()),
      bridgeLastSeenAt: v.optional(v.number()),
      bridgeDeviceName: v.optional(v.string()),
      bridgeAppVersion: v.optional(v.string()),
      autoFallbackAligo: v.optional(v.boolean()),
      fallbackDelaySeconds: v.optional(v.number()),
    })),
    headOfficeAccount: v.optional(v.object({
      accountId: v.string(),
      password: v.string(),
    })),
    staffAccounts: v.optional(v.array(v.object({
      accountId: v.string(),
      password: v.string(),
      name: v.optional(v.string()),
      role: v.optional(v.string()),
    }))),
    guideTemplates: v.optional(v.array(v.object({
      id: v.string(),
      title: v.string(),
      content: v.string(),
    }))),
    googleContacts: v.optional(v.object({
      clientId: v.string(),
    })),
    lgplusRecommendations: v.optional(v.record(v.string(), v.array(v.string()))),
  }),
  visits: defineTable({
    ip: v.string(),
    userAgent: v.string(),
    referrer: v.optional(v.string()),
    path: v.string(),
    channelId: v.optional(v.string()),
    timestamp: v.number(),
    trafficChannel: v.optional(v.string()),
    trafficLabel: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    utmTerm: v.optional(v.string()),
    deviceType: v.optional(v.string()),
  }).index("by_timestamp", ["timestamp"]),

  plans: defineTable({
    numericId: v.number(),
    name: v.string(),
    basePrice: v.string(),
    benefitPrice: v.string(),
    mainCount: v.number(),
    isMainActive: v.boolean(),
    accountCount: v.optional(v.string()),
    order: v.optional(v.number()),
  }).index("by_numericId", ["numericId"])
    .index("by_order", ["order"]),

  lg_products: defineTable({
    name: v.string(),                      // LG 공식 제품명
    model: v.string(),                     // 기본 모델명 / 주문 모델명
    originalModel: v.optional(v.string()), // 엑셀 원본 모델명 (+서픽스)
    brand: v.string(),                     // 'LG전자'
    category: v.string(),                  // 카테고리명 (정수기, 냉장고, 세탁기 등)
    categoryKey: v.string(),               // 카테고리 키 (water, fridge, washer 등)
    group: v.optional(v.string()),         // 그룹 ('kitchen', 'living', 'air', 'display' 등)
    image: v.string(),                     // 대표 썸네일 이미지
    images: v.array(v.string()),           // 갤러리 이미지 목록
    refUrl: v.string(),                    // LG 공홈 상세페이지 URL
    relatedUrls: v.optional(v.array(v.object({ // 연관 유사 모델 / 스탠드·벽걸이 선택 옵션 목록
      title: v.string(),
      model: v.string(),
      url: v.string(),
    }))),
    color: v.optional(v.string()),         // 기본 색상
    colors: v.optional(v.array(v.object({  // 실제 공홈 색상 목록
      name: v.string(),
      code: v.string(),
      image: v.optional(v.string()),
      material: v.optional(v.string()),
      modelSuffix: v.optional(v.string()),
      isDefault: v.optional(v.boolean()),
    }))),
    careCycles: v.array(v.string()),       // 케어서비스 주기 목록
    careTypes: v.array(v.string()),        // 케어서비스 유형 목록
    careOptions: v.optional(v.array(v.object({ // 엑셀 주기별 세부 요금 매트릭스
      cycle: v.string(),
      type: v.string(),
      p5Base: v.number(),
      p5Discount: v.number(),
      p5DiscountRate: v.number(),
      p6Base: v.number(),
      p6Discount: v.number(),
      p6DiscountRate: v.number(),
    }))),
    
    // 5년/6년 가격 및 할인 정보
    rentalPrice5Year: v.number(),          // 5년 공홈 기본 월구독료
    discountPrice5Year: v.number(),        // 5년 효원 결합 월구독료 (할인가)
    discountRate5Year: v.number(),         // 5년 할인율 (%)
    
    rentalPrice6Year: v.number(),          // 6년 공홈 기본 월구독료
    discountPrice6Year: v.number(),        // 6년 효원 결합 월구독료 (할인가)
    discountRate6Year: v.number(),         // 6년 할인율 (%)
    
    subscriptionOptions: v.optional(v.any()), // 공홈 subscriptionOptions 객체
    specifications: v.optional(v.array(v.object({
      category: v.optional(v.string()),
      name: v.string(),
      value: v.string(),
    }))),
    
    order: v.number(),                     // 정렬 순서
    isVisible: v.boolean(),                // 노출 여부
    isOfficialVerified: v.optional(v.boolean()), // LG 공홈 실존 인증 여부
    createdAt: v.number(),                 // 생성일시
  }).index("by_order", ["order"])
    .index("by_categoryKey", ["categoryKey"])
    .index("by_isVisible", ["isVisible"])
    .index("by_isOfficialVerified", ["isOfficialVerified"]),

  lg_categories: defineTable({
    key: v.string(),                       // 카테고리 키 ('water', 'styler', 'tv' 등)
    name: v.string(),                      // 카테고리명 ('정수기', '스타일러' 등)
    icon: v.string(),                      // 아이콘 ('💧', '👔' 등)
    group: v.optional(v.string()),         // 그룹 ('kitchen', 'living', 'display' 등)
    badge: v.optional(v.string()),         // 뱃지 ('인기', 'BEST', '추천' 등)
    order: v.number(),                     // 드래그앤드롭 정렬 순서
    isVisible: v.optional(v.boolean()),    // 카테고리 노출 여부
    isDefault: v.optional(v.boolean()),    // 랜딩 첫 화면 기본 노출 카테고리 여부
    isDeleted: v.optional(v.boolean()),    // 사용자 삭제 여부
  }).index("by_order", ["order"])
    .index("by_key", ["key"]),

  discount_codes: defineTable({
    code: v.string(),                      // 할인코드 (대문자 고유 코드)
    customerName: v.optional(v.string()),  // 제공 고객명
    customerPhone: v.optional(v.string()), // 고객 연락처
    memo: v.optional(v.string()),          // 발급 메모 / 사유
    expiresAt: v.optional(v.number()),     // 유효기간 타임스탬프 (undefined일 경우 무제한)
    isActive: v.boolean(),                 // 활성화 여부
    createdAt: v.number(),                 // 생성일시 타임스탬프
    useCount: v.optional(v.number()),      // 사용 횟수
    lastResetAt: v.optional(v.number()),   // 관리자 인증 리셋 일시 (해당 시점 이전 인증 무효화)
  }).index("by_code", ["code"])
    .index("by_createdAt", ["createdAt"])
    .index("by_isActive", ["isActive"]),

  sms_logs: defineTable({
    inquiryId: v.optional(v.id("inquiries")),
    customerName: v.optional(v.string()),
    customerPhone: v.string(),
    smsType: v.string(),                   // "자유문자", "상품안내", "구매동의서", "자동안내", "고객답장", "휴대폰발신"
    title: v.optional(v.string()),
    message: v.string(),
    status: v.string(),                    // "성공", "실패", "수신", "발송대기"
    errorMessage: v.optional(v.string()),
    senderName: v.optional(v.string()),    // 발송자 (관리자/채널명)
    direction: v.optional(v.union(v.literal("outbound"), v.literal("inbound"))),
    isRead: v.optional(v.boolean()),
    receiverNumber: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_inquiryId_and_createdAt", ["inquiryId", "createdAt"])
    .index("by_customerPhone_and_createdAt", ["customerPhone", "createdAt"])
    .index("by_direction_and_isRead", ["direction", "isRead"])
    .index("by_createdAt", ["createdAt"]),

  sms_outbox: defineTable({
    smsLogId: v.optional(v.id("sms_logs")),
    inquiryId: v.optional(v.id("inquiries")),
    receiverPhone: v.string(),
    title: v.optional(v.string()),
    message: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("processing"),
      v.literal("fallback_sending"),
      v.literal("sent"),
      v.literal("failed")
    ),
    errorMessage: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status_and_createdAt", ["status", "createdAt"])
    .index("by_smsLogId", ["smsLogId"])
    .index("by_createdAt", ["createdAt"]),

  // 랜딩별 사은품 증정 이벤트 설정 테이블
  giftEventConfig: defineTable({
    landingKey: v.string(), // 랜딩 경로 (예: "/", "/living", "/special")
    isEnabled: v.boolean(),
    badgeText: v.optional(v.string()),
    title: v.string(),
    subtitle: v.optional(v.string()),
    startDate: v.optional(v.string()), // YYYY-MM-DD
    endDate: v.optional(v.string()), // YYYY-MM-DD
    commonNotice: v.optional(v.string()),
    slideIntervalMs: v.optional(v.number()), // 자동 슬라이드 속도 (ms, 기본 1500)
    updatedAt: v.string(),
  }).index("by_landingKey", ["landingKey"]),

  // 랜딩별 사은품 목록 테이블
  gifts: defineTable({
    landingKey: v.string(), // 대표 랜딩 경로
    landingKeys: v.optional(v.array(v.string())), // 노출할 랜딩 경로 목록
    name: v.string(), // 사은품 제품명
    thumbnailUrl: v.string(), // 대표 섬네일 이미지 URL
    thumbnailStorageId: v.optional(v.id("_storage")), // 대표 섬네일 업로드 파일 ID
    thumbnailImages: v.optional(
      v.array(
        v.object({
          url: v.optional(v.string()),
          storageId: v.optional(v.id("_storage")),
        })
      )
    ), // 다중 섬네일 이미지 목록 (좌우 슬라이드용)
    detailImageUrl: v.optional(v.string()), // 상세 이미지 URL
    detailImageStorageId: v.optional(v.id("_storage")), // 상세 이미지 업로드 파일 ID
    notice: v.optional(v.string()), // 사은품 유의사항
    startDate: v.optional(v.string()), // 개별 진행 시작일 (YYYY-MM-DD)
    endDate: v.optional(v.string()), // 개별 진행 종료일 (YYYY-MM-DD)
    isActive: v.boolean(), // 노출 여부
    order: v.number(), // 정렬 순서
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_landingKey", ["landingKey"])
    .index("by_order", ["order"]),

  // LG구독 고객 맞춤 비교표 테이블
  admin_sessions: defineTable({
    token: v.string(),
    accountId: v.string(),
    role: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
  }).index("by_token", ["token"]),
  lg_comparisons: defineTable({
    shortId: v.string(),
    title: v.string(),
    customerName: v.optional(v.string()),
    customerPhone: v.optional(v.string()),
    inquiryId: v.optional(v.id("inquiries")),
    channelId: v.optional(v.string()),
    greeting: v.optional(v.string()),
    defaultPeriod: v.optional(v.union(v.literal("5년"), v.literal("6년"))),
    products: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        model: v.string(),
        category: v.optional(v.string()),
        thumbnail: v.string(),
        refUrl: v.optional(v.string()),
        badge: v.optional(v.string()),
        comment: v.optional(v.string()),
        careService: v.string(),
        period: v.optional(v.string()),
        regularPrice5Year: v.number(),
        discountPrice5Year: v.number(),
        regularPrice6Year: v.number(),
        discountPrice6Year: v.number(),
        careOptions: v.optional(
          v.array(
            v.object({
              cycle: v.string(),
              type: v.string(),
              p5Base: v.number(),
              p5Discount: v.number(),
              p6Base: v.number(),
              p6Discount: v.number(),
            })
          )
        ),
        specifications: v.optional(
          v.array(
            v.object({
              category: v.optional(v.string()),
              name: v.string(),
              value: v.string(),
            })
          )
        ),
        isOfficialVerified: v.optional(v.boolean()),
      })
    ),
    viewCount: v.optional(v.number()),
    lastSentAt: v.optional(v.number()),
    lastSentMethod: v.optional(v.string()),
    lastSentToName: v.optional(v.string()),
    lastSentToPhone: v.optional(v.string()),
    sentHistory: v.optional(
      v.array(
        v.object({
          customerName: v.optional(v.string()),
          customerPhone: v.optional(v.string()),
          method: v.string(),
          sentAt: v.number(),
        })
      )
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_shortId", ["shortId"])
    .index("by_createdAt", ["createdAt"])
    .index("by_channelId", ["channelId"]),
});
