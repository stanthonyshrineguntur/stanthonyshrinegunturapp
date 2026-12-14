import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShrine } from '../data/shrineStore';
import { getPalette, shrineText } from '../theme/tokens';

const SHRINE_LOGO = require('../../assets/images/shrine-logo.png');

export function canUseLiquidGlass(): boolean {
  if (Platform.OS !== 'ios') return false;
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

export function triggerHaptic(kind: 'light' | 'selection' = 'selection') {
  if (Platform.OS === 'web') return;
  if (kind === 'light') {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } else {
    Haptics.selectionAsync().catch(() => {});
  }
}

export function GlassOrSurface({
  children,
  style,
  isInteractive = false,
  tonal = false,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  isInteractive?: boolean;
  tonal?: boolean;
}) {
  const { isDark } = useShrine();
  const palette = getPalette(isDark);

  if (canUseLiquidGlass()) {
    return (
      <GlassView
        glassEffectStyle="regular"
        colorScheme={isDark ? 'dark' : 'light'}
        isInteractive={isInteractive}
        style={[styles.glassBase, style]}
      >
        {children}
      </GlassView>
    );
  }

  if (Platform.OS === 'ios' || Platform.OS === 'web') {
    return (
      <BlurView
        intensity={isDark ? 50 : 75}
        tint={isDark ? 'dark' : 'light'}
        style={[
          styles.glassBase,
          {
            backgroundColor: palette.headerBg,
            borderColor: palette.border,
            borderWidth: StyleSheet.hairlineWidth,
          },
          style,
        ]}
      >
        {children}
      </BlurView>
    );
  }

  return (
    <View
      style={[
        styles.androidSurface,
        {
          backgroundColor: tonal ? palette.surfaceTonal : palette.surfaceElevated,
          borderColor: palette.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function AnimatedEntrance({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);

  if (reduceMotion) {
    return <View style={style}>{children}</View>;
  }

  const entering =
    Platform.OS === 'android'
      ? FadeInDown.delay(delay)
          .springify()
          .damping(18)
          .stiffness(165)
      : FadeInDown.delay(delay).duration(320);

  return (
    <Animated.View
      entering={entering}
      layout={LinearTransition.springify().damping(20)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

export function ThemeToggleButton() {
  const { isDark, toggleTheme } = useShrine();
  const palette = getPalette(isDark);

  return (
    <Pressable
      onPress={() => {
        triggerHaptic('selection');
        toggleTheme();
      }}
      accessibilityRole="button"
      accessibilityLabel={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      android_ripple={{ color: 'rgba(152,104,28,0.22)', borderless: true }}
      style={[
        styles.themeBtn,
        {
          backgroundColor: palette.surfaceTonal,
          borderColor: palette.border,
        },
      ]}
    >
      <Ionicons
        name={isDark ? 'sunny' : 'moon'}
        size={16}
        color={palette.gold}
      />
    </Pressable>
  );
}

export function LanguagePill({
  onSwitch,
}: {
  onSwitch?: (nextLang: 'te' | 'en') => void;
}) {
  const { language, toggleLanguage, isDark } = useShrine();
  const palette = getPalette(isDark);

  const handlePress = () => {
    triggerHaptic('selection');
    const next = toggleLanguage();
    onSwitch?.(next);
  };

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel="Switch language between Telugu and English"
      android_ripple={{ color: 'rgba(152,0,0,0.18)', borderless: false }}
      style={[
        styles.langPill,
        {
          backgroundColor: palette.surfaceTonal,
          borderColor: palette.border,
        },
      ]}
    >
      <View
        style={[
          styles.langSegment,
          language === 'te' && { backgroundColor: palette.maroon },
        ]}
      >
        <Text
          style={[
            shrineText(12, 'bold', 1, { role: 'label', sample: 'తెలుగు' }),
            {
              color: language === 'te' ? '#FFFFFF' : palette.inkMuted,
              lineHeight: 18,
            },
          ]}
        >
          తెలుగు
        </Text>
      </View>
      <View
        style={[
          styles.langSegment,
          language === 'en' && { backgroundColor: palette.maroon },
        ]}
      >
        <Text
          style={[
            shrineText(12, 'bold', 1, { role: 'label', sample: 'EN' }),
            {
              color: language === 'en' ? '#FFFFFF' : palette.inkMuted,
              lineHeight: 18,
            },
          ]}
        >
          EN
        </Text>
      </View>
    </Pressable>
  );
}

export function ShrineHeader({
  title,
  subtitle,
  showBack = false,
  onBack,
  onLanguageSwitch,
  rightExtra,
}: {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  onLanguageSwitch?: (nextLang: 'te' | 'en') => void;
  rightExtra?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { language, isDark, manifest } = useShrine();
  const palette = getPalette(isDark);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const displayTitle =
    title ||
    (language === 'te'
      ? 'పునీత అంతోనివారి పుణ్యక్షేత్రం'
      : 'St. Anthony Shrine, Guntur');
  const displaySub =
    subtitle ?? (language === 'te' ? 'నగరంపాలెం, గుంటూరు' : 'Nagarampalem, Guntur');

  const navItems = language === 'te' ? manifest.nav_te : manifest.nav_en;

  return (
    <>
      <View style={[styles.headerWrap, { paddingTop: Math.max(insets.top, 8) + 4 }]}>
        <GlassOrSurface isInteractive style={styles.headerCard}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              {showBack && onBack ? (
                <Pressable
                  onPress={() => {
                    triggerHaptic('light');
                    onBack();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  android_ripple={{ color: 'rgba(152,104,28,0.16)', borderless: true }}
                  style={[styles.backBtn, { backgroundColor: palette.surfaceTonal }]}
                >
                  <Ionicons name="chevron-back" size={20} color={palette.ink} />
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    triggerHaptic('light');
                    setDrawerOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Open website navigation menu"
                  android_ripple={{ color: 'rgba(152,104,28,0.16)', borderless: true }}
                  style={[styles.backBtn, { backgroundColor: palette.surfaceTonal }]}
                >
                  <Ionicons name="menu" size={20} color={palette.ink} />
                </Pressable>
              )}
              <Image
                source={SHRINE_LOGO}
                style={styles.logoImg}
                contentFit="contain"
                accessibilityLabel="St. Anthony Shrine official logo"
              />
              <View style={styles.titleCol}>
                <Text
                  numberOfLines={1}
                  style={[
                    shrineText(15, 'bold', 1, {
                      role: 'heading',
                      sample: displayTitle,
                      lang: language,
                    }),
                    { color: palette.ink, lineHeight: 24 },
                  ]}
                >
                  {displayTitle}
                </Text>
                {displaySub ? (
                  <Text
                    numberOfLines={1}
                    style={[
                      shrineText(11, 'regular', 1, {
                        role: 'body',
                        sample: displaySub,
                        lang: language,
                      }),
                      { color: palette.gold, lineHeight: 18 },
                    ]}
                  >
                    {displaySub}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={styles.headerRight}>
              {rightExtra}
              <ThemeToggleButton />
              <LanguagePill onSwitch={onLanguageSwitch} />
            </View>
          </View>
        </GlassOrSurface>
      </View>

      {/* Exact Website Navigation Sidebar Drawer (No icons, clean typography) */}
      <Modal
        visible={drawerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={styles.drawerBackdrop}>
          <View
            style={[
              styles.drawerPanel,
              {
                backgroundColor: isDark ? '#000000' : '#FFFFFF',
                borderRightColor: palette.border,
                paddingTop: Math.max(insets.top, 16) + 8,
                paddingBottom: Math.max(insets.bottom, 16),
              },
            ]}
          >
            <View style={styles.drawerHead}>
              <Image
                source={SHRINE_LOGO}
                style={styles.drawerLogo}
                contentFit="contain"
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    shrineText(15, 'bold', 1, {
                      role: 'heading',
                      sample: 'St. Anthony Shrine, Guntur',
                    }),
                    { color: palette.ink },
                  ]}
                >
                  St. Anthony Shrine, Guntur
                </Text>
              </View>
              <Pressable
                onPress={() => setDrawerOpen(false)}
                accessibilityLabel="Close navigation menu"
                style={[styles.closeDrawerBtn, { backgroundColor: palette.surfaceTonal }]}
              >
                <Ionicons name="close" size={20} color={palette.ink} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.drawerList}
            >
              {navItems.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    triggerHaptic('selection');
                    setDrawerOpen(false);
                    if (item.id.endsWith('-home')) {
                      router.replace('/');
                    } else {
                      router.push(`/page/${item.id}`);
                    }
                  }}
                  android_ripple={{ color: 'rgba(152,104,28,0.14)' }}
                  style={[
                    styles.drawerItem,
                    { borderBottomColor: palette.border },
                  ]}
                >
                  <Text
                    style={[
                      shrineText(15, 'semiBold', 1, {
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
            </ScrollView>
          </View>
          <Pressable
            style={styles.drawerOutside}
            onPress={() => setDrawerOpen(false)}
          />
        </View>
      </Modal>
    </>
  );
}

export function MaterialPillTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { language, isDark } = useShrine();
  const palette = getPalette(isDark);

  const labelMap: Record<string, { te: string; en: string }> = {
    index: { te: 'స్వాగతం', en: 'Home' },
    explore: { te: 'మెనూ', en: 'Navigation' },
    saved: { te: 'సేవ్ చేసినవి', en: 'Saved' },
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.tabOuter,
        { paddingBottom: Math.max(insets.bottom, 10) + 4 },
      ]}
    >
      <View
        style={[
          styles.tabPill,
          {
            backgroundColor: palette.tabBg,
            borderColor: palette.border,
          },
        ]}
      >
        {state.routes.map((route, idx) => {
          const isFocused = state.index === idx;
          const options = descriptors[route.key]?.options;
          const lbl =
            labelMap[route.name]?.[language] ||
            options?.title ||
            route.name;

          return (
            <MaterialTabItem
              key={route.key}
              isFocused={isFocused}
              label={lbl}
              language={language}
              palette={palette}
              onPress={() => {
                triggerHaptic('selection');
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!isFocused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

function MaterialTabItem({
  isFocused,
  label,
  language,
  palette,
  onPress,
}: {
  isFocused: boolean;
  label: string;
  language: 'te' | 'en';
  palette: ReturnType<typeof getPalette>;
  onPress: () => void;
}) {
  const scale = useSharedValue(isFocused ? 1 : 0.96);

  useEffect(() => {
    scale.value = withSpring(isFocused ? 1 : 0.96, {
      damping: 16,
      stiffness: 180,
    });
  }, [isFocused, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: 'rgba(152,0,0,0.16)', borderless: false }}
      style={[
        styles.tabItem,
        isFocused && { backgroundColor: palette.maroonSoft },
      ]}
    >
      <Animated.View style={[styles.tabItemInner, animStyle]}>
        <Text
          numberOfLines={1}
          style={[
            shrineText(13, isFocused ? 'bold' : 'semiBold', 1, {
              role: 'label',
              sample: label,
              lang: language,
            }),
            {
              color: isFocused ? palette.maroon : palette.inkMuted,
              lineHeight: 20,
            },
          ]}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  glassBase: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  androidSurface: {
    borderRadius: 24,
    borderWidth: 1,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
  },
  headerWrap: {
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  headerCard: {
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#000000',
  },
  titleCol: {
    flex: 1,
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  langSegment: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  drawerBackdrop: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  drawerPanel: {
    width: '82%',
    maxWidth: 340,
    borderRightWidth: 1,
    paddingHorizontal: 16,
  },
  drawerOutside: {
    flex: 1,
  },
  drawerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 14,
    marginBottom: 6,
  },
  drawerLogo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#000000',
  },
  closeDrawerBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerList: {
    paddingBottom: 24,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    padding: 6,
    gap: 6,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    maxWidth: 460,
    width: '100%',
  },
  tabItem: {
    flex: 1,
    borderRadius: 999,
    overflow: 'hidden',
  },
  tabItemInner: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
});
