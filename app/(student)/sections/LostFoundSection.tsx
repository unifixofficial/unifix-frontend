import { uploadPhotoViaBackend } from '@/services/photoUpload';
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { memo, useCallback, useMemo, useState } from "react";
import { ThemeColors, useAppTheme } from "@/theme";
import AttachmentPickerModal from "@/components/AttachmentPickerModal";

import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { lostFoundAPI, lostReportsAPI } from "../../../services/api";
import { useMasterData, getLFCategories } from "../../../hooks/useMasterData";


type LostItem = {
  id: string;
  itemName: string;
  category: string;
  description: string;
  roomNumber: string;
  roomLabel: string;
  collectLocation: string;
  photoUrl: string | null;
  postedByName: string;
  createdAt: any;
  status: string;
  isMyPost: boolean;
  handedToName?: string;
  handedAt?: any;
};

type ClaimItem = {
  id: string;
  itemName: string;
  photoUrl: string | null;
  handedByName: string;
  handedByRole: string;
  handedToName: string;
  roomNumber: string;
  roomLabel: string;
  collectLocation: string;
  handedAt: any;
};

type LostReport = {
  id: string;
  itemName: string;
  category: string;
  description: string;
  locationLost: string;
  dateLost: string;
  howToReach: string;
  images: string[];
  postedBy?: {
    uid?: string;
    name?: string;
    role?: string;
    department?: string;
  };
  postedByName?: string;
  postedAt: any;
  status: string;
  isMyPost: boolean;
};

type LfActiveTab = "lostreports" | "feed" | "lost-history" | "claims";

interface LostFoundSectionProps {
  feedItems: LostItem[];
  lostReports: LostReport[];
  userLostReports: LostReport[];
  claimItems: ClaimItem[];
  lfLoading: boolean;
  lfOffline: boolean;
  lfActiveTab: LfActiveTab;
  refreshing: boolean;
  onRefresh: () => void;
  onSetLfActiveTab: (tab: LfActiveTab) => void;
  onMarkFound: (id: string) => void;
  onDeleteLostReport: (id: string) => void;
  onImageViewer: (uri: string) => void;
  deletingReportId: string | null;
  onForceRefreshLostReports: () => void;
  onForceRefreshFeed: () => void;
  formatDate: (ts: any) => string;
  formatAgo: (ts: any) => string;
}

function isValidLostDate(dateStr: string): boolean {
  const parts = dateStr.trim().split("/");
  if (parts.length !== 3) return false;
  const day = parseInt(parts[0]);
  const month = parseInt(parts[1]);
  const year = parseInt(parts[2]);
  if (!day || !month || !year || day < 1 || day > 31 || month < 1 || month > 12)
    return false;
  const inputDate = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (inputDate > today) return false;
  const fourteenDaysAgo = new Date(today);
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
  return inputDate >= fourteenDaysAgo;
}

