import { Platform, TextStyle } from 'react-native';

/**
 * Exact colors extracted from https://www.stanthonyshrineguntur.com:
 * - #000000: Top bar & navigation sidebar
 * - #FFFFFF: Page canvas & header text
 * - #212121: Body text (rgb(33, 33, 33))
 * - #98681C: Headings, buttons & links (rgb(152, 104, 28))
 * - #980000: Announcement banner (rgb(152, 0, 0))
 */
export const ShrineColors = {
  black: '#000000',
  white: '#FFFFFF',
  ink: '#212121',
  gold: '#98681C',
  maroon: '#980000',
  maroonDeep: '#6E0000',
} as const;

export function getPalette(isDark: boolean) {
  return isDark
    ? {
        bg: '#000000',
        surface: '#111111',
        surfaceTonal: '#1A150D',
        surfaceElevated: '#161616',
        border: '#332818',
        ink: '#FFFFFF',
        inkMuted: '#CFC7B8',
        maroon: '#D13434',
        maroonSoft: '#2E0909',
        gold: '#C99846',
        goldSoft: '#261C0A',
        headerBg: 'rgba(0, 0, 0, 0.90)',
        tabBg: '#111111',
        iconTileBg: '#141414',
      }
    : {
        bg: '#FFFFFF',
        surface: '#FFFFFF',
        surfaceTonal: '#F8F5EE',
        surfaceElevated: '#FFFFFF',
        border: '#E5DCC9',
        ink: '#212121',
        inkMuted: '#5C5447',
        maroon: '#980000',
        maroonSoft: '#FDECEC',
        gold: '#98681C',
        goldSoft: '#FAF3E4',
        headerBg: 'rgba(255, 255, 255, 0.94)',
        tabBg: '#FFFFFF',
        iconTileBg: '#FAF3E4',
      };
}

/**
 * Exact fonts loaded on https://www.stanthonyshrineguntur.com:
 * - Latin: Lora (headings), Gentium Basic -> GentiumPlus (body & buttons)
 * - Telugu: Anek Telugu, Mandali, Akaya Telivigala, NTR, Ramabhadra
 */
export const WebsiteFonts = {
  headingLatin: 'Lora_700Bold',
  headingLatinSemi: 'Lora_600SemiBold',
  bodyLatin: 'GentiumPlus_400Regular',
  bodyLatinBold: 'GentiumPlus_700Bold',
  teluguRegular: 'AnekTelugu_400Regular',
  teluguSemi: 'AnekTelugu_600SemiBold',
  teluguBold: 'AnekTelugu_700Bold',
  teluguBodyMandali: 'Mandali_400Regular',
  teluguNtr: 'NTR_400Regular',
  teluguDisplayAkaya: 'AkayaTelivigala_400Regular',
  teluguDisplayRamabhadra: 'Ramabhadra_400Regular',
} as const;

const TELUGU_CHAR_RE = /[\u0C00-\u0C7F]/;

export function isTeluguScript(
  sample?: string,
  fallbackLang?: 'te' | 'en'
): boolean {
  if (sample && TELUGU_CHAR_RE.test(sample)) return true;
  if (sample && /^[A-Za-z0-9\s.,:;'"!?()\-/&+@%•]+$/.test(sample)) return false;
  return fallbackLang === 'te';
}

export type TextRole = 'heading' | 'body' | 'label' | 'display';

/**
 * Strictly applies only the fonts present on stanthonyshrineguntur.com
 * to every text element in the app, preserving >= 1.65x Telugu line height.
 */
export function shrineText(
  size: number,
  weight: 'regular' | 'semiBold' | 'bold' = 'regular',
  scale = 1,
  options?: {
    role?: TextRole;
    sample?: string;
    lang?: 'te' | 'en';
  }
): TextStyle {
  const fontSize = Math.round(size * scale);
  const role: TextRole =
    options?.role ?? (weight === 'bold' && size >= 17 ? 'heading' : 'body');
  const te = isTeluguScript(options?.sample, options?.lang ?? 'te');

  let fontFamily: string;
  if (te) {
    if (role === 'display') {
      fontFamily = WebsiteFonts.teluguDisplayRamabhadra;
    } else if (role === 'heading' || weight === 'bold') {
      fontFamily = WebsiteFonts.teluguBold;
    } else if (weight === 'semiBold') {
      fontFamily = WebsiteFonts.teluguSemi;
    } else if (role === 'label') {
      fontFamily = WebsiteFonts.teluguRegular;
    } else {
      fontFamily = WebsiteFonts.teluguBodyMandali;
    }
  } else {
    if (role === 'heading' || role === 'display') {
      fontFamily =
        weight === 'semiBold'
          ? WebsiteFonts.headingLatinSemi
          : WebsiteFonts.headingLatin;
    } else {
      fontFamily =
        weight === 'regular'
          ? WebsiteFonts.bodyLatin
          : WebsiteFonts.bodyLatinBold;
    }
  }

  const lineHeight = te ? Math.round(fontSize * 1.65) : Math.round(fontSize * 1.44);
  return {
    fontFamily,
    fontSize,
    lineHeight,
    ...(Platform.OS === 'android' ? { includeFontPadding: true } : null),
  };
}
