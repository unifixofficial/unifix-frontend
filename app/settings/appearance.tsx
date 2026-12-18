import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader, ScreenContainer, SectionHeader, ThemeSelection } from '@/components/ui';

export default function AppearanceSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(student)/Home' as any);
    }
  }, [router]);

  return (
    <ScreenContainer>
      <AppHeader
        title="Appearance"
        subtitle="Display mode across UniFiX"
        onBack={handleBack}
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <SectionHeader title="Theme Preference" />
          <ThemeSelection />
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingTop: 18,
  },
  column: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
});
