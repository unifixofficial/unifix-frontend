import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { isErpCacheFresh, loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';

type TermItem = {
  termId: string;
  name: string;
  isCurrent: boolean;
};

type AssignmentItem = {
  id: string;
  subjectCode: string;
  subjectName: string;
  title: string;
  type: string;
  fromDate: string | null;
  toDate: string | null;
  windowLabel: string | null;
  submitted: boolean;
  submissionDate: string | null;
  remark: string | null;
};

type FilterKey = 'all' | 'pending' | 'submitted';

type AssignmentsCachedPayload = {
  terms: TermItem[];
  activeTermId?: string;
  assignments: AssignmentItem[];
  counts: { total: number; pending: number; submitted: number };
};

const AssignmentCard = memo(function AssignmentCard({
  item,
  palette,
}: {
  item: AssignmentItem;
  palette: ReturnType<typeof useErpTheme>;
}) {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
    >
      <View style={styles.itemTop}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={[styles.itemTitle, { color: palette.text }]}>{item.title}</Text>
          <Text style={[styles.itemSub, { color: palette.subtext }]}>
            {item.subjectName}
            {item.subjectCode ? ` (${item.subjectCode})` : ''}
          </Text>
        </View>
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: item.submitted ? palette.goodSoft : palette.warningSoft,
            },
          ]}
        >
          <Text
            style={[
              styles.statusText,
              { color: item.submitted ? palette.good : palette.warning },
            ]}
          >
            {item.submitted ? 'Submitted' : 'Pending'}
          </Text>
        </View>
      </View>

      <View style={[styles.itemFooter, { borderTopColor: palette.border }]}>
        <Text style={[styles.footerMeta, { color: palette.muted }]}>{item.type}</Text>
        <Text style={[styles.footerMeta, { color: palette.subtext }]}>
          {item.submitted && item.submissionDate
            ? `Submitted ${item.submissionDate}`
            : item.toDate
            ? `Due ${item.toDate}`
            : item.fromDate || '—'}
        </Text>
      </View>
    </View>
  );
});

