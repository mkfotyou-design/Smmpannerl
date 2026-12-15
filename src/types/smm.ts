export interface Currency {
  id: number;
  code: string;
  name: string;
  symbol: string;
  rateToUsd: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface Language {
  id: number;
  code: string;
  name: string;
  nativeName: string;
  isRtl: boolean;
  isDefault: boolean;
  isActive: boolean;
}

export interface ThemeConfig {
  id: number;
  slug: string;
  name: string;
  primaryColor: string;
  surfaceColor: string;
  accentColor: string;
  isActive: boolean;
}

export interface MenuItem {
  id: number;
  location: string;
  label: string;
  href: string;
  sortOrder: number;
  isExternal: boolean;
  isActive: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  platform: string;
  icon: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ServiceItem {
  id: number;
  categoryId: number;
  providerId?: number | null;
  providerName?: string | null;
  fallbackProviderId?: number | null;
  externalServiceId?: string | null;
  name: string;
  description: string;
  instructions: string;
  serviceType: string;
  ratePer1000: string;
  providerRatePer1000?: string;
  hasCustomRate?: boolean;
  pricingMode?: string;
  markupType?: string;
  markupValue?: string;
  minProfit?: string;
  priority?: number;
  minQuantity: number;
  maxQuantity: number;
  avgTime: string;
  refillEnabled: boolean;
  refillDays: number;
  cancelEnabled: boolean;
  dripfeedEnabled: boolean;
  isActive?: boolean;
  sortOrder: number;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  content: string;
  category: string;
  createdAt: string;
}

export interface FaqItem {
  id: number;
  question: string;
  answer: string;
  category: string;
  sortOrder: number;
}

export interface BlogPostItem {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  authorName: string;
  publishedAt: string;
}

export interface CustomPageItem {
  id: number;
  slug: string;
  title: string;
  content: string;
  metaDescription: string;
}

export interface BankAccountItem {
  id: number;
  bankName: string;
  accountName: string;
  accountNumber: string;
  branchName: string;
  routingCode: string;
  instructions: string;
  isActive: boolean;
}

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  fullName: string;
  role: string;
  status?: string;
  balance: string;
  spent: string;
  discountRate: string;
  currencyCode: string;
  languageCode: string;
  themePreference?: 'light' | 'dark';
  liquidGlass?: boolean;
  timezone?: string;
  phone?: string;
  avatarUrl?: string;
  emailVerified?: boolean;
  smsVerified?: boolean;
  twoFactorEnabled?: boolean;
  referralCode: string;
  referralEarnings: string;
  apiKeyPreview?: string | null;
}

export interface GatewayConfigSummary {
  adapter: string;
  merchantId: string;
  apiBaseUrl?: string;
  apiEndpoint?: string;
  createInvoiceUrl?: string;
  verifyUrl?: string;
  statusCheckUrl?: string;
  callbackWebhookUrl?: string;
  successUrl?: string;
  cancelUrl?: string;
  receiverNumber?: string;
  walletType?: string;
  extraConfigJson?: string;
  autoSettle: boolean;
  hasApiKey: boolean;
  apiKeyMasked: string;
  hasApiSecret?: boolean;
  apiSecretMasked?: string;
  hasWebhookSecret: boolean;
  webhookSecretMasked: string;
}

export interface PaymentGatewayItem {
  id: number;
  code: string;
  name: string;
  displayName?: string;
  logoUrl?: string;
  currency?: string;
  type: 'automatic' | 'manual';
  minAmount: string;
  maxAmount: string;
  feePercent: string;
  bonusPercent: string;
  instructions: string;
  isActive: boolean;
  configSummary?: GatewayConfigSummary;
}

export interface BootstrapPayload {
  settings: Record<string, string>;
  themes: ThemeConfig[];
  activeTheme: ThemeConfig | null;
  currencies: Currency[];
  languages: Language[];
  menus: MenuItem[];
  categories: Category[];
  services: ServiceItem[];
  announcements: AnnouncementItem[];
  faqs: FaqItem[];
  blogPosts: BlogPostItem[];
  customPages: CustomPageItem[];
  paymentGateways?: PaymentGatewayItem[];
  bankAccounts?: BankAccountItem[];
  stats?: {
    totalUsers: number;
    totalOrders: number;
    activeServices: number;
  };
  hasSuperAdmin: boolean;
  authenticatedUser: AuthUser | null;
}

export interface OrderItem {
  id: number;
  orderNumber: number;
  userId?: number;
  username?: string;
  serviceId: number;
  serviceName: string;
  platform?: string;
  refillEnabled?: boolean;
  cancelEnabled?: boolean;
  link: string;
  quantity: number;
  charge: string;
  providerCost?: string;
  profit?: string;
  startCount: number;
  remains: number;
  status: string;
  orderMode: string;
  dripfeedRuns?: number | null;
  dripfeedInterval?: number | null;
  subscriptionPosts?: number | null;
  subscriptionMin?: number | null;
  subscriptionMax?: number | null;
  subscriptionExpiry?: string | null;
  subscriptionStatus?: string;
  refillStatus: string;
  cancelRequested: boolean;
  externalOrderId?: string | null;
  providerId?: number | null;
  createdAt: string;
  updatedAt?: string;
}

export interface DepositItem {
  id: number;
  userId?: number;
  username?: string;
  gatewayName: string;
  gatewayCode?: string;
  gatewayType?: string;
  amount: string;
  fee: string;
  bonus: string;
  netCredited: string;
  referenceCode: string;
  senderNumber?: string;
  proofNote: string;
  receiptImageUrl?: string | null;
  rejectionReason?: string;
  status: string;
  createdAt: string;
}

export interface TransactionItem {
  id: number;
  username?: string;
  type: string;
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  referenceType?: string;
  referenceId?: string | null;
  description: string;
  createdAt: string;
}

export interface TicketItem {
  id: number;
  ticketNumber: string;
  userId?: number;
  username?: string;
  subject: string;
  category: string;
  relatedOrderId?: string | null;
  priority: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface TicketMessageItem {
  id: number;
  senderRole: 'user' | 'admin';
  senderUsername: string;
  message: string;
  attachmentName?: string | null;
  attachmentDataUrl?: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface LoginHistoryItem {
  id: number;
  userId?: number;
  username?: string;
  ipAddress: string;
  userAgent: string;
  method: string;
  status: string;
  createdAt: string;
}

export interface OrderTemplateItem {
  id: number;
  name: string;
  serviceId: number;
  serviceName: string;
  link: string;
  quantity: number;
  createdAt: string;
}

export interface ChildPanelItem {
  id: number;
  userId?: number;
  username?: string;
  domain: string;
  currencyCode: string;
  adminUsername: string;
  pricePerMonth: string;
  status: string;
  notes: string;
  createdAt: string;
}

export interface CronJobItem {
  id: number;
  slug: string;
  name: string;
  scheduleLabel: string;
  isEnabled: boolean;
  lastRunAt?: string | null;
  lastStatus: string;
  lastSummary: string;
}

export interface CronLogItem {
  id: number;
  cronJobId: number;
  jobName: string;
  status: string;
  itemsProcessed: number;
  details: string;
  createdAt: string;
}

export interface AdminTaskItem {
  id: number;
  title: string;
  description: string;
  priority: string;
  status: string;
  createdAt: string;
}
