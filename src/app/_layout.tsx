import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AccountProvider } from '../lib/account';
import { GlimpseProvider } from '../lib/store';
import { colors } from '../lib/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AccountProvider>
        <GlimpseProvider>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="scan/[mode]" options={{ animation: 'fade', presentation: 'fullScreenModal' }} />
            <Stack.Screen name="result/[id]" />
            <Stack.Screen name="settings" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="account" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="history" />
            <Stack.Screen name="admin" />
            <Stack.Screen name="export/[id]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          </Stack>
        </GlimpseProvider>
      </AccountProvider>
    </SafeAreaProvider>
  );
}