export default memo(function ErpAssignmentsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const initialCache = uid
    ? loadErpResourceCache<AssignmentsCachedPayload>(uid, 'assignments:current')?.data ?? null
    : null;
  const [terms, setTerms] = useState<TermItem[]>(() => initialCache?.terms ?? []);
  const [selectedTermId, setSelectedTermId] = useState<string | undefined>(
    () => initialCache?.activeTermId
  );
  const [assignments, setAssignments] = useState<AssignmentItem[]>(
    () => initialCache?.assignments ?? []
  );
  const hasDataRef = useRef(Boolean(initialCache));
  hasDataRef.current = hasDataRef.current || assignments.length > 0;
  const [counts, setCounts] = useState(
    () => initialCache?.counts ?? { total: 0, pending: 0, submitted: 0 }
  );
  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>('all');

  const loadAssignments = useCallback(
    async (termId?: string, isRefresh = false) => {
      const cacheKey = `assignments:${termId || 'current'}`;
      const cachedEntry = uid ? loadErpResourceCache<AssignmentsCachedPayload>(uid, cacheKey) : null;
      const cached = cachedEntry?.data ?? null;
      if (cached && !isRefresh) {
        if (cached.terms.length > 0) setTerms(cached.terms);
        setAssignments(cached.assignments);
        setCounts(cached.counts);
        hasDataRef.current = true;
        setLoading(false);
      } else if (!isRefresh && !hasDataRef.current) {
        setLoading(true);
      }
      setError(null);
      // Fresh cache: skip the ERP round-trip. Pull-to-refresh (isRefresh) and
      // stale/missing cache still hit the upstream, exactly like the dashboard.
      if (!isRefresh && cachedEntry && isErpCacheFresh(cachedEntry.savedAt)) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const res = await erpAPI.getAssignments(termId, isRefresh);
        const nextTerms: TermItem[] = res?.terms ?? [];
        const activeId = res?.term?.termId ?? termId;
        const nextAssignments: AssignmentItem[] = res?.assignments ?? [];
        const nextCounts = {
          total: res?.totalCount ?? 0,
          pending: res?.pendingCount ?? 0,
          submitted: res?.submittedCount ?? 0,
        };
        setTerms(nextTerms);
        if (activeId) setSelectedTermId(activeId);
        setAssignments(nextAssignments);
        setCounts(nextCounts);
        hasDataRef.current = true;
        if (uid) {
          const payload: AssignmentsCachedPayload = {
            terms: nextTerms,
            activeTermId: activeId,
            assignments: nextAssignments,
            counts: nextCounts,
          };
          saveErpResourceCache(uid, cacheKey, payload);
          if (activeId) saveErpResourceCache(uid, `assignments:${activeId}`, payload);
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        if (!hasDataRef.current && !cached) {
          setError(err?.message || 'Unable to load assignments.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleErpSessionExpired, uid]
  );

  useEffect(() => {
    loadAssignments(undefined, false);
  }, [loadAssignments]);

  const filtered = useMemo(() => {
    if (filter === 'pending') return assignments.filter((a) => !a.submitted);
    if (filter === 'submitted') return assignments.filter((a) => a.submitted);
    return assignments;
  }, [assignments, filter]);

  const colorMode = palette.isDark ? 'dark' : 'light';

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.card}
      />

      <ErpHeader
        title="Assessments"
        subtitle="Deadlines & submission status"
        onBack={handleBack}
        rightAction={{
          label: 'Quizzes',
          icon: 'help-circle-outline',
          onPress: () => router.push('/(student)/erp-quizzes' as any),
          accessibilityLabel: 'Open Quizzes',
        }}
      />

      {terms.length > 0 && (
        <View
          style={[
            styles.termBar,
            { backgroundColor: palette.card, borderBottomColor: palette.border },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.termScroll}
          >
            {terms.map((t) => {
              const active = t.termId === selectedTermId;
              return (
                <TouchableOpacity
                  key={t.termId}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? palette.accentSoft : palette.inputBg,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                  onPress={() => {
                    if (t.termId === selectedTermId) return;
                    setSelectedTermId(t.termId);
                    loadAssignments(t.termId, false);
                  }}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? palette.accent : palette.subtext },
                    ]}
                  >
                    {t.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      <FlatList
        data={loading || error ? [] : filtered}
        keyExtractor={(item, idx) => `${item.id}-${idx}`}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        ItemSeparatorComponent={() => <View style={{ height: 9 }} />}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAssignments(selectedTermId, true);
            }}
            colors={[palette.accent]}
            tintColor={palette.accent}
          />
        }
        ListHeaderComponent={
          loading ? (
            <View style={[styles.column, { gap: 10 }]}>
              {[0, 1, 2, 3].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border, gap: 8 },
                  ]}
                >
                  <Skeleton colorMode={colorMode} width="72%" height={15} radius={6} />
                  <Skeleton colorMode={colorMode} width="50%" height={12} radius={5} />
                  <Skeleton colorMode={colorMode} width="65%" height={12} radius={5} />
                </View>
              ))}
            </View>
          ) : error ? (
            <View style={styles.column}>
              <ErpStateView
                icon="alert-circle-outline"
                title="Unable to Load Assignments"
                message={error}
                tone="error"
                actionLabel="Retry"
                onAction={() => loadAssignments(selectedTermId, false)}
              />
            </View>
          ) : (
            <View style={[styles.column, styles.filterRow, { marginBottom: 12 }]}>
              {(
                [
                  { key: 'all', label: `All (${counts.total})` },
                  { key: 'pending', label: `Pending (${counts.pending})` },
                  { key: 'submitted', label: `Submitted (${counts.submitted})` },
                ] as { key: FilterKey; label: string }[]
              ).map((tab) => {
                const active = filter === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    style={[
                      styles.filterBtn,
                      {
                        backgroundColor: active ? palette.primary : palette.card,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                    onPress={() => setFilter(tab.key)}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        { color: active ? palette.onPrimary : palette.subtext },
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )
        }
        ListEmptyComponent={
          !loading && !error ? (
            <View style={styles.column}>
              <ErpStateView
                icon="document-text-outline"
                title="No Evaluations Here"
                message="No assignments or continuous evaluations match this filter for the selected semester."
              />
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <View style={styles.column}>
            <AssignmentCard item={item} palette={palette} />
          </View>
        )}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  termBar: {
    borderBottomWidth: 1,
    paddingVertical: 10,
  },
  termScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12.5,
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
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  filterBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
  },
  itemSub: {
    fontSize: 12,
    marginTop: 2,
  },
  statusPill: {
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  itemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 8,
  },
  footerMeta: {
    fontSize: 11.5,
  },
});
