import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  AnimatedEntrance,
  ShrineHeader,
  triggerHaptic,
} from '../../src/components/AdaptiveChrome';
import { useShrine } from '../../src/data/shrineStore';
import { getPalette, shrineText } from '../../src/theme/tokens';
import type { ShrinePage } from '../../src/types/shrine';

export default function SavedScreen() {
  const router = useRouter();
  const { language, isDark, bookmarks, getPageById, toggleBookmark } = useShrine();
  const palette = getPalette(isDark);

  const savedPages = useMemo(
    () =>
      bookmarks
        .map((id) => getPageById(id))
        .filter((pg): pg is ShrinePage => Boolean(pg)),
    [bookmarks, getPageById]
  );

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <ShrineHeader
        title={language === 'te' ? 'సేవ్ చేసినవి' : 'Saved'}
        subtitle=""
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {savedPages.length === 0 ? (
          <AnimatedEntrance>
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: palette.maroonSoft },
                ]}
              >
                <Ionicons
                  name="bookmark-outline"
                  size={30}
                  color={palette.maroon}
                />
              </View>
              <Text
                style={[
                  shrineText(18, 'bold', 1, { role: 'heading', lang: language }),
                  { color: palette.ink, textAlign: 'center' },
                ]}
              >
                {language === 'te'
                  ? 'ఇంకా ఏ ప్రార్థనలు సేవ్ చేయలేదు'
                  : 'No saved prayers yet'}
              </Text>
              <Text
                style={[
                  shrineText(14, 'regular', 1, { role: 'body', lang: language }),
                  { color: palette.inkMuted, textAlign: 'center' },
                ]}
              >
                {language === 'te'
                  ? 'ఏదైనా ప్రార్థన లేదా విభాగాన్ని తెరిచి పైనున్న బుక్‌మార్క్ గుర్తును నొక్కండి.'
                  : 'Open any prayer or shrine page and tap the bookmark icon to save it here for instant offline access.'}
              </Text>
              <Pressable
                onPress={() => router.push('/explore')}
                style={[styles.browseBtn, { backgroundColor: palette.maroon }]}
              >
                <Text
                  style={[
                    shrineText(14, 'bold', 1, { role: 'label', lang: language }),
                    { color: '#FFFFFF', lineHeight: 20 },
                  ]}
                >
                  {language === 'te' ? 'ప్రార్థనలు చూడండి' : 'Browse Prayers'}
                </Text>
              </Pressable>
            </View>
          </AnimatedEntrance>
        ) : (
          savedPages.map((pg, idx) => (
            <AnimatedEntrance key={pg.id} delay={idx * 40}>
              <Pressable
                onPress={() => {
                  triggerHaptic('selection');
                  router.push(`/page/${pg.id}`);
                }}
                android_ripple={{ color: 'rgba(152,104,28,0.1)' }}
                style={[
                  styles.savedCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      shrineText(16, 'bold', 1, {
                        role: 'heading',
                        sample: pg.title,
                        lang: pg.lang,
                      }),
                      { color: palette.ink },
                    ]}
                  >
                    {pg.title}
                  </Text>
                  <Text
                    style={[
                      shrineText(12, 'semiBold', 1, {
                        role: 'label',
                        sample: pg.lang === 'te' ? 'తెలుగు' : 'English',
                      }),
                      { color: palette.gold },
                    ]}
                  >
                    {pg.lang === 'te' ? 'తెలుగు' : 'English'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    triggerHaptic('light');
                    toggleBookmark(pg.id);
                  }}
                  hitSlop={10}
                  accessibilityLabel="Remove bookmark"
                >
                  <Ionicons name="bookmark" size={22} color={palette.maroon} />
                </Pressable>
              </Pressable>
            </AnimatedEntrance>
          ))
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
    paddingTop: 10,
    paddingBottom: 112,
    gap: 12,
  },
  emptyCard: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
    gap: 12,
    marginTop: 18,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  browseBtn: {
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 11,
    marginTop: 6,
  },
  savedCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
