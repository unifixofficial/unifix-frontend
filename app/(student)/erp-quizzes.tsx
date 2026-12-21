import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppIcon } from "@/components/AppIcon";
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import Svg, { Circle } from 'react-native-svg';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { ThemedBottomSheet } from '@/components/ui/ThemedBottomSheet';
import { useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { isErpCacheFresh, loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';

type QuizStatus = 'upcoming' | 'active' | 'completed' | 'expired';
type TabKey = 'to_attempt' | 'attempted';

type QuizItem = {
  id: string;
  testSettingId: string;
  testConfigId: string;
  title: string;
  subjectName: string;
  subjectCode: string | null;
  subBatchId: string | null;
  semesterName: string | null;
  termId: string | null;
  startDate: string | null;
  deadline: string | null;
  durationMinutes: number | null;
  totalQuestions: number | null;
  maxMarks: number | null;
  obtainedMarks: number | null;
  passingMarks: number | null;
  correctCount: number | null;
  wrongCount: number | null;
  skippedCount: number | null;
  percentage: number | null;
  passed: boolean | null;
  attemptStatus: string;
  status: QuizStatus;
  scorePublished: boolean;
  resultAvailable: boolean;
  aiProtected: boolean;
};

type TermItem = {
  termId: string;
  name: string;
  isCurrent: boolean;
};

type QuizzesCachedPayload = {
  terms: TermItem[];
  quizzes: QuizItem[];
};

type SubjectGroup = {
  subjectName: string;
  quizzes: QuizItem[];
};

const CACHE_KEY = 'quizzes_v3:all';

function formatShortDate(raw: string | null): string {
  if (!raw) return '—';
  // Strip time portion "(04:55 PM)" for compact date range display
  return raw.replace(/\s*\([^)]*\)/g, '').trim() || raw;
}

function getStatusBadge(status: QuizStatus, palette: ReturnType<typeof useErpTheme>) {
  switch (status) {
    case 'active':
      return { label: 'ACTIVE', bg: palette.accentSoft, fg: palette.accent };
    case 'upcoming':
      return { label: 'UPCOMING', bg: palette.warningSoft, fg: palette.warning };
    case 'completed':
      return { label: 'SUBMITTED', bg: palette.goodSoft, fg: palette.good };
    case 'expired':
    default:
      return { label: 'EXPIRED', bg: palette.surfaceSubtle, fg: palette.muted };
  }
}

const QuizResultSheet = memo(function QuizResultSheet({
  quiz,
  visible,
  onClose,
  palette,
}: {
  quiz: QuizItem | null;
  visible: boolean;
  onClose: () => void;
  palette: ReturnType<typeof useErpTheme>;
}) {
  if (!quiz) return null;

  const obtained = quiz.obtainedMarks ?? 0;
  const max = quiz.maxMarks && quiz.maxMarks > 0 ? quiz.maxMarks : 0;
  const pct =
    quiz.percentage !== null
      ? quiz.percentage
      : max > 0
      ? Number(((obtained / max) * 100).toFixed(1))
      : 0;
  const clampedRatio = Math.min(1, Math.max(0, max > 0 ? obtained / max : 0));

  const isPassed =
    quiz.passed !== null
      ? quiz.passed
      : quiz.passingMarks !== null
      ? obtained >= quiz.passingMarks
      : true;

  const size = 148;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clampedRatio);
  const ringColor = isPassed ? palette.accent : palette.danger;

  return (
    <ThemedBottomSheet
      visible={visible}
      title="Quiz Result"
      subtitle={`${quiz.title} • ${quiz.subjectName}`}
      onClose={onClose}
    >
      <View style={styles.sheetContent}>
        <View style={styles.ringWrap}>
          <Svg width={size} height={size}>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={palette.border}
              strokeWidth={strokeWidth}
              fill="none"
            />
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={ringColor}
              strokeWidth={strokeWidth}
              fill="none"
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          </Svg>
          <View style={styles.ringCenter}>
            <Text style={[styles.ringScore, { color: palette.text }]}>
              {quiz.obtainedMarks !== null ? quiz.obtainedMarks : '—'}
            </Text>
            <Text style={[styles.ringMax, { color: palette.subtext }]}>
              / {quiz.maxMarks !== null ? quiz.maxMarks : '—'}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.passPill,
            { backgroundColor: isPassed ? palette.goodSoft : palette.dangerSoft },
          ]}
        >
          <Text
            style={[
              styles.passPillText,
              { color: isPassed ? palette.good : palette.danger },
            ]}
          >
            {isPassed ? 'PASSED' : 'FAILED'}
          </Text>
        </View>

        <Text style={[styles.pctText, { color: palette.subtext }]}>
          {pct.toFixed(1)}% score
        </Text>

        <View style={styles.breakdownRow}>
          <View
            style={[
              styles.breakdownCard,
              { backgroundColor: palette.goodSoft, borderColor: palette.good },
            ]}
          >
            <Text style={[styles.breakdownNum, { color: palette.good }]}>
              {quiz.correctCount !== null ? quiz.correctCount : '—'}
            </Text>
            <Text style={[styles.breakdownLabel, { color: palette.good }]}>Correct</Text>
          </View>

          <View
            style={[
              styles.breakdownCard,
              { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
            ]}
          >
            <Text style={[styles.breakdownNum, { color: palette.danger }]}>
              {quiz.wrongCount !== null ? quiz.wrongCount : '—'}
            </Text>
            <Text style={[styles.breakdownLabel, { color: palette.danger }]}>Wrong</Text>
          </View>

          <View
            style={[
              styles.breakdownCard,
              { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.breakdownNum, { color: palette.subtext }]}>
              {quiz.skippedCount !== null ? quiz.skippedCount : '—'}
            </Text>
            <Text style={[styles.breakdownLabel, { color: palette.subtext }]}>Skipped</Text>
          </View>
        </View>
      </View>
    </ThemedBottomSheet>
  );
});

