import React, { useState } from 'react';
import { Globe, Sparkles } from 'lucide-react';

export type IosIconName =
  | 'send'
  | 'star_filled'
  | 'gift_box'
  | 'settings_outline'
  | 'settings'
  | 'sliders'
  | 'list'
  | 'refresh'
  | 'edit'
  | 'clip'
  | 'code'
  | 'logout'
  | 'search'
  | 'link'
  | 'info'
  | 'faq'
  | 'cancel'
  | 'check_circle'
  | 'lock_open'
  | 'lock'
  | 'bot'
  | 'bookmark'
  | 'doc'
  | 'copy'
  | 'trash'
  | 'eye'
  | 'download'
  | 'upload'
  | 'power_shield'
  | 'shield_alert'
  | 'shield_check'
  | 'megaphone'
  | 'bell'
  | 'plus_circle'
  | 'history'
  | 'stopwatch'
  | 'clock'
  | 'phone'
  | 'chat'
  | 'chat_dot'
  | 'ticket_reply'
  | 'chat_check'
  | 'chats'
  | 'lock_star'
  | 'user_outline'
  | 'user_plus'
  | 'user_check'
  | 'users'
  | 'users_vip'
  | 'users_group'
  | 'login_user'
  | 'user_filled'
  | 'gift'
  | 'star'
  | 'home'
  | 'briefcase'
  | 'zap'
  | 'bulb'
  | 'sun'
  | 'moon'
  | 'monitor'
  | 'spinner'
  | 'layers'
  | 'cube'
  | 'pulse'
  | 'face_id'
  | 'dashboard'
  | 'dashboard_dots'
  | 'magic'
  | 'line_chart'
  | 'bar_chart'
  | 'globe'
  | 'dollar'
  | 'dollar_up'
  | 'dollar_sync'
  | 'storefront'
  | 'translate'
  | 'blog'
  | 'calendar'
  | 'hourglass'
  | 'wallet'
  | 'deposit'
  | 'speed'
  | 'sparkles'
  | 'crown'
  | 'star_refresh'
  | 'gift_plus'
  | 'puzzle'
  | 'diamond'
  | 'zap_sparkle'
  | 'verified';

export type BrandIconName =
  | 'mastercard'
  | 'visa'
  | 'paypal'
  | 'payeer'
  | 'bitcoin'
  | 'usdt'
  | 'eth'
  | 'ltc'
  | 'trx'
  | 'binance'
  | 'coinbase'
  | 'tiktok'
  | 'instagram'
  | 'shorts'
  | 'youtube'
  | 'telegram'
  | 'whatsapp'
  | 'facebook'
  | 'messenger'
  | 'snapchat'
  | 'x'
  | 'twitter'
  | 'viber'
  | 'threads'
  | 'discord'
  | 'tumblr'
  | 'twitch'
  | 'reddit'
  | 'skype'
  | 'steam'
  | 'xbox'
  | 'roblox'
  | 'zoom'
  | 'apple_music'
  | 'spotify'
  | 'yt_music'
  | 'soundcloud'
  | 'pinterest'
  | 'google'
  | 'safari'
  | 'chrome'
  | 'playstore'
  | 'appstore'
  | 'google_ads'
  | 'gmail'
  | 'patreon'
  | 'wise'
  | 'vimeo'
  | 'github'
  | 'chatgpt'
  | 'apple'
  | 'windows'
  | 'android'
  | 'moon_brand';

export type GlassTone = 'violet' | 'sky' | 'amber' | 'emerald' | 'rose' | 'indigo' | 'slate' | 'sidebar' | 'glass';
export type IconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const UNFRAMED_IMG_SIZES: Record<IconSize, string> = {
  xs: 'w-4 h-4',
  sm: 'w-5 h-5',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
  xl: 'w-11 h-11',
};