async function uploadToCloudinary(
  uri: string,
  folder: string,
): Promise<string> {
  const kind = folder.includes('complaint') ? 'complaint' : (folder.includes('lost') || folder.includes('Found')) ? 'lostfound' : folder.includes('idcard') || folder.includes('IdCard') ? 'idcard' : (folder.includes('profile') || folder.includes('avatar')) ? 'profile' : 'general';
  return uploadPhotoViaBackend(uri, kind);
}
export default memo(function LostFoundSection({
  feedItems,
  lostReports,
  userLostReports,
  claimItems,
  lfLoading,
  lfOffline,
  lfActiveTab,
  refreshing,
  onRefresh,
  onSetLfActiveTab,
  onMarkFound,
  onDeleteLostReport,
  onImageViewer,
 deletingReportId,
 onForceRefreshLostReports,
  onForceRefreshFeed,
  formatDate,
  formatAgo,
}: LostFoundSectionProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [handoverItem, setHandoverItem] = useState<LostItem | null>(null);
  const [handedToName, setHandedToName] = useState("");
  const [handoverLoading, setHandoverLoading] = useState(false);
  const [handoverError, setHandoverError] = useState("");
const [showPostSheet, setShowPostSheet] = useState(false);
  const [showPostFoundModal, setShowPostFoundModal] = useState(false);
  const [showPostLostModal, setShowPostLostModal] = useState(false);
  const [foundPickerVisible, setFoundPickerVisible] = useState(false);
  const [lostPickerVisible, setLostPickerVisible] = useState(false);

  const [postFoundItemName, setPostFoundItemName] = useState("");
  const [postFoundCategory, setPostFoundCategory] = useState("Others");
  const [postFoundDescription, setPostFoundDescription] = useState("");
  const [postFoundRoomInput, setPostFoundRoomInput] = useState("");
  const [postFoundResolvedRoom, setPostFoundResolvedRoom] = useState<{
    label: string;
  } | null>(null);
  const [postFoundRoomError, setPostFoundRoomError] = useState("");
  const [postFoundCollectLocation, setPostFoundCollectLocation] = useState("");
  const [postFoundPhoto, setPostFoundPhoto] = useState<{
    uri: string;
    name: string;
  } | null>(null);
  const [postFoundSubmitting, setPostFoundSubmitting] = useState(false);
  const [postFoundUploadingPhoto, setPostFoundUploadingPhoto] = useState(false);
  const [postFoundError, setPostFoundError] = useState("");

  const [postLostItemName, setPostLostItemName] = useState("");
  const [postLostCategory, setPostLostCategory] = useState("Other");
  const [postLostDescription, setPostLostDescription] = useState("");
  const [postLostRoomInput, setPostLostRoomInput] = useState("");
  const [postLostResolvedRoom, setPostLostResolvedRoom] = useState<{
    label: string;
  } | null>(null);
  const [postLostRoomError, setPostLostRoomError] = useState("");
  const [postLostDateLost, setPostLostDateLost] = useState("");
  const [postLostDateError, setPostLostDateError] = useState("");
  const [postLostHowToReach, setPostLostHowToReach] = useState("");
  const [postLostPhoto, setPostLostPhoto] = useState<{
    uri: string;
    name: string;
  } | null>(null);
  const [postLostError, setPostLostError] = useState("");
  const [postLostSubmitting, setPostLostSubmitting] = useState(false);
  const [postLostUploadingPhoto, setPostLostUploadingPhoto] = useState(false);

const { data: masterData } = useMasterData();
  const LF_CATEGORIES_FOUND = getLFCategories(masterData?.lfCategories ?? [], 'found');
  const LF_CATEGORIES_LOST = getLFCategories(masterData?.lfCategories ?? [], 'lost');
  const bottomNavHeight = 60 + insets.bottom;

  const handleHandover = useCallback(async () => {
    if (!handedToName.trim()) {
      setHandoverError("Please enter the name.");
      return;
    }
    if (!handoverItem) return;
    setHandoverLoading(true);
    try {
      await lostFoundAPI.handover(handoverItem.id, handedToName.trim());
      setHandoverItem(null);
      onRefresh();
    } catch (err: any) {
      setHandoverError(err.message || "Failed.");
    } finally {
      setHandoverLoading(false);
    }
  }, [handedToName, handoverItem, onRefresh]);

const handlePostFoundRoomInput = useCallback((val: string) => {
    setPostFoundRoomInput(val);
    setPostFoundRoomError("");
    if (!val.trim()) { setPostFoundResolvedRoom(null); return; }
    const found = (masterData?.buildings ?? []).flatMap(b => b.rooms).find(r => r.roomNumber.toUpperCase() === val.trim().toUpperCase());
    if (found) setPostFoundResolvedRoom({ label: found.roomName });
    else { setPostFoundResolvedRoom(null); if (val.trim().length >= 3) setPostFoundRoomError("Invalid room number."); }
  }, [masterData]);

  const handlePostLostRoomInput = useCallback((val: string) => {
    setPostLostRoomInput(val);
    setPostLostRoomError("");
    if (!val.trim()) { setPostLostResolvedRoom(null); return; }
    const found = (masterData?.buildings ?? []).flatMap(b => b.rooms).find(r => r.roomNumber.toUpperCase() === val.trim().toUpperCase());
    if (found) setPostLostResolvedRoom({ label: found.roomName });
    else { setPostLostResolvedRoom(null); if (val.trim().length >= 3) setPostLostRoomError("Invalid room number."); }
  }, [masterData]);

  const handlePostLostDateInput = useCallback((val: string) => {
    let digits = val.replace(/\D/g, "");
    if (digits.length > 8) digits = digits.slice(0, 8);
    let formatted = "";
    if (digits.length > 0) formatted = digits.slice(0, 2);
    if (digits.length > 2) formatted += "/" + digits.slice(2, 4);
    if (digits.length > 4) formatted += "/" + digits.slice(4, 8);
    setPostLostDateLost(formatted);
    setPostLostDateError("");
    if (formatted.length === 10 && !isValidLostDate(formatted)) {
      setPostLostDateError(
        "Date must be within last 14 days and not in future.",
      );
    }
  }, []);

const handlePostFoundPickPhoto = useCallback(() => {
    setFoundPickerVisible(true);
  }, []);

  const handlePostFoundGallery = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      setPostFoundPhoto({
        uri: asset.uri,
        name: asset.uri.split("/").pop() || `lostfound_${Date.now()}.jpg`,
      });
    } catch {}
  }, []);

  const handlePostFoundCamera = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      setPostFoundPhoto({
        uri: asset.uri,
        name: asset.uri.split("/").pop() || `lostfound_${Date.now()}.jpg`,
      });
    } catch {}
  }, []);

  const handlePostLostPickPhoto = useCallback(() => {
    setLostPickerVisible(true);
  }, []);

  const handlePostLostGallery = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      setPostLostPhoto({
        uri: asset.uri,
        name: asset.uri.split("/").pop() || `lostreport_${Date.now()}.jpg`,
      });
    } catch {}
  }, []);

  const handlePostLostCamera = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      setPostLostPhoto({
        uri: asset.uri,
        name: asset.uri.split("/").pop() || `lostreport_${Date.now()}.jpg`,
      });
    } catch {}
  }, []);
  const handlePostFoundSubmit = useCallback(async () => {
    setPostFoundError("");
    if (!postFoundItemName.trim())
      return setPostFoundError("Please enter the item name.");
    if (!postFoundResolvedRoom)
      return setPostFoundError("Please enter a valid room number.");
    if (!postFoundCollectLocation.trim())
      return setPostFoundError("Please mention where to collect the item.");
    setPostFoundSubmitting(true);
    try {
      let photoUrl: string | null = null;
      if (postFoundPhoto) {
        setPostFoundUploadingPhoto(true);
        photoUrl = await uploadPhotoViaBackend(postFoundPhoto.uri, 'lostfound', postFoundPhoto.name);
        setPostFoundUploadingPhoto(false);
      }
await lostFoundAPI.postItem({
        itemName: postFoundItemName.trim(),
        category: postFoundCategory,
        description: postFoundDescription.trim(),
        roomNumber: postFoundRoomInput.trim(),
        roomLabel: postFoundResolvedRoom.label,
        collectLocation: postFoundCollectLocation.trim(),
        photoUrl,
      });
      setShowPostFoundModal(false);
      resetPostFoundForm();
      onSetLfActiveTab("feed");
      await onForceRefreshFeed();
      onRefresh();
    } catch (err: any) {
      setPostFoundError(
        err.message || "Failed to post. Check your connection.",
      );
    } finally {
      setPostFoundSubmitting(false);
      setPostFoundUploadingPhoto(false);
    }
}, [postFoundItemName, postFoundResolvedRoom, postFoundCollectLocation, postFoundPhoto, postFoundCategory, postFoundDescription, postFoundRoomInput, onSetLfActiveTab, onRefresh, onForceRefreshFeed]);

  const handlePostLostSubmit = useCallback(async () => {
    setPostLostError("");
    if (!postLostItemName.trim())
      return setPostLostError("Please enter the item name.");
    if (!postLostDescription.trim())
      return setPostLostError("Please describe the item.");
    if (!postLostResolvedRoom)
      return setPostLostError("Please enter a valid room number.");
    if (!postLostDateLost.trim())
      return setPostLostError("Please enter the date you lost it.");
    if (!isValidLostDate(postLostDateLost))
      return setPostLostError("Enter valid date. Cannot be future date.");
    if (!postLostHowToReach.trim())
      return setPostLostError("Please mention how people can reach you.");
    setPostLostSubmitting(true);
    try {
      let imageUrl: string | null = null;
      if (postLostPhoto) {
        setPostLostUploadingPhoto(true);
        imageUrl = await uploadPhotoViaBackend(postLostPhoto.uri, 'lostfound', postLostPhoto.name);
        setPostLostUploadingPhoto(false);
      }
      await lostReportsAPI.post({
        itemName: postLostItemName.trim(),
        category: postLostCategory,
        description: postLostDescription.trim(),
        locationLost: `Room ${postLostRoomInput.trim()}, ${postLostResolvedRoom.label}`,
        dateLost: postLostDateLost.trim(),
        howToReach: postLostHowToReach.trim(),
        images: imageUrl ? [imageUrl] : [],
      });
   setShowPostLostModal(false);
      resetPostLostForm();
      onSetLfActiveTab("lostreports");
      await onForceRefreshLostReports();
      onRefresh();
    } catch (err: any) {
      setPostLostError(err.message || "Failed to post. Check your connection.");
    } finally {
      setPostLostSubmitting(false);
      setPostLostUploadingPhoto(false);
    }
  }, [postLostItemName, postLostDescription, postLostResolvedRoom, postLostDateLost, postLostHowToReach, postLostPhoto, postLostCategory, postLostRoomInput, onSetLfActiveTab, onRefresh]);

  const resetPostFoundForm = useCallback(() => {
    setPostFoundItemName("");
    setPostFoundCategory("Others");
    setPostFoundDescription("");
    setPostFoundRoomInput("");
    setPostFoundResolvedRoom(null);
    setPostFoundRoomError("");
    setPostFoundCollectLocation("");
    setPostFoundPhoto(null);
    setPostFoundError("");
    setPostFoundSubmitting(false);
    setPostFoundUploadingPhoto(false);
  }, []);

  const resetPostLostForm = useCallback(() => {
    setPostLostItemName("");
    setPostLostCategory("Other");
    setPostLostDescription("");
    setPostLostRoomInput("");
    setPostLostResolvedRoom(null);
    setPostLostRoomError("");
    setPostLostDateLost("");
    setPostLostDateError("");
    setPostLostHowToReach("");
    setPostLostPhoto(null);
    setPostLostError("");
    setPostLostSubmitting(false);
    setPostLostUploadingPhoto(false);
  }, []);

 

  return (
    <View style={s.fullTab}>
      <View style={[s.tabHeader, { paddingTop: insets.top + 14 }]}>
        <View style={{ width: 36 }} />
        <Text style={[s.tabHeaderTitle, { flex: 1, textAlign: "center" }]}>
          Lost & Found
        </Text>
        <TouchableOpacity
          style={s.addBtn}
          onPress={() => setShowPostSheet(true)}
        >
          <Ionicons name="add" size={20} color={colors.white} />
        </TouchableOpacity>
      </View>
      {lfOffline && (
        <View
          style={{
            backgroundColor: colors.warning,
            padding: 8,
            alignItems: "center",
          }}
        >
          <Text style={{ color: colors.white, fontSize: 12, fontWeight: "600" }}>
            {"You're offline, showing cached data"}
          </Text>
        </View>
      )}
      <View style={s.segmentRow}>
        {(
          ["lostreports", "feed", "lost-history", "claims"] as LfActiveTab[]
        ).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[s.segmentBtn, lfActiveTab === tab && s.segmentBtnActive]}
            onPress={() => onSetLfActiveTab(tab)}
          >
            <Text
              style={[
                s.segmentBtnText,
                lfActiveTab === tab && s.segmentBtnTextActive,
              ]}
            >
              {tab === "lostreports"
                ? "Lost"
                : tab === "feed"
                  ? "Found"
                  : tab === "lost-history"
                    ? "History"
                    : "Claims"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView
        contentContainerStyle={[
          s.tabContainer,
          { paddingBottom: bottomNavHeight + 20 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }
      >
      {refreshing ? (
          lfActiveTab === "claims" ? (
            <>
              <View style={[s.lfCard, { opacity: 0.6, padding: 16 }]}>
                <View style={{ height: 20, width: "30%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 10 }} />
                <View style={{ height: 13, width: "50%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 14 }} />
                <View style={{ height: 13, width: "55%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 10 }} />
                <View style={{ height: 13, width: "45%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 8 }} />
                <View style={{ height: 13, width: "40%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 10 }} />
                <View style={{ height: 11, width: "35%", backgroundColor: colors.surfaceAlt, borderRadius: 6 }} />
              </View>
              <View style={[s.lfCard, { opacity: 0.6, padding: 16 }]}>
                <View style={{ height: 20, width: "30%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 10 }} />
                <View style={{ height: 13, width: "50%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 14 }} />
                <View style={{ height: 13, width: "55%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 10 }} />
                <View style={{ height: 13, width: "45%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 8 }} />
                <View style={{ height: 13, width: "40%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 10 }} />
                <View style={{ height: 11, width: "35%", backgroundColor: colors.surfaceAlt, borderRadius: 6 }} />
              </View>
            </>
          ) : (
            <>
              <View style={[s.lfCard, { opacity: 0.6, padding: 16 }]}>
                <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceAlt, marginRight: 10 }} />
                  <View style={{ flex: 1 }}>
                    <View style={{ height: 14, width: "40%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 6 }} />
                    <View style={{ height: 11, width: "30%", backgroundColor: colors.surfaceAlt, borderRadius: 6 }} />
                  </View>
                  <View style={{ height: 22, width: 60, backgroundColor: colors.surfaceAlt, borderRadius: 8 }} />
                </View>
                <View style={{ height: 160, width: "100%", backgroundColor: colors.surfaceAlt, borderRadius: 12, marginBottom: 12 }} />
                <View style={{ height: 16, width: "60%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 8 }} />
                <View style={{ height: 20, width: "30%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 10 }} />
                <View style={{ height: 13, width: "45%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 8 }} />
                <View style={{ height: 13, width: "40%", backgroundColor: colors.surfaceAlt, borderRadius: 6 }} />
              </View>
              <View style={[s.lfCard, { opacity: 0.6, padding: 16 }]}>
                <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceAlt, marginRight: 10 }} />
                  <View style={{ flex: 1 }}>
                    <View style={{ height: 14, width: "40%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 6 }} />
                    <View style={{ height: 11, width: "30%", backgroundColor: colors.surfaceAlt, borderRadius: 6 }} />
                  </View>
                  <View style={{ height: 22, width: 60, backgroundColor: colors.surfaceAlt, borderRadius: 8 }} />
                </View>
                <View style={{ height: 160, width: "100%", backgroundColor: colors.surfaceAlt, borderRadius: 12, marginBottom: 12 }} />
                <View style={{ height: 16, width: "60%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 8 }} />
                <View style={{ height: 20, width: "30%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 10 }} />
                <View style={{ height: 13, width: "45%", backgroundColor: colors.surfaceAlt, borderRadius: 6, marginBottom: 8 }} />
                <View style={{ height: 13, width: "40%", backgroundColor: colors.surfaceAlt, borderRadius: 6 }} />
              </View>
            </>
          )
        ) : lfActiveTab === "lostreports" &&
          (lfLoading ? (
            <View style={s.emptyState}>
              <ActivityIndicator size="large" color={colors.accent} />
            </View>
          ) : userLostReports.length === 0 ? (
            <View style={s.emptyState}>
              <View
                style={[
                  s.emptyIconWrap,
                  { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
                ]}
              >
                <Ionicons name="cube-outline" size={40} color={colors.accent} />
              </View>
              <Text style={s.emptyStateTitle}>
                {"You haven't reported any lost items"}
              </Text>
              <TouchableOpacity
                style={[s.actionBtn, { backgroundColor: colors.accent }]}
                onPress={() => setShowPostLostModal(true)}
              >
                <Text style={s.actionBtnText}>+ Post Lost Report</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {userLostReports.map((item) => (
                <View key={item.id} style={s.lfCard}>
                  <View style={s.lfCardHeader}>
                    <View style={s.lfAvatar}>
                      <Text style={s.lfAvatarText}>
                        {(item.postedBy?.name ||
                          item.postedByName)?.[0]?.toUpperCase() ?? "?"}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.lfPosterName}>
                        {item.postedBy?.name || item.postedByName}
                      </Text>
                      <Text style={s.lfPosterTime}>
                        {item.postedBy?.role ?? ""} · {formatAgo(item.postedAt)}
                      </Text>
                    </View>
                    {item.isMyPost && (
                      <View style={s.myPostBadge}>
                        <Text style={s.myPostBadgeText}>MY POST</Text>
                      </View>
                    )}
                    <View
                      style={[
                        s.foundBadge,
                        item.status === "found" && {
                          backgroundColor: colors.info,
                        },
                      ]}
                    >
                      <Text style={s.foundBadgeText}>
                        {item.status === "found" ? "FOUND" : "LOST"}
                      </Text>
                    </View>
                  </View>
                  {item.images?.length > 0 ? (
                    <TouchableOpacity
                      onPress={() => onImageViewer(item.images[0])}
                    >
                      <Image
                        source={{ uri: item.images[0] }}
                        style={s.lfImage}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>
                  ) : (
                    <View style={s.lfImageEmpty}>
                      <Ionicons
                        name="search-outline"
                        size={40}
                        color={colors.textMuted}
                      />
                    </View>
                  )}
                  <View style={s.lfBody}>
                    <Text style={s.lfTitle}>{item.itemName}</Text>
                    <View
                      style={[
                        s.myPostBadge,
                        {
                          alignSelf: "flex-start",
                          marginBottom: 8,
                          backgroundColor: colors.warningSoft,
                          borderColor: colors.warningBorder,
                        },
                      ]}
                    >
                      <Text style={[s.myPostBadgeText, { color: colors.warningText }]}>
                        {item.category}
                      </Text>
                    </View>
                    {item.description ? (
                      <Text style={s.lfDesc}>{item.description}</Text>
                    ) : null}
                    <View style={s.lfMetaRow}>
                      <Ionicons
                        name="location-outline"
                        size={13}
                        color={colors.textSecondary}
                      />
                      <Text style={s.lfLocText}>{item.locationLost}</Text>
                    </View>
                    <View style={s.lfMetaRow}>
                      <Ionicons
                        name="calendar-outline"
                        size={13}
                        color={colors.textSecondary}
                      />
                      <Text style={s.lfLocText}>Lost: {item.dateLost}</Text>
                    </View>
                    <View style={s.lfMetaRow}>
                      <Ionicons name="call-outline" size={13} color={colors.accent} />
                      <Text style={s.lfCollectText}>{item.howToReach}</Text>
                    </View>
                    {item.isMyPost && (
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          marginTop: 12,
                          alignItems: "flex-end",
                        }}
                      >
                        {item.status !== "found" && (
                          <TouchableOpacity
                            style={[
                              s.handoverBtn,
                              {
                                width: "48%",
                                flexDirection: "row",
                                justifyContent: "center",
                                alignItems: "center",
                              },
                            ]}
                            onPress={() => onMarkFound(item.id)}
                            activeOpacity={0.85}
                          >
                            <Ionicons
                              name="checkmark-circle-outline"
                              size={16}
                              color={colors.white}
                              style={{ marginRight: 6 }}
                            />
                            <Text style={s.handoverBtnText}>Mark as Found</Text>
                          </TouchableOpacity>
                        )}

                        <TouchableOpacity
                          style={[
                            {
                              width: item.status === "found" ? "100%" : "48%",
                              backgroundColor: colors.danger,
                              paddingVertical: 12,
                              borderRadius: 12,
                              flexDirection: "row",
                              justifyContent: "center",
                              alignItems: "center",
                              opacity: deletingReportId === item.id ? 0.6 : 1,
                            },
                          ]}
                          onPress={() => onDeleteLostReport(item.id)}
                          disabled={deletingReportId === item.id}
                        >
                          {deletingReportId === item.id ? (
                            <ActivityIndicator size="small" color={colors.white} />
                          ) : (
                            <>
                              <Ionicons
                                name="trash-outline"
                                size={16}
                                color={colors.white}
                                style={{ marginRight: 6 }}
                              />
                              <Text
                                style={{
                                  color: colors.white,
                                  fontWeight: "700",
                                  fontSize: 15,
                                }}
                              >
                                Delete
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </View>
              ))}
              <TouchableOpacity
                style={[
                  s.actionBtn,
                  {
                    backgroundColor: colors.accent,
                    alignSelf: "center",
                    marginTop: 8,
                  },
                ]}
                onPress={() => setShowPostLostModal(true)}
              >
                <Text style={s.actionBtnText}>+ Post Lost Report</Text>
              </TouchableOpacity>
            </>
          ))}

      {!refreshing && lfActiveTab === "lost-history" &&
          (lfLoading ? (
            <View style={s.emptyState}>
              <ActivityIndicator size="large" color={colors.warning} />
            </View>
          ) : lostReports.length === 0 ? (
            <View style={s.emptyState}>
              <View
                style={[
                  s.emptyIconWrap,
                  { backgroundColor: colors.warningSoft, borderColor: colors.warningBorder },
                ]}
              >
                <Ionicons name="search-outline" size={40} color={colors.warning} />
              </View>
              <Text style={s.emptyStateTitle}>No lost reports yet</Text>
              <Text style={s.emptyStateSub}>
                All campus lost reports appear here.
              </Text>
            </View>
          ) : (
            (lostReports ?? []).map((item) => (
              <View key={item.id} style={s.lfCard}>
                <View style={s.lfCardHeader}>
                  <View style={s.lfAvatar}>
                    <Text style={s.lfAvatarText}>
                      {(item.postedBy?.name ||
                        item.postedByName)?.[0]?.toUpperCase() ?? "?"}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.lfPosterName}>
                      {item.postedBy?.name || item.postedByName}
                    </Text>
                    <Text style={s.lfPosterTime}>
                      {item.postedBy?.role ?? ""} · {formatAgo(item.postedAt)}
                    </Text>
                  </View>
                  {item.isMyPost && (
                    <View style={s.myPostBadge}>
                      <Text style={s.myPostBadgeText}>MY POST</Text>
                    </View>
                  )}
                  <View
                    style={[
                      s.foundBadge,
                      item.status === "found" && {
                        backgroundColor: colors.info,
                      },
                    ]}
                  >
                    <Text style={s.foundBadgeText}>
                      {item.status === "found" ? "FOUND" : "LOST"}
                    </Text>
                  </View>
                </View>
                {item.images?.length > 0 ? (
                  <TouchableOpacity
                    onPress={() => onImageViewer(item.images[0])}
                  >
                    <Image
                      source={{ uri: item.images[0] }}
                      style={s.lfImage}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                ) : (
                  <View style={s.lfImageEmpty}>
                    <Ionicons name="search-outline" size={40} color={colors.textMuted} />
                  </View>
                )}
                <View style={s.lfBody}>
                  <Text style={s.lfTitle}>{item.itemName}</Text>
                  <View
                    style={[
                      s.myPostBadge,
                      {
                        alignSelf: "flex-start",
                        marginBottom: 8,
                        backgroundColor: colors.warningSoft,
                        borderColor: colors.warningBorder,
                      },
                    ]}
                  >
                    <Text style={[s.myPostBadgeText, { color: colors.warningText }]}>
                      {item.category}
                    </Text>
                  </View>
                  {item.description ? (
                    <Text style={s.lfDesc}>{item.description}</Text>
                  ) : null}
                  <View style={s.lfMetaRow}>
                    <Ionicons
                      name="location-outline"
                      size={13}
                      color={colors.textSecondary}
                    />
                    <Text style={s.lfLocText}>{item.locationLost}</Text>
                  </View>
                  <View style={s.lfMetaRow}>
                    <Ionicons
                      name="calendar-outline"
                      size={13}
                      color={colors.textSecondary}
                    />
                    <Text style={s.lfLocText}>Lost: {item.dateLost}</Text>
                  </View>
                  <View style={s.lfMetaRow}>
                    <Ionicons name="call-outline" size={13} color={colors.accent} />
                    <Text style={s.lfCollectText}>{item.howToReach}</Text>
                  </View>
                </View>
              </View>
            ))
          ))}

       {!refreshing && lfActiveTab === "feed" &&
          (feedItems.length === 0 ? (
            <View style={s.emptyState}>
              <View style={s.emptyIconWrap}>
                <Ionicons name="search-outline" size={40} color={colors.accent} />
              </View>
              <Text style={s.emptyStateTitle}>No found items posted yet</Text>
              <TouchableOpacity
                style={s.actionBtn}
                onPress={() => setShowPostFoundModal(true)}
              >
                <Text style={s.actionBtnText}>Post Found Item</Text>
              </TouchableOpacity>
            </View>
          ) : (
            feedItems.map((item) => {
              const isHandedOver = item.status === "handed_over";
              return (
                <View key={item.id} style={s.lfCard}>
                  <View style={s.lfCardHeader}>
                    <View style={s.lfAvatar}>
                      <Text style={s.lfAvatarText}>
                        {item.postedByName?.[0]?.toUpperCase() ?? "?"}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.lfPosterName}>{item.postedByName}</Text>
                      <Text style={s.lfPosterTime}>
                        {formatAgo(item.createdAt)}
                      </Text>
                    </View>
                    {item.isMyPost && (
                      <View style={s.myPostBadge}>
                        <Text style={s.myPostBadgeText}>MY POST</Text>
                      </View>
                    )}
                    {!isHandedOver && (
                      <View style={s.foundBadge}>
                        <Text style={s.foundBadgeText}>FOUND</Text>
                      </View>
                    )}
                  </View>
                  {item.photoUrl ? (
                    <TouchableOpacity
                      onPress={() => onImageViewer(item.photoUrl!)}
                      activeOpacity={0.9}
                    >
                      <Image
                        source={{ uri: item.photoUrl }}
                        style={s.lfImage}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>
                  ) : (
                    <View style={s.lfImageEmpty}>
                      <Ionicons name="cube-outline" size={40} color={colors.textMuted} />
                    </View>
                  )}
                  <View style={s.lfBody}>
                    <Text style={s.lfTitle}>{item.itemName}</Text>
                    {item.description ? (
                      <Text style={s.lfDesc}>{item.description}</Text>
                    ) : null}
                    <View style={s.lfMetaRow}>
                      <Ionicons
                        name="location-outline"
                        size={13}
                        color={colors.textSecondary}
                      />
                      <Text style={s.lfLocText}>
                        Room {item.roomNumber}
                        {item.roomLabel ? `, ${item.roomLabel}` : ""}
                      </Text>
                    </View>
                    {item.collectLocation ? (
                      <View style={s.lfMetaRow}>
                        <Ionicons
                          name="pin-outline"
                          size={13}
                          color={colors.accent}
                        />
                        <Text style={s.lfCollectText}>
                          Collect from: {item.collectLocation}
                        </Text>
                      </View>
                    ) : null}
                    {isHandedOver ? (
                      <View style={s.handedBox}>
                        <Ionicons
                          name="checkmark-circle"
                          size={18}
                          color={colors.accent}
                          style={{ marginRight: 8 }}
                        />
                        <Text style={s.handedText}>
                          Handed to {item.handedToName}
                        </Text>
                      </View>
                    ) : item.isMyPost ? (
                      <TouchableOpacity
                        style={s.handoverBtn}
                        onPress={() => {
                          setHandoverItem(item);
                          setHandedToName("");
                          setHandoverError("");
                        }}
                      >
                        <Text style={s.handoverBtnText}>
                          Mark as Handed Over
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              );
            })
          ))}

      {!refreshing && lfActiveTab === "claims" &&
          (claimItems.length === 0 ? (
            <View style={s.emptyState}>
              <View style={s.emptyIconWrap}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={40}
                  color={colors.accent}
                />
              </View>
              <Text style={s.emptyStateTitle}>No claims yet</Text>
              <Text style={s.emptyStateSub}>
                Handover records will appear here so everyone knows who
                collected what.
              </Text>
            </View>
          ) : (
            claimItems.map((item) => (
              <View
                key={item.id}
                style={[
                  s.lfCard,
                  {
                    flexDirection: "row",
                    alignItems: "flex-start",
                    gap: 12,
                    padding: 14,
                  },
                ]}
              >
                <View
                  style={[
                    s.lfAvatar,
                    {
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      marginTop: 2,
                    },
                  ]}
                >
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={20}
                    color={colors.accent}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.lfTitle}>{item.itemName}</Text>
                  <Text style={s.lfDesc}>
                    <Text style={{ color: colors.textMuted }}>Handed by </Text>
                    <Text style={{ fontWeight: "700", color: colors.text }}>
                      {item.handedByName}
                    </Text>
                    {item.handedByRole ? (
                      <Text style={{ color: colors.textSecondary }}>
                        {" "}
                        ({item.handedByRole})
                      </Text>
                    ) : null}
                  </Text>
                  <Text style={s.lfDesc}>
                    <Text style={{ color: colors.textMuted }}>Collected by </Text>
                    <Text style={{ fontWeight: "700", color: colors.text }}>
                      {item.handedToName}
                    </Text>
                  </Text>
                  {item.roomNumber ? (
                    <View style={s.lfMetaRow}>
                      <Ionicons
                        name="location-outline"
                        size={12}
                        color={colors.textSecondary}
                      />
                      <Text style={s.lfLocText}>
                        Room {item.roomNumber}
                        {item.roomLabel ? `, ${item.roomLabel}` : ""}
                      </Text>
                    </View>
                  ) : null}
                  {item.collectLocation ? (
                    <View style={s.lfMetaRow}>
                      <Ionicons name="pin-outline" size={12} color={colors.accent} />
                      <Text style={s.lfCollectText}>
                        Handed at: {item.collectLocation}
                      </Text>
                    </View>
                  ) : null}
                  <Text
                    style={{
                      fontSize: 11,
                      color: colors.textMuted,
                      marginTop: 4,
                    }}
                  >
                    {formatDate(item.handedAt)}
                  </Text>
                </View>
                {item.photoUrl ? (
                  <TouchableOpacity
                    onPress={() => onImageViewer(item.photoUrl!)}
                    activeOpacity={0.9}
                  >
                    <Image
                      source={{ uri: item.photoUrl }}
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: 10,
                        marginTop: 2,
                      }}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))
          ))}
      </ScrollView>

      {/* Handover Modal */}
      <Modal
        visible={!!handoverItem}
        animationType="slide"
        transparent
        onRequestClose={() => setHandoverItem(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={s.modalOverlay}
        >
          <View style={[s.modalSheet, { paddingBottom: insets.bottom + 24 }]}>
            <View style={s.modalHandle} />
            <Text style={s.modalIssueTitle}>Mark as Handed Over</Text>
            <TextInput
              style={s.handoverInput}
              placeholder="e.g. Shaho"
              placeholderTextColor={colors.textMuted}
              value={handedToName}
              onChangeText={(t) => {
                setHandedToName(t);
                setHandoverError("");
              }}
              autoCapitalize="words"
            />
            {handoverError ? (
              <Text style={s.handoverError}>{handoverError}</Text>
            ) : null}
            <View style={s.handoverBtnRow}>
              <TouchableOpacity
                style={s.handoverCancelBtn}
                onPress={() => setHandoverItem(null)}
              >
                <Text style={s.handoverCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  s.handoverConfirmBtn,
                  handoverLoading && { opacity: 0.55 },
                ]}
                onPress={handleHandover}
                disabled={handoverLoading}
              >
                {handoverLoading ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={s.handoverConfirmText}>Confirm</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Post Sheet Modal */}
      <Modal
        visible={showPostSheet}
        animationType="slide"
        transparent
        onRequestClose={() => setShowPostSheet(false)}
      >
        <TouchableOpacity
          style={{ flex: 1, backgroundColor: colors.modalBackdrop }}
          activeOpacity={1}
          onPress={() => setShowPostSheet(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={{ flex: 1, justifyContent: "flex-end" }}
          >
            <View
              style={{
                backgroundColor: colors.modalBg,
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                padding: 24,
                paddingBottom: insets.bottom + 24,
                borderTopWidth: 1,
                borderColor: colors.border,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: "center",
                  marginBottom: 20,
                }}
              />
              <Text
                style={{
                  fontSize: 17,
                  fontWeight: "800",
                  color: colors.text,
                  marginBottom: 6,
                  textAlign: "center",
                }}
              >
                What would you like to post?
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  color: colors.textSecondary,
                  textAlign: "center",
                  marginBottom: 24,
                }}
              >
                Choose an option below
              </Text>
              <TouchableOpacity
                style={{
                  backgroundColor: colors.accentSoft,
                  borderRadius: 14,
                  padding: 18,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 14,
                  marginBottom: 12,
                  borderWidth: 1.5,
                  borderColor: colors.accentBorder,
                }}
                onPress={() => {
                  setShowPostSheet(false);
                  setShowPostFoundModal(true);
                }}
                activeOpacity={0.85}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: colors.accent,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="cube-outline" size={22} color={colors.white} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: "700",
                      color: colors.text,
                    }}
                  >
                    Post Found Item
                  </Text>
                  <Text
                    style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}
                  >
                    I found something on campus
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  backgroundColor: colors.warningSoft,
                  borderRadius: 14,
                  padding: 18,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 14,
                  borderWidth: 1.5,
                  borderColor: colors.warningBorder,
                }}
                onPress={() => {
                  setShowPostSheet(false);
                  setShowPostLostModal(true);
                }}
                activeOpacity={0.85}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: colors.warning,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="search-outline" size={22} color={colors.white} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: "700",
                      color: colors.text,
                    }}
                  >
                    Post Lost Report
                  </Text>
                  <Text
                    style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}
                  >
                    I lost something on campus
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </TouchableOpacity>
      </Modal>

       {/* Post Found Modal */}
      {showPostFoundModal && <Modal
        visible={showPostFoundModal}
        animationType="slide"
        onRequestClose={() => {
          setShowPostFoundModal(false);
          resetPostFoundForm();
        }}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={{ flex: 1, backgroundColor: colors.bg }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: insets.top + 14,
                paddingHorizontal: 20,
                paddingBottom: 14,
                backgroundColor: colors.headerBg,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              }}
            >
              <TouchableOpacity
                onPress={() => {
                  setShowPostFoundModal(false);
                  resetPostFoundForm();
                }}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: colors.surfaceAlt,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="arrow-back" size={18} color={colors.text} />
              </TouchableOpacity>
              <Text
                style={{ fontSize: 16, fontWeight: "800", color: colors.text }}
              >
                Post Found Item
              </Text>
              <View style={{ width: 36 }} />
            </View>
            <ScrollView
              contentContainerStyle={{
                padding: 16,
                gap: 14,
                paddingBottom: 48,
              }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity
                style={{
                  backgroundColor: colors.inputBg,
                  borderRadius: 16,
                  overflow: "hidden",
                  minHeight: 200,
                  borderWidth: 1.5,
                  borderColor: colors.inputBorder,
                  borderStyle: "dashed",
                }}
                onPress={handlePostFoundPickPhoto}
                activeOpacity={0.85}
              >
                {postFoundPhoto ? (
                  <Image
                    source={{ uri: postFoundPhoto.uri }}
                    style={{ width: "100%", height: 220 }}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={{ padding: 32, alignItems: "center", gap: 8 }}>
                    <View
                      style={{
                        width: 60,
                        height: 60,
                        borderRadius: 16,
                        backgroundColor: colors.accentSoft,
                        alignItems: "center",
                        justifyContent: "center",
                        position: "relative",
                        marginBottom: 8,
                      }}
                    >
                      <Ionicons
                        name="camera-outline"
                        size={28}
                        color={colors.accent}
                      />
                      <View
                        style={{
                          position: "absolute",
                          bottom: -4,
                          right: -4,
                          width: 20,
                          height: 20,
                          borderRadius: 6,
                          backgroundColor: colors.accent,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Ionicons name="add" size={13} color={colors.white} />
                      </View>
                    </View>
                    <Text
                      style={{
                        fontSize: 16,
                        fontWeight: "700",
                        color: colors.text,
                      }}
                    >
                      Upload Image
                    </Text>
                    <Text
                      style={{
                        fontSize: 13,
                        color: colors.textSecondary,
                        textAlign: "center",
                      }}
                    >
                      Add photos of the item to help identify it
                    </Text>
                    <View
                      style={{
                        backgroundColor: colors.accent,
                        borderRadius: 10,
                        paddingVertical: 9,
                        paddingHorizontal: 22,
                        marginTop: 4,
                      }}
                    >
                      <Text
                        style={{
                          color: colors.white,
                          fontSize: 13,
                          fontWeight: "700",
                        }}
                      >
                        Select File
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: 10,
                        color: colors.textMuted,
                        fontWeight: "600",
                        letterSpacing: 0.3,
                        marginTop: 4,
                      }}
                    >
                      JPG, PNG up to 5MB
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
              <View
                style={{
                  backgroundColor: colors.card,
                  borderRadius: 14,
                  padding: 16,
                  borderWidth: 1.5,
                  borderColor: colors.border,
                }}
              >
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "800",
                    color: colors.text,
                    marginBottom: 14,
                    letterSpacing: -0.2,
                  }}
                >
                  Item Information
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Item Name
                </Text>
                <TextInput
                  style={{
                    backgroundColor: colors.inputBg,
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 13,
                    fontSize: 15,
                    color: colors.text,
                    borderWidth: 1.5,
                    borderColor: colors.inputBorder,
                  }}
                  placeholder="e.g. Black Leather Wallet"
                  placeholderTextColor={colors.textMuted}
                  value={postFoundItemName}
                  onChangeText={setPostFoundItemName}
                />
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Category
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginBottom: 4 }}
                >
                  {LF_CATEGORIES_FOUND.map((c) => (
                    <TouchableOpacity
                      key={c}
                      style={[
                        {
                          backgroundColor: colors.surfaceAlt,
                          borderRadius: 20,
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          marginRight: 8,
                          borderWidth: 1.5,
                          borderColor: colors.border,
                          marginBottom: 4,
                        },
                        postFoundCategory === c && {
                          backgroundColor: colors.accentSoft,
                          borderColor: colors.accent,
                        },
                      ]}
                      onPress={() => setPostFoundCategory(c)}
                    >
                      <Text
                        style={[
                          {
                            fontSize: 13,
                            color: colors.text,
                            fontWeight: "500",
                          },
                          postFoundCategory === c && {
                            color: colors.accent,
                            fontWeight: "700",
                          },
                        ]}
                      >
                        {c}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Description
                </Text>
                <TextInput
                  style={{
                    backgroundColor: colors.inputBg,
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 13,
                    fontSize: 15,
                    color: colors.text,
                    borderWidth: 1.5,
                    borderColor: colors.inputBorder,
                    height: 80,
                    textAlignVertical: "top",
                  }}
                  placeholder="Describe color, brand, unique marks..."
                  placeholderTextColor={colors.textMuted}
                  value={postFoundDescription}
                  onChangeText={setPostFoundDescription}
                  multiline
                  textAlignVertical="top"
                />
              </View>
              <View
                style={{
                  backgroundColor: colors.card,
                  borderRadius: 14,
                  padding: 16,
                  borderWidth: 1.5,
                  borderColor: colors.border,
                }}
              >
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "800",
                    color: colors.text,
                    marginBottom: 14,
                    letterSpacing: -0.2,
                  }}
                >
                  Location Details
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Where Found (Room Number)
                </Text>
                <View
                  style={[
                    {
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: colors.inputBg,
                      borderRadius: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 13,
                      borderWidth: 1.5,
                      borderColor: colors.inputBorder,
                    },
                    postFoundResolvedRoom
                      ? { borderColor: colors.accent, backgroundColor: colors.accentSoft }
                      : postFoundRoomError
                        ? {
                            borderColor: colors.danger,
                            backgroundColor: colors.dangerSoft,
                          }
                        : null,
                  ]}
                >
                  <Ionicons
                    name="location-outline"
                    size={16}
                    color={postFoundResolvedRoom ? colors.accent : colors.textMuted}
                    style={{ marginRight: 8 }}
                  />
                  <TextInput
                    style={{ flex: 1, fontSize: 15, color: colors.text }}
                    placeholder="e.g. 319, 214, 003A"
                    placeholderTextColor={colors.textMuted}
                    value={postFoundRoomInput}
                    onChangeText={handlePostFoundRoomInput}
                    autoCapitalize="characters"
                    maxLength={5}
                  />
                </View>
                {postFoundResolvedRoom && (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: colors.accentSoft,
                      borderRadius: 10,
                      padding: 11,
                      marginTop: 8,
                      borderWidth: 1,
                      borderColor: colors.accentBorder,
                    }}
                  >
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color={colors.accent}
                      style={{ marginRight: 6 }}
                    />
                    <Text
                      style={{
                        fontSize: 13,
                        color: colors.accent,
                        fontWeight: "600",
                      }}
                    >
                      Room {postFoundRoomInput} , {postFoundResolvedRoom.label}
                    </Text>
                  </View>
                )}
                {postFoundRoomError ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: colors.dangerSoft,
                      borderRadius: 10,
                      padding: 10,
                      marginTop: 8,
                      borderWidth: 1,
                      borderColor: colors.dangerBorder,
                    }}
                  >
                    <Ionicons
                      name="alert-circle-outline"
                      size={13}
                      color={colors.danger}
                      style={{ marginRight: 5 }}
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        color: colors.danger,
                        fontWeight: "500",
                      }}
                    >
                      {postFoundRoomError}
                    </Text>
                  </View>
                ) : null}
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Where to Collect
                </Text>
                <TextInput
                  style={{
                    backgroundColor: colors.inputBg,
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 13,
                    fontSize: 15,
                    color: colors.text,
                    borderWidth: 1.5,
                    borderColor: colors.inputBorder,
                    height: 80,
                    textAlignVertical: "top",
                  }}
                  placeholder="e.g., Room 214 after 2PM, or Staff Room 501"
                  placeholderTextColor={colors.textMuted}
                  value={postFoundCollectLocation}
                  onChangeText={setPostFoundCollectLocation}
                  multiline
                  textAlignVertical="top"
                />
              </View>
              {postFoundError ? (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    backgroundColor: colors.dangerSoft,
                    borderRadius: 10,
                    padding: 12,
                    borderWidth: 1,
                    borderColor: colors.dangerBorder,
                  }}
                >
                  <Ionicons
                    name="alert-circle-outline"
                    size={15}
                    color={colors.danger}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={{
                      color: colors.danger,
                      fontSize: 13,
                      fontWeight: "500",
                      flex: 1,
                    }}
                  >
                    {postFoundError}
                  </Text>
                </View>
              ) : null}
              <TouchableOpacity
                style={[
                  {
                    backgroundColor: colors.accent,
                    borderRadius: 12,
                    paddingVertical: 15,
                    alignItems: "center",
                  },
                  postFoundSubmitting && { opacity: 0.55 },
                ]}
                onPress={handlePostFoundSubmit}
                disabled={postFoundSubmitting}
                activeOpacity={0.85}
              >
                {postFoundSubmitting ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <ActivityIndicator color={colors.white} />
                    <Text
                      style={{
                        color: colors.white,
                        fontSize: 15,
                        fontWeight: "700",
                      }}
                    >
                      {postFoundUploadingPhoto
                        ? "Uploading photo..."
                        : "Publishing..."}
                    </Text>
                  </View>
                ) : (
                  <Text
                    style={{ color: colors.white, fontSize: 15, fontWeight: "700" }}
                  >
                    Submit Found Item
                  </Text>
                )}
              </TouchableOpacity>
              <Text
                style={{
                  textAlign: "center",
                  fontSize: 11,
                  color: colors.textMuted,
                  lineHeight: 18,
                  paddingHorizontal: 10,
                }}
              >
                By submitting, you agree to our Terms regarding false claims.
              </Text>
            </ScrollView>
          </View>
      </KeyboardAvoidingView>
      </Modal>}

      {/* Post Lost Modal */}
      {showPostLostModal && <Modal
        visible={showPostLostModal}
        animationType="slide"
        onRequestClose={() => {
          setShowPostLostModal(false);
          resetPostLostForm();
        }}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={{ flex: 1, backgroundColor: colors.bg }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: insets.top + 14,
                paddingHorizontal: 20,
                paddingBottom: 14,
                backgroundColor: colors.headerBg,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              }}
            >
              <TouchableOpacity
                onPress={() => {
                  setShowPostLostModal(false);
                  resetPostLostForm();
                }}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: colors.surfaceAlt,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="arrow-back" size={18} color={colors.text} />
              </TouchableOpacity>
              <Text
                style={{ fontSize: 16, fontWeight: "800", color: colors.text }}
              >
                Post Lost Report
              </Text>
              <View style={{ width: 36 }} />
            </View>
            <ScrollView
              contentContainerStyle={{
                padding: 16,
                gap: 14,
                paddingBottom: 48,
              }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity
                style={{
                  backgroundColor: colors.inputBg,
                  borderRadius: 16,
                  overflow: "hidden",
                  minHeight: 200,
                  borderWidth: 1.5,
                  borderColor: colors.inputBorder,
                  borderStyle: "dashed",
                }}
                onPress={handlePostLostPickPhoto}
                activeOpacity={0.85}
              >
                {postLostPhoto ? (
                  <Image
                    source={{ uri: postLostPhoto.uri }}
                    style={{ width: "100%", height: 220 }}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={{ padding: 32, alignItems: "center", gap: 8 }}>
                    <View
                      style={{
                        width: 60,
                        height: 60,
                        borderRadius: 16,
                        backgroundColor: colors.accentSoft,
                        alignItems: "center",
                        justifyContent: "center",
                        position: "relative",
                        marginBottom: 8,
                      }}
                    >
                      <Ionicons
                        name="camera-outline"
                        size={28}
                        color={colors.accent}
                      />
                      <View
                        style={{
                          position: "absolute",
                          bottom: -4,
                          right: -4,
                          width: 20,
                          height: 20,
                          borderRadius: 6,
                          backgroundColor: colors.accent,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Ionicons name="add" size={13} color={colors.white} />
                      </View>
                    </View>
                    <Text
                      style={{
                        fontSize: 16,
                        fontWeight: "700",
                        color: colors.text,
                      }}
                    >
                      Upload Image (Optional)
                    </Text>
                    <Text
                      style={{
                        fontSize: 13,
                        color: colors.textSecondary,
                        textAlign: "center",
                      }}
                    >
                      Add a photo to help identify your item
                    </Text>
                    <View
                      style={{
                        backgroundColor: colors.accent,
                        borderRadius: 10,
                        paddingVertical: 9,
                        paddingHorizontal: 22,
                        marginTop: 4,
                      }}
                    >
                      <Text
                        style={{
                          color: colors.white,
                          fontSize: 13,
                          fontWeight: "700",
                        }}
                      >
                        Select File
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: 10,
                        color: colors.textMuted,
                        fontWeight: "600",
                        letterSpacing: 0.3,
                        marginTop: 4,
                      }}
                    >
                      JPG, PNG up to 5MB
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
              <View
                style={{
                  backgroundColor: colors.card,
                  borderRadius: 14,
                  padding: 16,
                  borderWidth: 1.5,
                  borderColor: colors.border,
                }}
              >
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "800",
                    color: colors.text,
                    marginBottom: 14,
                    letterSpacing: -0.2,
                  }}
                >
                  Item Information
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Item Name
                </Text>
                <TextInput
                  style={{
                    backgroundColor: colors.inputBg,
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 13,
                    fontSize: 15,
                    color: colors.text,
                    borderWidth: 1.5,
                    borderColor: colors.inputBorder,
                  }}
                  placeholder="e.g. Black iPhone 14"
                  placeholderTextColor={colors.textMuted}
                  value={postLostItemName}
                  onChangeText={setPostLostItemName}
                />
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Category
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginBottom: 4 }}
                >
                  {LF_CATEGORIES_LOST.map((c) => (
                    <TouchableOpacity
                      key={c}
                      style={[
                        {
                          backgroundColor: colors.surfaceAlt,
                          borderRadius: 20,
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          marginRight: 8,
                          borderWidth: 1.5,
                          borderColor: colors.border,
                          marginBottom: 4,
                        },
                        postLostCategory === c && {
                          backgroundColor: colors.accentSoft,
                          borderColor: colors.accent,
                        },
                      ]}
                      onPress={() => setPostLostCategory(c)}
                    >
                      <Text
                        style={[
                          {
                            fontSize: 13,
                            color: colors.text,
                            fontWeight: "500",
                          },
                          postLostCategory === c && {
                            color: colors.accent,
                            fontWeight: "700",
                          },
                        ]}
                      >
                        {c}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Description
                </Text>
                <TextInput
                  style={{
                    backgroundColor: colors.inputBg,
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 13,
                    fontSize: 15,
                    color: colors.text,
                    borderWidth: 1.5,
                    borderColor: colors.inputBorder,
                    height: 80,
                    textAlignVertical: "top",
                  }}
                  placeholder="Color, brand, model, any unique marks..."
                  placeholderTextColor={colors.textMuted}
                  value={postLostDescription}
                  onChangeText={setPostLostDescription}
                  multiline
                  textAlignVertical="top"
                />
              </View>
              <View
                style={{
                  backgroundColor: colors.card,
                  borderRadius: 14,
                  padding: 16,
                  borderWidth: 1.5,
                  borderColor: colors.border,
                }}
              >
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "800",
                    color: colors.text,
                    marginBottom: 14,
                    letterSpacing: -0.2,
                  }}
                >
                  Where & When
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Where Lost (Room Number)
                </Text>
                <View
                  style={[
                    {
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: colors.inputBg,
                      borderRadius: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 13,
                      borderWidth: 1.5,
                      borderColor: colors.inputBorder,
                    },
                    postLostResolvedRoom
                      ? { borderColor: colors.accent, backgroundColor: colors.accentSoft }
                      : postLostRoomError
                        ? {
                            borderColor: colors.danger,
                            backgroundColor: colors.dangerSoft,
                          }
                        : null,
                  ]}
                >
                  <Ionicons
                    name="location-outline"
                    size={16}
                    color={postLostResolvedRoom ? colors.accent : colors.textMuted}
                    style={{ marginRight: 8 }}
                  />
                  <TextInput
                    style={{ flex: 1, fontSize: 15, color: colors.text }}
                    placeholder="e.g. 319, 214, 003A"
                    placeholderTextColor={colors.textMuted}
                    value={postLostRoomInput}
                    onChangeText={handlePostLostRoomInput}
                    autoCapitalize="characters"
                    maxLength={5}
                  />
                </View>
                {postLostResolvedRoom && (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: colors.accentSoft,
                      borderRadius: 10,
                      padding: 11,
                      marginTop: 8,
                      borderWidth: 1,
                      borderColor: colors.accentBorder,
                    }}
                  >
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color={colors.accent}
                      style={{ marginRight: 6 }}
                    />
                    <Text
                      style={{
                        fontSize: 13,
                        color: colors.accent,
                        fontWeight: "600",
                      }}
                    >
                      Room {postLostRoomInput} , {postLostResolvedRoom.label}
                    </Text>
                  </View>
                )}
                {postLostRoomError ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: colors.dangerSoft,
                      borderRadius: 10,
                      padding: 10,
                      marginTop: 8,
                      borderWidth: 1,
                      borderColor: colors.dangerBorder,
                    }}
                  >
                    <Ionicons
                      name="alert-circle-outline"
                      size={13}
                      color={colors.danger}
                      style={{ marginRight: 5 }}
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        color: colors.danger,
                        fontWeight: "500",
                      }}
                    >
                      {postLostRoomError}
                    </Text>
                  </View>
                ) : null}
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Date Lost
                </Text>
                <TextInput
                  style={[
                    {
                      backgroundColor: colors.inputBg,
                      borderRadius: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 13,
                      fontSize: 15,
                      color: colors.text,
                      borderWidth: 1.5,
                      borderColor: colors.inputBorder,
                    },
                    postLostDateError ? { borderColor: colors.danger } : null,
                  ]}
                  placeholder="DD/MM/YYYY"
                  placeholderTextColor={colors.textMuted}
                  value={postLostDateLost}
                  onChangeText={handlePostLostDateInput}
                  keyboardType="numeric"
                  maxLength={10}
                />
                {postLostDateError ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: colors.dangerSoft,
                      borderRadius: 10,
                      padding: 10,
                      marginTop: 8,
                      borderWidth: 1,
                      borderColor: colors.dangerBorder,
                    }}
                  >
                    <Ionicons
                      name="alert-circle-outline"
                      size={13}
                      color={colors.danger}
                      style={{ marginRight: 5 }}
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        color: colors.danger,
                        fontWeight: "500",
                      }}
                    >
                      {postLostDateError}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View
                style={{
                  backgroundColor: colors.card,
                  borderRadius: 14,
                  padding: 16,
                  borderWidth: 1.5,
                  borderColor: colors.border,
                }}
              >
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "800",
                    color: colors.text,
                    marginBottom: 14,
                    letterSpacing: -0.2,
                  }}
                >
                  How to Reach You
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: colors.text,
                    marginBottom: 8,
                    marginTop: 14,
                  }}
                >
                  Contact Info
                </Text>
                <TextInput
                  style={{
                    backgroundColor: colors.inputBg,
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 13,
                    fontSize: 15,
                    color: colors.text,
                    borderWidth: 1.5,
                    borderColor: colors.inputBorder,
                    height: 80,
                    textAlignVertical: "top",
                  }}
                  placeholder="e.g. Call 9876543210, or find me in Classroom 319"
                  placeholderTextColor={colors.textMuted}
                  value={postLostHowToReach}
                  onChangeText={setPostLostHowToReach}
                  multiline
                  textAlignVertical="top"
                />
              </View>
              {postLostError ? (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    backgroundColor: colors.dangerSoft,
                    borderRadius: 10,
                    padding: 12,
                    borderWidth: 1,
                    borderColor: colors.dangerBorder,
                  }}
                >
                  <Ionicons
                    name="alert-circle-outline"
                    size={15}
                    color={colors.danger}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={{
                      color: colors.danger,
                      fontSize: 13,
                      fontWeight: "500",
                      flex: 1,
                    }}
                  >
                    {postLostError}
                  </Text>
                </View>
              ) : null}
              <TouchableOpacity
                style={[
                  {
                    backgroundColor: colors.accent,
                    borderRadius: 12,
                    paddingVertical: 15,
                    alignItems: "center",
                  },
                  postLostSubmitting && { opacity: 0.55 },
                ]}
                onPress={handlePostLostSubmit}
                disabled={postLostSubmitting}
                activeOpacity={0.85}
              >
                {postLostSubmitting ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <ActivityIndicator color={colors.white} />
                    <Text
                      style={{
                        color: colors.white,
                        fontSize: 15,
                        fontWeight: "700",
                      }}
                    >
                      {postLostUploadingPhoto
                        ? "Uploading photo..."
                        : "Publishing..."}
                    </Text>
                  </View>
                ) : (
                  <Text
                    style={{ color: colors.white, fontSize: 15, fontWeight: "700" }}
                  >
                    Post Lost Report
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
</KeyboardAvoidingView>
      </Modal>}
<AttachmentPickerModal
        visible={foundPickerVisible}
        onClose={() => setFoundPickerVisible(false)}
        onGallery={handlePostFoundGallery}
        onCamera={handlePostFoundCamera}
      />
      <AttachmentPickerModal
        visible={lostPickerVisible}
        onClose={() => setLostPickerVisible(false)}
        onGallery={handlePostLostGallery}
        onCamera={handlePostLostCamera}
      />
   </View>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({
    fullTab: { flex: 1, backgroundColor: c.bg },
    tabHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingVertical: 14,
      backgroundColor: c.headerBg,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },
    tabHeaderTitle: { fontSize: 17, fontWeight: "800", color: c.text },
    addBtn: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: c.accent,
      alignItems: "center",
      justifyContent: "center",
    },
    segmentRow: {
      flexDirection: "row",
      backgroundColor: c.surfaceAlt,
      margin: 16,
      borderRadius: 10,
      padding: 3,
      borderWidth: 1.5,
      borderColor: c.border,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 8,
      alignItems: "center",
    },
    segmentBtnActive: {
      backgroundColor: c.card,
      shadowColor: c.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.06,
      shadowRadius: 4,
      elevation: 2,
    },
    segmentBtnText: { fontSize: 13, fontWeight: "600", color: c.textMuted },
    segmentBtnTextActive: { color: c.text, fontWeight: "700" },
    tabContainer: { padding: 16, gap: 12 },
    emptyState: { alignItems: "center", paddingTop: 60, paddingBottom: 20 },
    emptyIconWrap: {
      width: 80,
      height: 80,
      borderRadius: 20,
      backgroundColor: c.accentSoft,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 12,
      borderWidth: 1.5,
      borderColor: c.accentBorder,
    },
    emptyStateTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: c.text,
      marginBottom: 6,
    },
    emptyStateSub: {
      fontSize: 13,
      color: c.textMuted,
      textAlign: "center",
      lineHeight: 20,
      marginBottom: 20,
    },
    actionBtn: {
      backgroundColor: c.accent,
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 28,
      marginTop: 8,
    },
    actionBtnText: { color: c.white, fontSize: 14, fontWeight: "700" },
    lfCard: {
      backgroundColor: c.card,
      borderRadius: 14,
      overflow: "hidden",
      borderWidth: 1.5,
      borderColor: c.border,
      shadowColor: c.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
      elevation: 2,
    },
    lfCardHeader: {
      flexDirection: "row",
      alignItems: "center",
      padding: 14,
      gap: 10,
    },
    lfAvatar: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: c.accentSoft,
      borderWidth: 1.5,
      borderColor: c.accentBorder,
      alignItems: "center",
      justifyContent: "center",
    },
    lfAvatarText: { fontSize: 14, fontWeight: "700", color: c.accent },
    lfPosterName: { fontSize: 14, fontWeight: "600", color: c.text },
    lfPosterTime: { fontSize: 11, color: c.textMuted, marginTop: 1 },
    myPostBadge: {
      backgroundColor: c.accentSoft,
      borderRadius: 6,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderWidth: 1,
      borderColor: c.accentBorder,
      marginLeft: 6,
    },
    myPostBadgeText: {
      fontSize: 9,
      fontWeight: "700",
      color: c.accent,
      letterSpacing: 0.3,
    },
    foundBadge: {
      backgroundColor: c.accent,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 3,
      marginLeft: 6,
    },
    foundBadgeText: {
      fontSize: 9,
      fontWeight: "700",
      color: c.white,
      letterSpacing: 0.3,
    },
    lfImage: { width: "100%", height: 200 },
    lfImageEmpty: {
      width: "100%",
      height: 140,
      backgroundColor: c.surfaceAlt,
      alignItems: "center",
      justifyContent: "center",
    },
    lfBody: { padding: 14 },
    lfTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: c.text,
      marginBottom: 6,
    },
    lfDesc: { fontSize: 13, color: c.textSecondary, lineHeight: 20, marginBottom: 8 },
    lfMetaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      marginBottom: 4,
    },
    lfLocText: { fontSize: 13, color: c.text, fontWeight: "500" },
    lfCollectText: { fontSize: 13, color: c.accent, fontWeight: "500" },
    handoverBtn: {
      backgroundColor: c.accent,
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: "center",
      marginTop: 10,
    },
    handoverBtnText: { color: c.white, fontSize: 14, fontWeight: "700" },
    handedBox: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: c.accentSoft,
      borderRadius: 10,
      padding: 12,
      marginTop: 10,
      borderWidth: 1,
      borderColor: c.accentBorder,
    },
    handedText: { fontSize: 13, fontWeight: "600", color: c.accent },
    modalOverlay: {
      flex: 1,
      backgroundColor: c.modalBackdrop,
      justifyContent: "flex-end",
    },
    modalSheet: {
      backgroundColor: c.modalBg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 24,
      borderTopWidth: 1,
      borderColor: c.border,
    },
    modalHandle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: c.border,
      alignSelf: "center",
      marginBottom: 20,
    },
    modalIssueTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: c.text,
      marginBottom: 16,
      textAlign: "center",
    },
    handoverInput: {
      backgroundColor: c.inputBg,
      borderRadius: 10,
      padding: 14,
      fontSize: 15,
      color: c.text,
      borderWidth: 1.5,
      borderColor: c.inputBorder,
      marginBottom: 8,
    },
    handoverError: {
      fontSize: 13,
      color: c.danger,
      marginBottom: 8,
      fontWeight: "500",
    },
    handoverBtnRow: { flexDirection: "row", gap: 10, marginTop: 8 },
    handoverCancelBtn: {
      flex: 1,
      backgroundColor: c.surfaceAlt,
      borderRadius: 10,
      paddingVertical: 13,
      alignItems: "center",
      borderWidth: 1.5,
      borderColor: c.border,
    },
    handoverCancelText: { fontSize: 14, fontWeight: "600", color: c.textSecondary },
    handoverConfirmBtn: {
      flex: 1,
      backgroundColor: c.accent,
      borderRadius: 10,
      paddingVertical: 13,
      alignItems: "center",
    },
    handoverConfirmText: { fontSize: 14, fontWeight: "700", color: c.white },
  });