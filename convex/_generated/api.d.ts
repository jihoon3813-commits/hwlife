/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as adminAuth from "../adminAuth.js";
import type * as bson from "../bson.js";
import type * as channels from "../channels.js";
import type * as checkIp from "../checkIp.js";
import type * as check_stats from "../check_stats.js";
import type * as check_types from "../check_types.js";
import type * as competitors from "../competitors.js";
import type * as crawler from "../crawler.js";
import type * as crons from "../crons.js";
import type * as discountCodes from "../discountCodes.js";
import type * as fix_plans from "../fix_plans.js";
import type * as gifts from "../gifts.js";
import type * as http from "../http.js";
import type * as images from "../images.js";
import type * as inquiries from "../inquiries.js";
import type * as landingAdAnalytics from "../landingAdAnalytics.js";
import type * as landingAdCore from "../landingAdCore.js";
import type * as landings from "../landings.js";
import type * as lgCategories from "../lgCategories.js";
import type * as lgComparisons from "../lgComparisons.js";
import type * as lgOfficialCatalog from "../lgOfficialCatalog.js";
import type * as lgOfficialPricing from "../lgOfficialPricing.js";
import type * as lgOfficialSync from "../lgOfficialSync.js";
import type * as lgOnlyCatalog from "../lgOnlyCatalog.js";
import type * as lgOnlySync from "../lgOnlySync.js";
import type * as lgProducts from "../lgProducts.js";
import type * as lgSpecial from "../lgSpecial.js";
import type * as plans from "../plans.js";
import type * as products from "../products.js";
import type * as settings from "../settings.js";
import type * as settlementCore from "../settlementCore.js";
import type * as settlementEmail from "../settlementEmail.js";
import type * as settlements from "../settlements.js";
import type * as shorts from "../shorts.js";
import type * as sms from "../sms.js";
import type * as stats from "../stats.js";
import type * as test from "../test.js";
import type * as test_data from "../test_data.js";
import type * as trafficSource from "../trafficSource.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  adminAuth: typeof adminAuth;
  bson: typeof bson;
  channels: typeof channels;
  checkIp: typeof checkIp;
  check_stats: typeof check_stats;
  check_types: typeof check_types;
  competitors: typeof competitors;
  crawler: typeof crawler;
  crons: typeof crons;
  discountCodes: typeof discountCodes;
  fix_plans: typeof fix_plans;
  gifts: typeof gifts;
  http: typeof http;
  images: typeof images;
  inquiries: typeof inquiries;
  landingAdAnalytics: typeof landingAdAnalytics;
  landingAdCore: typeof landingAdCore;
  landings: typeof landings;
  lgCategories: typeof lgCategories;
  lgComparisons: typeof lgComparisons;
  lgOfficialCatalog: typeof lgOfficialCatalog;
  lgOfficialPricing: typeof lgOfficialPricing;
  lgOfficialSync: typeof lgOfficialSync;
  lgOnlyCatalog: typeof lgOnlyCatalog;
  lgOnlySync: typeof lgOnlySync;
  lgProducts: typeof lgProducts;
  lgSpecial: typeof lgSpecial;
  plans: typeof plans;
  products: typeof products;
  settings: typeof settings;
  settlementCore: typeof settlementCore;
  settlementEmail: typeof settlementEmail;
  settlements: typeof settlements;
  shorts: typeof shorts;
  sms: typeof sms;
  stats: typeof stats;
  test: typeof test;
  test_data: typeof test_data;
  trafficSource: typeof trafficSource;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
