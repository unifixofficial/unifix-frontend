import { AppIcon } from "@/components/AppIcon";
import { useRouter } from "expo-router";
import { getValidAccessToken } from '@/utils/secureAuth';
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppTheme, ThemeColors } from "@/theme";
import ConfirmModal from "@/components/ConfirmModal";
import Toast from "@/components/Toast";
import { useToast } from "@/hooks/useToast";
import {
  ActivityIndicator,
  KeyboardAvoidingView, Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { authAPI } from "../../services/api";



function isValidDate(dateStr: string): boolean {
  const parts = dateStr.trim().split("/");
  if (parts.length !== 3) return false;
  const day = parseInt(parts[0]);
  const month = parseInt(parts[1]);
  const year = parseInt(parts[2]);
  if (!day || !month || !year || day < 1 || day > 31 || month < 1 || month > 12) return false;
  const inputDate = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return inputDate <= today;
}

export default function ReportRaggingScreen() {
  const [incidentDate, setIncidentDate] = useState("");
  const [dateError, setDateError] = useState("");
  const [incidentTime, setIncidentTime] = useState("");
  const [roomInput, setRoomInput] = useState("");
  const [description, setDescription] = useState("");
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [bullyDescription, setBullyDescription] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
 const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitModal, setSubmitModal] = useState(false);
  const [submitModalMessage, setSubmitModalMessage] = useState("");
  const { toast, toastProps } = useToast();
  const router = useRouter();
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  useEffect(() => {
    getValidAccessToken().then((token) => {
      if (!token) router.replace("/login" as any);
    });
  }, [router]);

  const handleDateInput = (val: string) => {
    let digits = val.replace(/\D/g, "").slice(0, 8);
    let formatted = digits.slice(0, 2);
    if (digits.length > 2) formatted += "/" + digits.slice(2, 4);
    if (digits.length > 4) formatted += "/" + digits.slice(4, 8);
    setIncidentDate(formatted);
    setDateError("");
    if (formatted.length === 10 && !isValidDate(formatted)) {
      setDateError("Date cannot be in the future.");
    }
  };

const handleRoomInput = (val: string) => {
    setRoomInput(val);
  };
const locationText = roomInput.trim();

const handleSubmit = () => {
    setError("");
    if (!incidentDate.trim()) return setError("Please enter the date of the incident.");
    if (!isValidDate(incidentDate)) return setError("Please enter a valid date.");
    if (!roomInput.trim()) return setError("Please enter the location.");
    if (!description.trim()) return setError("Please describe what happened.");
    if (description.trim().length < 30) return setError("Please describe in at least 30 characters.");
    setSubmitModalMessage(
      isAnonymous
        ? "Your report will be submitted anonymously. HOD will be notified without your identity."
        : "Your name and details will be shared with HOD. Do you want to proceed?"
    );
    setSubmitModal(true);
  };

  const executeSubmit = async () => {
    setSubmitModal(false);
    setSubmitting(true);
    try {
      await authAPI.reportRagging({
        incidentDate: incidentDate.trim(),
        incidentTime: incidentTime.trim(),
        location: locationText,
        description: description.trim(),
        bullyDescription: bullyDescription.trim(),
        isAnonymous,
      });
      toast("Your ragging report has been submitted. The HOD has been notified and will take appropriate action.", "success");
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = setTimeout(() => router.back(), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to submit. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
  <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.headerBg} />
      <View style={s.root}>
        <Toast {...toastProps} />
        <ConfirmModal
          visible={submitModal}
          variant="confirm"
          title="Submit Report"
          message={submitModalMessage}
          confirmText="Submit"
          cancelText="Cancel"
          onCancel={() => setSubmitModal(false)}
          onConfirm={executeSubmit}
        />
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
            <AppIcon name="arrow-back" size={18} color={colors.text} />
          </TouchableOpacity>
          <Text style={s.headerTitle}>Report Ragging</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

          {/* Warning Banner */}
          <View style={s.warningBanner}>
            <AppIcon name="shield-checkmark" size={22} color={colors.danger} style={{ marginRight: 10 }} />
            <View style={{ flex: 1 }}>
              <Text style={s.warningTitle}>Confidential Report</Text>
              <Text style={s.warningDesc}>This report goes directly to the HOD only. Your information is protected under UGC Anti-Ragging regulations.</Text>
            </View>
          </View>

          {/* Anonymous Toggle */}
          <View style={s.section}>
            <Text style={s.sectionTitle}>Identity</Text>
            <View style={s.anonymousRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Submit Anonymously</Text>
                <Text style={s.sublabel}>HOD will not see your name or details</Text>
              </View>
              <Switch
                value={isAnonymous}
                onValueChange={setIsAnonymous}
                trackColor={{ false: colors.border, true: colors.accent }}
                thumbColor={colors.white}
              />
            </View>
            {!isAnonymous && (
              <View style={s.namedNote}>
                <AppIcon name="information-circle-outline" size={14} color={colors.info} style={{ marginRight: 6 }} />
                <Text style={s.namedNoteText}>Your name, email, roll number, branch and year will be shared with HOD only.</Text>
              </View>
            )}
          </View>

          {/* Incident Details */}
          <View style={s.section}>
            <Text style={s.sectionTitle}>Incident Details</Text>

            <Text style={s.label}>Date of Incident <Text style={s.required}>*</Text></Text>
            <TextInput
              style={[s.input, dateError ? { borderColor: colors.danger } : null]}
              placeholder="DD/MM/YYYY"
              placeholderTextColor={colors.textMuted}
              value={incidentDate}
              onChangeText={handleDateInput}
              keyboardType="numeric"
              maxLength={10}
            />
            {dateError ? <Text style={s.fieldError}>{dateError}</Text> : null}

            <Text style={s.label}>Time of Incident (optional)</Text>
            <TextInput
              style={s.input}
              placeholder="e.g. 2:30 PM or After college hours"
              placeholderTextColor={colors.textMuted}
              value={incidentTime}
              onChangeText={setIncidentTime}
            />

   <Text style={s.label}>Location <Text style={s.required}>*</Text></Text>
            <TextInput
              style={s.input}
              placeholder="e.g. Near Staff Room 201, Canteen, Ground Floor Corridor"
              placeholderTextColor={colors.textMuted}
              value={roomInput}
              onChangeText={handleRoomInput}
              autoCapitalize="sentences"
            />
          </View>

          {/* Description */}
          <View style={s.section}>
            <Text style={s.sectionTitle}>What Happened</Text>
            <Text style={s.label}>Describe the Incident <Text style={s.required}>*</Text></Text>
            <TextInput
              style={[s.input, s.textarea]}
              placeholder="Describe what happened in detail. Include what was said or done, how many people were involved, etc."
              placeholderTextColor={colors.textMuted}
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
            />
            <Text style={[s.charCount, description.length < 30 && description.length > 0 ? { color: colors.danger } : null]}>
              {description.length} chars {description.length < 30 && description.length > 0 ? `(${30 - description.length} more needed)` : ""}
            </Text>

            <Text style={s.label}>Description of Person(s) Involved (optional)</Text>
            <TextInput
              style={[s.input, { height: 80, textAlignVertical: "top" }]}
              placeholder="e.g. Senior student, tall, wearing blue jacket. Department, year if known."
              placeholderTextColor={colors.textMuted}
              value={bullyDescription}
              onChangeText={setBullyDescription}
              multiline
              textAlignVertical="top"
            />
          </View>

          {/* Legal Note */}
          <View style={s.legalNote}>
            <AppIcon name="document-text-outline" size={16} color={colors.textSecondary} style={{ marginRight: 8, marginTop: 1 }} />
            <Text style={s.legalText}>
              Under UGC Regulations 2009 and Maharashtra Prohibition of Ragging Act, all ragging complaints must be addressed within 72 hours. False complaints are also punishable.
            </Text>
          </View>

          {error ? (
            <View style={s.errorBox}>
              <AppIcon name="alert-circle-outline" size={15} color={colors.danger} style={{ marginRight: 6 }} />
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[s.submitBtn, submitting && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <ActivityIndicator color={colors.white} />
                <Text style={s.submitBtnText}>Submitting...</Text>
              </View>
            ) : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <AppIcon name="send-outline" size={16} color={colors.white} />
                <Text style={s.submitBtnText}>Submit Report to HOD</Text>
              </View>
            )}
          </TouchableOpacity>

        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 56, paddingHorizontal: 20, paddingBottom: 14, backgroundColor: c.headerBg, borderBottomWidth: 1, borderBottomColor: c.border },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: c.surfaceAlt, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 16, fontWeight: "800", color: c.text },
  container: { padding: 16, gap: 14, paddingBottom: 48 },
  warningBanner: { flexDirection: "row", alignItems: "flex-start", backgroundColor: c.dangerSoft, borderRadius: 14, padding: 16, borderWidth: 1.5, borderColor: c.dangerBorder },
  warningTitle: { fontSize: 14, fontWeight: "800", color: c.danger, marginBottom: 4 },
  warningDesc: { fontSize: 12, color: c.dangerText, lineHeight: 18 },
  section: { backgroundColor: c.card, borderRadius: 14, padding: 16, borderWidth: 1.5, borderColor: c.border },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: c.text, marginBottom: 14, letterSpacing: -0.2 },
  label: { fontSize: 13, fontWeight: "600", color: c.text, marginBottom: 8, marginTop: 12 },
  sublabel: { fontSize: 11, color: c.textMuted, marginTop: 2 },
  required: { color: c.danger },
  input: { backgroundColor: c.inputBg, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: c.text, borderWidth: 1.5, borderColor: c.inputBorder },
  textarea: { height: 120, textAlignVertical: "top" },
  inputWrap: { flexDirection: "row", alignItems: "center", backgroundColor: c.inputBg, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, borderWidth: 1.5, borderColor: c.inputBorder },
  inputWrapSuccess: { borderColor: c.accent, backgroundColor: c.accentSoft },
  inputWrapError: { borderColor: c.danger },
  inputInner: { flex: 1, fontSize: 15, color: c.text },
  resolvedBox: { flexDirection: "row", alignItems: "center", backgroundColor: c.accentSoft, borderRadius: 10, padding: 10, marginTop: 8, borderWidth: 1, borderColor: c.accentBorder },
  resolvedText: { fontSize: 13, color: c.accent, fontWeight: "600" },
  fieldError: { fontSize: 12, color: c.danger, marginTop: 6, fontWeight: "500" },
  anonymousRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 },
  namedNote: { flexDirection: "row", alignItems: "flex-start", backgroundColor: c.infoSoft, borderRadius: 10, padding: 10, marginTop: 10, borderWidth: 1, borderColor: c.infoBorder },
  namedNoteText: { flex: 1, fontSize: 12, color: c.infoText, lineHeight: 18 },
  charCount: { fontSize: 11, color: c.textMuted, marginTop: 4, textAlign: "right" },
  legalNote: { flexDirection: "row", alignItems: "flex-start", backgroundColor: c.surfaceAlt, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: c.border },
  legalText: { flex: 1, fontSize: 12, color: c.textSecondary, lineHeight: 18 },
  errorBox: { flexDirection: "row", alignItems: "center", backgroundColor: c.dangerSoft, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: c.dangerBorder },
  errorText: { color: c.danger, fontSize: 13, fontWeight: "500", flex: 1 },
  submitBtn: { backgroundColor: c.danger, borderRadius: 12, paddingVertical: 15, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 },
  submitBtnText: { color: c.white, fontSize: 15, fontWeight: "700" },
});