import { AkayaTelivigala_400Regular } from '@expo-google-fonts/akaya-telivigala';
import {
  AnekTelugu_400Regular,
  AnekTelugu_600SemiBold,
  AnekTelugu_700Bold,
} from '@expo-google-fonts/anek-telugu';
import {
  GentiumPlus_400Regular,
  GentiumPlus_700Bold,
} from '@expo-google-fonts/gentium-plus';
import {
  Lora_400Regular,
  Lora_600SemiBold,
  Lora_700Bold,
} from '@expo-google-fonts/lora';
import { Mandali_400Regular } from '@expo-google-fonts/mandali';
import { NTR_400Regular } from '@expo-google-fonts/ntr';
import { Ramabhadra_400Regular } from '@expo-google-fonts/ramabhadra';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ShrineProvider, useShrine } from '../src/data/shrineStore';
import { getPalette } from '../src/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { isDark } = useShrine();
  const palette = getPalette(isDark);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bg },
          gestureEnabled: true,
          ...(Platform.OS === 'ios'
            ? {
                fullScreenGestureEnabled: true,
                animation: 'default',
              }
            : {
                animation: 'slide_from_right',
              }),
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="page/[id]"
          options={{
            headerShown: false,
            gestureEnabled: true,
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Lora_400Regular,
    Lora_600SemiBold,
    Lora_700Bold,
    GentiumPlus_400Regular,
    GentiumPlus_700Bold,
    AnekTelugu_400Regular,
    AnekTelugu_600SemiBold,
    AnekTelugu_700Bold,
    Mandali_400Regular,
    AkayaTelivigala_400Regular,
    NTR_400Regular,
    Ramabhadra_400Regular,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ShrineProvider>
          <RootNavigator />
        </ShrineProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
