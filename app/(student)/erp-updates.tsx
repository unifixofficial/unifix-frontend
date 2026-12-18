import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';

type TabKey = 'announcements' | 'messages' | 'calendar';

type UpdatesPayload = {
  unreadAnnouncementsCount: number;
  announcements: { id: string; title: string; body: string | null; date: string | null; postedBy: string | null }[];
  messages: { id: string; title: string; body: string | null; date: string | null; sender: string | null }[];
  events: { id: string; title: string; startDate: string | null; endDate: string | null }[];
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const UpdateItemCard = memo(function UpdateItemCard({
  title,
  body,
  meta,
  palette,
}: {
  title: string;
  body?: string | null;
  meta: string;
  palette: ReturnType<typeof useErpTheme>;
}) {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.itemTitle, { color: palette.text }]}>{title}</Text>
      {!!body && <Text style={[styles.itemBody, { color: palette.subtext }]}>{body}</Text>}
      <Text style={[styles.itemMeta, { color: palette.muted }]}>{meta}</Text>
    </View>
  );
});

export default memo(function ErpUpdatesScreen() {
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();

  const [now] = useState(() => new Date());
  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [tab, setTab] = useState<TabKey>('announcements');
  const [data, setData] = useState<UpdatesPayload | null>(() =>
    uid
      ? loadErpResourceCache<UpdatesPayload>(
          uid,
          `updates:${now.getFullYear()}-${now.getMonth() + 1}`
        )?.data ?? null
      : null
  );
  const dataRef = useRef<UpdatesPayload | null>(data);
  dataRef.current = data;
  const [loading, setLoading] = useState(() => !data);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUpdates = useCallback(
    async (m: number, y: number, isRefresh = false) => {
      const cacheKey = `updates:${y}-${m}`;
      const cached = uid ? loadErpResourceCache<UpdatesPayload>(uid, cacheKey)?.data : null;
      if (cached && !isRefresh) {
        setData(cached);
        dataRef.current = cached;
        setLoading(false);
      } else if (!isRefresh && !dataRef.current) {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await erpAPI.getUpdates(m, y, isRefresh);
        const nextUpdates: UpdatesPayload | null = res?.updates ?? null;
        if (nextUpdates) {
          setData(nextUpdates);
          if (uid) saveErpResourceCache(uid, cacheKey, nextUpdates);
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        if (!dataRef.current && !cached) {
          setError(err?.message || 'Unable to load campus updates.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleErpSessionExpired, uid]
  );

  useEffect(() => {
    loadUpdates(month, year, false);
  }, [loadUpdates, month, year]);

  const listItems = useMemo(() => {
    if (!data || loading || error) return [];
    if (tab === 'announcements') {
      return data.announcements.map((a) => ({
        key: a.id,
        title: a.title,
        body: a.body,
        meta: [a.postedBy, a.date].filter(Boolean).join(' • ') || 'VCET ERP',
      }));
    }
    if (tab === 'messages') {
      return data.messages.map((m) => ({
        key: m.id,
        title: m.title,
        body: m.body,
        meta: [m.sender, m.date].filter(Boolean).join(' • ') || 'VCET ERP',
      }));
    }
    return data.events.map((ev) => ({
      key: ev.id,
      title: ev.title,
      body: null,
      meta: [ev.startDate, ev.endDate && ev.endDate !== ev.startDate ? ev.endDate : null]
        .filter(Boolean)
        .join(' → '),
    }));
  }, [data, error, loading, tab]);

  const stepMonth = useCallback((delta: number) => {
    setMonth((prevM) => {
      const next = prevM + delta;
      if (next < 1) {
        setYear((y) => y - 1);
        return 12;
      }
      if (next > 12) {
        setYear((y) => y + 1);
        return 1;
      }
      return next;
    });
  }, []);

  const colorMode = palette.isDark ? 'dark' : 'light';

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.card}
      />

      <ErpHeader
        title="Campus Updates"
        subtitle="Announcements & academic calendar"
        onBack={handleBack}
      />

      {/* Segmented Tabs */}
      <View
        style={[
          styles.tabBar,
          { backgroundColor: palette.card, borderBottomColor: palette.border },
        ]}
      >
        {(
          [
            { key: 'announcements', label: 'Announcements' },
            { key: 'messages', label: 'Messages' },
            { key: 'calendar', label: 'Calendar' },
          ] as { key: TabKey; label: string }[]
        ).map((item) => {
          const active = tab === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={[
                styles.tabBtn,
                active && { borderBottomColor: palette.accent, borderBottomWidth: 2 },
              ]}
              onPress={() => setTab(item.key)}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: active ? palette.accent : palette.subtext },
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <FlatList
        data={listItems}
        keyExtractor={(item, idx) => `${tab}-${item.key}-${idx}`}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadUpdates(month, year, true);
            }}
            colors={[palette.accent]}
            tintColor={palette.accent}
          />
        }
        ListHeaderComponent={
          <View style={styles.column}>
            {tab === 'calendar' && (
              <View
                style={[
                  styles.monthBar,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <TouchableOpacity
                  style={styles.monthStepBtn}
                  onPress={() => stepMonth(-1)}
                  accessibilityLabel="Previous month"
                >
                  <Ionicons name="chevron-back" size={18} color={palette.text} />
                </TouchableOpacity>
                <Text style={[styles.monthTitle, { color: palette.text }]}>
                  {MONTH_NAMES[month - 1]} {year}
                </Text>
                <TouchableOpacity
                  style={styles.monthStepBtn}
                  onPress={() => stepMonth(1)}
                  accessibilityLabel="Next month"
                >
                  <Ionicons name="chevron-forward" size={18} color={palette.text} />
                </TouchableOpacity>
              </View>
            )}

            {loading ? (
              <View style={{ gap: 10 }}>
                {[0, 1, 2].map((i) => (
                  <View
                    key={i}
                    style={[
                      styles.card,
                      { backgroundColor: palette.card, borderColor: palette.border, gap: 8 },
                    ]}
                  >
                    <Skeleton colorMode={colorMode} width="65%" height={15} radius={6} />
                    <Skeleton colorMode={colorMode} width="90%" height={12} radius={5} />
                  </View>
                ))}
              </View>
            ) : error ? (
              <ErpStateView
                icon="alert-circle-outline"
                title="Unable to Load Updates"
                message={error}
                tone="error"
                actionLabel="Retry"
                onAction={() => loadUpdates(month, year, false)}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !loading && !error && data ? (
            <View style={styles.column}>
              {tab === 'announcements' ? (
                <ErpStateView
                  icon="megaphone-outline"
                  title="No Announcements"
                  message="There are no college announcements posted in your VCET ERP account right now."
                />
              ) : tab === 'messages' ? (
                <ErpStateView
                  icon="mail-outline"
                  title="No Messages"
                  message="You have no messages in your VCET ERP inbox."
                />
              ) : (
                <ErpStateView
                  icon="calendar-outline"
                  title="No Scheduled Events"
                  message={`No academic calendar events are listed for ${MONTH_NAMES[month - 1]} ${year}.`}
                />
              )}
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <View style={styles.column}>
            <UpdateItemCard
              title={item.title}
              body={item.body}
              meta={item.meta}
              palette={palette}
            />
          </View>
        )}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  column: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 8,
    minHeight: 48,
    marginBottom: 12,
  },
  monthStepBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 15,
    gap: 6,
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  itemBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  itemMeta: {
    fontSize: 11.5,
    marginTop: 2,
  },
});
