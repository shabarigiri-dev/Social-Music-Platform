import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const CANONICAL_ORIGIN = 'https://soundsync-rooms.onrender.com';

interface RouteSeoConfig {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, follow' | 'noindex, nofollow';
  canonicalPath?: string;
}

const DEFAULT_SEO: RouteSeoConfig = {
  title: 'SoundSync — Social Music & Watch Together Platform',
  description:
    'SoundSync is a real-time social music and watch-together platform. Host synchronized YouTube and Creative Commons listening rooms, collaborate on playlists, and chat live with friends.',
  robots: 'index, follow',
  canonicalPath: '/',
};

function resolveRouteSeo(pathname: string): RouteSeoConfig {
  if (pathname === '/') {
    return DEFAULT_SEO;
  }
  if (pathname === '/legal/terms') {
    return {
      title: 'Terms of Service — SoundSync',
      description: 'Terms of Service, acceptable use, and licensed streaming policies for SoundSync.',
      robots: 'index, follow',
      canonicalPath: '/legal/terms',
    };
  }
  if (pathname === '/legal/privacy') {
    return {
      title: 'Privacy Policy — SoundSync',
      description: 'How SoundSync collects, protects, exports, and deletes user account and session data.',
      robots: 'index, follow',
      canonicalPath: '/legal/privacy',
    };
  }
  if (pathname === '/legal/dmca') {
    return {
      title: 'DMCA & Licensing Policy — SoundSync',
      description: 'SoundSync copyright compliance, cleared Creative Commons catalog, and official provider embed policies.',
      robots: 'index, follow',
      canonicalPath: '/legal/dmca',
    };
  }
  if (pathname === '/login') {
    return {
      title: 'Sign In — SoundSync',
      description: 'Sign in to your SoundSync account to access listening rooms, playlists, and friends.',
      robots: 'noindex, follow',
      canonicalPath: '/login',
    };
  }
  if (pathname === '/register') {
    return {
      title: 'Create Account — SoundSync',
      description: 'Create a free SoundSync account to host synchronized listening rooms and build collaborative playlists.',
      robots: 'noindex, follow',
      canonicalPath: '/register',
    };
  }

  // All authenticated, room-specific, user-specific, and fallback paths stay unindexed
  return {
    title: 'SoundSync Workspace — SoundSync',
    description: DEFAULT_SEO.description,
    robots: 'noindex, nofollow',
    canonicalPath: pathname,
  };
}

function upsertMeta(attrName: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

/**
 * Keeps document title, description, robots directives, canonical URL, and Open Graph
 * metadata aligned across public pages while keeping private/authenticated routes noindex.
 */
export function RouteSeoManager(): null {
  const { pathname } = useLocation();

  useEffect(() => {
    const seo = resolveRouteSeo(pathname);
    const canonicalUrl = `${CANONICAL_ORIGIN}${seo.canonicalPath ?? pathname}`;

    document.title = seo.title;
    upsertMeta('name', 'description', seo.description);
    upsertMeta('name', 'robots', seo.robots);
    upsertCanonical(canonicalUrl);
    upsertMeta('property', 'og:title', seo.title);
    upsertMeta('property', 'og:description', seo.description);
    upsertMeta('property', 'og:url', canonicalUrl);
  }, [pathname]);

  return null;
}
