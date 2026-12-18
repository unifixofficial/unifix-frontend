import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, ColorSchemeName, Platform, StatusBar, useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { mmkvGet, mmkvSet } from '@/utils/mmkv';
import {
  AppearanceMode,
  AppTheme,
  DARK_THEME,
  LIGHT_THEME,
  ResolvedScheme,
  ThemeColors,
} from './tokens';

const APPEARANCE_STORAGE_KEY = 'unifix_appearance_preference';

function loadInitialAppearanceMode(): AppearanceMode {
  const saved = mmkvGet(APPEARANCE_STORAGE_KEY);
  if (saved === 'light' || saved === 'dark' || saved === 'system') {
    return saved;
  }
  return 'system';
}

export interface ThemeContextValue {
  mode: AppearanceMode;
  resolvedScheme: ResolvedScheme;
  isDark: boolean;
  theme: AppTheme;
  colors: ThemeColors;
  setMode: (nextMode: AppearanceMode) => void;
}

const DEFAULT_VALUE: ThemeContextValue = {
  mode: 'system',
  resolvedScheme: 'light',
  isDark: false,
  theme: LIGHT_THEME,
  colors: LIGHT_COLORS_SAFE(),
  setMode: () => {},
};

function LIGHT_COLORS_SAFE(): ThemeColors {
  return LIGHT_THEME.colors;
}

const ThemeContext = createContext<ThemeContextValue>(DEFAULT_VALUE);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<AppearanceMode>(() => loadInitialAppearanceMode());
  const [liveSystemScheme, setLiveSystemScheme] = useState<ColorSchemeName>(
    () => systemScheme ?? Appearance.getColorScheme() ?? 'light'
  );

  useEffect(() => {
    if (systemScheme) {
      setLiveSystemScheme(systemScheme);
    }
  }, [systemScheme]);

  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      setLiveSystemScheme(colorScheme);
    });
    return () => sub.remove();
  }, []);

  const resolvedScheme: ResolvedScheme = useMemo(() => {
    if (mode === 'light') return 'light';
    if (mode === 'dark') return 'dark';
    return liveSystemScheme === 'dark' ? 'dark' : 'light';
  }, [liveSystemScheme, mode]);

  const theme = resolvedScheme === 'dark' ? DARK_THEME : LIGHT_THEME;

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.bg).catch(() => {});
    try {
      if (typeof Appearance.setColorScheme === 'function') {
        Appearance.setColorScheme(mode === 'system' ? null : mode);
      }
    } catch {}
    if (Platform.OS !== 'web') {
      StatusBar.setBarStyle(theme.statusBarStyle, true);
      if (Platform.OS === 'android') {
        StatusBar.setBackgroundColor(theme.colors.bg, true);
      }
    }
  }, [mode, theme.colors.bg, theme.statusBarStyle]);

  const setMode = useCallback((nextMode: AppearanceMode) => {
    setModeState(nextMode);
    mmkvSet(APPEARANCE_STORAGE_KEY, nextMode);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      resolvedScheme,
      isDark: theme.isDark,
      theme,
      colors: theme.colors,
      setMode,
    }),
    [mode, resolvedScheme, setMode, theme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
