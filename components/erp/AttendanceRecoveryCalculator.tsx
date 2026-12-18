import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedBottomSheet } from '@/components/ui';
import { useAppTheme } from '@/theme';
import { computeAttendanceRecovery } from './AttendanceProgress';
import type { SubjectAttendanceItem } from './SubjectAttendanceRow';

export const AttendanceRecoveryCalculator = memo(function AttendanceRecoveryCalculator({
  visible,
  semesterLabel,
  attended,
  conducted,
  subjects,
  simAttend,
  simMiss,
  onStepAttend,
  onStepMiss,
  onClose,
}: {
  visible: boolean;
  semesterLabel: string;
  attended: number;
  conducted: number;
  subjects: SubjectAttendanceItem[];
  simAttend: number;
  simMiss: number;
  onStepAttend: (delta: number) => void;
  onStepMiss: (delta: number) => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();

  const activeSubjects = subjects.filter((s) => s.conducted > 0);
  const below = activeSubjects.filter((s) => s.percentage < 75);
  const sortedDesc = [...activeSubjects].sort((a, b) => b.percentage - a.percentage);
  const best = sortedDesc[0];
  const lowest = sortedDesc[sortedDesc.length - 1];

  const simPresent = attended + simAttend;
  const simTotal = conducted + simAttend + simMiss;
  const simPct = simTotal > 0 ? (simPresent / simTotal) * 100 : 0;
  const simTone =
    simPct >= 75 ? colors.success : simPct >= 65 ? colors.warning : colors.danger;
  const simRec = computeAttendanceRecovery(simPresent, simTotal);

  return (
    <ThemedBottomSheet
      visible={visible}
      title="Attendance Insights"
      subtitle={`${semesterLabel || 'Current Semester'} · Recovery planner`}
      onClose={onClose}
    >
      <View>
        <View style={[styles.row, { borderBottomColor: colors.dividerLight }]}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>Subjects below 75%</Text>
          <Text
            style={[
              styles.rowVal,
              { color: below.length > 0 ? colors.warning : colors.success },
            ]}
          >
            {below.length}
          </Text>
        </View>

        {best && (
          <View style={[styles.row, { borderBottomColor: colors.dividerLight }]}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>Highest</Text>
            <Text style={[styles.rowVal, { color: colors.success }]}>
              {best.percentage.toFixed(1)}% · {best.code || best.name.slice(0, 14)}
            </Text>
          </View>
        )}

        {lowest && (
          <View style={styles.row}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>Lowest</Text>
            <Text style={[styles.rowVal, { color: colors.danger }]}>
              {lowest.percentage.toFixed(1)}% · {lowest.code || lowest.name.slice(0, 14)}
            </Text>
          </View>
        )}

        <View
          style={[
            styles.calcPanel,
            { backgroundColor: colors.bgSubtle, borderColor: colors.divider },
          ]}
        >
          <View style={styles.calcHead}>
            <Text style={[styles.calcTitle, { color: colors.text }]}>What-if Calculator</Text>
            <Text style={[styles.calcPct, { color: simTone }]}>{simPct.toFixed(2)}%</Text>
          </View>

          <View style={styles.ctrlRow}>
            <Text style={[styles.ctrlLabel, { color: colors.text }]}>Attend next lectures</Text>
            <View
              style={[
                styles.stepper,
                { backgroundColor: colors.bg, borderColor: colors.divider },
              ]}
            >
              <TouchableOpacity
                onPress={() => onStepAttend(-1)}
                style={styles.stepBtn}
                accessibilityLabel="Decrease lectures to attend"
              >
                <Ionicons name="remove" size={16} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.stepVal, { color: colors.text }]}>{simAttend}</Text>
              <TouchableOpacity
                onPress={() => onStepAttend(1)}
                style={styles.stepBtn}
                accessibilityLabel="Increase lectures to attend"
              >
                <Ionicons name="add" size={16} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.ctrlRow}>
            <Text style={[styles.ctrlLabel, { color: colors.text }]}>Miss next lectures</Text>
            <View
              style={[
                styles.stepper,
                { backgroundColor: colors.bg, borderColor: colors.divider },
              ]}
            >
              <TouchableOpacity
                onPress={() => onStepMiss(-1)}
                style={styles.stepBtn}
                accessibilityLabel="Decrease lectures to miss"
              >
                <Ionicons name="remove" size={16} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.stepVal, { color: colors.text }]}>{simMiss}</Text>
              <TouchableOpacity
                onPress={() => onStepMiss(1)}
                style={styles.stepBtn}
                accessibilityLabel="Increase lectures to miss"
              >
                <Ionicons name="add" size={16} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          <Text style={[styles.calcHint, { color: colors.textSecondary }]}>
            {simRec.message} ({simPresent}/{simTotal} lectures)
          </Text>
        </View>
      </View>
    </ThemedBottomSheet>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  rowLabel: {
    fontSize: 13,
  },
  rowVal: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  calcPanel: {
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  calcHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  calcTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  calcPct: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  ctrlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  ctrlLabel: {
    fontSize: 13,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  stepBtn: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    fontSize: 13.5,
    fontWeight: '700',
    minWidth: 22,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  calcHint: {
    fontSize: 12,
    marginTop: 12,
    lineHeight: 17,
  },
});
