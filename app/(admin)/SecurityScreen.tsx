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

function formatDate(ts: any) {
  if (!ts) return "—"
  const d = ts._seconds ? new Date(ts._seconds * 1000) : new Date(ts)
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
}

export default function SecurityScreen() {
  const router = useRouter()
  const { colors, resolvedScheme } = useAppTheme()
  const s = useMemo(() => createStyles(colors), [colors])
  const [issues, setIssues] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [resolveModal, setResolveModal] = useState<string | null>(null)

  async function fetchIssues(silent = false) {
    try {
      if (!silent) setLoading(true)
      const token = await getToken()
      const res = await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}/admin/security-issues?_=${Date.now()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      setIssues(data.issues ?? [])
    } catch {}
    finally { setLoading(false) }
  }

function handleResolve(issueId: string) {
    setResolveModal(issueId)
  }

  async function executeResolve() {
    if (!resolveModal) return
    const issueId = resolveModal
    setResolveModal(null)
    try {
      setActionLoading(issueId)
      const token = await getToken()
      await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}/admin/resolve-security-issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ issueId, resolution: "Resolved by admin." }),
      })
      await fetchIssues(true)
    } catch {}
    finally { setActionLoading(null) }
  }

  useEffect(() => { fetchIssues() }, [])
  const open = issues.filter(i => i.status === "open")
  const resolved = issues.filter(i => i.status === "resolved")

  return (
    <View style={s.root}>
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.title}>Security Issues</Text>
        {open.length > 0 && <View style={s.headerBadge}><Text style={s.headerBadgeText}>{open.length}</Text></View>}
      </View>

      {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={[...open, ...resolved]}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await fetchIssues(true); setRefreshing(false) }} colors={[colors.accent]} tintColor={colors.accent} />}
          ListEmptyComponent={<View style={s.empty}><Ionicons name="shield-checkmark-outline" size={40} color={colors.textTertiary} /><Text style={s.emptyText}>No security issues</Text></View>}
       renderItem={({ item }) => {
            const isOpen = item.status === "open"
            const isExpanded = expanded === item.id
            return (
              <TouchableOpacity
                style={[s.card, isOpen && s.cardOpen]}
                activeOpacity={0.9}
                onPress={() => setExpanded(isExpanded ? null : item.id)}
              >
                <View style={s.cardTop}>
                  <View style={[s.iconWrap, { backgroundColor: isOpen ? colors.dangerSoft : colors.accentSoft }]}>
                    <Ionicons name={isOpen ? "warning" : "shield-checkmark"} size={20} color={isOpen ? colors.danger : colors.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{item.type ?? item.issueType ?? "Security Issue"}</Text>
                    <Text style={s.sub} numberOfLines={isExpanded ? undefined : 1}>
                      {item.description ?? "—"}
                    </Text>
                    <Text style={s.sub}>Reported: {formatDate(item.reportedAt)}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 6 }}>
                    <View style={[s.statusBadge, { backgroundColor: isOpen ? colors.dangerSoft : colors.accentSoft }]}>
                      <Text style={[s.statusText, { color: isOpen ? colors.danger : colors.accent }]}>{item.status}</Text>
                    </View>
                    <Ionicons name={isExpanded ? "chevron-up" : "chevron-down"} size={14} color={colors.textMuted} />
                  </View>
                </View>

                {isExpanded && (
                  <View style={s.detailBox}>
                    <View style={s.divider} />

                    {/* Reporter Info */}
                    <Text style={s.detailSectionTitle}>Reporter Details</Text>
                <View style={s.detailRow}>
                      <Ionicons name="person-outline" size={14} color={colors.textSecondary} />
                      <Text style={s.detailText}>{item.fullName ?? "—"}</Text>
                    </View>
                    <View style={s.detailRow}>
                      <Ionicons name="mail-outline" size={14} color={colors.textSecondary} />
                      <Text style={s.detailText}>{item.email ?? "—"}</Text>
                    </View>
                    <View style={s.detailRow}>
                      <Ionicons name="call-outline" size={14} color={colors.textSecondary} />
                      <Text style={s.detailText}>{item.phone ?? "No phone saved"}</Text>
                    </View>
                    <View style={s.detailRow}>
                      <Ionicons name="shield-outline" size={14} color={colors.textSecondary} />
                      <Text style={s.detailText}>Role: {item.role ?? "—"}</Text>
                    </View>

                    {/* Full Description */}
                    <Text style={[s.detailSectionTitle, { marginTop: 10 }]}>Full Description</Text>
                    <Text style={s.detailFull}>{item.description ?? "No description provided."}</Text>

                    {/* Resolution if resolved */}
                    {item.status === "resolved" && item.resolution && (
                      <>
                        <Text style={[s.detailSectionTitle, { marginTop: 10, color: colors.accent }]}>Resolution</Text>
                        <Text style={[s.detailFull, { color: colors.accent }]}>{item.resolution}</Text>
                        {item.resolvedAt && (
                          <Text style={s.sub}>Resolved: {formatDate(item.resolvedAt)}</Text>
                        )}
                      </>
                    )}
                  </View>
                )}

                {isOpen && (
                  <TouchableOpacity
                    style={[s.resolveBtn, { marginTop: isExpanded ? 12 : 0 }]}
                    onPress={() => handleResolve(item.id)}
                    disabled={actionLoading === item.id}
                  >
                    <Ionicons name="checkmark-circle" size={16} color={colors.white} />
                    <Text style={s.resolveBtnText}>{actionLoading === item.id ? "Resolving…" : "Mark Resolved"}</Text>
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            )
          }}
        />
      )}
<ConfirmModal
        visible={!!resolveModal}
        variant="confirm"
        title="Resolve Issue"
        message="Mark this security issue as resolved?"
        confirmText="Resolve"
        cancelText="Cancel"
        onCancel={() => setResolveModal(null)}
        onConfirm={executeResolve}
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
  card: { backgroundColor: c.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: c.border, shadowColor: c.shadow, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  cardOpen: { borderLeftWidth: 3, borderLeftColor: c.danger },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 10 },
  iconWrap: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  name: { fontSize: 14, fontWeight: "700", color: c.text },
  sub: { fontSize: 12, color: c.textSecondary, marginTop: 1 },
  statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  resolveBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.accent, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16, alignSelf: "flex-start" },
  resolveBtnText: { fontSize: 13, fontWeight: "700", color: c.white },
  resolution: { fontSize: 12, color: c.accent, fontStyle: "italic", marginTop: 6 },
  empty: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 14, fontWeight: "600", color: c.textMuted },
  detailBox: { marginTop: 4 },
  divider: { height: 1, backgroundColor: c.dividerLight, marginBottom: 12 },
  detailSectionTitle: { fontSize: 11, fontWeight: "800", color: c.textSecondary, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 8 },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  detailText: { fontSize: 13, color: c.text, flex: 1 },
  detailFull: { fontSize: 13, color: c.text, lineHeight: 20 },
})