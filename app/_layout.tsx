import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { ErrorBoundary } from '@/components/error-boundary'

export default function RootLayout() {
  return (
    <AppProviders>
      <ErrorBoundary>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#07080B' },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="token/[mint]" />
          <Stack.Screen name="about" />
        </Stack>
      </ErrorBoundary>
      <StatusBar style="light" />
    </AppProviders>
  )
}
