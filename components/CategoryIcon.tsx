import React, { memo } from "react";
import Svg, { Circle, Line, Path, Polygon, Rect } from "react-native-svg";

export type CategoryKey =
  | "electrical"
  | "plumbing"
  | "carpentry"
  | "cleaning"
  | "technician"
  | "washroom"
  | "safety"
  | "lab"
  | "others";

export interface CategoryMeta {
  key: CategoryKey;
  color: string;
}

export const CATEGORY_COLOR_MAP: Record<CategoryKey, string> = {
  electrical: "#f59e0b",
  plumbing: "#3b82f6",
  carpentry: "#8b5cf6",
  cleaning: "#10b981",
  technician: "#0ea5e9",
  washroom: "#ec4899",
  safety: "#ef4444",
  lab: "#06b6d4",
  others: "#6b7280",
};

const KEYWORD_MAP: [string, CategoryKey][] = [
  ["electrical", "electrical"],
  ["electric", "electrical"],
  ["plumbing", "plumbing"],
  ["water", "plumbing"],
  ["carpentry", "carpentry"],
  ["carpenter", "carpentry"],
  ["cleaning", "cleaning"],
  ["clean", "cleaning"],
  ["technician", "technician"],
  ["technical", "technician"],
  ["it /", "technician"],
  ["washroom", "washroom"],
  ["restroom", "washroom"],
  ["safety", "safety"],
  ["lab", "lab"],
  ["civil", "others"],
  ["other", "others"],
];

export function resolveCategoryKey(category?: string | null): CategoryKey {
  if (!category) return "others";
  const normalized = category.trim().toLowerCase();
  if (normalized in CATEGORY_COLOR_MAP) {
    return normalized as CategoryKey;
  }
  for (const [keyword, key] of KEYWORD_MAP) {
    if (normalized.includes(keyword)) {
      return key;
    }
  }
  return "others";
}

export function getCategoryColor(category?: string | null): string {
  return CATEGORY_COLOR_MAP[resolveCategoryKey(category)];
}

interface SvgIconProps {
  size: number;
  color: string;
}

function ElectricalSvg({ size, color }: SvgIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="13 2 4 14 11 14 10 22 20 10 13 10 13 2"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function PlumbingSvg({ size, color }: SvgIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.5C12 2.5 5.5 10.2 5.5 14.5C5.5 18.09 8.41 21 12 21C15.59 21 18.5 18.09 18.5 14.5C18.5 10.2 12 2.5 12 2.5Z"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M9.5 15.2C9.5 16.6 10.4 17.7 11.7 18"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function CarpentrySvg({ size, color }: SvgIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M14.7 4.3L19.7 9.3L17.2 11.8L12.2 6.8L14.7 4.3Z"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M12.2 6.8L9.8 4.4C8.9 3.5 7.4 3.5 6.5 4.4L5.5 5.4L8.6 8.5"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M14 9.5L4.6 18.9C4 19.5 4 20.4 4.6 21C5.2 21.6 6.1 21.6 6.7 21L16.1 11.6"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CleaningSvg({ size, color }: SvgIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3L13.7 7.8L18.5 9.5L13.7 11.2L12 16L10.3 11.2L5.5 9.5L10.3 7.8L12 3Z"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M18.5 15L19.3 17.2L21.5 18L19.3 18.8L18.5 21L17.7 18.8L15.5 18L17.7 17.2L18.5 15Z"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.65}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={5.5} cy={17.5} r={1.2} fill={color} />
    </Svg>
  );
}

function TechnicianSvg({ size, color }: SvgIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={3}
        y={4}
        width={18}
        height={12}
        rx={2.2}
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line
        x1={8}
        y1={20}
        x2={16}
        y2={20}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
      />
      <Line
        x1={12}
        y1={16}
        x2={12}
        y2={20}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
      />
      <Path
        d="M9.5 9.5L8 11L9.5 12.5M14.5 9.5L16 11L14.5 12.5"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function WashroomSvg({ size, color }: SvgIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line
        x1={12}
        y1={4}
        x2={12}
        y2={20}
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
      />
      <Circle
        cx={7}
        cy={6.2}
        r={1.7}
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.75}
      />
      <Path
        d="M4.8 14.5V11.2C4.8 10.3 5.5 9.6 6.4 9.6H7.6C8.5 9.6 9.2 10.3 9.2 11.2V14.5H8V19.5H6V14.5H4.8Z"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle
        cx={17}
        cy={6.2}
        r={1.7}
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.75}
      />
      <Path
        d="M15.4 9.6H18.6L19.6 15.2H18V19.5H16V15.2H14.4L15.4 9.6Z"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function SafetySvg({ size, color }: SvgIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.8L4.5 6V11.6C4.5 16.4 7.7 20.6 12 21.8C16.3 20.6 19.5 16.4 19.5 11.6V6L12 2.8Z"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line
        x1={12}
        y1={8.2}
        x2={12}
        y2={12.8}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Circle cx={12} cy={15.8} r={1} fill={color} />
    </Svg>
  );
}

function LabSvg({ size, color }: SvgIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9.5 3.5H14.5M10.5 3.5V9L5.4 17.6C4.8 18.6 5.5 20 6.7 20H17.3C18.5 20 19.2 18.6 18.6 17.6L13.5 9V3.5"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line
        x1={7.5}
        y1={14.5}
        x2={16.5}
        y2={14.5}
        stroke={color}
        strokeWidth={1.65}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function OthersSvg({ size, color }: SvgIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M14.7 6.3A4.5 4.5 0 0 0 9.1 11.9L4.4 16.6A1.5 1.5 0 0 0 6.5 18.7L11.2 14A4.5 4.5 0 0 0 16.8 8.4L14.3 10.9L12.2 8.8L14.7 6.3Z"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const ICON_COMPONENTS: Record<CategoryKey, React.ComponentType<SvgIconProps>> = {
  electrical: ElectricalSvg,
  plumbing: PlumbingSvg,
  carpentry: CarpentrySvg,
  cleaning: CleaningSvg,
  technician: TechnicianSvg,
  washroom: WashroomSvg,
  safety: SafetySvg,
  lab: LabSvg,
  others: OthersSvg,
};

export interface CategoryIconProps {
  category?: string | null;
  size?: number;
  color?: string;
}

export const CategoryIcon = memo(function CategoryIcon({
  category,
  size = 18,
  color,
}: CategoryIconProps) {
  const key = resolveCategoryKey(category);
  const resolvedColor = color ?? CATEGORY_COLOR_MAP[key];
  const IconComponent = ICON_COMPONENTS[key];
  return <IconComponent size={size} color={resolvedColor} />;
});

export default CategoryIcon;
