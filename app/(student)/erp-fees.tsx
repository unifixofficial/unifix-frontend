import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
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
import { AppIcon } from "@/components/AppIcon";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import Toast from '@/components/Toast';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { isErpCacheFresh, loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';
import { ErpPdfMode, openOrShareErpPdf } from '@/utils/erpPdf';

type FeeStructure = {
  feeItemId: string;
  invoiceId: string;
  name: string;
  year: string;
  payable: number;
  paid: number;
  due: number;
  sponsorshipReceivable: number;
  sponsorshipReceived: number;
  concessionAmount: number;
  currency: string;
  isCurrent: boolean;
};

type FeeReceipt = {
  studentBillId: string;
  billNo: string;
  billDate: string | null;
  amount: number;
  paymentMode: string;
  referenceNo: string | null;
};

type FeesPayload = {
  totals: {
    payable: number;
    paid: number;
    due: number;
    finesCount: number;
    currency: string;
  };
  structures: FeeStructure[];
  receipts: FeeReceipt[];
};

type TransactionItem = {
  id: string;
  reference: string;
  amount: number;
  category: string;
  description: string | null;
  status: string;
  requestedAt: string | null;
};

function formatCurrency(amount: number, currency = 'INR') {
  const symbol = currency === 'INR' ? '₹' : `${currency} `;
  return `${symbol}${amount.toLocaleString('en-IN')}`;
}

export default memo(function ErpFeesScreen() {
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const [fees, setFees] = useState<FeesPayload | null>(() =>
    uid ? loadErpResourceCache<FeesPayload>(uid, 'fees')?.data ?? null : null
  );
  const [transactions, setTransactions] = useState<TransactionItem[]>(() =>
    uid ? loadErpResourceCache<TransactionItem[]>(uid, 'transactions')?.data ?? [] : []
  );
  const feesRef = useRef<FeesPayload | null>(fees);
  feesRef.current = fees;
  const [loading, setLoading] = useState(() => !fees);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloadingBillId, setDownloadingBillId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  }>({ visible: false, message: '', type: 'info' });

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh && !feesRef.current) setLoading(true);
      setError(null);
      const feesEntry = uid ? loadErpResourceCache<FeesPayload>(uid, 'fees') : null;
      // Fresh cache: skip the ERP round-trip. Pull-to-refresh (isRefresh) and
      // stale/missing cache still hit the upstream, exactly like the dashboard.
      if (!isRefresh && feesEntry?.data && isErpCacheFresh(feesEntry.savedAt)) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const [feesRes, txRes] = await Promise.all([
          erpAPI.getFees(isRefresh),
          erpAPI.getTransactions(isRefresh).catch(() => ({ transactions: null })),
        ]);
        const nextFees: FeesPayload | null = feesRes?.fees ?? null;
        if (nextFees) {
          setFees(nextFees);
          if (uid) saveErpResourceCache(uid, 'fees', nextFees);
        }
        if (Array.isArray(txRes?.transactions)) {
          setTransactions(txRes.transactions);
          if (uid) saveErpResourceCache(uid, 'transactions', txRes.transactions);
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        if (feesRef.current) {
          setToast({
            visible: true,
            message: err?.message || 'Unable to sync fresh fee data. Showing saved records.',
            type: 'warning',
          });
        } else {
          setError(err?.message || 'Unable to load fee details.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleErpSessionExpired, uid]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const handleOpenReceipt = useCallback(
    async (bill: FeeReceipt, mode: ErpPdfMode = 'view') => {
      if (downloadingBillId) return;
      setDownloadingBillId(`${bill.studentBillId}:${mode}`);
      setDownloadProgress(0);
      try {
        const safeName = bill.billNo.replace(/[^a-zA-Z0-9_-]/g, '_');
        const result = await openOrShareErpPdf({
          getAuthContext: () => erpAPI.getReceiptAuthContext(bill.studentBillId, bill.billNo),
          fileName: `VCET_${safeName}.pdf`,
          mode,
          onProgress: setDownloadProgress,
          onSessionExpired: () => handleErpSessionExpired(),
        });
        if (!result.ok && result.message) {
          setToast({
            visible: true,
            message: result.message,
            type: result.noViewer ? 'warning' : 'info',
          });
        } else if (result.ok && mode === 'download') {
          setToast({
            visible: true,
            message: 'Receipt PDF saved to Downloads.',
            type: 'success',
          });
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        setToast({
          visible: true,
          message: err?.message || 'Could not download receipt PDF.',
          type: 'error',
        });
      } finally {
        setDownloadingBillId(null);
        setDownloadProgress(null);
      }
    },
    [downloadingBillId, handleErpSessionExpired]
  );

  const colorMode = palette.isDark ? 'dark' : 'light';

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.card}
      />

      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onHide={() => setToast((prev) => ({ ...prev, visible: false }))}
      />

      <ErpHeader
        title="Fees & Receipts"
        subtitle="Structures, payments & receipts"
        onBack={handleBack}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData(true);
            }}
            colors={[palette.accent]}
            tintColor={palette.accent}
          />
        }
      >
        <View style={styles.column}>
          {loading ? (
            <View style={{ gap: 12 }}>
              {[0, 1, 2].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border, gap: 10 },
                  ]}
                >
                  <Skeleton colorMode={colorMode} width="60%" height={18} radius={6} />
                  <Skeleton colorMode={colorMode} width="85%" height={13} radius={5} />
                </View>
              ))}
            </View>
          ) : error ? (
            <ErpStateView
              icon="alert-circle-outline"
              title="Unable to Load Fee Records"
              message={error}
              tone="error"
              actionLabel="Retry"
              onAction={() => loadData(false)}
            />
          ) : !fees ? (
            <ErpStateView
              icon="card-outline"
              title="No Fee Records"
              message="No fee records were found for your ERP account."
            />
          ) : (
            <View style={{ gap: 16 }}>
              {/* Totals Summary */}
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.summaryTitle, { color: palette.subtext }]}>
                  TOTAL BALANCE DUE
                </Text>
                <Text
                  style={[
                    styles.summaryAmount,
                    { color: fees.totals.due > 0 ? palette.warning : palette.good },
                  ]}
                >
                  {formatCurrency(fees.totals.due, fees.totals.currency)}
                </Text>

                <View style={[styles.totalsRow, { borderTopColor: palette.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.totalLabel, { color: palette.subtext }]}>Total Payable</Text>
                    <Text style={[styles.totalValue, { color: palette.text }]}>
                      {formatCurrency(fees.totals.payable, fees.totals.currency)}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.totalLabel, { color: palette.subtext }]}>Total Paid</Text>
                    <Text style={[styles.totalValue, { color: palette.good }]}>
                      {formatCurrency(fees.totals.paid, fees.totals.currency)}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Fee Structures */}
              {fees.structures.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.sectionLabel, { color: palette.subtext }]}>
                    FEE STRUCTURES
                  </Text>
                  {fees.structures.map((st, idx) => (
                    <View
                      key={`${st.feeItemId}-${idx}`}
                      style={[
                        styles.card,
                        { backgroundColor: palette.card, borderColor: palette.border, gap: 8 },
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={[styles.itemTitle, { color: palette.text }]}>{st.name}</Text>
                          <Text style={[styles.itemSub, { color: palette.subtext }]}>
                            Academic Year {st.year}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.badge,
                            {
                              backgroundColor:
                                st.due === 0 ? palette.goodSoft : palette.warningSoft,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgeText,
                              { color: st.due === 0 ? palette.good : palette.warning },
                            ]}
                          >
                            {st.due === 0 ? 'Paid' : `Due ${formatCurrency(st.due, st.currency)}`}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.metaBar, { borderTopColor: palette.border }]}>
                        <Text style={[styles.metaText, { color: palette.subtext }]}>
                          Payable: {formatCurrency(st.payable, st.currency)}
                        </Text>
                        <Text style={[styles.metaText, { color: palette.subtext }]}>
                          Paid: {formatCurrency(st.paid, st.currency)}
                        </Text>
                      </View>
                      {st.sponsorshipReceivable > 0 && (
                        <Text style={[styles.metaText, { color: palette.muted }]}>
                          Scholarship / Govt Liability:{' '}
                          {formatCurrency(st.sponsorshipReceivable, st.currency)} (Received{' '}
                          {formatCurrency(st.sponsorshipReceived, st.currency)})
                        </Text>
                      )}
                    </View>
                  ))}
                </View>
              )}

              {/* Receipts */}
              <View style={{ gap: 8 }}>
                <Text style={[styles.sectionLabel, { color: palette.subtext }]}>
                  OFFICIAL FEE RECEIPTS
                </Text>
                {fees.receipts.length === 0 ? (
                  <View
                    style={[
                      styles.emptyCompact,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.itemSub, { color: palette.subtext }]}>
                      No generated fee receipts available.
                    </Text>
                  </View>
                ) : (
                  fees.receipts.map((rcpt) => {
                    const isViewing = downloadingBillId === `${rcpt.studentBillId}:view`;
                    const isDownloading = downloadingBillId === `${rcpt.studentBillId}:download`;
                    const pctLabel =
                      downloadProgress !== null && downloadProgress > 0 && downloadProgress < 100
                        ? ` ${downloadProgress}%`
                        : '';
                    return (
                      <View
                        key={rcpt.studentBillId}
                        style={[
                          styles.card,
                          { backgroundColor: palette.card, borderColor: palette.border, gap: 10 },
                        ]}
                      >
                        <View style={styles.rowBetween}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.itemTitle, { color: palette.text }]}>
                              {rcpt.billNo}
                            </Text>
                            <Text style={[styles.itemSub, { color: palette.subtext }]}>
                              {[rcpt.billDate, rcpt.paymentMode].filter(Boolean).join(' • ')}
                            </Text>
                          </View>
                          <Text style={[styles.amountText, { color: palette.text }]}>
                            {formatCurrency(rcpt.amount, fees.totals.currency)}
                          </Text>
                        </View>

                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <TouchableOpacity
                            style={[
                              styles.pdfBtn,
                              {
                                flex: 1,
                                backgroundColor: palette.accentSoft,
                                borderColor: palette.accentBorder,
                              },
                            ]}
                            onPress={() => handleOpenReceipt(rcpt, 'view')}
                            disabled={Boolean(downloadingBillId)}
                            activeOpacity={0.8}
                          >
                            {isViewing ? (
                              <ActivityIndicator
                                size="small"
                                color={palette.accent}
                                style={styles.btnSpinner}
                              />
                            ) : (
                              <AppIcon
                                name="document-attach-outline"
                                size={16}
                                color={palette.accent}
                                style={{ flexShrink: 0 }}
                              />
                            )}
                            <Text
                              style={[
                                styles.pdfBtnText,
                                { color: palette.accent },
                                isViewing && styles.pdfBtnTextCompact,
                              ]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.85}
                            >
                              {isViewing ? `Opening${pctLabel}` : 'View PDF'}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[
                              styles.pdfBtn,
                              {
                                flex: 1,
                                backgroundColor: palette.card,
                                borderColor: palette.border,
                              },
                            ]}
                            onPress={() => handleOpenReceipt(rcpt, 'download')}
                            disabled={Boolean(downloadingBillId)}
                            activeOpacity={0.8}
                          >
                            {isDownloading ? (
                              <ActivityIndicator
                                size="small"
                                color={palette.text}
                                style={styles.btnSpinner}
                              />
                            ) : (
                              <AppIcon
                                name="download-outline"
                                size={16}
                                color={palette.text}
                                style={{ flexShrink: 0 }}
                              />
                            )}
                            <Text
                              style={[
                                styles.pdfBtnText,
                                { color: palette.text },
                                isDownloading && styles.pdfBtnTextCompact,
                              ]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.85}
                            >
                              {isDownloading ? `Saving${pctLabel}` : 'Download'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>

              {/* Online Payment History */}
              {transactions.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.sectionLabel, { color: palette.subtext }]}>
                    ONLINE PAYMENT HISTORY
                  </Text>
                  <View
                    style={[
                      styles.groupedCard,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    {transactions.map((tx, idx) => {
                      const ok = tx.status.toLowerCase() === 'success';
                      return (
                        <View
                          key={`${tx.id}-${idx}`}
                          style={[
                            styles.txRow,
                            idx < transactions.length - 1 && {
                              borderBottomWidth: 1,
                              borderBottomColor: palette.border,
                            },
                          ]}
                        >
                          <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={[styles.itemTitle, { color: palette.text }]}>
                              {formatCurrency(tx.amount, fees.totals.currency)} • {tx.category}
                            </Text>
                            <Text style={[styles.itemSub, { color: palette.subtext }]}>
                              {tx.reference}
                              {tx.requestedAt ? ` • ${tx.requestedAt}` : ''}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.badge,
                              { backgroundColor: ok ? palette.goodSoft : palette.dangerSoft },
                            ]}
                          >
                            <Text
                              style={[
                                styles.badgeText,
                                { color: ok ? palette.good : palette.danger },
                              ]}
                            >
                              {tx.status}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>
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
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 15,
  },
  summaryTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  summaryAmount: {
    fontSize: 26,
    fontWeight: '800',
    marginTop: 4,
  },
  totalsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    marginTop: 12,
    paddingTop: 12,
  },
  totalLabel: {
    fontSize: 12,
  },
  totalValue: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginLeft: 2,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemSub: {
    fontSize: 12,
    marginTop: 2,
  },
  badge: {
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  metaBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 8,
  },
  metaText: {
    fontSize: 12,
  },
  amountText: {
    fontSize: 15,
    fontWeight: '800',
  },
  pdfBtn: {
    height: 42,
    minWidth: 0,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  btnSpinner: {
    transform: [{ scale: 0.8 }],
    flexShrink: 0,
  },
  pdfBtnText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  pdfBtnTextCompact: {
    fontSize: 12.5,
  },
  groupedCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
  },
  emptyCompact: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
});
