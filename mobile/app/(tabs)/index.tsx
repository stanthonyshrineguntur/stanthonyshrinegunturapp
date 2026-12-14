import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AnimatedEntrance,
  GlassOrSurface,
  ShrineHeader,
  triggerHaptic,
} from '../../src/components/AdaptiveChrome';
import { RichBlockRenderer } from '../../src/components/RichBlockRenderer';
import { useShrine } from '../../src/data/shrineStore';
import { getPalette, ShrineColors, shrineText } from '../../src/theme/tokens';

export default function HomeScreen() {
  const router = useRouter();
  const {
    language,
    isDark,
    manifest,
    activePages,
    pagesTe,
    pagesEn,
    syncing,
    syncNow,
  } = useShrine();

  const palette = getPalette(isDark);
  const [query, setQuery] = useState('');

  const homePage = useMemo(
    () => activePages.find((p) => p.id.endsWith('-home')) || activePages[0],
    [activePages]
  );

  // Bilingual search across all 16 pages & accordions
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const pool = [...activePages, ...(language === 'te' ? pagesEn : pagesTe)];
    const seen = new Set<string>();
    const matches: Array<{ id: string; title: string; snippet: string }> = [];

    for (const pg of pool) {
      if (seen.has(pg.id)) continue;
      let matchedText = '';
      if (pg.title.toLowerCase().includes(q)) {
        matchedText = pg.slug;
      } else {
        for (const blk of pg.blocks) {
          if (blk.type === 'accordion' && blk.title.toLowerCase().includes(q)) {
            matchedText = blk.title;
            break;
          }
          if (
            (blk.type === 'paragraph' || blk.type === 'heading') &&
            blk.text.toLowerCase().includes(q)
          ) {
            matchedText = blk.text;
            break;
          }
        }
      }
      if (matchedText) {
        seen.add(pg.id);
        matches.push({ id: pg.id, title: pg.title, snippet: matchedText });
      }
    }
    return matches.slice(0, 12);
  }, [query, activePages, pagesTe, pagesEn, language]);

  const openPage = (id: string) => {
    triggerHaptic('selection');
    router.push(`/page/${id}`);
  };

  const navItems = language === 'te' ? manifest.nav_te : manifest.nav_en;

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <ShrineHeader />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={syncing}
            onRefresh={() => {
              syncNow();
            }}
            tintColor={palette.maroon}
          />
        }
      >
        {/* Instant Bilingual Search */}
        <AnimatedEntrance delay={15}>
          <GlassOrSurface isInteractive style={styles.searchWrap}>
            <View style={styles.searchRow}>
              <Ionicons name="search" size={18} color={palette.gold} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={
                  language === 'te'
                    ? 'ప్రార్థనలు, పూజా సమయాలు, జపమాల వెతకండి...'
                    : 'Search prayers, Mass timings, Rosary, Miracles...'
                }
                placeholderTextColor={palette.inkMuted}
                style={[
                  shrineText(14, 'regular', 1, {
                    role: 'body',
                    lang: language,
                  }),
                  styles.searchInput,
                  { color: palette.ink },
                ]}
              />
              {query.length > 0 ? (
                <Pressable onPress={() => setQuery('')}>
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={palette.inkMuted}
                  />
                </Pressable>
              ) : null}
            </View>
          </GlassOrSurface>
        </AnimatedEntrance>

        {query.trim().length > 0 ? (
          <View style={styles.sectionBlock}>
            <Text
              style={[
                shrineText(16, 'bold', 1, { role: 'heading', lang: language }),
                { color: palette.gold },
              ]}
            >
              {language === 'te'
                ? `శోధన ఫలితాలు (${searchResults.length})`
                : `Search Results (${searchResults.length})`}
            </Text>
            {searchResults.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text
                  style={[
                    shrineText(14, 'regular', 1, { role: 'body', lang: language }),
                    { color: palette.inkMuted },
                  ]}
                >
                  {language === 'te'
                    ? 'ఫలితాలు కనుగొనబడలేదు.'
                    : 'No matching pages or prayers found.'}
                </Text>
              </View>
            ) : (
              searchResults.map((res) => (
                <Pressable
                  key={res.id}
                  onPress={() => openPage(res.id)}
                  android_ripple={{ color: 'rgba(152,104,28,0.12)' }}
                  style={[
                    styles.searchResultCard,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        shrineText(16, 'bold', 1, {
                          role: 'heading',
                          sample: res.title,
                          lang: language,
                        }),
                        { color: palette.gold },
                      ]}
                    >
                      {res.title}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={[
                        shrineText(13, 'regular', 1, {
                          role: 'body',
                          sample: res.snippet,
                          lang: language,
                        }),
                        { color: palette.inkMuted },
                      ]}
                    >
                      {res.snippet}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={palette.gold}
                  />
                </Pressable>
              ))
            )}
          </View>
        ) : (
          <>
            {/* Exact Website Maroon Announcement Banner */}
            <AnimatedEntrance delay={35}>
              <View
                style={[
                  styles.annadanamCard,
                  { backgroundColor: ShrineColors.maroon },
                ]}
              >
                <Text
                  style={[
                    shrineText(13, 'regular', 1, {
                      role: 'body',
                      sample:
                        language === 'te'
                          ? homePage?.announcement || manifest.annadanam.te
                          : manifest.annadanam.en,
                      lang: language,
                    }),
                    { color: '#FFFFFF', textAlign: 'center' },
                  ]}
                >
                  {language === 'te'
                    ? (homePage?.announcement || manifest.annadanam.te).replace(
                        /\s*Contact Us\s*$/i,
                        ''
                      )
                    : manifest.annadanam.en}
                </Text>
                <Pressable
                  onPress={() =>
                    openPage(
                      language === 'te' ? 'te-contact-us' : 'en-contact-us'
                    )
                  }
                  style={styles.bannerContactBtn}
                >
                  <Text
                    style={[
                      shrineText(12, 'bold', 1, {
                        role: 'label',
                        sample: 'Contact Us',
                      }),
                      { color: '#FFFFFF', lineHeight: 18 },
                    ]}
                  >
                    {language === 'te' ? 'Contact Us / సంప్రదించండి' : 'Contact Us'}
                  </Text>
                </Pressable>
              </View>
            </AnimatedEntrance>

            {/* Full Intact Website Home Page Content & ALL Photos */}
            {homePage ? (
              <RichBlockRenderer blocks={homePage.blocks} />
            ) : null}

            {/* Exact Website Footer Navigation Mirror (16 Links) */}
            <View
              style={[
                styles.footerNavBox,
                {
                  backgroundColor: '#000000',
                  borderColor: palette.border,
                },
              ]}
            >
              <Text
                style={[
                  shrineText(16, 'bold', 1, {
                    role: 'heading',
                    sample: 'Navigation',
                    lang: language,
                  }),
                  { color: '#FFFFFF', marginBottom: 4 },
                ]}
              >
                {language === 'te' ? 'Navigation' : 'Navigation'}
              </Text>
              <Text
                style={[
                  shrineText(12, 'regular', 1, {
                    role: 'body',
                    sample: 'Mail us at: support@stanthonyshrineguntur.com',
                  }),
                  { color: '#CFC7B8', marginBottom: 10 },
                ]}
              >
                Mail us at: {manifest.contact_info.emails[0]}
              </Text>
              <View style={styles.footerGrid}>
                {navItems.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() =>
                      item.id.endsWith('-home')
                        ? router.replace('/')
                        : openPage(item.id)
                    }
                    style={styles.footerLinkBtn}
                  >
                    <Text
                      style={[
                        shrineText(13, 'regular', 1, {
                          role: 'body',
                          sample: item.label,
                          lang: language,
                        }),
                        { color: '#FFFFFF', textDecorationLine: 'underline' },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 112,
    gap: 16,
  },
  searchWrap: {
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 11 : 6,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 4,
  },
  sectionBlock: {
    gap: 10,
  },
  emptyBox: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
  },
  searchResultCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  annadanamCard: {
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
    alignItems: 'center',
  },
  bannerContactBtn: {
    borderColor: '#FFFFFF',
    borderWidth: 1.2,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 6,
  },
  footerNavBox: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    marginTop: 8,
  },
  footerGrid: {
    gap: 8,
  },
  footerLinkBtn: {
    paddingVertical: 3,
  },
});
