import { AppIcon } from "@/components/AppIcon";
import { Image as ExpoImage } from "expo-image";
import { useRouter } from "expo-router"
import { memo, useCallback, useEffect, useMemo, useState } from "react"
import { useAppTheme, ThemeColors } from "@/theme"
import { ActivityIndicator, FlatList, Image, Modal, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native"
import { apiGet } from "@/services/api"


/** Memoized row: only the toggled row re-renders on expand/collapse. */
const UserRow = memo(function UserRow({
  item,
  expanded,
  s,
  colors,
  roleColor,
  roleBg,
  onToggle,
  onZoom,
}: {
  item: any
  expanded: boolean
  s: ReturnType<typeof createStyles>
  colors: ThemeColors
  roleColor: Record<string, string>
  roleBg: Record<string, string>
  onToggle: (id: string) => void
  onZoom: (url: string) => void
}) {
  const isExpanded = expanded
  return (
              <TouchableOpacity
                style={s.card}
                activeOpacity={0.9}
                onPress={() => onToggle(item.id)}
              >
         {/* Top Row */}
                <View style={s.topRow}>
                  <View style={s.avatar}><Text style={s.avatarText}>{item.fullName?.[0]?.toUpperCase() ?? "U"}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{item.fullName}</Text>
                    <Text style={s.sub}>{item.email}</Text>
                    {item.department && <Text style={s.sub}>{item.department}</Text>}
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 6 }}>
                    <View style={[s.roleBadge, { backgroundColor: roleBg[item.role] ?? colors.surfaceAlt }]}>
                      <Text style={[s.roleText, { color: roleColor[item.role] ?? colors.textSecondary }]}>{item.role}</Text>
                    </View>
                    <AppIcon name={isExpanded ? "chevron-up" : "chevron-down"} size={14} color={colors.textMuted} />
                  </View>
                </View>

                {/* Expanded Details */}
                {isExpanded && (
                  <View style={s.detailBox}>
                    <View style={s.divider} />

                    <View style={s.detailRow}>
                      <AppIcon name="call-outline" size={14} color={colors.textSecondary} />
                      <Text style={s.detailText}>{item.phone || "No phone"}</Text>
                    </View>
                    <View style={s.detailRow}>
                      <AppIcon name="transgender-outline" size={14} color={colors.textSecondary} />
                      <Text style={s.detailText}>Gender: {item.gender || "—"}</Text>
                    </View>

                    {/* Student fields */}
                    {item.role === "student" && <>
                      <View style={s.detailRow}>
                        <AppIcon name="card-outline" size={14} color={colors.textSecondary} />
                        <Text style={s.detailText}>Roll No: {item.rollNumber || "—"}</Text>
                      </View>
                      <View style={s.detailRow}>
                        <AppIcon name="school-outline" size={14} color={colors.textSecondary} />
                        <Text style={s.detailText}>Branch: {item.branch || "—"} | Year: {item.year || "—"}</Text>
                      </View>
                    </>}

                    {/* Teacher fields */}
                    {item.role === "teacher" && <>
                      <View style={s.detailRow}>
                        <AppIcon name="business-outline" size={14} color={colors.textSecondary} />
                        <Text style={s.detailText}>Dept: {item.department || "—"}</Text>
                      </View>
                      <View style={s.detailRow}>
                        <AppIcon name="ribbon-outline" size={14} color={colors.textSecondary} />
                        <Text style={s.detailText}>Designation: {item.designation || "—"}</Text>
                      </View>
                    </>}

                    {/* Staff fields */}
                    {item.role === "staff" && <>
                      <View style={s.detailRow}>
                        <AppIcon name="construct-outline" size={14} color={colors.textSecondary} />
                        <Text style={s.detailText}>Category: {item.category || item.department || "—"}</Text>
                      </View>
                      <View style={s.detailRow}>
                        <AppIcon name="id-card-outline" size={14} color={colors.textSecondary} />
                        <Text style={s.detailText}>Employee ID: {item.employeeId || "—"}</Text>
                      </View>
                      <View style={s.detailRow}>
                        <AppIcon name="star-outline" size={14} color={colors.textSecondary} />
                        <Text style={s.detailText}>Experience: {item.experience || "—"}</Text>
                      </View>
                      <View style={s.detailRow}>
                        <AppIcon name="checkmark-circle-outline" size={14} color={colors.textSecondary} />
                        <Text style={[s.detailText, {
                          color: item.verificationStatus === "approved" ? colors.accent
                            : item.verificationStatus === "rejected" ? colors.danger : colors.warning
                        }]}>
                          Status: {item.verificationStatus || "—"}
                        </Text>
                      </View>
                    </>}

              <View style={s.detailRow}>
                      <AppIcon name="time-outline" size={14} color={colors.textSecondary} />
                      <Text style={s.detailText}>
                        Joined: {item.createdAt?._seconds
                          ? new Date(item.createdAt._seconds * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                          : "—"}
                      </Text>
                    </View>

                    {/* ID Card */}
                    {(() => {
                      const idUrl = item.studentIdCardUrl || item.teacherIdCardUrl || item.idCardUrl || null
                      return idUrl ? (
                        <View style={{ marginTop: 10 }}>
                          <Text style={s.idLabel}>🪪 ID Card</Text>
                          <TouchableOpacity onPress={() => onZoom(idUrl)} activeOpacity={0.85}>
                            <ExpoImage source={{ uri: idUrl }} style={s.idThumb} contentFit="cover" cachePolicy="memory-disk" />
                            <View style={s.tapHint}>
                              <AppIcon name="expand-outline" size={12} color="#fff" />
                              <Text style={s.tapHintText}>Tap to zoom</Text>
                            </View>
                          </TouchableOpacity>
                        </View>
                      ) : null
                    })()}
                  </View>
                )}
              </TouchableOpacity>
  )
})