// Recolor pure-white alpha WebPs into vivid ink colors in light mode and crisp glowing white in dark mode — with ZERO box behind them.
const LIGHT_COLOR_FILTERS: Record<GlassTone, string> = {
  violet: '[filter:brightness(0)_saturate(100%)_invert(23%)_sepia(88%)_saturate(2600%)_hue-rotate(256deg)_brightness(92%)_contrast(102%)] dark:[filter:drop-shadow(0_2px_6px_rgba(167,139,250,0.45))]',
  indigo: '[filter:brightness(0)_saturate(100%)_invert(28%)_sepia(84%)_saturate(2400%)_hue-rotate(234deg)_brightness(94%)_contrast(100%)] dark:[filter:drop-shadow(0_2px_6px_rgba(129,140,248,0.45))]',
  sky: '[filter:brightness(0)_saturate(100%)_invert(44%)_sepia(90%)_saturate(2200%)_hue-rotate(178deg)_brightness(95%)_contrast(98%)] dark:[filter:drop-shadow(0_2px_6px_rgba(56,189,248,0.45))]',
  amber: '[filter:brightness(0)_saturate(100%)_invert(56%)_sepia(94%)_saturate(1850%)_hue-rotate(6deg)_brightness(98%)_contrast(104%)] dark:[filter:drop-shadow(0_2px_6px_rgba(251,191,36,0.45))]',
  emerald: '[filter:brightness(0)_saturate(100%)_invert(48%)_sepia(86%)_saturate(1450%)_hue-rotate(134deg)_brightness(92%)_contrast(98%)] dark:[filter:drop-shadow(0_2px_6px_rgba(52,211,153,0.45))]',
  rose: '[filter:brightness(0)_saturate(100%)_invert(35%)_sepia(90%)_saturate(2400%)_hue-rotate(330deg)_brightness(96%)_contrast(102%)] dark:[filter:drop-shadow(0_2px_6px_rgba(251,113,133,0.45))]',
  slate: '[filter:brightness(0)_saturate(100%)_invert(24%)_sepia(14%)_saturate(900%)_hue-rotate(188deg)_brightness(92%)_contrast(94%)] dark:[filter:drop-shadow(0_1px_4px_rgba(255,255,255,0.22))]',
  sidebar: 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.25)]',
  glass: '[filter:brightness(0)_saturate(100%)_invert(24%)_sepia(14%)_saturate(900%)_hue-rotate(188deg)_brightness(92%)_contrast(94%)] dark:[filter:drop-shadow(0_1px_4px_rgba(255,255,255,0.25))]',
};

export const IosGlassIcon: React.FC<{
  name: IosIconName;
  alt?: string;
  size?: IconSize;
  tone?: GlassTone;
  framed?: boolean;
  surface?: 'auto' | 'dark';
  className?: string;
  imgClassName?: string;
}> = ({
  name,
  alt = '',
  size = 'md',
  tone = 'emerald',
  framed = false,
  surface,
  className = '',
  imgClassName = '',
}) => {
  const [failed, setFailed] = useState(false);
  const sz = UNFRAMED_IMG_SIZES[size];
  const isDarkSurface = surface === 'dark' || tone === 'sidebar' || (!framed && className.includes('text-white'));
  const filterCls = isDarkSurface ? 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)]' : LIGHT_COLOR_FILTERS[tone];

  // Always render clean bare PNG without any card/box container behind it
  return failed ? (
    <Sparkles className={`${sz} ${isDarkSurface ? 'text-white' : 'text-emerald-600 dark:text-emerald-300'} shrink-0 ${className}`} aria-hidden={!alt} />
  ) : (
    <img
      src={`/assets/icons/ios/${name}.webp`}
      alt={alt}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sz} object-contain shrink-0 select-none transition-transform duration-150 ${filterCls} ${imgClassName} ${className}`}
    />
  );
};

export const BrandGlassIcon: React.FC<{
  name: BrandIconName;
  alt?: string;
  size?: IconSize;
  tone?: GlassTone;
  framed?: boolean;
  className?: string;
}> = ({
  name,
  alt = '',
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const sz = UNFRAMED_IMG_SIZES[size];

  // Clean bare PNG logo directly with zero card/box container
  return failed ? (
    <Globe className={`${sz} text-emerald-500 shrink-0 ${className}`} aria-hidden={!alt} />
  ) : (
    <img
      src={`/assets/icons/brand/${name}.webp`}
      alt={alt}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sz} object-contain shrink-0 select-none drop-shadow-[0_3px_8px_rgba(15,23,42,0.14)] dark:drop-shadow-[0_3px_10px_rgba(0,0,0,0.45)] transition-transform duration-150 ${className}`}
    />
  );
};

