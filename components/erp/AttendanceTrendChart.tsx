import React, { memo, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';
import type { SubjectAttendanceItem } from './SubjectAttendanceRow';

type TrendViewMode = 'subjects' | 'timeline';

export interface AttendanceTrendChartProps {
  subjects: SubjectAttendanceItem[];
  onOpenInsights: () => void;
}

export const AttendanceTrendChart = memo(function AttendanceTrendChart({
  subjects,
  onOpenInsights,
}: AttendanceTrendChartProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const [viewMode, setViewMode] = useState<TrendViewMode>('subjects');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const chartSubjects = useMemo(
    () => subjects.filter((s) => s.conducted > 0).slice(0, 10),
    [subjects]
  );

  const svgWidth = Math.max(260, Math.min(width - 40, 560));
  const svgHeight = 140;
  const padL = 28;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = svgWidth - padL - padR;
  const plotH = svgHeight - padT - padB;
  const yOf = (val: number) => padT + plotH * (1 - val / 100);
  const y75 = yOf(75);
  const barW = Math.min(24, (plotW / Math.max(chartSubjects.length, 1)) * 0.48);

  const selected =
    selectedIdx !== null && chartSubjects[selectedIdx] ? chartSubjects[selectedIdx] : null;

  return (
    <View style={[styles.section, { borderBottomColor: colors.divider }]}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.text }]}>Subject Comparison</Text>
        <View style={[styles.tabs, { backgroundColor: colors.surfaceSubtle }]}>
          <TouchableOpacity
            onPress={() => setViewMode('subjects')}
            style={[
              styles.tabBtn,
              viewMode === 'subjects' && { backgroundColor: colors.bg },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                { color: viewMode === 'subjects' ? colors.text : colors.textSecondary },
              ]}
            >
              Subjects
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setViewMode('timeline')}
            style={[
              styles.tabBtn,
              viewMode === 'timeline' && { backgroundColor: colors.bg },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                { color: viewMode === 'timeline' ? colors.text : colors.textSecondary },
              ]}
            >
              Timeline
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {viewMode === 'timeline' ? (
        <View
          style={[
            styles.infoBox,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
          ]}
        >
          <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
          <Text style={[styles.infoText, { color: colors.textSecondary }]}>
            Daily and weekly lecture timestamps are not exposed by VCET ERP&apos;s cumulative summary endpoint. Use the Subjects view to compare course percentages against the 75% target.
          </Text>
        </View>
      ) : chartSubjects.length === 0 ? (
        <View
          style={[
            styles.infoBox,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
          ]}
        >
          <Text style={[styles.infoText, { color: colors.textSecondary }]}>
            No conducted lectures available to plot yet.
          </Text>
        </View>
      ) : (
        <>
          <Svg width={svgWidth} height={svgHeight}>
            <Line
              x1={padL}
              y1={yOf(100)}
              x2={svgWidth - padR}
              y2={yOf(100)}
              stroke={colors.dividerLight}
              strokeWidth={1}
            />
            <Line
              x1={padL}
              y1={yOf(0)}
              x2={svgWidth - padR}
              y2={yOf(0)}
              stroke={colors.divider}
              strokeWidth={1}
            />
            <Line
              x1={padL}
              y1={y75}
              x2={svgWidth - padR}
              y2={y75}
              stroke={colors.warning}
              strokeWidth={1.2}
              strokeDasharray="4,3"
            />
            <SvgText
              x={padL - 5}
              y={yOf(100) + 3}
              textAnchor="end"
              fontSize={9}
              fill={colors.textTertiary}
            >
              100
            </SvgText>
            <SvgText
              x={padL - 5}
              y={y75 + 3}
              textAnchor="end"
              fontSize={9}
              fontWeight="600"
              fill={colors.warning}
            >
              75
            </SvgText>
            <SvgText
              x={padL - 5}
              y={yOf(0) + 3}
              textAnchor="end"
              fontSize={9}
              fill={colors.textTertiary}
            >
              0
            </SvgText>

            {chartSubjects.map((subj, idx) => {
              const xCenter =
                chartSubjects.length === 1
                  ? padL + plotW / 2
                  : padL + (plotW * (idx + 0.5)) / chartSubjects.length;
              const pct = Math.max(0, Math.min(100, subj.percentage));
              const yVal = yOf(pct);
              const bh = Math.max(4, yOf(0) - yVal);
              const barColor =
                pct >= 75 ? colors.success : pct >= 65 ? colors.warning : colors.danger;
              const shortLabel = (subj.code || `S${idx + 1}`).slice(-4);
              const isSelected = selectedIdx === idx;

              return (
                <React.Fragment key={`${subj.code}-${idx}`}>
                  <Rect
                    x={xCenter - barW / 2}
                    y={yVal}
                    width={barW}
                    height={bh}
                    rx={4}
                    fill={barColor}
                    opacity={isSelected ? 1 : 0.85}
                    onPress={() => setSelectedIdx(idx)}
                  />
                  <SvgText
                    x={xCenter}
                    y={svgHeight - 5}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={isSelected ? '700' : '500'}
                    fill={isSelected ? colors.text : colors.textSecondary}
                  >
                    {shortLabel}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>

          <View style={styles.readout}>
            {selected ? (
              <>
                <Text style={[styles.readoutBold, { color: colors.text }]} numberOfLines={1}>
                  {selected.code || selected.name}: {selected.percentage.toFixed(1)}%
                </Text>
                <Text style={[styles.readoutMeta, { color: colors.textSecondary }]}>
                  P: {selected.attended} · A: {Math.max(0, selected.conducted - selected.attended)} · Total: {selected.conducted}
                </Text>
              </>
            ) : (
              <>
                <Text style={[styles.readoutMeta, { color: colors.textSecondary }]}>
                  Tap a bar to inspect lecture counts
                </Text>
                <Text style={[styles.readoutMeta, { color: colors.textSecondary }]}>
                  Target: 75%
                </Text>
              </>
            )}
          </View>
        </>
      )}

      <TouchableOpacity
        onPress={onOpenInsights}
        style={styles.insightsLink}
        activeOpacity={0.75}
      >
        <Ionicons name="options-outline" size={15} color={colors.accent} />
        <Text style={[styles.insightsText, { color: colors.accent }]}>
          Attendance Insights & Calculator
        </Text>
        <Ionicons name="arrow-forward" size={14} color={colors.accent} />
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  tabs: {
    flexDirection: 'row',
    gap: 4,
    padding: 2,
    borderRadius: 8,
  },
  tabBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tabText: {
    fontSize: 11,
    fontWeight: '600',
  },
  readout: {
    marginTop: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  readoutBold: {
    fontSize: 11.5,
    fontWeight: '700',
    flex: 1,
  },
  readoutMeta: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  insightsLink: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  insightsText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  infoBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  infoText: {
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
});
