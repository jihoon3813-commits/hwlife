import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  lg_special_funnel: defineTable({
    day: v.string(), creative: v.string(), visitor: v.string(), steps: v.array(v.string()),
  }).index("day_ad_browser",["day","creative","visitor"]),
  lg_special_passes: defineTable({
    inquiryId: v.id("inquiries"),
    tokenHash: v.string(),
    phoneHash: v.string(),
    ipHash: v.string(),
    choices: v.array(v.string()),
    createdAt: v.number(),
    expiresAt: v.number(),
    failures: v.number(),
    usedAt: v.optional(v.number()),
  })
    .index("by_tokenHash", ["tokenHash"])
    .index("by_ipHash_and_createdAt", ["ipHash", "createdAt"])
    .index("by_phoneHash_and_createdAt", ["phoneHash", "createdAt"])
    .index("by_createdAt", ["createdAt"]),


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
    updatedAt: v.optional(v.number()),
    
    // Additional Detail Fields
    gender: v.optional(v.string()),
    birth: v.optional(v.string()),
    zipCode: v.optional(v.string()),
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
    // 랜딩별 광고효과 귀속 참조 (익명 참조값만 저장, 기존 필드 미변경)
    landingId: v.optional(v.id("landings")),
    adSessionRef: v.optional(v.string()),
    adBrowserRef: v.optional(v.string()),
    adTouchId: v.optional(v.id("landing_ad_touches")),
    adAttributionKey: v.optional(v.string()),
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
    lgOfficialReceiptNo: v.optional(v.string()),
    lgOfficialSummary: v.optional(v.any()),
    lgDiscountSmsSentAt: v.optional(v.number()),
    lgDiscountSmsSentCount: v.optional(v.number()),
    lgDiscountMemberType: v.optional(
      v.union(v.literal("admin_member"), v.literal("hyowon_existing"), v.literal("guest"))
    ),
    linkedInquiryId: v.optional(v.id("inquiries")),
    hyowonProofFiles: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          fileName: v.string(),
          contentType: v.optional(v.string()),
          size: v.optional(v.number()),
          uploadedAt: v.number(),
          uploadedBy: v.optional(v.string()),
        })
      )
    ),
    // BS-ON (비에스온) 연동 필드
    bsonProductCode: v.optional(v.string()),
    bsonProductName: v.optional(v.string()),
    bsonRentalFee: v.optional(v.number()),
    bsonRentalTerm: v.optional(v.number()),
    bsonAccountCount: v.optional(v.string()),
    bsonSalesName: v.optional(v.string()),
    bsonSalesTel: v.optional(v.string()),
    bsonSubmittedAt: v.optional(v.number()),
    bsonSubmitResult: v.optional(v.string()), // "SUCCESS" | "FAILED"
    bsonSubmitMessage: v.optional(v.string()),
    bsonLastSyncedAt: v.optional(v.number()),
    bsonLastMappedStatus: v.optional(v.string()),
    bsonSyncDisabled: v.optional(v.boolean()),
    bsonRawStatuses: v.optional(
      v.object({
        snjfldsts: v.optional(v.string()),
        confldsts: v.optional(v.string()),
        cotprosts: v.optional(v.string()),
        senusssts: v.optional(v.string()),
        retprosts: v.optional(v.string()),
        isprstcde: v.optional(v.string()),
        sencusfdt: v.optional(v.string()),
        confldnbr: v.optional(v.string()),
        reqdt: v.optional(v.string()),
        talkLogStatus: v.optional(v.string()),
      })
    ),
  })
    .index("by_requestKey", ["requestKey"])
    .index("by_name", ["name"])
    .index("by_phone", ["phone"])
    .index("by_createdAt", ["createdAt"])
    .index("by_landingId_and_createdAt", ["landingId", "createdAt"]),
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
    bson: v.optional(v.object({
      accountId: v.optional(v.string()),
      password: v.optional(v.string()),
      defaultSalesName: v.optional(v.string()),
      defaultSalesTel: v.optional(v.string()),
      autoSyncEnabled: v.optional(v.boolean()),
    })),
    email: v.optional(v.object({
      provider: v.optional(v.union(v.literal("smtp"), v.literal("resend"))),
      smtpHost: v.optional(v.string()),
      smtpPort: v.optional(v.number()),
      smtpSecure: v.optional(v.boolean()),
      smtpUser: v.optional(v.string()),
      smtpPass: v.optional(v.string()),
      resendApiKey: v.optional(v.string()),
      fromName: v.optional(v.string()),
      fromEmail: v.optional(v.string()),
      replyTo: v.optional(v.string()),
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
    channelSubdomain: v.optional(v.string()),
    permissions: v.optional(v.array(v.string())),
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

  // =========================================================================
  // LG구독 제품관리(공홈) 전용 격리 테이블 (기존 lg_products / lg_categories 보존)
  // =========================================================================
  lg_official_categories: defineTable({
    key: v.string(),
    name: v.string(),
    icon: v.string(),
    group: v.optional(v.string()),
    badge: v.optional(v.string()),
    order: v.number(),
    isVisible: v.boolean(),
    isDefault: v.boolean(),
    isDeleted: v.optional(v.boolean()),
    officialRankTab: v.optional(v.string()),
  })
    .index("by_order", ["order"])
    .index("by_key", ["key"]),

  lg_official_products: defineTable({
    productGroupId: v.string(),
    sku: v.string(),
    name: v.string(),
    brand: v.string(),
    categoryKey: v.string(),
    categoryName: v.string(),
    meta: v.optional(v.string()),
    installType: v.optional(v.string()),
    releaseYear: v.optional(v.number()),
    colorName: v.string(),
    colorHex: v.optional(v.string()),
    isPopular: v.optional(v.boolean()),
    image: v.string(),
    galleryImages: v.array(
      v.object({
        url: v.string(),
        thumbUrl: v.optional(v.string()),
        kind: v.optional(v.string()),
        alt: v.optional(v.string()),
        isPrimary: v.optional(v.boolean()),
        order: v.number(),
      })
    ),
    galleryClips: v.array(
      v.object({
        index: v.number(),
        url: v.string(),
        poster: v.optional(v.string()),
        title: v.optional(v.string()),
      })
    ),
    detailSections: v.array(
      v.object({
        url: v.string(),
        title: v.string(),
        poster: v.optional(v.string()),
        kind: v.optional(v.string()),
        text: v.optional(v.string()),
        notice: v.optional(v.string()),
        order: v.number(),
      })
    ),
    specifications: v.array(
      v.object({
        category: v.optional(v.string()),
        name: v.string(),
        value: v.string(),
      })
    ),
    officialUrl: v.string(),
    reviewUrl: v.string(),
    overviewUrl: v.optional(v.string()),
    purchaseMaxBenefit: v.optional(v.union(v.number(), v.null())),
    purchaseBenefitNote: v.optional(v.string()),
    purchaseCheckedAt: v.optional(v.number()),
    repCardKey: v.optional(v.string()),
    repCardName: v.optional(v.string()),
    repCardMinSpend: v.optional(v.number()),
    repCardDiscount: v.optional(v.number()),
    repCardEligible: v.optional(v.boolean()),
    options: v.array(
      v.object({
        months: v.union(v.literal(60), v.literal(72)),
        careCycle: v.string(),
        careType: v.string(),
        normalMonthly: v.number(),
        hyowonMonthly: v.number(),
        isDefault: v.optional(v.boolean()),
        isPopular: v.optional(v.boolean()),
        sourceOptionId: v.optional(v.string()),
      })
    ),
    defaultMonths: v.optional(v.union(v.literal(60), v.literal(72))),
    defaultCareCycle: v.optional(v.string()),
    defaultCareType: v.optional(v.string()),
    officialRankAll: v.optional(v.number()),
    officialRankCategory: v.optional(v.number()),
    rankStatus: v.string(), // "active" | "out_of_rank" | "discontinued" | "sold_out" | "pending_review"
    isDotcomOnly: v.optional(v.boolean()),
    isVisible: v.boolean(),
    isOfficialVerified: v.boolean(),
    isManualClone: v.optional(v.boolean()),
    clonedFromId: v.optional(v.string()),
    lockedFields: v.optional(
      v.array(
        v.object({
          field: v.string(),
          reason: v.string(),
          lockedBy: v.string(),
          lockedAt: v.number(),
          expiresAt: v.optional(v.number()),
        })
      )
    ),
    lastSyncedAt: v.optional(v.number()),
    lastSourceSnapshot: v.optional(v.any()),
    hasPendingDiff: v.optional(v.boolean()),
    diffNote: v.optional(v.string()),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_order", ["order"])
    .index("by_categoryKey_and_order", ["categoryKey", "order"])
    .index("by_sku", ["sku"])
    .index("by_productGroupId", ["productGroupId"])
    .index("by_isVisible_and_order", ["isVisible", "order"]),

  lg_official_exclusions: defineTable({
    sku: v.string(),
    name: v.optional(v.string()),
    categoryKey: v.optional(v.string()),
    reason: v.optional(v.string()),
    deletedBy: v.optional(v.string()),
    deletedAt: v.number(),
    restoredAt: v.optional(v.number()),
    isActive: v.boolean(),
    snapshot: v.optional(v.any()),
  })
    .index("by_sku", ["sku"])
    .index("by_isActive", ["isActive"]),

  lg_official_cards: defineTable({
    cardKey: v.string(),
    cardCompany: v.string(),
    cardName: v.string(),
    brandNote: v.optional(v.string()),
    issuanceType: v.string(),
    validityYears: v.number(),
    effectiveMonth: v.string(),
    status: v.string(), // "유효" | "예정" | "만료" | "확인 필요"
    annualFeeText: v.string(),
    autoPayRequired: v.boolean(),
    applyLimitText: v.optional(v.string()),
    officialUrl: v.string(),
    arsNumber: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    imageAlt: v.optional(v.string()),
    spendIncluded: v.optional(v.array(v.string())),
    spendExcluded: v.optional(v.array(v.string())),
    promoCondition: v.optional(v.string()),
    promoPeriod: v.optional(v.string()),
    channelEligible: v.boolean(),
    tiers: v.array(
      v.object({
        minSpend: v.number(),
        baseDiscount: v.number(),
        promoDiscount: v.number(),
        totalDiscount: v.number(),
        startMonth: v.optional(v.number()),
        endMonth: v.optional(v.number()),
        afterStartMonth: v.optional(v.number()),
        afterEndMonth: v.optional(v.number()),
        afterDiscount: v.optional(v.number()),
        note: v.optional(v.string()),
      })
    ),
    isRepresentativeEligible: v.boolean(),
    isVisible: v.boolean(),
    order: v.number(),
    lastSyncedAt: v.optional(v.number()),
    version: v.number(),
    history: v.optional(
      v.array(
        v.object({
          version: v.number(),
          updatedAt: v.number(),
          updatedBy: v.string(),
          summary: v.string(),
          snapshot: v.optional(v.any()),
        })
      )
    ),
    updatedAt: v.number(),
  })
    .index("by_cardKey", ["cardKey"])
    .index("by_order", ["order"])
    .index("by_effectiveMonth", ["effectiveMonth"]),

  lg_official_sync_runs: defineTable({
    runKey: v.string(),
    targetType: v.string(), // "products" | "cards" | "category" | "single_product" | "retry_failed" | "sample_import"
    scopeLabel: v.string(),
    triggerType: v.string(), // "scheduled" | "manual" | "retry"
    triggeredBy: v.string(),
    status: v.string(), // "running" | "completed" | "partial" | "held" | "failed"
    sourceDate: v.string(),
    startedAt: v.number(),
    finishedAt: v.optional(v.number()),
    discoveredCount: v.number(),
    createdCount: v.number(),
    updatedCount: v.number(),
    excludedCount: v.number(),
    failedCount: v.number(),
    summary: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
    failedItems: v.optional(
      v.array(
        v.object({
          key: v.string(),
          reason: v.string(),
        })
      )
    ),
    restoreVersion: v.optional(v.string()),
    isActiveLock: v.optional(v.boolean()),
  })
    .index("by_startedAt", ["startedAt"])
    .index("by_targetType_and_startedAt", ["targetType", "startedAt"]),

  lg_official_applications: defineTable({
    receiptNo: v.string(),
    requestKey: v.string(),
    inquiryId: v.optional(v.id("inquiries")),
    memberTokenRef: v.string(),
    isDevMock: v.boolean(),
    productId: v.optional(v.id("lg_official_products")),
    sku: v.string(),
    productName: v.string(),
    colorName: v.string(),
    months: v.union(v.literal(60), v.literal(72)),
    careCycle: v.string(),
    careType: v.string(),
    normalMonthly: v.number(),
    hyowonMonthly: v.number(),
    contractTotal: v.number(),
    repCardKey: v.optional(v.string()),
    repCardNetTotal: v.optional(v.number()),
    selectedCardKey: v.optional(v.string()),
    selectedCardLabel: v.optional(v.string()),
    selectedCardEstFirstMonth: v.optional(v.number()),
    selectedCardEstTotal: v.optional(v.number()),
    purchaseMaxBenefit: v.optional(v.union(v.number(), v.null())),
    consentVersion: v.string(),
    agreedAt: v.number(),
    applicantNameMasked: v.string(),
    applicantPhoneMasked: v.string(),
    contractorAddressSummary: v.string(),
    sameAsContractor: v.boolean(),
    deliveryAddressSummary: v.string(),
    deliveryRequest: v.optional(v.string()),
    oldAppliancePickup: v.optional(v.boolean()),
    applyType: v.optional(v.union(v.literal("consult"), v.literal("direct"))),
    deliveryStatus: v.string(),
    externalReceiptNo: v.optional(v.string()),
    statusHistory: v.array(
      v.object({
        status: v.string(),
        at: v.number(),
        actor: v.string(),
        note: v.optional(v.string()),
      })
    ),
    createdAt: v.number(),
  })
    .index("by_requestKey", ["requestKey"])
    .index("by_receiptNo", ["receiptNo"])
    .index("by_createdAt", ["createdAt"]),

  // =========================================================================
  // LG구독 제품관리(only구독) 전용 완전 독립 테이블 (공홈 / lg_products 와 데이터 미연동)
  // =========================================================================
  lg_only_categories: defineTable({
    key: v.string(),
    name: v.string(),
    icon: v.string(),
    group: v.optional(v.string()),
    badge: v.optional(v.string()),
    order: v.number(),
    isVisible: v.boolean(),
    isDefault: v.boolean(),
    isDeleted: v.optional(v.boolean()),
    officialRankTab: v.optional(v.string()),
  })
    .index("by_order", ["order"])
    .index("by_key", ["key"]),

  lg_only_products: defineTable({
    productGroupId: v.string(),
    sku: v.string(),
    name: v.string(),
    brand: v.string(),
    categoryKey: v.string(),
    categoryName: v.string(),
    meta: v.optional(v.string()),
    installType: v.optional(v.string()),
    releaseYear: v.optional(v.number()),
    colorName: v.string(),
    colorHex: v.optional(v.string()),
    isPopular: v.optional(v.boolean()),
    image: v.string(),
    galleryImages: v.array(
      v.object({
        url: v.string(),
        thumbUrl: v.optional(v.string()),
        kind: v.optional(v.string()),
        alt: v.optional(v.string()),
        isPrimary: v.optional(v.boolean()),
        order: v.number(),
      })
    ),
    galleryClips: v.array(
      v.object({
        index: v.number(),
        url: v.string(),
        poster: v.optional(v.string()),
        title: v.optional(v.string()),
      })
    ),
    detailSections: v.array(
      v.object({
        url: v.string(),
        title: v.string(),
        poster: v.optional(v.string()),
        kind: v.optional(v.string()),
        text: v.optional(v.string()),
        notice: v.optional(v.string()),
        order: v.number(),
      })
    ),
    specifications: v.array(
      v.object({
        category: v.optional(v.string()),
        name: v.string(),
        value: v.string(),
      })
    ),
    officialUrl: v.string(),
    reviewUrl: v.string(),
    overviewUrl: v.optional(v.string()),
    purchaseMaxBenefit: v.optional(v.union(v.number(), v.null())),
    purchaseBenefitNote: v.optional(v.string()),
    purchaseCheckedAt: v.optional(v.number()),
    repCardKey: v.optional(v.string()),
    repCardName: v.optional(v.string()),
    repCardMinSpend: v.optional(v.number()),
    repCardDiscount: v.optional(v.number()),
    repCardEligible: v.optional(v.boolean()),
    options: v.array(
      v.object({
        months: v.union(v.literal(60), v.literal(72)),
        careCycle: v.string(),
        careType: v.string(),
        normalMonthly: v.number(),
        hyowonMonthly: v.number(),
        isDefault: v.optional(v.boolean()),
        isPopular: v.optional(v.boolean()),
        sourceOptionId: v.optional(v.string()),
      })
    ),
    defaultMonths: v.optional(v.union(v.literal(60), v.literal(72))),
    defaultCareCycle: v.optional(v.string()),
    defaultCareType: v.optional(v.string()),
    officialRankAll: v.optional(v.number()),
    officialRankCategory: v.optional(v.number()),
    rankStatus: v.string(),
    isDotcomOnly: v.optional(v.boolean()),
    isVisible: v.boolean(),
    isOfficialVerified: v.boolean(),
    isManualClone: v.optional(v.boolean()),
    clonedFromId: v.optional(v.string()),
    lockedFields: v.optional(
      v.array(
        v.object({
          field: v.string(),
          reason: v.string(),
          lockedBy: v.string(),
          lockedAt: v.number(),
          expiresAt: v.optional(v.number()),
        })
      )
    ),
    lastSyncedAt: v.optional(v.number()),
    lastSourceSnapshot: v.optional(v.any()),
    hasPendingDiff: v.optional(v.boolean()),
    diffNote: v.optional(v.string()),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_order", ["order"])
    .index("by_categoryKey_and_order", ["categoryKey", "order"])
    .index("by_sku", ["sku"])
    .index("by_productGroupId", ["productGroupId"])
    .index("by_isVisible_and_order", ["isVisible", "order"]),

  lg_only_exclusions: defineTable({
    sku: v.string(),
    name: v.optional(v.string()),
    categoryKey: v.optional(v.string()),
    reason: v.optional(v.string()),
    deletedBy: v.optional(v.string()),
    deletedAt: v.number(),
    restoredAt: v.optional(v.number()),
    isActive: v.boolean(),
    snapshot: v.optional(v.any()),
  })
    .index("by_sku", ["sku"])
    .index("by_isActive", ["isActive"]),

  lg_only_cards: defineTable({
    cardKey: v.string(),
    cardCompany: v.string(),
    cardName: v.string(),
    brandNote: v.optional(v.string()),
    issuanceType: v.string(),
    validityYears: v.number(),
    effectiveMonth: v.string(),
    status: v.string(),
    annualFeeText: v.string(),
    autoPayRequired: v.boolean(),
    applyLimitText: v.optional(v.string()),
    officialUrl: v.string(),
    arsNumber: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    imageAlt: v.optional(v.string()),
    spendIncluded: v.optional(v.array(v.string())),
    spendExcluded: v.optional(v.array(v.string())),
    promoCondition: v.optional(v.string()),
    promoPeriod: v.optional(v.string()),
    channelEligible: v.boolean(),
    tiers: v.array(
      v.object({
        minSpend: v.number(),
        baseDiscount: v.number(),
        promoDiscount: v.number(),
        totalDiscount: v.number(),
        startMonth: v.optional(v.number()),
        endMonth: v.optional(v.number()),
        afterStartMonth: v.optional(v.number()),
        afterEndMonth: v.optional(v.number()),
        afterDiscount: v.optional(v.number()),
        note: v.optional(v.string()),
      })
    ),
    isRepresentativeEligible: v.boolean(),
    isVisible: v.boolean(),
    order: v.number(),
    lastSyncedAt: v.optional(v.number()),
    version: v.number(),
    history: v.optional(
      v.array(
        v.object({
          version: v.number(),
          updatedAt: v.number(),
          updatedBy: v.string(),
          summary: v.string(),
          snapshot: v.optional(v.any()),
        })
      )
    ),
    updatedAt: v.number(),
  })
    .index("by_cardKey", ["cardKey"])
    .index("by_order", ["order"])
    .index("by_effectiveMonth", ["effectiveMonth"]),

  lg_only_sync_runs: defineTable({
    runKey: v.string(),
    targetType: v.string(),
    scopeLabel: v.string(),
    triggerType: v.string(),
    triggeredBy: v.string(),
    status: v.string(),
    sourceDate: v.string(),
    startedAt: v.number(),
    finishedAt: v.optional(v.number()),
    discoveredCount: v.number(),
    createdCount: v.number(),
    updatedCount: v.number(),
    excludedCount: v.number(),
    failedCount: v.number(),
    summary: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
    failedItems: v.optional(
      v.array(
        v.object({
          key: v.string(),
          reason: v.string(),
        })
      )
    ),
    restoreVersion: v.optional(v.string()),
    isActiveLock: v.optional(v.boolean()),
  })
    .index("by_startedAt", ["startedAt"])
    .index("by_targetType_and_startedAt", ["targetType", "startedAt"]),

  lg_only_applications: defineTable({
    receiptNo: v.string(),
    requestKey: v.string(),
    inquiryId: v.optional(v.id("inquiries")),
    memberTokenRef: v.string(),
    isDevMock: v.boolean(),
    productId: v.optional(v.id("lg_only_products")),
    sku: v.string(),
    productName: v.string(),
    colorName: v.string(),
    months: v.union(v.literal(60), v.literal(72)),
    careCycle: v.string(),
    careType: v.string(),
    normalMonthly: v.number(),
    hyowonMonthly: v.number(),
    contractTotal: v.number(),
    repCardKey: v.optional(v.string()),
    repCardNetTotal: v.optional(v.number()),
    selectedCardKey: v.optional(v.string()),
    selectedCardLabel: v.optional(v.string()),
    selectedCardEstFirstMonth: v.optional(v.number()),
    selectedCardEstTotal: v.optional(v.number()),
    purchaseMaxBenefit: v.optional(v.union(v.number(), v.null())),
    consentVersion: v.string(),
    agreedAt: v.number(),
    applicantNameMasked: v.string(),
    applicantPhoneMasked: v.string(),
    contractorAddressSummary: v.string(),
    sameAsContractor: v.boolean(),
    deliveryAddressSummary: v.string(),
    deliveryRequest: v.optional(v.string()),
    oldAppliancePickup: v.optional(v.boolean()),
    applyType: v.optional(v.union(v.literal("consult"), v.literal("direct"))),
    deliveryStatus: v.string(),
    externalReceiptNo: v.optional(v.string()),
    statusHistory: v.array(
      v.object({
        status: v.string(),
        at: v.number(),
        actor: v.string(),
        note: v.optional(v.string()),
      })
    ),
    createdAt: v.number(),
  })
    .index("by_requestKey", ["requestKey"])
    .index("by_receiptNo", ["receiptNo"])
    .index("by_createdAt", ["createdAt"]),

  // =========================================================================
  // 랜딩페이지별 광고효과 추적 전용 테이블 (개인정보/IP/원문URL 미저장 원칙)
  // =========================================================================
  landing_path_history: defineTable({
    landingId: v.id("landings"),
    normalizedPath: v.string(),
    effectiveFrom: v.number(),
    effectiveTo: v.optional(v.number()),
    reason: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_landingId_and_effectiveFrom", ["landingId", "effectiveFrom"])
    .index("by_normalizedPath_and_effectiveFrom", ["normalizedPath", "effectiveFrom"]),

  landing_ad_touches: defineTable({
    touchKey: v.string(),
    landingId: v.id("landings"),
    normalizedPath: v.string(),
    channelId: v.optional(v.string()),
    sessionRef: v.string(),
    browserRef: v.optional(v.string()),
    platform: v.string(), // "instagram" | "facebook" | "naver" | "daangn" | "other" | "direct"
    isPaid: v.boolean(),
    attributionType: v.string(), // "paid_utm" | "paid_mapping" | "paid_unidentified" | "organic_direct" | "unknown"
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    utmTerm: v.optional(v.string()),
    adAccountId: v.optional(v.string()),
    campaignId: v.optional(v.string()),
    adsetId: v.optional(v.string()),
    adId: v.optional(v.string()),
    kstDay: v.string(),
    createdAt: v.number(),
    lastActivityAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_touchKey", ["touchKey"])
    .index("by_landingId_and_sessionRef_and_lastActivityAt", ["landingId", "sessionRef", "lastActivityAt"])
    .index("by_landingId_and_kstDay", ["landingId", "kstDay"])
    .index("by_kstDay", ["kstDay"]),

  landing_ad_events: defineTable({
    eventId: v.string(),
    eventName: v.string(), // view|open|start|submit|success|closed|invalid|consentMissing|rateLimit|otherError|terms|catalog|product|faq
    landingId: v.id("landings"),
    normalizedPath: v.string(),
    channelId: v.optional(v.string()),
    touchId: v.optional(v.id("landing_ad_touches")),
    sessionRef: v.string(),
    browserRef: v.optional(v.string()),
    platform: v.string(),
    isPaid: v.boolean(),
    attributionType: v.string(),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    adAccountId: v.optional(v.string()),
    campaignId: v.optional(v.string()),
    adsetId: v.optional(v.string()),
    adId: v.optional(v.string()),
    isInlineFormOpen: v.optional(v.boolean()),
    kstDay: v.string(),
    serverTime: v.number(),
  })
    .index("by_eventId", ["eventId"])
    .index("by_landingId_and_kstDay", ["landingId", "kstDay"])
    .index("by_landingId_and_serverTime", ["landingId", "serverTime"])
    .index("by_kstDay", ["kstDay"])
    .index("by_serverTime", ["serverTime"]),

  landing_ad_mappings: defineTable({
    platform: v.string(),
    accountId: v.string(),
    campaignId: v.optional(v.string()),
    adsetId: v.optional(v.string()),
    adId: v.optional(v.string()),
    landingId: v.id("landings"),
    normalizedPath: v.string(),
    channelCode: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    effectiveFrom: v.string(), // YYYY-MM-DD (KST)
    effectiveTo: v.optional(v.string()), // YYYY-MM-DD (KST)
    memo: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    updatedBy: v.optional(v.string()),
  })
    .index("by_landingId", ["landingId"])
    .index("by_platform_and_accountId_and_adId", ["platform", "accountId", "adId"])
    .index("by_platform_and_campaignId", ["platform", "campaignId"]),

  landing_ad_spend_daily: defineTable({
    dedupeKey: v.string(), // platform|accountId|adId|dateKst|breakdown
    dateKst: v.string(), // YYYY-MM-DD
    breakdown: v.string(), // "ad" | "adset" | "campaign" | "total"
    platform: v.string(),
    accountId: v.string(),
    campaignId: v.optional(v.string()),
    adsetId: v.optional(v.string()),
    adId: v.optional(v.string()),
    landingPath: v.optional(v.string()),
    normalizedPath: v.optional(v.string()),
    channelCode: v.optional(v.string()),
    landingId: v.optional(v.id("landings")),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    currency: v.string(),
    spend: v.optional(v.number()), // undefined=미제공, 0=관측된 0
    impressions: v.optional(v.number()),
    linkClicks: v.optional(v.number()),
    lpv: v.optional(v.number()),
    sourceType: v.string(), // "manual" | "csv" | "api"
    allocationStatus: v.string(), // "attributed" | "unattributed" | "unallocatable"
    timezoneNote: v.optional(v.string()),
    updatedAt: v.number(),
    updatedBy: v.optional(v.string()),
    revisionHistory: v.optional(
      v.array(
        v.object({
          updatedAt: v.number(),
          updatedBy: v.optional(v.string()),
          sourceType: v.string(),
          spend: v.optional(v.number()),
          impressions: v.optional(v.number()),
          linkClicks: v.optional(v.number()),
          lpv: v.optional(v.number()),
          note: v.optional(v.string()),
        })
      )
    ),
  })
    .index("by_dedupeKey", ["dedupeKey"])
    .index("by_dateKst", ["dateKst"])
    .index("by_landingId_and_dateKst", ["landingId", "dateKst"])
    .index("by_platform_and_accountId_and_adId", ["platform", "accountId", "adId"]),

  // =========================================================================
  // 정산관리 전용 테이블 (스페셜299 / 리빙144(신한카드) / LG가전구독 & 하위 파트너 정산)
  // =========================================================================
  settlement_product_rules: defineTable({
    productType: v.union(
      v.literal("special299"),
      v.literal("living144"),
      v.literal("lg_subscribe")
    ),
    displayName: v.string(),
    payerCompany: v.string(),
    payeeCompany: v.string(),
    criteriaType: v.union(
      v.literal("delivery_date"),
      v.literal("new_reg_date"),
      v.literal("install_date")
    ),
    criteriaLabel: v.string(),
    cycleType: v.union(
      v.literal("monthly_15"),
      v.literal("bimonthly_end_15"),
      v.literal("monthly_20")
    ),
    cycleDescription: v.string(),
    vatIncluded: v.boolean(),
    baseUnitAmount: v.optional(v.number()),
    baseRatePercent: v.optional(v.number()),
    bankAccountInfo: v.optional(v.string()),
    note: v.optional(v.string()),
    updatedAt: v.number(),
    updatedBy: v.optional(v.string()),
  }).index("by_productType", ["productType"]),

  settlement_special_rates: defineTable({
    scope: v.union(v.literal("upstream"), v.literal("partner")),
    partnerSubdomain: v.optional(v.string()),
    productType: v.union(
      v.literal("special299"),
      v.literal("living144"),
      v.literal("lg_subscribe")
    ),
    ruleName: v.string(),
    matchKeyword: v.string(),
    fixedAccountCount: v.optional(v.number()),
    calcMode: v.union(
      v.literal("fixed_total"),
      v.literal("per_account"),
      v.literal("percent")
    ),
    amount: v.optional(v.number()),
    ratePercent: v.optional(v.number()),
    vatIncluded: v.boolean(),
    isActive: v.boolean(),
    note: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_scope_and_productType", ["scope", "productType"])
    .index("by_partnerSubdomain_and_productType", ["partnerSubdomain", "productType"]),

  settlement_partner_configs: defineTable({
    partnerSubdomain: v.string(),
    partnerChannelId: v.optional(v.id("channels")),
    partnerName: v.string(),
    enabledProducts: v.array(
      v.union(
        v.literal("special299"),
        v.literal("living144"),
        v.literal("lg_subscribe")
      )
    ),
    special299PerAccount: v.optional(v.number()),
    living144BaseAmount: v.optional(v.number()),
    lgSubscribeRatePercent: v.optional(v.number()),
    vatIncluded: v.boolean(),
    withholdingTaxRate: v.optional(v.number()),
    bankName: v.optional(v.string()),
    bankAccount: v.optional(v.string()),
    bankHolder: v.optional(v.string()),
    settlementEmail: v.optional(v.string()),
    note: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_partnerSubdomain", ["partnerSubdomain"]),

  settlements: defineTable({
    statementNo: v.string(),
    scope: v.union(v.literal("upstream"), v.literal("partner")),
    documentType: v.union(v.literal("request"), v.literal("statement")),
    productType: v.union(
      v.literal("special299"),
      v.literal("living144"),
      v.literal("lg_subscribe")
    ),
    title: v.string(),
    periodYear: v.number(),
    periodMonth: v.number(),
    round: v.union(v.literal(1), v.literal(2)),
    periodStart: v.string(),
    periodEnd: v.string(),
    scheduledPayDate: v.string(),
    originalPayDate: v.optional(v.string()),
    holidayAdjustedNote: v.optional(v.string()),
    payerCompany: v.string(),
    payeeCompany: v.string(),
    partnerSubdomain: v.optional(v.string()),
    partnerName: v.optional(v.string()),
    criteriaSummary: v.string(),
    criteriaDateField: v.optional(v.string()),
    sourceSettlementId: v.optional(v.id("settlements")),
    sourceStatementNo: v.optional(v.string()),
    vatIncluded: v.boolean(),
    itemCount: v.number(),
    totalSupplyAmount: v.number(),
    totalVatAmount: v.number(),
    totalAmount: v.number(),
    withholdingTaxRate: v.optional(v.number()),
    withholdingTaxAmount: v.optional(v.number()),
    netPayableAmount: v.optional(v.number()),
    status: v.union(
      v.literal("draft"),
      v.literal("requested"),
      v.literal("sent"),
      v.literal("partial"),
      v.literal("completed"),
      v.literal("hold")
    ),
    paidAt: v.optional(v.string()),
    paidAmount: v.optional(v.number()),
    requestedAt: v.optional(v.string()),
    lastEmailSentAt: v.optional(v.number()),
    lastEmailRecipients: v.optional(v.array(v.string())),
    emailSentCount: v.optional(v.number()),
    bankAccountInfo: v.optional(v.string()),
    memo: v.optional(v.string()),
    createdBy: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_scope_and_createdAt", ["scope", "createdAt"])
    .index("by_productType_and_periodYear_and_periodMonth", [
      "productType",
      "periodYear",
      "periodMonth",
    ])
    .index("by_partnerSubdomain_and_createdAt", ["partnerSubdomain", "createdAt"])
    .index("by_statementNo", ["statementNo"]),

  settlement_items: defineTable({
    settlementId: v.id("settlements"),
    inquiryId: v.optional(v.id("inquiries")),
    customerName: v.string(),
    customerPhone: v.optional(v.string()),
    channelId: v.optional(v.string()),
    channelName: v.optional(v.string()),
    productName: v.string(),
    applianceName: v.optional(v.string()),
    modelName: v.optional(v.string()),
    criteriaDate: v.string(),
    accountCount: v.optional(v.number()),
    subscriptionMonths: v.optional(v.number()),
    monthlySubscriptionFee: v.optional(v.number()),
    totalSubscriptionFee: v.optional(v.number()),
    commissionRate: v.optional(v.number()),
    unitAmount: v.optional(v.number()),
    appliedRuleName: v.optional(v.string()),
    settlementAmount: v.number(),
    itemStatus: v.union(
      v.literal("pending"),
      v.literal("completed"),
      v.literal("hold"),
      v.literal("excluded")
    ),
    itemPaidAt: v.optional(v.string()),
    memo: v.optional(v.string()),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_settlementId", ["settlementId"])
    .index("by_inquiryId", ["inquiryId"]),

  settlement_contacts: defineTable({
    name: v.string(),
    company: v.string(),
    email: v.string(),
    phone: v.optional(v.string()),
    role: v.optional(v.string()),
    category: v.union(
      v.literal("upstream"),
      v.literal("partner"),
      v.literal("internal"),
      v.literal("other")
    ),
    partnerSubdomain: v.optional(v.string()),
    defaultCc: v.optional(v.boolean()),
    memo: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_category", ["category"])
    .index("by_email", ["email"])
    .index("by_createdAt", ["createdAt"]),

  settlement_histories: defineTable({
    settlementId: v.optional(v.id("settlements")),
    statementNo: v.optional(v.string()),
    scope: v.optional(
      v.union(v.literal("upstream"), v.literal("partner"), v.literal("system"))
    ),
    partnerSubdomain: v.optional(v.string()),
    productType: v.optional(
      v.union(
        v.literal("special299"),
        v.literal("living144"),
        v.literal("lg_subscribe")
      )
    ),
    actionType: v.string(),
    title: v.string(),
    detail: v.string(),
    actor: v.string(),
    amountSnapshot: v.optional(v.number()),
    meta: v.optional(v.any()),
    createdAt: v.number(),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_settlementId_and_createdAt", ["settlementId", "createdAt"])
    .index("by_partnerSubdomain_and_createdAt", ["partnerSubdomain", "createdAt"]),
});
