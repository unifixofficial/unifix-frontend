import { Ionicons } from "@expo/vector-icons"
import { useRouter } from "expo-router"
import { useEffect, useMemo, useState } from "react"
import { useAppTheme, ThemeColors } from "@/theme"
import { ActivityIndicator, FlatList, RefreshControl, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native"
import { getValidAccessToken } from "@/utils/secureAuth"
import ConfirmModal from "@/components/ConfirmModal"

async function getToken() {
 const token = await getValidAccessToken()
  if (!token) throw new Error("Not authenticated")
  return token
}

export default function DeletionsScreen() {
  const router = useRouter()
  const { colors, resolvedScheme } = useAppTheme()
  const s = useMemo(() => createStyles(colors), [colors])
  const [data, setData] = useState<{ staffRequests: any[]; userDeletions: any[] }>({ staffRequests: [], userDeletions: [] })
  const [tab, setTab] = useState<"pending" | "logs">("pending")
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [confirmModal, setConfirmModal] = useState<{ visible: boolean; requestId: string; action: "approve" | "reject" } | null>(null)

  async function fetchData(silent = false) {
    try {
      if (!silent) setLoading(true)
      const token = await getToken()
      const res = await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}/admin/deletion-requests?_=${Date.now()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const result = await res.json()
      setData({ staffRequests: result.staffRequests ?? [], userDeletions: result.userDeletions ?? [] })
    } catch {}
    finally { setLoading(false) }
  }

function handleAction(requestId: string, action: "approve" | "reject") {
    setConfirmModal({ visible: true, requestId, action })
  }

  async function executeAction() {
    if (!confirmModal) return
    const { requestId, action } = confirmModal
    setConfirmModal(null)
    try {
      setActionLoading(requestId)
      const token = await getToken()
      const endpoint = action === "approve" ? "/admin/approve-deletion" : "/admin/reject-deletion"
      await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ requestId, reason: "Processed by admin." }),
      })
      await fetchData(true)
    } catch {}
    finally { setActionLoading(null) }
  }

  useEffect(() => { fetchData() }, [])
  const pending = data.staffRequests.filter(r => r.status === "pending")

  return (
    <View style={s.root}>
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.title}>Deletion Requests</Text>
        {pending.length > 0 && <View style={s.headerBadge}><Text style={s.headerBadgeText}>{pending.length}</Text></View>}
      </View>

      <View style={s.tabs}>
        {([{ key: "pending", label: "Pending" }, { key: "logs", label: "Deletion Logs" }] as const).map(t => (
          <TouchableOpacity key={t.key} style={[s.tab, tab === t.key && s.tabActive]} onPress={() => setTab(t.key)}>
            <Text style={[s.tabText, tab === t.key && s.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={tab === "pending" ? data.staffRequests.filter(r => r.status === "pending") : data.userDeletions}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await fetchData(true); setRefreshing(false) }} colors={[colors.accent]} tintColor={colors.accent} />}
          ListEmptyComponent={<View style={s.empty}><Ionicons name="trash-outline" size={40} color={colors.textTertiary} /><Text style={s.emptyText}>No {tab === "pending" ? "pending requests" : "deletion logs"}</Text></View>}
 renderItem={({ item }) => {
            const dateTs = item.requestedAt ?? item.deletedAt ?? null
            const dateStr = dateTs?._seconds
              ? new Date(dateTs._seconds * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
              : "—"
            return (
              <View style={[s.card, tab === "pending" && s.cardPending]}>
                <View style={s.cardTopRow}>
                  <View style={s.avatarSmall}>
                    <Text style={s.avatarSmallText}>{item.fullName?.[0]?.toUpperCase() ?? "U"}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{item.fullName ?? item.uid}</Text>
                    <Text style={s.sub}>{item.email ?? "—"}</Text>
                  </View>
                  <View style={[s.rolePill, { backgroundColor: tab === "pending" ? colors.dangerSoft : colors.surfaceAlt }]}>
                    <Text style={[s.rolePillText, { color: tab === "pending" ? colors.danger : colors.textSecondary }]}>
                      {item.role ?? "—"}
                    </Text>
                  </View>
                </View>

                <View style={s.metaRow}>
                  <Ionicons name="time-outline" size={13} color={colors.textMuted} />
                  <Text style={s.metaText}>
                    {tab === "pending" ? "Requested" : "Deleted"}: {dateStr}
                  </Text>
                </View>

                {item.designation && (
                  <View style={s.metaRow}>
                    <Ionicons name="briefcase-outline" size={13} color={colors.textMuted} />
                    <Text style={s.metaText}>Designation: {item.designation}</Text>
                  </View>
                )}

                {item.reason && (
                  <View style={s.metaRow}>
                    <Ionicons name="alert-circle-outline" size={13} color={colors.danger} />
                    <Text style={[s.metaText, { color: colors.danger }]}>Reason: {item.reason}</Text>
                  </View>
                )}

                {tab === "pending" && (
                  <View style={s.actions}>
                    <TouchableOpacity style={s.rejectBtn} onPress={() => handleAction(item.id, "reject")} disabled={actionLoading === item.id}>
                      <Text style={s.rejectBtnText}>{actionLoading === item.id ? "…" : "Reject"}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.approveBtn} onPress={() => handleAction(item.id, "approve")} disabled={actionLoading === item.id}>
                      <Ionicons name="trash-outline" size={14} color={colors.white} />
                      <Text style={s.approveBtnText}>{actionLoading === item.id ? "…" : "Approve & Delete"}</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {tab === "logs" && (
                  <View style={s.deletedBadge}>
                    <Ionicons name="checkmark-circle" size={13} color={colors.accent} />
                    <Text style={s.deletedBadgeText}>Account Deleted</Text>
                  </View>
                )}
              </View>
            )
          }}
        />
)}
      <ConfirmModal
        visible={!!confirmModal?.visible}
        variant="confirm"
        destructive
        title={confirmModal?.action === "approve" ? "Approve Deletion" : "Reject Deletion"}
        message={confirmModal?.action === "approve" ? "This will permanently delete the account. Continue?" : "Reject this deletion request?"}
        confirmText={confirmModal?.action === "approve" ? "Delete" : "Reject"}
        cancelText="Cancel"
        onCancel={() => setConfirmModal(null)}
        onConfirm={executeAction}
      />
    </View>
  )
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 52, paddingHorizontal: 16, paddingBottom: 16, backgroundColor: c.bg },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.surfaceAlt, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "800", color: c.text, flex: 1 },
  headerBadge: { backgroundColor: c.danger, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  headerBadgeText: { fontSize: 12, fontWeight: "800", color: c.white },
  tabs: { flexDirection: "row", paddingHorizontal: 16, gap: 8, marginBottom: 4 },
  tab: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20, backgroundColor: c.surfaceAlt },
  tabActive: { backgroundColor: c.accent },
  tabText: { fontSize: 13, fontWeight: "600", color: c.textSecondary },
  tabTextActive: { color: c.white },
  card: { backgroundColor: c.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: c.border, shadowColor: c.shadow, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  cardPending: { borderLeftWidth: 3, borderLeftColor: c.danger },
  name: { fontSize: 14, fontWeight: "700", color: c.text, marginBottom: 2 },
  sub: { fontSize: 12, color: c.textSecondary, marginTop: 1 },
  reason: { fontSize: 12, color: c.danger, marginTop: 6, fontStyle: "italic" },
  actions: { flexDirection: "row", gap: 10, marginTop: 12 },
  rejectBtn: { flex: 1, backgroundColor: c.surfaceAlt, borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  rejectBtnText: { fontSize: 13, fontWeight: "700", color: c.textSecondary },
  approveBtnText: { fontSize: 13, fontWeight: "700", color: c.white },
  empty: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 14, fontWeight: "600", color: c.textMuted },
  cardTopRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  avatarSmall: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" },
  avatarSmallText: { fontSize: 16, fontWeight: "800", color: c.accent },
  rolePill: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  rolePillText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 5 },
  metaText: { fontSize: 12, color: c.textSecondary },
  approveBtn: { flex: 1, backgroundColor: c.danger, borderRadius: 10, paddingVertical: 10, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 6 },
  deletedBadge: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, backgroundColor: c.accentSoft, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, alignSelf: "flex-start" },
  deletedBadgeText: { fontSize: 12, fontWeight: "700", color: c.accent },
})