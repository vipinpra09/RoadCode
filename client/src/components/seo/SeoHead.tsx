import { useEffect } from 'react';
import { SITE_URL } from '../../lib/seo';

export interface SeoHeadProps {
  title: string;
  description: string;
  canonicalPath?: string;
  noindex?: boolean;
  robots?: string;
  ogImage?: string;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function upsertMeta(selector: string, attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function SeoHead({
  title,
  description,
  canonicalPath,
  noindex,
  robots,
  ogImage,
  jsonLd,
}: SeoHeadProps) {
  const jsonLdSerialized = jsonLd ? JSON.stringify(jsonLd) : null;

  useEffect(() => {
    const path = canonicalPath ?? window.location.pathname;
    const withLeadingSlash = path.startsWith('/') ? path : `/${path}`;
    const normalizedPath =
      withLeadingSlash.length > 1 ? withLeadingSlash.replace(/\/+$/, '') : withLeadingSlash;
    const fullUrl = `${SITE_URL}${normalizedPath === '/' ? '/' : normalizedPath}`;

    document.title = title;
    upsertMeta('meta[name="description"]', 'name', 'description', description);
    upsertMeta(
      'meta[name="robots"]',
      'name',
      'robots',
      robots ?? (noindex ? 'noindex, nofollow' : 'index, follow'),
    );
    upsertCanonical(fullUrl);

    const resolvedImage = ogImage ?? `${SITE_URL}/images/roadcode-og.png`;
    upsertMeta('meta[property="og:title"]', 'property', 'og:title', title);
    upsertMeta('meta[property="og:description"]', 'property', 'og:description', description);
    upsertMeta('meta[property="og:url"]', 'property', 'og:url', fullUrl);
    upsertMeta('meta[property="og:image"]', 'property', 'og:image', resolvedImage);

    upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);
    upsertMeta('meta[name="twitter:image"]', 'name', 'twitter:image', resolvedImage);

    const existingScript = document.head.querySelector<HTMLScriptElement>(
      'script[data-seo-jsonld="true"]',
    );
    if (jsonLdSerialized) {
      const script = existingScript ?? document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-seo-jsonld', 'true');
      script.textContent = jsonLdSerialized;
      if (!existingScript) {
        document.head.appendChild(script);
      }
    } else if (existingScript) {
      existingScript.remove();
    }

    return () => {
      const dynamicScript = document.head.querySelector<HTMLScriptElement>(
        'script[data-seo-jsonld="true"]',
      );
      if (dynamicScript) {
        dynamicScript.remove();
      }
    };
  }, [title, description, canonicalPath, noindex, robots, ogImage, jsonLdSerialized]);

  return null;
}