export default function StaffUsersScreen() {
  const router = useRouter()
  const { colors, resolvedScheme } = useAppTheme()
  const s = useMemo(() => createStyles(colors), [colors])
  const roleColor = useMemo<Record<string, string>>(() => ({ student: colors.info, teacher: colors.purple, staff: colors.warning }), [colors])
  const roleBg = useMemo<Record<string, string>>(() => ({ student: colors.infoSoft, teacher: colors.purpleSoft, staff: colors.warningSoft }), [colors])
  const [users, setUsers] = useState<any[]>([])
  const [tab, setTab] = useState<"student" | "teacher" | "staff">("student")
  const [loading, setLoading] = useState(true)
 const [refreshing, setRefreshing] = useState(false)
const [expanded, setExpanded] = useState<string | null>(null)
  const [zoomImage, setZoomImage] = useState<string | null>(null)

  async function fetchUsers(silent = false) {
    try {
      if (!silent) setLoading(true)
      const data = await apiGet(`/admin/all-users?_=${Date.now()}`)
      setUsers(data.users ?? [])
    } catch {}
    finally { setLoading(false) }
  }

  useEffect(() => { fetchUsers() }, [])
  const visible = useMemo(() => users.filter(u => u.role === tab), [users, tab])
  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const u of users) counts[u.role] = (counts[u.role] ?? 0) + 1
    return counts
  }, [users])

  const toggleExpand = useCallback((id: string) => {
    setExpanded((prev) => (prev === id ? null : id))
  }, [])
  const onZoom = useCallback((url: string) => setZoomImage(url), [])
  const keyExtractor = useCallback((i: any) => i.id, [])
  const renderItem = useCallback(({ item }: { item: any }) => (
    <UserRow
      item={item}
      expanded={expanded === item.id}
      s={s}
      colors={colors}
      roleColor={roleColor}
      roleBg={roleBg}
      onToggle={toggleExpand}
      onZoom={onZoom}
    />
  ), [expanded, s, colors, roleColor, roleBg, toggleExpand, onZoom])

  return (
    <View style={s.root}>
      <Modal visible={!!zoomImage} transparent animationType="fade" onRequestClose={() => setZoomImage(null)}>
        <View style={s.zoomOverlay}>
          <TouchableOpacity style={s.zoomClose} onPress={() => setZoomImage(null)}>
            <AppIcon name="close" size={28} color="#fff" />
          </TouchableOpacity>
          <ScrollView maximumZoomScale={5} minimumZoomScale={1} centerContent contentContainerStyle={s.zoomScroll}>
            {zoomImage && <Image source={{ uri: zoomImage }} style={s.zoomImage} resizeMode="contain" />}
          </ScrollView>
        </View>
      </Modal>
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <AppIcon name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.title}>Staff & Users</Text>
      </View>

      <View style={s.tabs}>
        {(["student", "teacher", "staff"] as const).map(t => (
          <TouchableOpacity key={t} style={[s.tab, tab === t && s.tabActive]} onPress={() => setTab(t)}>
            <Text style={[s.tabText, tab === t && s.tabTextActive]}>{t.charAt(0).toUpperCase() + t.slice(1)}</Text>
            <View style={[s.tabBadge, { backgroundColor: tab === t ? colors.accent : colors.surfaceAlt }]}>
              <Text style={[s.tabBadgeText, { color: tab === t ? colors.white : colors.textSecondary }]}>
                {roleCounts[t] ?? 0}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={visible}
          keyExtractor={keyExtractor}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await fetchUsers(true); setRefreshing(false) }} colors={[colors.accent]} tintColor={colors.accent} />}
          ListEmptyComponent={<View style={s.empty}><AppIcon name="people-outline" size={40} color={colors.textTertiary} /><Text style={s.emptyText}>No {tab}s found</Text></View>}
          renderItem={renderItem}
        />
      )}
 </View>
  )
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 52, paddingHorizontal: 16, paddingBottom: 16, backgroundColor: c.bg },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.surfaceAlt, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "800", color: c.text },
  tabs: { flexDirection: "row", paddingHorizontal: 16, gap: 8, marginBottom: 4 },
  tab: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.surfaceAlt },
  tabActive: { backgroundColor: c.accent },
  tabText: { fontSize: 13, fontWeight: "600", color: c.textSecondary },
  tabTextActive: { color: c.white },
  tabBadge: { borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 },
  tabBadgeText: { fontSize: 11, fontWeight: "700" },
  card: { backgroundColor: c.card, borderRadius: 16, padding: 14, flexDirection: "column", borderWidth: 1, borderColor: c.border, shadowColor: c.shadow, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 18, fontWeight: "800", color: c.accent },
  name: { fontSize: 14, fontWeight: "700", color: c.text },
  sub: { fontSize: 12, color: c.textSecondary, marginTop: 1 },
  roleBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  roleText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  empty: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 14, fontWeight: "600", color: c.textMuted },
  topRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  detailBox: { marginTop: 4 },
  idLabel: { fontSize: 11, fontWeight: "700", color: c.textSecondary, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 },
  idThumb: { width: "100%", height: 160, borderRadius: 10 },
  tapHint: { flexDirection: "row", alignItems: "center", gap: 4, position: "absolute", bottom: 6, right: 6, backgroundColor: "rgba(0,0,0,0.45)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  tapHintText: { fontSize: 10, color: "#fff", fontWeight: "600" },
  zoomOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.95)", justifyContent: "center" },
  zoomClose: { position: "absolute", top: 52, right: 20, zIndex: 10, padding: 8 },
  zoomScroll: { flex: 1, justifyContent: "center", alignItems: "center" },
  zoomImage: { width: 380, height: 600 },
  divider: { height: 1, backgroundColor: c.dividerLight, marginBottom: 10, marginTop: 4 },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 7 },
  detailText: { fontSize: 13, color: c.text, flex: 1 },
})