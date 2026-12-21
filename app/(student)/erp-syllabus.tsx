import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppIcon } from "@/components/AppIcon";
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { isErpCacheFresh, loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';

type TopicItem = {
  topicId: string;
  topicNo: string;
  title: string;
  bookReference: string | null;
  duration: string | null;
};

type ChapterItem = {
  chapterId: string;
  chapterNo: string;
  title: string;
  learningOutcome: string | null;
  bookReference: string | null;
  unitWeightage: string | null;
  topics: TopicItem[];
};

const ChapterRow = memo(function ChapterRow({
  ch,
  idx,
  isOpen,
  onToggle,
  palette,
}: {
  ch: ChapterItem;
  idx: number;
  isOpen: boolean;
  onToggle: (key: string) => void;
  palette: ReturnType<typeof useErpTheme>;
}) {
  const key = ch.chapterId || ch.chapterNo || String(idx);
  return (
    <View
      style={[
        styles.chapterCard,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
    >
      <TouchableOpacity
        style={styles.chapterHeader}
        onPress={() => onToggle(key)}
        activeOpacity={0.75}
      >
        <View style={[styles.unitBadge, { backgroundColor: palette.accentSoft }]}>
          <Text style={[styles.unitBadgeText, { color: palette.accent }]}>
            {ch.chapterNo || idx + 1}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.chapterTitle, { color: palette.text }]}>{ch.title}</Text>
          <Text style={[styles.chapterMeta, { color: palette.subtext }]}>
            {[
              `${ch.topics.length} topics`,
              ch.unitWeightage ? `Weightage ${ch.unitWeightage}` : null,
            ]
              .filter(Boolean)
              .join(' • ')}
          </Text>
        </View>
        <AppIcon
          name={isOpen ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={palette.muted}
        />
      </TouchableOpacity>

      {isOpen && (
        <View style={[styles.chapterBody, { borderTopColor: palette.border }]}>
          {!!ch.learningOutcome && (
            <View style={styles.detailBlock}>
              <Text style={[styles.detailLabel, { color: palette.subtext }]}>
                Learning Outcome
              </Text>
              <Text style={[styles.detailValue, { color: palette.text }]}>
                {ch.learningOutcome}
              </Text>
            </View>
          )}

          {ch.topics.length > 0 && (
            <View style={styles.topicsWrap}>
              {ch.topics.map((tp, tIdx) => (
                <View key={`${tp.topicId}-${tIdx}`} style={styles.topicRow}>
                  <Text style={[styles.topicNo, { color: palette.accent }]}>
                    {tp.topicNo || `${idx + 1}.${tIdx + 1}`}
                  </Text>
                  <Text style={[styles.topicTitle, { color: palette.text }]}>{tp.title}</Text>
                </View>
              ))}
            </View>
          )}

          {!!ch.bookReference && (
            <View style={[styles.refBox, { backgroundColor: palette.inputBg }]}>
              <Text style={[styles.detailLabel, { color: palette.subtext }]}>Reference</Text>
              <Text style={[styles.refText, { color: palette.subtext }]}>
                {ch.bookReference}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
});

export default memo(function ErpSyllabusScreen() {
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();
  const params = useLocalSearchParams<{
    subjectId?: string;
    subjectName?: string;
    subjectCode?: string;
  }>();

  const subjectId = params.subjectId || '';
  const subjectName = params.subjectName || 'Course Syllabus';
  const subjectCode = params.subjectCode || '';

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const [chapters, setChapters] = useState<ChapterItem[]>(() =>
    uid && subjectId ? loadErpResourceCache<ChapterItem[]>(uid, `syllabus:${subjectId}`)?.data ?? [] : []
  );
  const chaptersRef = useRef<ChapterItem[]>(chapters);
  chaptersRef.current = chapters;
  const [loading, setLoading] = useState(() => chapters.length === 0 && Boolean(subjectId));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const firstKey = chapters[0]?.chapterId || chapters[0]?.chapterNo;
    return firstKey ? { [firstKey]: true } : {};
  });

  const loadSyllabus = useCallback(
    async (isRefresh = false) => {
      if (!subjectId) {
        setLoading(false);
        setError('Subject identifier is missing.');
        return;
      }
      if (!isRefresh && chaptersRef.current.length === 0) setLoading(true);
      setError(null);
      const syllabusEntry = uid ? loadErpResourceCache<ChapterItem[]>(uid, `syllabus:${subjectId}`) : null;
      // Fresh cache: skip the ERP round-trip. Pull-to-refresh (isRefresh) and
      // stale/missing cache still hit the upstream, exactly like the dashboard.
      if (!isRefresh && syllabusEntry?.data && isErpCacheFresh(syllabusEntry.savedAt)) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const res = await erpAPI.getSyllabus(subjectId, isRefresh);
        const list: ChapterItem[] = res?.syllabus?.chapters ?? [];
        setChapters(list);
        if (uid) saveErpResourceCache(uid, `syllabus:${subjectId}`, list);
        if (list[0]?.chapterId || list[0]?.chapterNo) {
          const firstKey = list[0].chapterId || list[0].chapterNo;
          setExpanded((prev) => (Object.keys(prev).length === 0 ? { [firstKey]: true } : prev));
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        if (chaptersRef.current.length === 0) {
          setError(err?.message || 'Unable to load course syllabus.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleErpSessionExpired, subjectId, uid]
  );

  useEffect(() => {
    loadSyllabus(false);
  }, [loadSyllabus]);

  const toggleChapter = useCallback((key: string) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const colorMode = palette.isDark ? 'dark' : 'light';

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.card}
      />

      <ErpHeader
        title={subjectName}
        subtitle={subjectCode ? `Syllabus • ${subjectCode}` : 'Syllabus Units & Topics'}
        onBack={handleBack}
      />

      <FlatList
        data={loading || error || chapters.length === 0 ? [] : chapters}
        keyExtractor={(ch, idx) => ch.chapterId || ch.chapterNo || String(idx)}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        windowSize={5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadSyllabus(true);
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
                    styles.skeletonCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Skeleton colorMode={colorMode} width="75%" height={15} radius={6} />
                  <Skeleton colorMode={colorMode} width="45%" height={12} radius={5} />
                </View>
              ))}
            </View>
          ) : error ? (
            <View style={styles.column}>
              <ErpStateView
                icon="alert-circle-outline"
                title="Unable to Load Syllabus"
                message={error}
                tone="error"
                actionLabel="Retry"
                onAction={() => loadSyllabus(false)}
              />
            </View>
          ) : chapters.length === 0 ? (
            <View style={styles.column}>
              <ErpStateView
                icon="document-text-outline"
                title="Syllabus Not Published"
                message="No syllabus units have been uploaded in VCET ERP for this course yet."
              />
            </View>
          ) : null
        }
        renderItem={({ item: ch, index: idx }) => {
          const key = ch.chapterId || ch.chapterNo || String(idx);
          return (
            <View style={styles.column}>
              <ChapterRow
                ch={ch}
                idx={idx}
                isOpen={Boolean(expanded[key])}
                onToggle={toggleChapter}
                palette={palette}
              />
            </View>
          );
        }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  column: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  skeletonCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 15,
    gap: 8,
  },
  chapterCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  chapterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
    minHeight: 56,
  },
  unitBadge: {
    minWidth: 34,
    height: 34,
    borderRadius: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitBadgeText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  chapterTitle: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
  },
  chapterMeta: {
    fontSize: 11.5,
    marginTop: 2,
  },
  chapterBody: {
    borderTopWidth: 1,
    padding: 14,
    gap: 12,
  },
  detailBlock: {
    gap: 3,
  },
  detailLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  detailValue: {
    fontSize: 13,
    lineHeight: 18,
  },
  topicsWrap: {
    gap: 8,
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  topicNo: {
    fontSize: 12.5,
    fontWeight: '700',
    minWidth: 32,
  },
  topicTitle: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  refBox: {
    borderRadius: 8,
    padding: 10,
    gap: 3,
  },
  refText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
