import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Pressable,
  RefreshControl,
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
import { useShrine, type ThemeMode } from '../../src/data/shrineStore';
import { getPalette, shrineText } from '../../src/theme/tokens';

export default function NavigationScreen() {
  const router = useRouter();
  const {
    language,
    isDark,
    themeMode,
    setThemeMode,
    manifest,
    syncing,
    syncNow,
  } = useShrine();

  const palette = getPalette(isDark);
  const navItems = language === 'te' ? manifest.nav_te : manifest.nav_en;

  const themeOptions: Array<{ key: ThemeMode; labelTe: string; labelEn: string }> = [
    { key: 'system', labelTe: 'సిస్టమ్', labelEn: 'System' },
    { key: 'light', labelTe: 'లైట్', labelEn: 'Light' },
    { key: 'dark', labelTe: 'డార్క్', labelEn: 'Dark' },
  ];

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <ShrineHeader
        title={language === 'te' ? 'మెనూ' : 'Navigation'}
        subtitle=""
      />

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
        <AnimatedEntrance delay={20}>
          <View
            style={[
              styles.groupCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            {navItems.map((item, idx) => (
              <Pressable
                key={item.id}
                onPress={() => {
                  triggerHaptic('selection');
                  if (item.id.endsWith('-home')) {
                    router.replace('/');
                  } else {
                    router.push(`/page/${item.id}`);
                  }
                }}
                android_ripple={{ color: 'rgba(152,104,28,0.1)' }}
                style={[
                  styles.rowItem,
                  idx < navItems.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    shrineText(16, 'semiBold', 1, {
                      role: 'heading',
                      sample: item.label,
                      lang: language,
                    }),
                    { color: palette.ink, flex: 1 },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </AnimatedEntrance>

        {/* Light / Dark Appearance Mode Selector */}
        <AnimatedEntrance delay={80}>
          <View
            style={[
              styles.themeCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <View style={styles.themeHeader}>
              <Ionicons
                name={isDark ? 'moon' : 'sunny'}
                size={20}
                color={palette.gold}
              />
              <Text
                style={[
                  shrineText(15, 'bold', 1, { role: 'heading', lang: language }),
                  { color: palette.ink, flex: 1 },
                ]}
              >
                {language === 'te' ? 'థీమ్ (డార్క్ / లైట్)' : 'Appearance'}
              </Text>
            </View>
            <View style={styles.themeRow}>
              {themeOptions.map((opt) => {
                const active = themeMode === opt.key;
                const lbl = language === 'te' ? opt.labelTe : opt.labelEn;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => {
                      triggerHaptic('selection');
                      setThemeMode(opt.key);
                    }}
                    style={[
                      styles.themeChip,
                      {
                        backgroundColor: active
                          ? palette.maroon
                          : palette.surfaceTonal,
                        borderColor: active ? palette.maroon : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        shrineText(13, 'bold', 1, {
                          role: 'label',
                          sample: lbl,
                          lang: language,
                        }),
                        { color: active ? '#FFFFFF' : palette.ink, lineHeight: 18 },
                      ]}
                    >
                      {lbl}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </AnimatedEntrance>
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
    paddingTop: 8,
    paddingBottom: 112,
    gap: 16,
  },
  groupCard: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  themeCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  themeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeChip: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 8,
    alignItems: 'center',
  },
});
