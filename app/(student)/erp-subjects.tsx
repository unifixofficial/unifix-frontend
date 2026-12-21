import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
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
import { AppIcon } from "@/components/AppIcon";
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { getAttendanceTone, useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { isErpCacheFresh, loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';

type TermItem = {
  termId: string;
  name: string;
  isCurrent: boolean;
};

type SubjectItem = {
  subjectId: string;
  subBatchId: string;
  code: string;
  name: string;
  category: string;
  credits: number | null;
  plannedSessions: number | null;
  facultyName: string | null;
  internalMaxMarks: number | null;
  externalMaxMarks: number | null;
  totalMaxMarks: number | null;
  attended: number;
  conducted: number;
  percentage: number;
};

type SubjectsCachedPayload = {
  terms: TermItem[];
  activeTermId?: string;
  subjects: SubjectItem[];
};

const SubjectCard = memo(function SubjectCard({
  subj,
  palette,
  onPress,
}: {
  subj: SubjectItem;
  palette: ReturnType<typeof useErpTheme>;
  onPress: (subj: SubjectItem) => void;
}) {
  const attTone = subj.conducted > 0 ? getAttendanceTone(subj.percentage, palette) : null;
  return (
    <TouchableOpacity
      style={[
        styles.subjectCard,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
      onPress={() => onPress(subj)}
      activeOpacity={0.8}
    >
      <View style={styles.subjectTop}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={[styles.subjectName, { color: palette.text }]}>{subj.name}</Text>
          <Text style={[styles.subjectCode, { color: palette.subtext }]}>
            {[
              subj.code,
              subj.credits !== null ? `${subj.credits} credits` : null,
              subj.totalMaxMarks !== null ? `${subj.totalMaxMarks} marks` : null,
            ]
              .filter(Boolean)
              .join(' • ')}
          </Text>
        </View>
        {attTone && (
          <View style={[styles.attPill, { backgroundColor: attTone.bg }]}>
            <Text style={[styles.attPillText, { color: attTone.color }]}>
              {subj.percentage.toFixed(0)}%
            </Text>
          </View>
        )}
      </View>

      {!!subj.facultyName && (
        <View style={styles.metaRow}>
          <AppIcon name="person-outline" size={14} color={palette.muted} />
          <Text style={[styles.metaText, { color: palette.subtext }]} numberOfLines={1}>
            {subj.facultyName}
          </Text>
        </View>
      )}

      <View style={[styles.cardFooter, { borderTopColor: palette.border }]}>
        <Text style={[styles.schemeText, { color: palette.muted }]}>
          {subj.internalMaxMarks !== null && subj.externalMaxMarks !== null
            ? `Int ${subj.internalMaxMarks} + Ext ${subj.externalMaxMarks}`
            : subj.plannedSessions !== null
            ? `${subj.plannedSessions} planned sessions`
            : 'Course details'}
        </Text>
        <View style={styles.syllabusLink}>
          <Text style={[styles.syllabusLinkText, { color: palette.accent }]}>Syllabus</Text>
          <AppIcon name="chevron-forward" size={15} color={palette.accent} />
        </View>
      </View>
    </TouchableOpacity>
  );
});

export default memo(function ErpSubjectsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const initialCache = uid
    ? loadErpResourceCache<SubjectsCachedPayload>(uid, 'subjects:current')?.data ?? null
    : null;
  const [terms, setTerms] = useState<TermItem[]>(() => initialCache?.terms ?? []);
  const [selectedTermId, setSelectedTermId] = useState<string | undefined>(
    () => initialCache?.activeTermId
  );
  const [subjects, setSubjects] = useState<SubjectItem[]>(() => initialCache?.subjects ?? []);
  const subjectsRef = useRef<SubjectItem[]>(subjects);
  subjectsRef.current = subjects;
  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSubjects = useCallback(
    async (termId?: string, isRefresh = false) => {
      const cacheKey = `subjects:${termId || 'current'}`;
      const cachedEntry = uid ? loadErpResourceCache<SubjectsCachedPayload>(uid, cacheKey) : null;
      const cached = cachedEntry?.data ?? null;
      if (cached && !isRefresh) {
        if (cached.terms.length > 0) setTerms(cached.terms);
        setSubjects(cached.subjects);
        subjectsRef.current = cached.subjects;
        setLoading(false);
      } else if (!isRefresh && subjectsRef.current.length === 0) {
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
        const res = await erpAPI.getSubjects(termId, isRefresh);
        const nextTerms: TermItem[] = res?.terms ?? [];
        const activeId = res?.term?.termId ?? termId;
        const nextSubjects: SubjectItem[] = res?.subjects ?? [];
        setTerms(nextTerms);
        if (activeId) setSelectedTermId(activeId);
        setSubjects(nextSubjects);
        if (uid) {
          const payload: SubjectsCachedPayload = { terms: nextTerms, activeTermId: activeId, subjects: nextSubjects };
          saveErpResourceCache(uid, cacheKey, payload);
          if (activeId) saveErpResourceCache(uid, `subjects:${activeId}`, payload);
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        if (subjectsRef.current.length === 0 && !cached) {
          setError(err?.message || 'Unable to load subjects for this semester.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleErpSessionExpired, uid]
  );

  useEffect(() => {
    loadSubjects(undefined, false);
  }, [loadSubjects]);

  const onSelectTerm = useCallback(
    (termId: string) => {
      if (termId === selectedTermId) return;
      setSelectedTermId(termId);
      loadSubjects(termId, false);
    },
    [loadSubjects, selectedTermId]
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadSubjects(selectedTermId, true);
  }, [loadSubjects, selectedTermId]);

  const openSyllabus = useCallback(
    (subj: SubjectItem) => {
      if (!subj.subjectId) return;
      router.push({
        pathname: '/(student)/erp-syllabus',
        params: {
          subjectId: subj.subjectId,
          subjectName: subj.name,
          subjectCode: subj.code,
        },
      } as any);
    },
    [router]
  );

  const colorMode = palette.isDark ? 'dark' : 'light';

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.card}
      />

      <ErpHeader
        title="Subjects & Syllabus"
        subtitle="Courses, credits & faculty"
        onBack={handleBack}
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
                    styles.termChip,
                    {
                      backgroundColor: active ? palette.accentSoft : palette.inputBg,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                  onPress={() => onSelectTerm(t.termId)}
                >
                  <Text
                    style={[
                      styles.termChipText,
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
        data={loading || error ? [] : subjects}
        keyExtractor={(subj, idx) => `${subj.subjectId}-${subj.subBatchId}-${idx}`}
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
            onRefresh={onRefresh}
            colors={[palette.accent]}
            tintColor={palette.accent}
          />
        }
        ListHeaderComponent={
          loading ? (
            <View style={[styles.column, { gap: 10 }]}>
              {[0, 1, 2, 3, 4].map((idx) => (
                <View
                  key={idx}
                  style={[
                    styles.skeletonCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Skeleton colorMode={colorMode} width="70%" height={16} radius={6} />
                  <Skeleton colorMode={colorMode} width="45%" height={12} radius={5} />
                  <Skeleton colorMode={colorMode} width="85%" height={12} radius={5} />
                </View>
              ))}
            </View>
          ) : error ? (
            <View style={styles.column}>
              <ErpStateView
                icon="alert-circle-outline"
                title="Could Not Load Subjects"
                message={error}
                tone="error"
                actionLabel="Retry"
                onAction={() => loadSubjects(selectedTermId, false)}
              />
            </View>
          ) : null
        }
        ListEmptyComponent={
          !loading && !error ? (
            <View style={styles.column}>
              <ErpStateView
                icon="book-outline"
                title="No Subjects Found"
                message="No courses are registered for the selected semester."
              />
            </View>
          ) : null
        }
        renderItem={({ item: subj }) => (
          <View style={styles.column}>
            <SubjectCard subj={subj} palette={palette} onPress={openSyllabus} />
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
  termChip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  termChipText: {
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
  skeletonCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 15,
    gap: 9,
  },
  subjectCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  subjectTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  subjectName: {
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 20,
  },
  subjectCode: {
    fontSize: 12,
    marginTop: 3,
  },
  attPill: {
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  attPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 12.5,
    flex: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 9,
    marginTop: 2,
  },
  schemeText: {
    fontSize: 11.5,
  },
  syllabusLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  syllabusLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