const QuizItemCard = memo(function QuizItemCard({
  item,
  palette,
  onViewResult,
  onAttemptQuiz,
}: {
  item: QuizItem;
  palette: ReturnType<typeof useErpTheme>;
  onViewResult: (quiz: QuizItem) => void;
  onAttemptQuiz: (quiz: QuizItem) => void;
}) {
  const badge = getStatusBadge(item.status, palette);

  return (
    <View
      style={[
        styles.quizCard,
        { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
      ]}
    >
      <View style={styles.quizTop}>
        <Text style={[styles.quizTitle, { color: palette.text }]} numberOfLines={2}>
          {item.title}
        </Text>
        <View style={[styles.badgePill, { backgroundColor: badge.bg }]}>
          <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
        </View>
      </View>

      <View style={styles.quizMetaRow}>
        <View style={styles.metaChip}>
          <AppIcon name="time-outline" size={13} color={palette.muted} />
          <Text style={[styles.metaText, { color: palette.subtext }]}>
            {item.durationMinutes !== null ? `${item.durationMinutes} min` : '—'}
          </Text>
        </View>
        <View style={styles.metaChip}>
          <AppIcon name="star-outline" size={13} color={palette.muted} />
          <Text style={[styles.metaText, { color: palette.subtext }]}>
            Marks: {item.maxMarks !== null ? item.maxMarks : '—'}
          </Text>
        </View>
        <View style={styles.metaChip}>
          <AppIcon name="checkmark-circle-outline" size={13} color={palette.muted} />
          <Text style={[styles.metaText, { color: palette.subtext }]}>
            Pass {item.passingMarks !== null ? `>= ${item.passingMarks}` : '—'}
          </Text>
        </View>
      </View>

      <View style={styles.dateRow}>
        <AppIcon name="calendar-outline" size={13} color={palette.muted} />
        <Text style={[styles.dateText, { color: palette.muted }]} numberOfLines={1}>
          {formatShortDate(item.startDate)} – {formatShortDate(item.deadline)}
        </Text>
      </View>

      {item.resultAvailable && (
        <TouchableOpacity
          onPress={() => onViewResult(item)}
          style={styles.actionRow}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`View result for ${item.title}`}
        >
          <AppIcon name="stats-chart-outline" size={14} color={palette.accent} />
          <Text style={[styles.actionText, { color: palette.accent }]}>
            View Result
          </Text>
          <AppIcon name="arrow-forward" size={13} color={palette.accent} />
        </TouchableOpacity>
      )}

      {item.status === 'active' && (
        <TouchableOpacity
          onPress={() => onAttemptQuiz(item)}
          style={[
            styles.attemptBtn,
            { backgroundColor: palette.accentSoft, borderColor: palette.accent },
          ]}
          activeOpacity={0.78}
          accessibilityRole="button"
          accessibilityLabel={`Attempt ${item.title} on VCET ERP`}
        >
          <AppIcon name="open-outline" size={14} color={palette.accent} />
          <Text style={[styles.attemptBtnText, { color: palette.accent }]}>
            Attempt Quiz on VCET ERP
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
});

const SubjectAccordion = memo(function SubjectAccordion({
  group,
  expanded,
  onToggle,
  palette,
  onViewResult,
  onAttemptQuiz,
}: {
  group: SubjectGroup;
  expanded: boolean;
  onToggle: (subjectName: string) => void;
  palette: ReturnType<typeof useErpTheme>;
  onViewResult: (quiz: QuizItem) => void;
  onAttemptQuiz: (quiz: QuizItem) => void;
}) {
  const count = group.quizzes.length;
  return (
    <View style={[styles.accordionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <TouchableOpacity
        onPress={() => onToggle(group.subjectName)}
        activeOpacity={0.78}
        style={styles.accordionHeader}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
      >
        <View style={styles.accordionTitleWrap}>
          <Text style={[styles.subjectTitle, { color: palette.text }]} numberOfLines={2}>
            {group.subjectName}
          </Text>
          <Text style={[styles.subjectCount, { color: palette.subtext }]}>
            {count} {count === 1 ? 'quiz' : 'quizzes'}
          </Text>
        </View>
        <AppIcon
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={19}
          color={palette.subtext}
        />
      </TouchableOpacity>

      {expanded && (
        <View style={styles.accordionBody}>
          {group.quizzes.map((q) => (
            <QuizItemCard
              key={q.id}
              item={q}
              palette={palette}
              onViewResult={onViewResult}
              onAttemptQuiz={onAttemptQuiz}
            />
          ))}
        </View>
      )}
    </View>
  );
});

export default function ErpQuizzesScreen() {
  const palette = useErpTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { handleErpSessionExpired } = useErpScreenGuard();

  const [uid] = useState<string>(() => loadUserCache()?.uid || 'student');
  const [loading, setLoading] = useState(
    () => !loadErpResourceCache<QuizzesCachedPayload>(loadUserCache()?.uid || 'student', CACHE_KEY)?.data
  );
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('to_attempt');
  const [selectedTermId, setSelectedTermId] = useState<string | undefined>(() => {
    const initial = loadErpResourceCache<QuizzesCachedPayload>(loadUserCache()?.uid || 'student', CACHE_KEY)?.data;
    const list = Array.isArray(initial?.terms) ? initial.terms : [];
    return list.find((t) => t.isCurrent)?.termId || list[list.length - 1]?.termId;
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [selectedQuizResult, setSelectedQuizResult] = useState<QuizItem | null>(null);
  const [data, setData] = useState<QuizzesCachedPayload | null>(
    () => loadErpResourceCache<QuizzesCachedPayload>(loadUserCache()?.uid || 'student', CACHE_KEY)?.data ?? null
  );

  const loadQuizzes = useCallback(
    async (isRefresh = false) => {
      const cachedEntry = !isRefresh ? loadErpResourceCache<QuizzesCachedPayload>(uid, CACHE_KEY) : null;
      const cached = cachedEntry?.data ?? null;
      if (cached) {
        setData(cached);
        setSelectedTermId((prev) => {
          if (prev && cached.terms.some((t) => t.termId === prev)) return prev;
          return cached.terms.find((t) => t.isCurrent)?.termId || cached.terms[cached.terms.length - 1]?.termId;
        });
        setLoading(false);
      } else if (!isRefresh) {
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
        const res = await erpAPI.getQuizzes('all', isRefresh);
        const rawTerms: TermItem[] = Array.isArray(res?.terms) ? res.terms : [];
        const payload: QuizzesCachedPayload = {
          terms: rawTerms,
          quizzes: Array.isArray(res?.quizzes) ? res.quizzes : [],
        };
        setData(payload);
        setSelectedTermId((prev) => {
          if (prev && rawTerms.some((t) => t.termId === prev)) return prev;
          return rawTerms.find((t) => t.isCurrent)?.termId || rawTerms[rawTerms.length - 1]?.termId;
        });
        saveErpResourceCache(uid, CACHE_KEY, payload);
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(err?.message);
          return;
        }
        if (!cached) {
          setError(err?.message || 'Unable to fetch quizzes from VCET ERP.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleErpSessionExpired, uid]
  );

  useEffect(() => {
    loadQuizzes(false);
  }, [loadQuizzes]);

  const sortedTerms = useMemo(() => {
    const list = data?.terms || [];
    return [...list].sort((a, b) => Number(b.termId) - Number(a.termId));
  }, [data?.terms]);

  const semesterQuizzes = useMemo(() => {
    const all = data?.quizzes || [];
    if (!selectedTermId) return all;
    return all.filter((q) => q.termId === selectedTermId);
  }, [data?.quizzes, selectedTermId]);

  const semesterCounts = useMemo(() => {
    let toAttempt = 0;
    let attempted = 0;
    for (const q of semesterQuizzes) {
      if (q.status === 'active' || q.status === 'upcoming') toAttempt += 1;
      else attempted += 1;
    }
    return { toAttempt, attempted };
  }, [semesterQuizzes]);

  const tabFilteredQuizzes = useMemo(() => {
    const byTab = semesterQuizzes.filter((q) =>
      activeTab === 'to_attempt'
        ? q.status === 'active' || q.status === 'upcoming'
        : q.status === 'completed' || q.status === 'expired'
    );
    const qLower = searchQuery.trim().toLowerCase();
    if (!qLower) return byTab;
    return byTab.filter(
      (item) =>
        item.title.toLowerCase().includes(qLower) ||
        item.subjectName.toLowerCase().includes(qLower)
    );
  }, [activeTab, searchQuery, semesterQuizzes]);

  const subjectGroups = useMemo<SubjectGroup[]>(() => {
    const map = new Map<string, QuizItem[]>();
    for (const q of tabFilteredQuizzes) {
      const key = q.subjectName || 'Subject';
      const arr = map.get(key) || [];
      arr.push(q);
      map.set(key, arr);
    }
    return Array.from(map.entries())
      .map(([subjectName, quizzes]) => ({ subjectName, quizzes }))
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  }, [tabFilteredQuizzes]);

  const toggleSubject = useCallback((subjectName: string) => {
    setExpandedSubjects((prev) => ({
      ...prev,
      [subjectName]: !prev[subjectName],
    }));
  }, []);

  const handleAttemptQuiz = useCallback((_quiz: QuizItem) => {
    Linking.openURL('https://erp.vcet.edu.in/studentCourseFileNew.htm').catch(() => {});
  }, []);

  const isSearching = searchQuery.trim().length > 0;

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <ErpHeader
        title="Quizzes"
        subtitle="Take your tests on time"
        onBack={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace('/(student)/erp-assignments' as any);
          }
        }}
        rightAction={{
          icon: searchOpen ? 'close-outline' : 'search-outline',
          onPress: () => {
            setSearchOpen((prev) => {
              if (prev) setSearchQuery('');
              return !prev;
            });
          },
          accessibilityLabel: searchOpen ? 'Close search' : 'Search quizzes',
        }}
      />

      {searchOpen && (
        <View style={[styles.searchBarWrap, { backgroundColor: palette.card, borderBottomColor: palette.border }]}>
          <View style={[styles.searchInputWrap, { backgroundColor: palette.inputBg, borderColor: palette.border }]}>
            <AppIcon name="search-outline" size={16} color={palette.muted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search by quiz title or subject..."
              placeholderTextColor={palette.muted}
              style={[styles.searchInput, { color: palette.text }]}
              autoFocus
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
            {isSearching && (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
                <AppIcon name="close-circle" size={16} color={palette.muted} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {sortedTerms.length > 0 && (
        <View style={[styles.termBar, { backgroundColor: palette.card, borderBottomColor: palette.border }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.termScroll}
          >
            {sortedTerms.map((t) => {
              const active = t.termId === selectedTermId;
              return (
                <TouchableOpacity
                  key={t.termId}
                  onPress={() => setSelectedTermId(t.termId)}
                  activeOpacity={0.78}
                  style={[
                    styles.termChip,
                    {
                      backgroundColor: active ? palette.accentSoft : palette.inputBg,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.termChipText, { color: active ? palette.accent : palette.subtext }]}>
                    {t.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {data && (
        <View style={styles.tabsRow}>
          <TouchableOpacity
            onPress={() => setActiveTab('to_attempt')}
            activeOpacity={0.8}
            style={[
              styles.tabPill,
              {
                backgroundColor: activeTab === 'to_attempt' ? palette.accent : palette.card,
                borderColor: activeTab === 'to_attempt' ? palette.accent : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.tabLabel,
                { color: activeTab === 'to_attempt' ? '#FFFFFF' : palette.subtext },
              ]}
            >
              To Attempt
            </Text>
            <View
              style={[
                styles.countBadge,
                {
                  backgroundColor:
                    activeTab === 'to_attempt' ? 'rgba(255,255,255,0.22)' : palette.surfaceSubtle,
                },
              ]}
            >
              <Text
                style={[
                  styles.countText,
                  { color: activeTab === 'to_attempt' ? '#FFFFFF' : palette.text },
                ]}
              >
                {semesterCounts.toAttempt}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveTab('attempted')}
            activeOpacity={0.8}
            style={[
              styles.tabPill,
              {
                backgroundColor: activeTab === 'attempted' ? palette.accent : palette.card,
                borderColor: activeTab === 'attempted' ? palette.accent : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.tabLabel,
                { color: activeTab === 'attempted' ? '#FFFFFF' : palette.subtext },
              ]}
            >
              Attempted
            </Text>
            <View
              style={[
                styles.countBadge,
                {
                  backgroundColor:
                    activeTab === 'attempted' ? 'rgba(255,255,255,0.22)' : palette.surfaceSubtle,
                },
              ]}
            >
              <Text
                style={[
                  styles.countText,
                  { color: activeTab === 'attempted' ? '#FFFFFF' : palette.text },
                ]}
              >
                {semesterCounts.attempted}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      )}

      {loading && !data ? (
        <View style={styles.skeletonWrap}>
          {[0, 1, 2, 3].map((k) => (
            <View
              key={k}
              style={[styles.accordionCard, { backgroundColor: palette.card, borderColor: palette.border }]}
            >
              <View style={styles.accordionHeader}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Skeleton
                    width="65%"
                    height={15}
                    radius={6}
                    colorMode={palette.isDark ? 'dark' : 'light'}
                  />
                  <Skeleton
                    width="30%"
                    height={12}
                    radius={6}
                    colorMode={palette.isDark ? 'dark' : 'light'}
                  />
                </View>
              </View>
            </View>
          ))}
        </View>
      ) : error && !data ? (
        <ErpStateView
          icon="cloud-offline-outline"
          title="Unable to Load Quizzes"
          message={error}
          tone="error"
          actionLabel="Retry"
          onAction={() => loadQuizzes(true)}
        />
      ) : (
        <FlatList
          data={subjectGroups}
          keyExtractor={(item) => item.subjectName}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom + 96, 108) },
          ]}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews={Platform.OS === 'android'}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadQuizzes(true);
              }}
              tintColor={palette.accent}
              colors={[palette.accent]}
            />
          }
          ListEmptyComponent={
            <ErpStateView
              icon={activeTab === 'to_attempt' ? 'checkmark-circle-outline' : 'help-circle-outline'}
              title={
                isSearching
                  ? 'No matching quizzes'
                  : activeTab === 'to_attempt'
                  ? 'Nothing to attempt right now'
                  : 'No attempted quizzes'
              }
              message={
                isSearching
                  ? 'Try a different quiz title or subject name.'
                  : activeTab === 'to_attempt'
                  ? 'You have no active or upcoming quizzes at the moment.'
                  : 'Historical and submitted quizzes will appear here.'
              }
              tone="neutral"
            />
          }
          renderItem={({ item }) => (
            <SubjectAccordion
              group={item}
              expanded={isSearching || Boolean(expandedSubjects[item.subjectName])}
              onToggle={toggleSubject}
              palette={palette}
              onViewResult={setSelectedQuizResult}
              onAttemptQuiz={handleAttemptQuiz}
            />
          )}
        />
      )}

      <QuizResultSheet
        quiz={selectedQuizResult}
        visible={Boolean(selectedQuizResult)}
        onClose={() => setSelectedQuizResult(null)}
        palette={palette}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchBarWrap: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  termBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  termScroll: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  termChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  termChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 10,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  countBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  countText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  skeletonWrap: {
    padding: 16,
    gap: 10,
  },
  listContent: {
    padding: 16,
    gap: 10,
  },
  accordionCard: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  accordionTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  subjectTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  subjectCount: {
    fontSize: 12,
    marginTop: 3,
  },
  accordionBody: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 10,
  },
  quizCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  quizTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  quizTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 14.5,
    fontWeight: '700',
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  quizMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dateText: {
    fontSize: 12,
    flexShrink: 1,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 4,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  attemptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginTop: 2,
  },
  attemptBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  sheetContent: {
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  ringWrap: {
    width: 148,
    height: 148,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringScore: {
    fontSize: 32,
    fontWeight: '800',
    lineHeight: 36,
  },
  ringMax: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  passPill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
  },
  passPillText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  pctText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  breakdownRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: 6,
  },
  breakdownCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 4,
  },
  breakdownNum: {
    fontSize: 22,
    fontWeight: '800',
  },
  breakdownLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
});
