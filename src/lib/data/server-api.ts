import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { AdminsService } from "./services/admins";
import { AuthService } from "./services/auth";
import { BusinessTypesService } from "./services/business-types";
import { CafesService } from "./services/cafes";
import { LanguagesService } from "./services/languages";
import { MarketingService } from "./services/marketing";
import { AccessService } from "./services/access";
import { OrdersService } from "./services/orders";
import { StatsService } from "./services/stats";
import { MenuService } from "./services/menu";
import { NotificationsService } from "./services/notifications";
import { OccasionsService } from "./services/occasions";
import { OnboardingService } from "./services/onboarding";
import { OwnersService } from "./services/owners";
import { TablesService } from "./services/tables";
import { UsersService } from "./services/users";
import { WebsiteService } from "./services/website";
import type { Db, LazyDb } from "./types";

/** All server-side data services, sharing one Supabase client (one user session). */
export class ServerApi {
  readonly admins: AdminsService;
  readonly owners: OwnersService;
  readonly businessTypes: BusinessTypesService;
  readonly auth: AuthService;
  /** Super-admin user management (applications). */
  readonly users: UsersService;
  readonly notifications: NotificationsService;
  readonly onboarding: OnboardingService;
  /** Cafés (tenants): own café via RLS; super-admin list/detail. */
  readonly cafes: CafesService;
  /** Café website (draft/publish), owner only. */
  readonly website: WebsiteService;
  /** Areas, tables and QR codes of the owner's café. */
  readonly tables: TablesService;
  /** Menu (categories + items) of the owner's café. */
  readonly menu: MenuService;
  /** Café languages (offered / available / requests). */
  readonly languages: LanguagesService;
  /** Marketing add-ons (loyalty, wheel, promo): prices, per-café state, requests. */
  readonly marketing: MarketingService;
  /** Occasions (seasonal decorations): owner choice, admin catalogue. */
  readonly occasions: OccasionsService;
  /** Orders of the owner's café (board, history, ordering switch). */
  readonly access: AccessService;
  readonly orders: OrdersService;
  readonly stats: StatsService;

  constructor(createDb: () => Promise<Db>) {
    // One client per ServerApi, created on first use: pages that only need cached public data
    // (e.g. businessTypes.listActive) never read cookies and stay prerenderable.
    let client: Promise<Db> | undefined;
    const db: LazyDb = () => (client ??= createDb());
    this.admins = new AdminsService(db);
    this.owners = new OwnersService(db);
    this.businessTypes = new BusinessTypesService(db);
    this.auth = new AuthService(db, this.admins, this.owners);
    this.users = new UsersService(db);
    this.notifications = new NotificationsService(db);
    this.onboarding = new OnboardingService(db);
    this.cafes = new CafesService(db);
    this.website = new WebsiteService(db);
    this.tables = new TablesService(db);
    this.menu = new MenuService(db);
    this.languages = new LanguagesService(db);
    this.marketing = new MarketingService(db);
    this.occasions = new OccasionsService(db);
    this.access = new AccessService(db);
    this.orders = new OrdersService(db);
    this.stats = new StatsService(db);
  }
}

/**
 * The ServerApi of the CURRENT request. React `cache` memoizes it per request, so every call in
 * one render/action shares one client — and two users never share one. Never store the result
 * in a module-level variable.
 */
export const serverApi = cache((): ServerApi => new ServerApi(createClient));
