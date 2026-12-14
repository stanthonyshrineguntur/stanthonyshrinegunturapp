import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import React from 'react';
import { Platform } from 'react-native';
import { MaterialPillTabBar } from '../../src/components/AdaptiveChrome';
import { useShrine } from '../../src/data/shrineStore';
import { getPalette } from '../../src/theme/tokens';

export default function TabsLayout() {
  const { language, isDark } = useShrine();
  const palette = getPalette(isDark);

  if (Platform.OS === 'ios') {
    return (
      <NativeTabs
        minimizeBehavior="onScrollDown"
        tintColor={palette.maroon}
        iconColor={{
          default: palette.inkMuted,
          selected: palette.maroon,
        }}
      >
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Icon
            sf={{ default: 'house', selected: 'house.fill' }}
          />
          <NativeTabs.Trigger.Label>
            {language === 'te' ? 'స్వాగతం' : 'Home'}
          </NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="explore">
          <NativeTabs.Trigger.Icon
            sf={{ default: 'list.bullet', selected: 'list.bullet' }}
          />
          <NativeTabs.Trigger.Label>
            {language === 'te' ? 'మెనూ' : 'Navigation'}
          </NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="saved">
          <NativeTabs.Trigger.Icon
            sf={{ default: 'bookmark', selected: 'bookmark.fill' }}
          />
          <NativeTabs.Trigger.Label>
            {language === 'te' ? 'సేవ్ చేసినవి' : 'Saved'}
          </NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    );
  }

  return (
    <Tabs
      tabBar={(props) => <MaterialPillTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: language === 'te' ? 'స్వాగతం' : 'Home' }}
      />
      <Tabs.Screen
        name="explore"
        options={{ title: language === 'te' ? 'మెనూ' : 'Navigation' }}
      />
      <Tabs.Screen
        name="saved"
        options={{ title: language === 'te' ? 'సేవ్ చేసినవి' : 'Saved' }}
      />
    </Tabs>
  );
}
