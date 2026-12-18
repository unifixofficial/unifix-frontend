import { Ionicons } from "@expo/vector-icons"
import { useRouter } from "expo-router"
import { useEffect, useMemo, useState } from "react"
import { useAppTheme, ThemeColors } from "@/theme"
import { ActivityIndicator, FlatList, Image, Modal, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native"
import { getValidAccessToken } from "@/utils/secureAuth"

async function getToken() {
const token = await getValidAccessToken()
  if (!token) throw new Error("Not authenticated")
  return token
}
export default function IdCardsScreen() {
  const router = useRouter()
  const { colors, resolvedScheme } = useAppTheme()
  const s = useMemo(() => createStyles(colors), [colors])
  const [requests, setRequests] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [zoomImage, setZoomImage] = useState<string | null>(null)

  async function fetchRequests(silent = false) {
    try {
      if (!silent) setLoading(true)
      const token = await getToken()
      const res = await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}/admin/idcard-requests?_=${Date.now()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      setRequests(data.requests ?? [])
    } catch {}
    finally { setLoading(false) }
  }

  async function handleAction(requestId: string, action: "approve" | "reject") {
    try {
      setActionLoading(requestId)
      const token = await getToken()
      const endpoint = action === "approve" ? "/admin/approve-idcard" : "/admin/reject-idcard"
      const body: any = { requestId }
      if (action === "reject") body.reason = "Rejected by admin."
      await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      })
      await fetchRequests(true)
    } catch {}
    finally { setActionLoading(null) }
  }

  useEffect(() => { fetchRequests() }, [])
  const pending = requests.filter(r => r.status === "pending")
  const processed = requests.filter(r => r.status !== "pending")

 return (
    <View style={s.root}>
      <Modal visible={!!zoomImage} transparent animationType="fade" onRequestClose={() => setZoomImage(null)}>
        <View style={s.zoomOverlay}>
          <TouchableOpacity style={s.zoomClose} onPress={() => setZoomImage(null)}>
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          <ScrollView maximumZoomScale={5} minimumZoomScale={1} centerContent contentContainerStyle={s.zoomScroll}>
            {zoomImage && <Image source={{ uri: zoomImage }} style={s.zoomImage} resizeMode="contain" />}
          </ScrollView>
        </View>
      </Modal>
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.title}>ID Card Requests</Text>
        {pending.length > 0 && <View style={s.headerBadge}><Text style={s.headerBadgeText}>{pending.length}</Text></View>}
      </View>

      {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={[...pending, ...processed]}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await fetchRequests(true); setRefreshing(false) }} colors={[colors.accent]} tintColor={colors.accent} />}
          ListEmptyComponent={<View style={s.empty}><Ionicons name="card-outline" size={40} color={colors.textTertiary} /><Text style={s.emptyText}>No ID card requests</Text></View>}
          renderItem={({ item }) => (
            <View style={[s.card, item.status === "pending" && s.cardPending]}>
              <View style={s.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{item.fullName}</Text>
                  <Text style={s.sub}>{item.email}</Text>
                  <Text style={s.sub}>Role: {item.role}</Text>
                </View>
                <View style={[s.statusBadge, { backgroundColor: item.status === "pending" ? colors.warningSoft : item.status === "approved" ? colors.accentSoft : colors.dangerSoft }]}>
                  <Text style={[s.statusText, { color: item.status === "pending" ? colors.warning : item.status === "approved" ? colors.accent : colors.danger }]}>{item.status}</Text>
                </View>
              </View>
            {item.newIdCardUrl && (
                <TouchableOpacity onPress={() => setZoomImage(item.newIdCardUrl)} activeOpacity={0.85} style={{ marginBottom: 12 }}>
                  <Image source={{ uri: item.newIdCardUrl }} style={s.idImage} resizeMode="cover" />
                  <View style={s.tapHint}>
                    <Ionicons name="expand-outline" size={12} color="#fff" />
                    <Text style={s.tapHintText}>Tap to zoom</Text>
                  </View>
                </TouchableOpacity>
              )}
              {item.status === "pending" && (
                <View style={s.actions}>
                  <TouchableOpacity style={s.rejectBtn} onPress={() => handleAction(item.id, "reject")} disabled={actionLoading === item.id}>
                    <Text style={s.rejectBtnText}>{actionLoading === item.id ? "…" : "Reject"}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.approveBtn} onPress={() => handleAction(item.id, "approve")} disabled={actionLoading === item.id}>
                    <Text style={s.approveBtnText}>{actionLoading === item.id ? "…" : "Approve"}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        />
      )}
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
  cardPending: { borderLeftWidth: 3, borderLeftColor: c.warning },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 10 },
  name: { fontSize: 14, fontWeight: "700", color: c.text },
  sub: { fontSize: 12, color: c.textSecondary, marginTop: 1 },
  statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  idImage: { width: "100%", height: 160, borderRadius: 10, marginBottom: 12 },
  actions: { flexDirection: "row", gap: 10 },
  rejectBtn: { flex: 1, backgroundColor: c.dangerSoft, borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  rejectBtnText: { fontSize: 13, fontWeight: "700", color: c.danger },
  approveBtn: { flex: 1, backgroundColor: c.accent, borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  approveBtnText: { fontSize: 13, fontWeight: "700", color: c.white },
  empty: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 14, fontWeight: "600", color: c.textMuted },
  tapHint: { flexDirection: "row", alignItems: "center", gap: 4, position: "absolute", bottom: 6, right: 6, backgroundColor: "rgba(0,0,0,0.45)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  tapHintText: { fontSize: 10, color: "#fff", fontWeight: "600" },
  zoomOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.95)", justifyContent: "center" },
  zoomClose: { position: "absolute", top: 52, right: 20, zIndex: 10, padding: 8 },
  zoomScroll: { flex: 1, justifyContent: "center", alignItems: "center" },
  zoomImage: { width: 380, height: 600 },
})