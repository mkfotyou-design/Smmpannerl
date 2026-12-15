import { count, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminRoles,
  adminTasks,
  announcements,
  bankAccounts,
  blogPosts,
  categories,
  coupons,
  cronJobs,
  currencies,
  customPages,
  faqs,
  languages,
  menus,
  paymentGateways,
  services,
  settings,
  themes,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const existingCats = await db.select({ value: count() }).from(categories);
  const needsInitialCatalog = (existingCats[0]?.value ?? 0) === 0;

  if (needsInitialCatalog) {
    // 1. Admin Roles & Permissions
    await db
      .insert(adminRoles)
      .values([
        {
          slug: 'super_admin',
          name: 'Super Administrator',
          description: 'Full unrestricted control over financials, providers, security, and platform settings.',
          permissionsJson: ['*'],
        },
        {
          slug: 'admin',
          name: 'Administrator',
          description: 'Manage users, orders, services, deposits, and website content.',
          permissionsJson: [
            'users.read',
            'users.write',
            'orders.read',
            'orders.write',
            'services.write',
            'deposits.approve',
            'tickets.reply',
            'cms.write',
          ],
        },
        {
          slug: 'support',
          name: 'Support Agent',
          description: 'Respond to support tickets, process refills, and inspect order statuses.',
          permissionsJson: ['orders.read', 'orders.refill', 'tickets.reply', 'users.read'],
        },
        {
          slug: 'moderator',
          name: 'Catalog Moderator',
          description: 'Maintain services, categories, FAQs, and blog announcements.',
          permissionsJson: ['services.write', 'cms.write'],
        },
      ])
      .onConflictDoNothing();

    // 2. Categories
    const insertedCategories = await db
      .insert(categories)
      .values([
        { name: 'Instagram Growth & Engagement', slug: 'instagram-growth', platform: 'Instagram', icon: 'instagram', sortOrder: 1 },
        { name: 'TikTok Views & Followers', slug: 'tiktok-viral', platform: 'TikTok', icon: 'video', sortOrder: 2 },
        { name: 'YouTube Watchtime & Subscribers', slug: 'youtube-monetization', platform: 'YouTube', icon: 'youtube', sortOrder: 3 },
        { name: 'X (Twitter) Impressions & Followers', slug: 'x-twitter-reach', platform: 'X / Twitter', icon: 'share-2', sortOrder: 4 },
        { name: 'Telegram Channel & Group Members', slug: 'telegram-community', platform: 'Telegram', icon: 'send', sortOrder: 5 },
        { name: 'Facebook Page & Post Reach', slug: 'facebook-growth', platform: 'Facebook', icon: 'thumbs-up', sortOrder: 6 },
        { name: 'Spotify Plays & Monthly Listeners', slug: 'spotify-streams', platform: 'Spotify', icon: 'music', sortOrder: 7 },
        { name: 'LinkedIn Authority & Followers', slug: 'linkedin-b2b', platform: 'LinkedIn', icon: 'briefcase', sortOrder: 8 },
        { name: 'Targeted Website Traffic', slug: 'website-traffic', platform: 'Website Traffic', icon: 'globe', sortOrder: 9 },
      ])
      .returning();

    const catMap = new Map(insertedCategories.map((c) => [c.slug, c.id]));

    // 3. Services across multiple types
    await db.insert(services).values([
      {
        categoryId: catMap.get('youtube-monetization')!,
        name: 'YouTube Subscribers - 1K-10K',
        description: 'Gradual natural subscriber delivery with 30-day refill protection and stable retention.',
        instructions: 'Enter full YouTube channel URL. Subscriber count must be public.',
        serviceType: 'default',
        ratePer1000: '2.5000',
        providerRatePer1000: '1.4500',
        minQuantity: 100,
        maxQuantity: 100000,
        avgTime: '0-12 Hours',
        refillEnabled: true,
        refillDays: 30,
        cancelEnabled: true,
        dripfeedEnabled: false,
        sortOrder: 1,
      },
      {
        categoryId: catMap.get('instagram-growth')!,
        name: 'Instagram High-Retention Followers [30-Day Refill]',
        description: 'Real-looking profiles with avatar, bio, and posts. Gradual natural speed with automated 30-day drop protection.',
        instructions: 'Enter full Instagram profile URL (e.g., https://instagram.com/username). Account must remain public during delivery.',
        serviceType: 'default',
        ratePer1000: '2.4000',
        providerRatePer1000: '1.3500',
        minQuantity: 50,
        maxQuantity: 100000,
        avgTime: '18 minutes',
        refillEnabled: true,
        refillDays: 30,
        cancelEnabled: true,
        dripfeedEnabled: true,
        sortOrder: 2,
      },
      {
        categoryId: catMap.get('instagram-growth')!,
        name: 'Instagram Power Likes + Reach + Impressions [Drip-Feed Ready]',
        description: 'Instant post likes bundled with profile visits and explore impressions. Ideal for Reels and carousel launches.',
        instructions: 'Paste direct post or Reel URL. Drip-feed supported for staged hourly delivery.',
        serviceType: 'dripfeed',
        ratePer1000: '1.5000',
        providerRatePer1000: '0.7500',
        minQuantity: 50,
        maxQuantity: 50000,
        avgTime: '7 minutes',
        refillEnabled: false,
        refillDays: 0,
        cancelEnabled: true,
        dripfeedEnabled: true,
        sortOrder: 3,
      },
      {
        categoryId: catMap.get('instagram-growth')!,
        name: 'Instagram Custom Brand Comments [Manual & Emoji Safe]',
        description: 'Publish your exact custom comments line-by-line from aged accounts.',
        instructions: 'Enter post URL and one comment per line in the custom comments box.',
        serviceType: 'custom_comments',
        ratePer1000: '14.5000',
        providerRatePer1000: '8.2000',
        minQuantity: 5,
        maxQuantity: 1000,
        avgTime: '22 minutes',
        refillEnabled: false,
        refillDays: 0,
        cancelEnabled: false,
        dripfeedEnabled: false,
        sortOrder: 4,
      },
      {
        categoryId: catMap.get('instagram-growth')!,
        name: 'Instagram Auto-Likes Subscription [Future Posts]',
        description: 'Automatically detects new posts on your profile and delivers organic-paced likes within 5 minutes of publishing.',
        instructions: 'Enter Instagram username (without @). Configure posts count, min/max likes per post, and expiry date.',
        serviceType: 'subscriptions',
        ratePer1000: '1.8000',
        providerRatePer1000: '0.9000',
        minQuantity: 100,
        maxQuantity: 25000,
        avgTime: '5 minutes',
        refillEnabled: true,
        refillDays: 30,
        cancelEnabled: true,
        dripfeedEnabled: false,
        sortOrder: 5,
      },
      {
        categoryId: catMap.get('tiktok-viral')!,
        name: 'TikTok Instant Video Views [Ultra-Fast Global]',
        description: 'High-speed TikTok video views with completion signal for For You feed momentum.',
        instructions: 'Paste the full TikTok video link. Do not set video to private.',
        serviceType: 'default',
        ratePer1000: '1.8000',
        providerRatePer1000: '0.8500',
        minQuantity: 500,
        maxQuantity: 5000000,
        avgTime: '4 minutes',
        refillEnabled: false,
        refillDays: 0,
        cancelEnabled: false,
        dripfeedEnabled: true,
        sortOrder: 6,
      },
      {
        categoryId: catMap.get('tiktok-viral')!,
        name: 'TikTok Authentic Followers [60-Day Refill Guarantee]',
        description: 'Stable TikTok follower growth with 60-day automatic refill eligibility.',
        instructions: 'Enter TikTok profile link (https://www.tiktok.com/@handle).',
        serviceType: 'default',
        ratePer1000: '3.6000',
        providerRatePer1000: '2.1000',
        minQuantity: 100,
        maxQuantity: 100000,
        avgTime: '35 minutes',
        refillEnabled: true,
        refillDays: 60,
        cancelEnabled: true,
        dripfeedEnabled: true,
        sortOrder: 7,
      },
      {
        categoryId: catMap.get('youtube-monetization')!,
        name: 'YouTube High-Retention Watch Hours [Non-Drop]',
        description: 'Long-session desktop & mobile watch time optimized for channel monetization thresholds.',
        instructions: 'Video must be at least 15+ minutes long and embedding allowed.',
        serviceType: 'default',
        ratePer1000: '18.0000',
        providerRatePer1000: '11.4000',
        minQuantity: 100,
        maxQuantity: 50000,
        avgTime: '2 hours',
        refillEnabled: true,
        refillDays: 30,
        cancelEnabled: true,
        dripfeedEnabled: false,
        sortOrder: 8,
      },
      {
        categoryId: catMap.get('x-twitter-reach')!,
        name: 'X / Twitter Post Impressions & Bookmarks',
        description: 'Boost tweet visibility metrics with clean impressions and algorithmic bookmarks.',
        instructions: 'Paste direct X post URL (https://x.com/user/status/...).',
        serviceType: 'default',
        ratePer1000: '0.6500',
        providerRatePer1000: '0.2800',
        minQuantity: 100,
        maxQuantity: 500000,
        avgTime: '9 minutes',
        refillEnabled: false,
        refillDays: 0,
        cancelEnabled: false,
        dripfeedEnabled: true,
        sortOrder: 9,
      },
      {
        categoryId: catMap.get('telegram-community')!,
        name: 'Telegram Channel Members [Zero Drop 30D]',
        description: 'Clean Telegram channel subscribers with low drop rate and 30-day refill protection.',
        instructions: 'Enter public Telegram channel link (https://t.me/channelname).',
        serviceType: 'default',
        ratePer1000: '2.9000',
        providerRatePer1000: '1.6500',
        minQuantity: 100,
        maxQuantity: 100000,
        avgTime: '14 minutes',
        refillEnabled: true,
        refillDays: 30,
        cancelEnabled: true,
        dripfeedEnabled: false,
        sortOrder: 10,
      },
      {
        categoryId: catMap.get('facebook-growth')!,
        name: 'Facebook Followers & Page Likes Bundle',
        description: 'Combined page likes and followers for brand credibility.',
        instructions: 'Provide full Facebook Page URL. Page must have no country or age restrictions.',
        serviceType: 'default',
        ratePer1000: '1.7000',
        providerRatePer1000: '0.9500',
        minQuantity: 100,
        maxQuantity: 50000,
        avgTime: '45 minutes',
        refillEnabled: true,
        refillDays: 30,
        cancelEnabled: true,
        dripfeedEnabled: false,
        sortOrder: 11,
      },
      {
        categoryId: catMap.get('spotify-streams')!,
        name: 'Spotify Royalty-Eligible Track Plays [USA/EU]',
        description: 'Clean desktop and mobile plays exceeding 45 seconds per stream.',
        instructions: 'Enter Spotify Track URL. Track must be live globally.',
        serviceType: 'default',
        ratePer1000: '3.2000',
        providerRatePer1000: '1.8500',
        minQuantity: 500,
        maxQuantity: 500000,
        avgTime: '6 hours',
        refillEnabled: false,
        refillDays: 0,
        cancelEnabled: false,
        dripfeedEnabled: true,
        sortOrder: 12,
      },
      {
        categoryId: catMap.get('linkedin-b2b')!,
        name: 'LinkedIn Company Page Followers [Executive Profiles]',
        description: 'Professional B2B profile followers for brand pages and founder credibility.',
        instructions: 'Enter full LinkedIn Company Page or Profile URL.',
        serviceType: 'default',
        ratePer1000: '19.5000',
        providerRatePer1000: '11.2000',
        minQuantity: 50,
        maxQuantity: 10000,
        avgTime: '3 hours',
        refillEnabled: true,
        refillDays: 30,
        cancelEnabled: true,
        dripfeedEnabled: false,
        sortOrder: 13,
      },
      {
        categoryId: catMap.get('website-traffic')!,
        name: 'Direct & Organic Search Website Visitors [GA4 Trackable]',
        description: 'Geo-targeted desktop and mobile sessions with customizable referrer.',
        instructions: 'Provide destination URL starting with https://.',
        serviceType: 'default',
        ratePer1000: '0.8500',
        providerRatePer1000: '0.3500',
        minQuantity: 500,
        maxQuantity: 1000000,
        avgTime: '12 minutes',
        refillEnabled: false,
        refillDays: 0,
        cancelEnabled: true,
        dripfeedEnabled: true,
        sortOrder: 14,
      },
    ]);

    // Menus
    await db.insert(menus).values([
      { location: 'header', label: 'Home', href: '/', sortOrder: 1, isExternal: false, isActive: true },
      { location: 'header', label: 'Services', href: '/services', sortOrder: 2, isExternal: false, isActive: true },
      { location: 'header', label: 'How It Works', href: '/how-it-works', sortOrder: 3, isExternal: false, isActive: true },
      { location: 'header', label: 'FAQ', href: '/faq', sortOrder: 4, isExternal: false, isActive: true },
      { location: 'header', label: 'Contact', href: '/contact', sortOrder: 5, isExternal: false, isActive: true },
      { location: 'footer', label: 'Terms of Service', href: '/terms', sortOrder: 1, isExternal: false, isActive: true },
      { location: 'footer', label: 'Privacy Policy', href: '/privacy', sortOrder: 2, isExternal: false, isActive: true },
      { location: 'footer', label: 'API Documentation', href: '/api-docs', sortOrder: 3, isExternal: false, isActive: true },
      { location: 'footer', label: 'Blog', href: '/blog', sortOrder: 4, isExternal: false, isActive: true },
    ]);

    // Coupons
    await db
      .insert(coupons)
      .values([
        { code: 'WELCOME10', type: 'bonus_credit', value: '10.00', minDeposit: '0.00', maxUses: 500, isActive: true },
        { code: 'AGENCY25', type: 'bonus_credit', value: '25.00', minDeposit: '50.00', maxUses: 200, isActive: true },
      ])
      .onConflictDoNothing();

    // Announcements
    await db.insert(announcements).values([
      {
        title: 'YouTube High-Retention Watch Hours & Subscribers Upgraded',
        content: 'Server #7 now supports 4K desktop and mobile sessions with 30-day automatic refill protection and faster delivery.',
        category: 'service_update',
        isPublished: true,
      },
      {
        title: '5% Bonus on Verified Deposits',
        content: 'Add funds via bKash, Nagad, Rocket, or Bank Transfer and receive a 5% bonus once verified by billing.',
        category: 'promotion',
        isPublished: true,
      },
      {
        title: 'REST API v2 Batch Status & Child Panels Ready',
        content: 'Reseller panels can query up to 100 order IDs in one call and launch custom child panels directly from the dashboard.',
        category: 'system',
        isPublished: true,
      },
    ]);

    // FAQs
    await db.insert(faqs).values([
      {
        question: 'How does automated order processing work?',
        answer: 'Once you place an order, funds are atomically reserved in your wallet ledger and the job is dispatched either to the connected upstream provider API or the internal fulfillment queue. Statuses synchronize automatically.',
        category: 'Orders',
        sortOrder: 1,
      },
      {
        question: 'How do bKash, Nagad, Rocket, and Bank Transfer deposits work?',
        answer: 'All local and manual transfers require your real Transaction ID (TrxID), Sender Number, and optional receipt screenshot. Deposits remain pending until verified and approved by an administrator.',
        category: 'Billing',
        sortOrder: 2,
      },
      {
        question: 'What is Drip-Feed and when should I use it?',
        answer: 'Drip-Feed splits a large order into smaller recurring batches (for example, 500 likes every 60 minutes across 10 runs) so your campaign matches natural engagement pacing.',
        category: 'Orders',
        sortOrder: 3,
      },
      {
        question: 'How do Refill and Cancel requests work?',
        answer: 'Eligible services display Refill and Cancel badges. If an order drops within its refill window, click Refill in Order History to trigger a refill request. Cancel requests halt pending portions and refund remaining quantity.',
        category: 'Refills & Refunds',
        sortOrder: 4,
      },
      {
        question: 'How do I connect my reseller panel via API?',
        answer: 'Generate an API key from your Profile or API Documentation page and send standard form or JSON POST requests to /api/v2 with action=services, action=add, action=status, action=refill, action=cancel, or action=balance.',
        category: 'API & Resellers',
        sortOrder: 5,
      },
    ]);

    // Blog Posts
    await db.insert(blogPosts).values([
      {
        title: 'Designing Drip-Feed Campaigns for Natural Engagement Curves',
        slug: 'drip-feed-campaigns-natural-curves',
        excerpt: 'Learn how agencies schedule interval-based social signals to align with organic post velocity.',
        content:
          'Consistent pacing matters more than sudden spikes. When launching a multi-platform campaign for a client brand, splitting 5,000 impressions across 10 intervals of 120 minutes mirrors natural discovery cycles.\n\nIn family Smm, enable Drip-Feed directly inside the New Order workspace, define your Runs and Interval in minutes, and monitor live batch progression from your Order History ledger.',
        category: 'Campaign Strategy',
        authorName: 'family Smm Editorial',
        isPublished: true,
      },
      {
        title: 'Reseller Automation: Connecting Child Panels with SMM API v2',
        slug: 'reseller-automation-smm-api-v2',
        excerpt: 'A technical walkthrough of service syncing, idempotent order placement, and multi-order status polling.',
        content:
          'Modern marketing agencies rely on programmatic fulfillment rather than manual spreadsheets. Our REST v2 endpoint follows industry-standard parameter conventions so existing reseller scripts integrate in under five minutes.\n\nEvery API order validates wallet balance inside an atomic database transaction and enforces duplicate-order protection.',
        category: 'Engineering & API',
        authorName: 'Platform Architecture Team',
        isPublished: true,
      },
    ]);

    // Custom Pages
    await db
      .insert(customPages)
      .values([
        {
          slug: 'terms',
          title: 'Terms and Conditions',
          metaDescription: 'Terms of service governing account usage, wallet deposits, order fulfillment, and API access.',
          content:
            '1. Acceptance of Terms\nBy registering an account or placing orders through family Smm, you agree to comply with these Terms and Conditions and all applicable platform policies.\n\n2. Service Delivery & Account Visibility\nTarget profiles and links must remain public during active delivery. Changing a handle or switching an account to private during fulfillment voids automatic refill eligibility.\n\n3. Wallet Balance & Verified Deposits\nAll manual and mobile-banking deposits require authentic Transaction ID verification and administrator approval before wallet balance is credited. Canceled or partial orders are refunded back to your wallet.',
          isPublished: true,
        },
        {
          slug: 'privacy',
          title: 'Privacy Policy',
          metaDescription: 'How family Smm collects, encrypts, and protects account, order, and billing records.',
          content:
            '1. Data We Collect\nWe store only the account profile, order targets, billing transaction logs, and security audit metadata required to fulfill orders and safeguard your account.\n\n2. Credential & API Key Protection\nPasswords are hashed using salted scrypt cryptography, and API keys are stored using irreversible SHA-256 digests.\n\n3. Third-Party Fulfillment\nOrder links and quantities are transmitted strictly to the upstream provider connected to your selected service without exposing your personal account email or billing profile.',
          isPublished: true,
        },
      ])
      .onConflictDoNothing();
  }

  // Always idempotently ensure Payment Gateways (Binance Pay, USDT, bKash, Nagad, Rocket, Bank Transfer, Stripe)
  await db
    .insert(paymentGateways)
    .values([
      {
        code: 'binance_pay',
        name: 'Binance Pay (USDT Instant + Bonus)',
        displayName: 'Binance Pay',
        currency: 'USD',
        type: 'automatic',
        minAmount: '1.00',
        maxAmount: '50000.00',
        feePercent: '0.00',
        bonusPercent: '5.00',
        instructions: 'Send the exact invoice amount in USDT via Binance Pay. Enter your Binance Order ID on checkout to claim instant balance + 5% deposit bonus.',
        configJson: { adapter: 'custom_rest', walletType: 'Binance Pay UID / Merchant', group: 'crypto', currency: 'USDT' },
        isActive: true,
        sortOrder: 1,
      },
      {
        code: 'usdt_trc20',
        name: 'USDT (TRC20 / BEP20)',
        displayName: 'USDT Crypto',
        currency: 'USD',
        type: 'manual',
        minAmount: '10.00',
        maxAmount: '50000.00',
        feePercent: '0.00',
        bonusPercent: '3.00',
        instructions: 'Transfer USDT via TRC20 or BEP20 network and submit the TXID hash for fast balance credit.',
        configJson: { walletType: 'USDT TRC20 / BEP20', receiverNumber: 'Configure in Admin > Payments', group: 'crypto', currency: 'USDT' },
        isActive: true,
        sortOrder: 2,
      },
      {
        code: 'bkash',
        name: 'bKash (Personal / Merchant Send Money)',
        displayName: 'bKash',
        currency: 'BDT',
        type: 'manual',
        minAmount: '1.00',
        maxAmount: '5000.00',
        feePercent: '0.00',
        bonusPercent: '5.00',
        instructions: 'Send money via bKash App to our merchant/personal wallet shown below, then enter your Sender Number and bKash TrxID. Admin approves manually after verification.',
        configJson: { walletType: 'bKash Personal/Merchant', receiverNumber: 'Configure in Admin > Payments', group: 'local', currency: 'BDT/USD' },
        isActive: true,
        sortOrder: 3,
      },
      {
        code: 'nagad',
        name: 'Nagad (Send Money)',
        displayName: 'Nagad',
        currency: 'BDT',
        type: 'manual',
        minAmount: '1.00',
        maxAmount: '5000.00',
        feePercent: '0.00',
        bonusPercent: '5.00',
        instructions: 'Complete Nagad Send Money to our verified Nagad wallet number, then submit your Sender Number and Nagad Transaction ID (TrxID) for admin verification.',
        configJson: { walletType: 'Nagad Personal/Merchant', receiverNumber: 'Configure in Admin > Payments', group: 'local', currency: 'BDT/USD' },
        isActive: true,
        sortOrder: 4,
      },
      {
        code: 'rocket',
        name: 'Rocket (DBBL Mobile Banking)',
        displayName: 'Rocket',
        currency: 'BDT',
        type: 'manual',
        minAmount: '1.00',
        maxAmount: '5000.00',
        feePercent: '0.00',
        bonusPercent: '5.00',
        instructions: 'Transfer via DBBL Rocket and submit your 12-digit sender number and TrxID. Funds are credited only after administrator approval.',
        configJson: { walletType: 'DBBL Rocket', receiverNumber: 'Configure in Admin > Payments', group: 'local', currency: 'BDT/USD' },
        isActive: true,
        sortOrder: 5,
      },
      {
        code: 'bank_transfer',
        name: 'Bank Transfer (Local / Wire)',
        displayName: 'Bank Transfer',
        currency: 'USD',
        type: 'manual',
        minAmount: '10.00',
        maxAmount: '50000.00',
        feePercent: '0.00',
        bonusPercent: '5.00',
        instructions: 'Transfer to one of the active bank accounts listed below and submit the Bank Reference / Receipt screenshot for manual verification.',
        configJson: { clearing: 'Admin verification', group: 'manual' },
        isActive: true,
        sortOrder: 6,
      },
      {
        code: 'stripe_card',
        name: 'Credit / Debit Card (Stripe Checkout)',
        displayName: 'Visa / Mastercard',
        currency: 'USD',
        type: 'automatic',
        minAmount: '5.00',
        maxAmount: '5000.00',
        feePercent: '2.90',
        bonusPercent: '0.00',
        instructions: 'Real-time card checkout via Stripe / Online Payment API when credentials are configured in Admin > Payments.',
        configJson: { mode: 'server_env_required', group: 'online', currency: 'USD' },
        isActive: true,
        sortOrder: 7,
      },
    ])
    .onConflictDoNothing();

  // Always idempotently ensure Currencies (including BDT)
  await db
    .insert(currencies)
    .values([
      { code: 'USD', name: 'US Dollar', symbol: '$', rateToUsd: '1.000000', isDefault: true, isActive: true },
      { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', rateToUsd: '120.000000', isDefault: false, isActive: true },
      { code: 'EUR', name: 'Euro', symbol: '€', rateToUsd: '0.920000', isDefault: false, isActive: true },
      { code: 'GBP', name: 'British Pound', symbol: '£', rateToUsd: '0.790000', isDefault: false, isActive: true },
      { code: 'INR', name: 'Indian Rupee', symbol: '₹', rateToUsd: '84.500000', isDefault: false, isActive: true },
      { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', rateToUsd: '5.850000', isDefault: false, isActive: true },
      { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', rateToUsd: '3.672500', isDefault: false, isActive: true },
    ])
    .onConflictDoNothing();

  // Always idempotently ensure Languages (including Bengali)
  await db
    .insert(languages)
    .values([
      { code: 'en', name: 'English', nativeName: 'English', isRtl: false, isDefault: true, isActive: true },
      { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', isRtl: false, isDefault: false, isActive: true },
      { code: 'es', name: 'Spanish', nativeName: 'Español', isRtl: false, isDefault: false, isActive: true },
      { code: 'fr', name: 'French', nativeName: 'Français', isRtl: false, isDefault: false, isActive: true },
      { code: 'de', name: 'German', nativeName: 'Deutsch', isRtl: false, isDefault: false, isActive: true },
      { code: 'pt', name: 'Portuguese', nativeName: 'Português', isRtl: false, isDefault: false, isActive: true },
      { code: 'ar', name: 'Arabic', nativeName: 'العربية', isRtl: true, isDefault: false, isActive: true },
    ])
    .onConflictDoNothing();

  // Always idempotently ensure Emerald theme
  await db
    .insert(themes)
    .values([
      {
        slug: 'smmgen-emerald',
        name: 'family Smm Emerald Forest',
        primaryColor: '#087443',
        surfaceColor: '#F5F8F6',
        accentColor: '#16A34A',
        isActive: true,
        configJson: { sidebarStyle: 'deep-emerald', tableDensity: 'comfortable', accentHighlight: '#FF6B00' },
      },
      {
        slug: 'verdant-emerald',
        name: 'Verdant Emerald & Crisp White',
        primaryColor: '#059669',
        surfaceColor: '#FFFFFF',
        accentColor: '#10B981',
        isActive: false,
        configJson: { sidebarStyle: 'light', tableDensity: 'compact' },
      },
      {
        slug: 'forest-executive',
        name: 'Forest Executive',
        primaryColor: '#047857',
        surfaceColor: '#F8FAFC',
        accentColor: '#34D399',
        isActive: false,
        configJson: { sidebarStyle: 'dark-green', tableDensity: 'comfortable' },
      },
    ])
    .onConflictDoNothing();

  // Ensure default Bank Accounts exist if empty
  const existingBanks = await db.select({ value: count() }).from(bankAccounts);
  if ((existingBanks[0]?.value ?? 0) === 0) {
    await db.insert(bankAccounts).values([
      {
        bankName: 'Dutch-Bangla Bank PLC (DBBL)',
        accountName: 'family Smm Digital Services',
        accountNumber: '115-110-0048291 (Update in Admin)',
        branchName: 'Gulshan Corporate Branch, Dhaka',
        routingCode: '090261728',
        instructions: 'Use your registered username as deposit reference and upload the slip or reference ID.',
        isActive: true,
      },
      {
        bankName: 'BRAC Bank PLC',
        accountName: 'family Smm Digital Services',
        accountNumber: '150120498210001 (Update in Admin)',
        branchName: 'Banani Branch, Dhaka',
        routingCode: '060260439',
        instructions: 'BEFTN / NPSB / RTGS supported. Pending until verified by finance admin.',
        isActive: true,
      },
    ]);
  }

  // Ensure Cron Jobs exist
  await db
    .insert(cronJobs)
    .values([
      {
        slug: 'sync_provider_orders',
        name: 'Sync Active Provider Order Statuses',
        scheduleLabel: 'Every 3 minutes',
        isEnabled: true,
        lastStatus: 'idle',
        lastSummary: 'Polls active upstream provider orders and applies automatic partial/cancel refunds.',
      },
      {
        slug: 'sync_provider_services',
        name: 'Sync Provider Service Catalogs',
        scheduleLabel: 'Every 6 hours',
        isEnabled: true,
        lastStatus: 'idle',
        lastSummary: 'Refreshes external provider rates, min/max limits, and service availability.',
      },
      {
        slug: 'process_refills',
        name: 'Sync Pending Refill Requests',
        scheduleLabel: 'Every 10 minutes',
        isEnabled: true,
        lastStatus: 'idle',
        lastSummary: 'Checks pending & processing refill requests with connected providers.',
      },
      {
        slug: 'process_dripfeed_subscriptions',
        name: 'Monitor Drip-Feed & Subscription Runs',
        scheduleLabel: 'Every 5 minutes',
        isEnabled: true,
        lastStatus: 'idle',
        lastSummary: 'Tracks active drip-feed schedules and subscription expiry windows.',
      },
    ])
    .onConflictDoNothing();

  // Ensure Admin Tasks exist if empty
  const existingTasks = await db.select({ value: count() }).from(adminTasks);
  if ((existingTasks[0]?.value ?? 0) === 0) {
    await db.insert(adminTasks).values([
      {
        title: 'Configure real bKash/Nagad/Rocket receiver numbers in Payment Gateways',
        description: 'Open Payments > Gateways to set your verified receiver wallet numbers for manual deposit verification.',
        priority: 'high',
        status: 'pending',
      },
      {
        title: 'Connect primary wholesale SMM provider API in Providers tab',
        description: 'Add your upstream SMM API v2 URL and secret key to enable automatic order dispatch and status sync.',
        priority: 'high',
        status: 'pending',
      },
      {
        title: 'Review pending manual deposits and verify TrxIDs',
        description: 'Approve or reject with reason after verifying transaction IDs in your mobile banking ledger.',
        priority: 'medium',
        status: 'pending',
      },
    ]);
  }

  // Always idempotently ensure Settings
  await db
    .insert(settings)
    .values([
      { key: 'site_name', groupName: 'general', value: 'family Smm' },
      { key: 'logo_text', groupName: 'general', value: 'family Smm' },
      { key: 'site_tagline', groupName: 'general', value: 'Grow Your Social Media Faster & Smarter' },
      { key: 'site_description', groupName: 'seo', value: 'High Quality Services, Instant Delivery, Low Prices and 24/7 Support.' },
      { key: 'seo_keywords', groupName: 'seo', value: 'smm panel, family smm, social media marketing panel, reseller smm api, automated growth platform' },
      { key: 'contact_email', groupName: 'contact', value: 'support@familysmm.com' },
      { key: 'contact_telegram', groupName: 'contact', value: '@familysmm_support' },
      { key: 'social_instagram', groupName: 'social', value: 'https://instagram.com/familysmm' },
      { key: 'social_twitter', groupName: 'social', value: 'https://x.com/familysmm' },
      { key: 'email_sender_name', groupName: 'email', value: 'family Smm Billing & Support' },
      { key: 'smtp_host', groupName: 'email', value: '' },
      { key: 'smtp_port', groupName: 'email', value: '587' },
      { key: 'sms_provider', groupName: 'sms', value: 'disabled' },
      { key: 'referral_commission_rate', groupName: 'referral', value: '10.00' },
      { key: 'referral_min_payout', groupName: 'referral', value: '10.00' },
      { key: 'child_panel_monthly_price', groupName: 'general', value: '25.00' },
      { key: 'captcha_enabled', groupName: 'security', value: 'true' },
      { key: 'recaptcha_site_key', groupName: 'security', value: '' },
      { key: 'tax_rate_percent', groupName: 'tax', value: '0.00' },
      { key: 'tax_label', groupName: 'tax', value: 'VAT / Tax' },
      { key: 'api_rate_limit_per_min', groupName: 'api', value: '120' },
      { key: 'maintenance_mode', groupName: 'maintenance', value: 'false' },
      { key: 'maintenance_message', groupName: 'maintenance', value: 'Scheduled database optimization in progress. Existing orders continue processing normally.' },
      { key: 'custom_header_html', groupName: 'appearance', value: '' },
      { key: 'custom_footer_html', groupName: 'appearance', value: '' },
      { key: 'favicon_url', groupName: 'general', value: '/favicon.ico' },
    ])
    .onConflictDoNothing();

  // Upgrade legacy brand strings ONLY if still set to old placeholder names (never overwrite custom admin edits)
  await db
    .update(settings)
    .set({ value: 'family Smm' })
    .where(inArray(settings.value, ['SMMGen', 'VerdantSMM']));
  await db
    .update(settings)
    .set({ value: 'support@familysmm.com' })
    .where(eq(settings.value, 'support@smmgen.com'));
  await db
    .update(settings)
    .set({ value: '@familysmm_support' })
    .where(eq(settings.value, '@smmgen_support'));
  await db
    .update(settings)
    .set({ value: 'family Smm Billing & Support' })
    .where(eq(settings.value, 'SMMGen Billing & Support'));
}
