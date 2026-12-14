import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  GlassOrSurface,
  ShrineHeader,
  triggerHaptic,
} from '../../src/components/AdaptiveChrome';
import { RichBlockRenderer } from '../../src/components/RichBlockRenderer';
import { useShrine } from '../../src/data/shrineStore';
import { getPalette, shrineText } from '../../src/theme/tokens';

export default function ShrinePageReader() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    language,
    isDark,
    getPageById,
    getPairedPageId,
    isBookmarked,
    toggleBookmark,
    fontScale,
    setFontScale,
  } = useShrine();

  const palette = getPalette(isDark);
  const [expandAllState, setExpandAllState] = useState<boolean | null>(null);

  const page = useMemo(
    () => (id ? getPageById(String(id)) : undefined),
    [id, getPageById]
  );

  const hasAccordions = useMemo(
    () => Boolean(page?.blocks.some((b) => b.type === 'accordion')),
    [page]
  );

  const bookmarked = page ? isBookmarked(page.id) : false;

  const handleLanguageSwitch = () => {
    if (!page) return;
    const pairedId = getPairedPageId(page.id);
    if (pairedId && pairedId !== page.id) {
      router.replace(`/page/${pairedId}`);
    }
  };

  if (!page) {
    return (
      <View style={[styles.root, { backgroundColor: palette.bg }]}>
        <ShrineHeader
          showBack
          onBack={() =>
            router.canGoBack() ? router.back() : router.replace('/')
          }
          title={language === 'te' ? 'పేజీ కనుగొనబడలేదు' : 'Page Not Found'}
        />
        <View style={styles.notFound}>
          <Text
            style={[
              shrineText(15, 'regular', 1, { role: 'body', lang: language }),
              { color: palette.inkMuted },
            ]}
          >
            {language === 'te'
              ? 'ఈ విభాగం అందుబాటులో లేదు.'
              : 'This shrine section could not be loaded.'}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <ShrineHeader
        showBack
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace('/')
        }
        title={page.title}
        subtitle=""
        onLanguageSwitch={handleLanguageSwitch}
        rightExtra={
          <Pressable
            onPress={() => {
              triggerHaptic('selection');
              toggleBookmark(page.id);
            }}
            accessibilityRole="button"
            accessibilityLabel="Bookmark this page"
            style={[
              styles.bookmarkBtn,
              {
                backgroundColor: bookmarked
                  ? palette.maroonSoft
                  : palette.surfaceTonal,
              },
            ]}
          >
            <Ionicons
              name={bookmarked ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={bookmarked ? palette.maroon : palette.ink}
            />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <RichBlockRenderer
          blocks={page.blocks}
          expandAllState={expandAllState}
        />
      </ScrollView>

      {/* Floating Reader Comfort Bar: Font Size (A- / A+) & Expand All */}
      <View
        pointerEvents="box-none"
        style={[
          styles.readerBarOuter,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <GlassOrSurface isInteractive style={styles.readerBar}>
          <View style={styles.readerBarInner}>
            <View style={styles.fontControls}>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setFontScale(fontScale - 0.1);
                }}
                style={[styles.fontBtn, { backgroundColor: palette.surfaceTonal }]}
                accessibilityLabel="Decrease text size"
              >
                <Text
                  style={[
                    shrineText(13, 'bold', 1, { role: 'label', sample: 'A-' }),
                    { color: palette.ink, lineHeight: 18 },
                  ]}
                >
                  A-
                </Text>
              </Pressable>
              <Text
                style={[
                  shrineText(12, 'semiBold', 1, { role: 'label', sample: '100%' }),
                  { color: palette.inkMuted, minWidth: 38, textAlign: 'center' },
                ]}
              >
                {Math.round(fontScale * 100)}%
              </Text>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setFontScale(fontScale + 0.1);
                }}
                style={[styles.fontBtn, { backgroundColor: palette.surfaceTonal }]}
                accessibilityLabel="Increase text size"
              >
                <Text
                  style={[
                    shrineText(14, 'bold', 1, { role: 'label', sample: 'A+' }),
                    { color: palette.ink, lineHeight: 18 },
                  ]}
                >
                  A+
                </Text>
              </Pressable>
            </View>

            {hasAccordions ? (
              <Pressable
                onPress={() => {
                  triggerHaptic('selection');
                  setExpandAllState((prev) => (prev === true ? false : true));
                }}
                style={[
                  styles.expandAllBtn,
                  { backgroundColor: palette.maroonSoft },
                ]}
              >
                <Ionicons
                  name={
                    expandAllState === true
                      ? 'contract-outline'
                      : 'expand-outline'
                  }
                  size={15}
                  color={palette.maroon}
                />
                <Text
                  style={[
                    shrineText(12, 'bold', 1, {
                      role: 'label',
                      lang: page.lang,
                    }),
                    { color: palette.maroon, lineHeight: 18 },
                  ]}
                >
                  {expandAllState === true
                    ? page.lang === 'te'
                      ? 'అన్నీ మూయండి'
                      : 'Collapse All'
                    : page.lang === 'te'
                      ? 'అన్నీ తెరవండి'
                      : 'Expand All'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </GlassOrSurface>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  bookmarkBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 108,
  },
  readerBarOuter: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 0,
    alignItems: 'center',
  },
  readerBar: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  readerBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  fontControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fontBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  expandAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
});
