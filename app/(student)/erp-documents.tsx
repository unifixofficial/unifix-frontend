import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import Toast from '@/components/Toast';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';
import { openOrShareErpPdf, promptPdfRetry } from '@/utils/erpPdf';

type DocumentItem = {
  id: string;
  title: string;
  category: string;
  documentType: string;
  academicYear: string;
  termName: string;
  status: string;
  date: string;
  fileName: string;
  mimeType: string;
  source: 'dms' | 'office';
  downloadable: boolean;
  downloadParams: {
    source: 'dms' | 'office';
    id: string;
    type?: string;
    name?: string;
  } | null;
  sizeLabel: string;
};

type DocumentFolder = {
  id: string;
  name: string;
  parentId: string;
  isShared: boolean;
};

type DocumentsPayload = {
  categoryId: string;
  categories: { id: string; name: string; count: number }[];
  academicYears: string[];
  documents: DocumentItem[];
  folders: DocumentFolder[];
  officeDocTypes: { id: string; name: string; amount: number }[];
  summary: {
    totalDocuments: number;
    officeRequestsCount: number;
    dmsFilesCount: number;
    sharedFilesCount: number;
    foldersCount: number;
  };
  lastSyncedAt?: string;
};

export default memo(function ErpDocumentsScreen() {
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const [categoryId, setCategoryId] = useState('0');
  const [data, setData] = useState<DocumentsPayload | null>(() =>
    uid ? loadErpResourceCache<DocumentsPayload>(uid, 'documents:0')?.data ?? null : null
  );
  const dataRef = useRef<DocumentsPayload | null>(data);
  dataRef.current = data;

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [loading, setLoading] = useState(() => !data);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyDocKey, setBusyDocKey] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  }>({ visible: false, message: '', type: 'info' });

  const loadData = useCallback(
    async (catId = categoryId, isRefresh = false) => {
      if (!isRefresh && !dataRef.current) setLoading(true);
      setError(null);
      try {
        const res = await erpAPI.getDocuments(catId, isRefresh);
        const next: DocumentsPayload | null = res?.documents ?? null;
        if (next) {
          setData(next);
          if (uid) saveErpResourceCache(uid, `documents:${catId}`, next);
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        setError(err?.message || 'Unable to load academic documents from VCET ERP.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [categoryId, handleErpSessionExpired, uid]
  );

  useEffect(() => {
    loadData(categoryId, false);
  }, [categoryId, loadData]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadData(categoryId, true);
  }, [categoryId, loadData]);

  const filteredDocuments = useMemo(() => {
    const docs = data?.documents ?? [];
    return docs.filter((doc) => {
      const catOk = selectedCategory === 'All' || doc.category === selectedCategory;
      const yearOk = selectedYear === 'All' || doc.academicYear === selectedYear;
      return catOk && yearOk;
    });
  }, [data?.documents, selectedCategory, selectedYear]);

  const handleFileAction = useCallback(
    async (doc: DocumentItem, mode: 'view' | 'download' | 'share') => {
      if (!doc.downloadable || !doc.downloadParams || busyDocKey) return;
      const key = `${doc.id}:${mode}`;
      setBusyDocKey(key);
      setDownloadProgress(0);
      try {
        const params = doc.downloadParams;
        const result = await openOrShareErpPdf({
          getAuthContext: () => erpAPI.getDocumentDownloadAuthContext(params),
          fileName: doc.fileName || `${doc.title}.pdf`,
          mode,
          onProgress: setDownloadProgress,
          onSessionExpired: () => handleErpSessionExpired(),
        });
        if (!result.ok && result.message && !result.noViewer) {
          setToast({ visible: true, message: result.message, type: 'info' });
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        const msg = err?.message || 'Could not open document.';
        setToast({ visible: true, message: msg, type: 'error' });
        promptPdfRetry('Document PDF Error', msg, () => {
          handleFileAction(doc, mode);
        });
      } finally {
        setBusyDocKey(null);
        setDownloadProgress(null);
      }
    },
    [busyDocKey, handleErpSessionExpired]
  );

  const colorMode = palette.isDark ? 'dark' : 'light';

  return (
    <View style={[styles.root, { backgroundColor: palette.bg, paddingTop: insets.top }]}>
      <StatusBar barStyle={palette.isDark ? 'light-content' : 'dark-content'} />
      <ErpHeader
        title="Academic Documents"
        subtitle="Office requests & DMS files"
        onBack={handleBack}
      />

      {loading && !data ? (
        <View style={styles.skeletonWrap}>
          <Skeleton colorMode={colorMode} width="100%" height={84} radius={16} />
          <Skeleton colorMode={colorMode} width="100%" height={44} radius={12} />
          <Skeleton colorMode={colorMode} width="100%" height={110} radius={16} />
        </View>
      ) : error && !data ? (
        <ErpStateView
          icon="cloud-offline-outline"
          title="Could not load documents"
          message={error}
          actionLabel="Retry"
          onAction={() => loadData(categoryId, true)}
        />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 28 }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={palette.accent}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Summary Card */}
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.summaryCol}>
              <Text style={[styles.summaryNum, { color: palette.text }]}>
                {data?.summary.totalDocuments ?? 0}
              </Text>
              <Text style={[styles.summaryLbl, { color: palette.textSecondary }]}>Total</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: palette.border }]} />
            <View style={styles.summaryCol}>
              <Text style={[styles.summaryNum, { color: palette.accent }]}>
                {data?.summary.officeRequestsCount ?? 0}
              </Text>
              <Text style={[styles.summaryLbl, { color: palette.textSecondary }]}>Office</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: palette.border }]} />
            <View style={styles.summaryCol}>
              <Text style={[styles.summaryNum, { color: palette.success }]}>
                {data?.summary.dmsFilesCount ?? 0}
              </Text>
              <Text style={[styles.summaryLbl, { color: palette.textSecondary }]}>My Files</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: palette.border }]} />
            <View style={styles.summaryCol}>
              <Text style={[styles.summaryNum, { color: palette.text }]}>
                {data?.summary.sharedFilesCount ?? 0}
              </Text>
              <Text style={[styles.summaryLbl, { color: palette.textSecondary }]}>Shared</Text>
            </View>
          </View>

          {/* Category Filter Chips */}
          {(data?.categories?.length ?? 0) > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {data!.categories.map((cat) => {
                const active = selectedCategory === cat.name;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => setSelectedCategory(cat.name)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.accent : palette.surface,
                        borderColor: active ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? '#FFFFFF' : palette.textSecondary },
                      ]}
                    >
                      {cat.name} ({cat.count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Academic Year Filter Chips */}
          {(data?.academicYears?.length ?? 0) > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {data!.academicYears.map((yr) => {
                const active = selectedYear === yr;
                return (
                  <TouchableOpacity
                    key={yr}
                    onPress={() => setSelectedYear(yr)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.accentSoft : palette.surface,
                        borderColor: active ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? palette.accent : palette.textSecondary },
                      ]}
                    >
                      {yr === 'All' ? 'All Years' : yr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* DMS Folders */}
          {categoryId !== '0' && (
            <TouchableOpacity
              onPress={() => setCategoryId('0')}
              style={[
                styles.backFolderBtn,
                { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
              ]}
            >
              <Ionicons name="arrow-back-outline" size={16} color={palette.accent} />
              <Text style={[styles.backFolderText, { color: palette.accent }]}>
                Back to Root Folder
              </Text>
            </TouchableOpacity>
          )}

          {(data?.folders?.length ?? 0) > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>FOLDERS</Text>
              {data!.folders.map((folder) => (
                <TouchableOpacity
                  key={folder.id}
                  onPress={() => setCategoryId(folder.id)}
                  style={[
                    styles.folderCard,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.folderLeft}>
                    <Ionicons name="folder-outline" size={20} color={palette.accent} />
                    <Text style={[styles.folderName, { color: palette.text }]}>{folder.name}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={palette.textSecondary} />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Document List */}
          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>DOCUMENTS</Text>
          {filteredDocuments.length === 0 ? (
            <ErpStateView
              icon="folder-open-outline"
              title="No documents available"
              message="No official office document letters or DMS files are currently uploaded for your account on VCET ERP."
              actionLabel="Refresh"
              onAction={handleRefresh}
            />
          ) : (
            filteredDocuments.map((doc) => {
              const isViewing = busyDocKey === `${doc.id}:view`;
              const isDownloading = busyDocKey === `${doc.id}:download`;
              const isSharing = busyDocKey === `${doc.id}:share`;
              const pctLabel =
                downloadProgress !== null && downloadProgress > 0 && downloadProgress < 100
                  ? ` (${downloadProgress}%)`
                  : '';
              return (
                <View
                  key={`${doc.source}:${doc.id}`}
                  style={[
                    styles.docCard,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.docHeader}>
                    <View style={styles.docTitleWrap}>
                      <Text style={[styles.docTitle, { color: palette.text }]}>{doc.title}</Text>
                      <Text style={[styles.docMeta, { color: palette.textSecondary }]}>
                        {doc.category}
                        {doc.academicYear && doc.academicYear !== 'General'
                          ? ` · ${doc.academicYear}`
                          : ''}
                        {doc.date ? ` · ${doc.date}` : ''}
                      </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: palette.accentSoft }]}>
                      <Text style={[styles.badgeText, { color: palette.accent }]}>
                        {doc.status}
                      </Text>
                    </View>
                  </View>

                  {doc.downloadable && (
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        onPress={() => handleFileAction(doc, 'view')}
                        disabled={Boolean(busyDocKey)}
                        style={[
                          styles.actionBtn,
                          {
                            backgroundColor: palette.accentSoft,
                            borderColor: palette.accent,
                          },
                        ]}
                      >
                        {isViewing ? (
                          <ActivityIndicator size="small" color={palette.accent} />
                        ) : (
                          <Ionicons name="document-text-outline" size={16} color={palette.accent} />
                        )}
                        <Text style={[styles.actionBtnText, { color: palette.accent }]}>
                          {isViewing ? `Opening${pctLabel}...` : 'View PDF'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => handleFileAction(doc, 'download')}
                        disabled={Boolean(busyDocKey)}
                        style={[
                          styles.actionBtn,
                          {
                            backgroundColor: palette.surfaceSubtle,
                            borderColor: palette.border,
                          },
                        ]}
                      >
                        {isDownloading ? (
                          <ActivityIndicator size="small" color={palette.text} />
                        ) : (
                          <Ionicons name="download-outline" size={16} color={palette.text} />
                        )}
                        <Text style={[styles.actionBtnText, { color: palette.text }]}>
                          {isDownloading ? `Saving${pctLabel}...` : 'Download'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => handleFileAction(doc, 'share')}
                        disabled={Boolean(busyDocKey)}
                        style={[
                          styles.shareBtn,
                          {
                            backgroundColor: palette.surfaceSubtle,
                            borderColor: palette.border,
                          },
                        ]}
                      >
                        {isSharing ? (
                          <ActivityIndicator size="small" color={palette.text} />
                        ) : (
                          <Ionicons name="share-outline" size={16} color={palette.text} />
                        )}
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onHide={() => setToast((t) => ({ ...t, visible: false }))}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  skeletonWrap: { padding: 16, gap: 12 },
  scroll: { padding: 16, gap: 12 },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  summaryCol: { flex: 1, alignItems: 'center', gap: 2 },
  summaryNum: { fontSize: 18, fontWeight: '700' },
  summaryLbl: { fontSize: 11, fontWeight: '600' },
  divider: { width: 1, height: 28 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  section: { gap: 8 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginTop: 4,
  },
  backFolderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  backFolderText: { fontSize: 13, fontWeight: '600' },
  folderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  folderLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  folderName: { fontSize: 14, fontWeight: '600' },
  docCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  docHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  docTitleWrap: { flex: 1, gap: 4 },
  docTitle: { fontSize: 15, fontWeight: '700' },
  docMeta: { fontSize: 12 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionBtnText: { fontSize: 13, fontWeight: '600' },
  shareBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
});