export function resolveBrandFromPlatform(platform: string): BrandIconName | null {
  const p = platform.toLowerCase();
  if (p.includes('shorts')) return 'shorts';
  if (p.includes('youtube music') || p.includes('yt music')) return 'yt_music';
  if (p.includes('youtube')) return 'youtube';
  if (p.includes('instagram')) return 'instagram';
  if (p.includes('tiktok')) return 'tiktok';
  if (p.includes('messenger')) return 'messenger';
  if (p.includes('facebook')) return 'facebook';
  if (p.includes('telegram')) return 'telegram';
  if (p.includes('whatsapp')) return 'whatsapp';
  if (p === 'x' || p.includes('x /') || p.includes('x (')) return 'x';
  if (p.includes('twitter')) return 'twitter';
  if (p.includes('spotify')) return 'spotify';
  if (p.includes('threads')) return 'threads';
  if (p.includes('discord')) return 'discord';
  if (p.includes('twitch')) return 'twitch';
  if (p.includes('snapchat')) return 'snapchat';
  if (p.includes('reddit')) return 'reddit';
  if (p.includes('pinterest')) return 'pinterest';
  if (p.includes('soundcloud')) return 'soundcloud';
  if (p.includes('vimeo')) return 'vimeo';
  if (p.includes('tumblr')) return 'tumblr';
  if (p.includes('viber')) return 'viber';
  if (p.includes('skype')) return 'skype';
  if (p.includes('steam')) return 'steam';
  if (p.includes('xbox')) return 'xbox';
  if (p.includes('roblox')) return 'roblox';
  if (p.includes('zoom')) return 'zoom';
  if (p.includes('gmail') || p.includes('email')) return 'gmail';
  if (p.includes('google ads')) return 'google_ads';
  if (p.includes('play store') || p.includes('google play')) return 'playstore';
  if (p.includes('app store')) return 'appstore';
  if (p.includes('google')) return 'google';
  if (p.includes('android')) return 'android';
  if (p.includes('apple') || p.includes('ios')) return 'apple';
  if (p.includes('github')) return 'github';
  if (p.includes('patreon')) return 'patreon';
  if (p.includes('paypal')) return 'paypal';
  if (p.includes('payeer')) return 'payeer';
  if (p.includes('binance')) return 'binance';
  if (p.includes('bitcoin') || p.includes('btc')) return 'bitcoin';
  if (p.includes('usdt') || p.includes('tether')) return 'usdt';
  if (p.includes('visa')) return 'visa';
  if (p.includes('mastercard')) return 'mastercard';
  if (p.includes('wise')) return 'wise';
  return null;
}

export function IosBrandMark({ size = 'md', surface }: { size?: 'sm' | 'md' | 'lg' | 'xl'; surface?: 'auto' | 'dark' }) {
  return <IosGlassIcon name="diamond" alt="family Smm" size={size} tone="emerald" surface={surface} />;
}

export function IosPlatformLogo({ platform, size = 'md' }: { platform: string; size?: IconSize }) {
  const brand = resolveBrandFromPlatform(platform);
  if (brand) {
    return <BrandGlassIcon name={brand} alt={platform} size={size} />;
  }
  const p = platform.toLowerCase();
  if (p.includes('linkedin')) {
    return <IosGlassIcon name="briefcase" alt={platform} size={size} tone="sky" />;
  }
  if (p.includes('kick')) {
    return <IosGlassIcon name="zap_sparkle" alt={platform} size={size} tone="emerald" />;
  }
  if (p.includes('shop')) {
    return <IosGlassIcon name="storefront" alt={platform} size={size} tone="emerald" />;
  }
  if (p.includes('app')) {
    return <BrandGlassIcon name="appstore" alt={platform} size={size} />;
  }
  return <IosGlassIcon name="globe" alt={platform} size={size} tone="emerald" />;
}

const GATEWAY_IMG_ASSETS: Record<string, string> = {
  bkash: '/assets/aistudio/images_5dd88989.png',
  nagad: '/assets/aistudio/unnamed_9cd18a0c.png',
  rocket: '/assets/aistudio/images_fbc4b1e0.jpeg',
};

function sanitizeLogoUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return null;
}

export const IosGatewayLogo: React.FC<{
  code: string;
  name?: string;
  logoUrl?: string;
  size?: IconSize;
  className?: string;
}> = ({ code, name, logoUrl, size = 'md', className = '' }) => {
  const [customFailed, setCustomFailed] = useState(false);
  const sz = UNFRAMED_IMG_SIZES[size];
  const safeCustomUrl = sanitizeLogoUrl(logoUrl);
  const c = `${code} ${name ?? ''}`.toLowerCase();

  if (safeCustomUrl && !customFailed) {
    return (
      <img
        src={safeCustomUrl}
        alt={name || code}
        referrerPolicy="no-referrer"
        onError={() => setCustomFailed(true)}
        className={`${sz} object-contain shrink-0 rounded-lg select-none ${className}`}
      />
    );
  }

  if (c.includes('bkash') && !customFailed) {
    return (
      <img
        src={GATEWAY_IMG_ASSETS.bkash}
        alt={name || 'bKash'}
        onError={() => setCustomFailed(true)}
        className={`${sz} object-contain shrink-0 rounded-lg select-none ${className}`}
      />
    );
  }
  if (c.includes('nagad') && !customFailed) {
    return (
      <img
        src={GATEWAY_IMG_ASSETS.nagad}
        alt={name || 'Nagad'}
        onError={() => setCustomFailed(true)}
        className={`${sz} object-contain shrink-0 rounded-lg select-none ${className}`}
      />
    );
  }
  if (c.includes('rocket') && !customFailed) {
    return (
      <img
        src={GATEWAY_IMG_ASSETS.rocket}
        alt={name || 'Rocket'}
        onError={() => setCustomFailed(true)}
        className={`${sz} object-contain shrink-0 rounded-lg select-none ${className}`}
      />
    );
  }

  if (c.includes('paypal')) return <BrandGlassIcon name="paypal" alt={name || code} size={size} className={className} />;
  if (c.includes('payeer')) return <BrandGlassIcon name="payeer" alt={name || code} size={size} className={className} />;
  if (c.includes('wise')) return <BrandGlassIcon name="wise" alt={name || code} size={size} className={className} />;
  if (c.includes('coinbase')) return <BrandGlassIcon name="coinbase" alt={name || code} size={size} className={className} />;
  if (c.includes('visa') || c.includes('stripe') || c.includes('card')) return <BrandGlassIcon name="visa" alt={name || code} size={size} className={className} />;
  if (c.includes('master')) return <BrandGlassIcon name="mastercard" alt={name || code} size={size} className={className} />;
  if (c.includes('binance')) return <BrandGlassIcon name="binance" alt={name || code} size={size} className={className} />;
  if (c.includes('usdt') || c.includes('tether') || c.includes('crypto')) return <BrandGlassIcon name="usdt" alt={name || code} size={size} className={className} />;
  if (c.includes('trx') || c.includes('tron')) return <BrandGlassIcon name="trx" alt={name || code} size={size} className={className} />;
  if (c.includes('eth')) return <BrandGlassIcon name="eth" alt={name || code} size={size} className={className} />;
  if (c.includes('ltc')) return <BrandGlassIcon name="ltc" alt={name || code} size={size} className={className} />;
  if (c.includes('btc') || c.includes('bitcoin')) return <BrandGlassIcon name="bitcoin" alt={name || code} size={size} className={className} />;
  if (c.includes('bkash')) return <IosGlassIcon name="wallet" alt="bKash" size={size} tone="rose" className={className} />;
  if (c.includes('nagad')) return <IosGlassIcon name="zap_sparkle" alt="Nagad" size={size} tone="amber" className={className} />;
  if (c.includes('rocket')) return <IosGlassIcon name="dollar_up" alt="Rocket" size={size} tone="violet" className={className} />;
  if (c.includes('bank')) return <IosGlassIcon name="deposit" alt="Bank Transfer" size={size} tone="sky" className={className} />;
  return <IosGlassIcon name="wallet" alt={name || code} size={size} tone="emerald" className={className} />;
};
