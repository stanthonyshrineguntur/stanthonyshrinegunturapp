export type Language = 'te' | 'en';
export type TextAlign = 'left' | 'center' | 'right' | 'justify';

export interface TextLink {
  label: string;
  url: string;
  internal_path?: string | null;
}

export interface AccordionSubItem {
  type: 'subheading' | 'paragraph' | 'list' | 'image';
  text?: string;
  align?: TextAlign;
  ordered?: boolean;
  items?: string[];
  asset?: string;
  alt?: string;
  width?: number;
  height?: number;
}

export type ContentBlock =
  | {
      type: 'hero';
      title: string;
      subtitle?: string;
      asset?: string | null;
      align?: TextAlign;
    }
  | {
      type: 'heading';
      level: number;
      text: string;
      align?: TextAlign;
    }
  | {
      type: 'paragraph';
      text: string;
      align?: TextAlign;
      links?: TextLink[];
    }
  | {
      type: 'list';
      ordered: boolean;
      items: string[];
      align?: TextAlign;
    }
  | {
      type: 'accordion';
      title: string;
      align?: TextAlign;
      items: AccordionSubItem[];
    }
  | {
      type: 'button';
      label: string;
      url: string;
      is_internal?: boolean;
      target_path?: string | null;
      target_id?: string | null;
    }
  | {
      type: 'image';
      asset: string;
      alt?: string;
      width?: number;
      height?: number;
      is_banner?: boolean;
      link_url?: string | null;
    }
  | {
      type: 'carousel';
      images: Array<{
        asset: string;
        width?: number;
        height?: number;
      }>;
    }
  | {
      type: 'columns';
      columns: ContentBlock[][];
      weights?: number[];
    }
  | {
      type: 'callout';
      title?: string;
      text: string;
    }
  | {
      type: 'embed';
      kind: 'youtube' | 'vatican_news' | 'daily_readings' | 'form' | 'map' | 'link';
      title?: string;
      url: string;
      embed_url?: string;
      video_id?: string;
      lat?: number;
      lng?: number;
    };

export interface ShrinePage {
  id: string;
  slug: string;
  lang: Language;
  title: string;
  hero_asset?: string | null;
  announcement?: string;
  paired_href_hint?: string | null;
  blocks: ContentBlock[];
}

export interface ShrineDataset {
  language: Language;
  pages: ShrinePage[];
}

export interface NavEntry {
  id: string;
  slug: string;
  label: string;
}

export interface TimingsHighlight {
  title_te: string;
  title_en: string;
  detail_te: string;
  detail_en: string;
  page_id_te: string;
  page_id_en: string;
}

export interface ShrineManifest {
  site_url: string;
  app_name: string;
  bundle_id: string;
  content_hash: string;
  last_sync_at: string;
  logo_path: string;
  page_counts: { te: number; en: number };
  asset_count: number;
  nav_te: NavEntry[];
  nav_en: NavEntry[];
  paired_slugs: Record<string, string>;
  annadanam: {
    te: string;
    en: string;
    phone: string;
  };
  contact_info: {
    name_en: string;
    name_te: string;
    address: string;
    phone: string;
    emails: string[];
    coordinates: { lat: number; lng: number };
    youtube: string;
  };
  timings_highlights: TimingsHighlight[];
}
