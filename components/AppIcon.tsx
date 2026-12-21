import React, { memo } from "react";
import { type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Line, Path, Polygon, Polyline, Rect } from "react-native-svg";

interface SvgRenderContext {
  color: string;
}

type SvgRenderer = (ctx: SvgRenderContext) => React.ReactNode;

const SW = 1.85;

const renderOutlineOrFilled = (
  filled: boolean,
  color: string,
  node: React.ReactElement
) => node;
void renderOutlineOrFilled;

const makeChevron = (d: string): SvgRenderer => {
  const ChevronIcon: SvgRenderer = ({ color }) => (
    <Path
      d={d}
      stroke={color}
      strokeWidth={SW}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
  return ChevronIcon;
};

const makeArrow = (d: string): SvgRenderer => {
  const ArrowIcon: SvgRenderer = ({ color }) => (
    <Path
      d={d}
      stroke={color}
      strokeWidth={SW}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
  return ArrowIcon;
};

const ICON_REGISTRY = {
  // Navigation & Arrows
  "arrow-back": makeArrow("M19 12H5M12 19l-7-7 7-7"),
  "arrow-back-outline": makeArrow("M19 12H5M12 19l-7-7 7-7"),
  "arrow-forward": makeArrow("M5 12h14M12 5l7 7-7 7"),
  "chevron-back": makeChevron("M15 18l-6-6 6-6"),
  "chevron-forward": makeChevron("M9 18l6-6-6-6"),
  "chevron-down": makeChevron("M6 9l6 6 6-6"),
  "chevron-up": makeChevron("M18 15l-6-6-6 6"),
  "open-outline": ({ color }) => (
    <>
      <Path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="15 3 21 3 21 9" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={10} y1={14} x2={21} y2={3} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "expand-outline": ({ color }) => (
    <>
      <Polyline points="15 3 21 3 21 9" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="9 21 3 21 3 15" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={21} y1={3} x2={14} y2={10} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={3} y1={21} x2={10} y2={14} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),

  // Basic Actions
  add: ({ color }) => (
    <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={2.1} strokeLinecap="round" />
  ),
  remove: ({ color }) => (
    <Path d="M5 12h14" stroke={color} strokeWidth={2.1} strokeLinecap="round" />
  ),
  close: ({ color }) => (
    <Path d="M18 6L6 18M6 6l12 12" stroke={color} strokeWidth={2} strokeLinecap="round" />
  ),
  "close-outline": ({ color }) => (
    <Path d="M18 6L6 18M6 6l12 12" stroke={color} strokeWidth={SW} strokeLinecap="round" />
  ),
  checkmark: ({ color }) => (
    <Polyline points="20 6 9 17 4 12" stroke={color} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
  ),
  "refresh-outline": ({ color }) => (
    <>
      <Path d="M21 12a9 9 0 1 1-2.64-6.36" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Polyline points="21 3 21 9 15 9" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "reload-outline": ({ color }) => (
    <>
      <Path d="M21 12a9 9 0 1 1-2.64-6.36" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Polyline points="21 3 21 9 15 9" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "download-outline": ({ color }) => (
    <>
      <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="7 10 12 15 17 10" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={12} y1={15} x2={12} y2={3} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "cloud-upload-outline": ({ color }) => (
    <>
      <Path d="M16 16l-4-4-4 4M12 12v9" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "cloud-offline-outline": ({ color }) => (
    <>
      <Path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0 4 15h9a5 5 0 0 0 1.7-.3" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={1} y1={1} x2={23} y2={23} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "send-outline": ({ color }) => (
    <>
      <Line x1={22} y1={2} x2={11} y2={13} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Polygon points="22 2 15 22 11 13 2 9 22 2" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "create-outline": ({ color }) => (
    <>
      <Path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "log-out-outline": ({ color }) => (
    <>
      <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="16 17 21 12 16 7" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={21} y1={12} x2={9} y2={12} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  search: ({ color }) => (
    <>
      <Circle cx={11} cy={11} r={7.5} stroke={color} strokeWidth={2.2} />
      <Line x1={20.5} y1={20.5} x2={16.5} y2={16.5} stroke={color} strokeWidth={2.2} strokeLinecap="round" />
    </>
  ),
  "search-outline": ({ color }) => (
    <>
      <Circle cx={11} cy={11} r={7.5} stroke={color} strokeWidth={SW} />
      <Line x1={20.5} y1={20.5} x2={16.5} y2={16.5} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "options-outline": ({ color }) => (
    <>
      <Line x1={4} y1={21} x2={4} y2={14} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={4} y1={10} x2={4} y2={3} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={12} y1={21} x2={12} y2={12} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={12} y1={8} x2={12} y2={3} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={20} y1={21} x2={20} y2={16} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={20} y1={12} x2={20} y2={3} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={1} y1={14} x2={7} y2={14} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={9} y1={8} x2={15} y2={8} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={17} y1={16} x2={23} y2={16} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "settings-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={SW} />
      <Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" stroke={color} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),

  // Status & Alerts
  "checkmark-circle": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} />
      <Polyline points="8.5 12.5 11 15 16 9.5" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "checkmark-circle-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={SW} />
      <Polyline points="8.5 12.5 11 15 16 9.5" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "close-circle": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} />
      <Path d="M15 9l-6 6M9 9l6 6" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  "close-circle-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={SW} />
      <Path d="M15 9l-6 6M9 9l6 6" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "alert-circle": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} />
      <Line x1={12} y1={8} x2={12} y2={12.5} stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={12} cy={16} r={1} fill={color} />
    </>
  ),
  "alert-circle-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={SW} />
      <Line x1={12} y1={8} x2={12} y2={12.5} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Circle cx={12} cy={16} r={1} fill={color} />
    </>
  ),
  "information-circle": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} />
      <Line x1={12} y1={11} x2={12} y2={16} stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={12} cy={8} r={1} fill={color} />
    </>
  ),
  "information-circle-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={SW} />
      <Line x1={12} y1={11} x2={12} y2={16} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Circle cx={12} cy={8} r={1} fill={color} />
    </>
  ),
  "help-circle-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={SW} />
      <Path d="M9.5 9a2.5 2.5 0 0 1 5 .8c0 1.7-2.5 2.2-2.5 3.7" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Circle cx={12} cy={17} r={1} fill={color} />
    </>
  ),
  warning: ({ color }) => (
    <>
      <Path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={12} y1={9} x2={12} y2={13.5} stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={12} cy={17} r={1} fill={color} />
    </>
  ),
  "warning-outline": ({ color }) => (
    <>
      <Path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={12} y1={9} x2={12} y2={13.5} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Circle cx={12} cy={17} r={1} fill={color} />
    </>
  ),
  "ellipse-outline": ({ color }) => (
    <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={SW} />
  ),

  // Home & Navigation Tabs
  home: ({ color }) => (
    <Path d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5H15v-6h-6v6H4.5A1.5 1.5 0 0 1 3 20v-9.5z" fill={color} fillOpacity={0.22} stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  "home-outline": ({ color }) => (
    <Path d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5H15v-6h-6v6H4.5A1.5 1.5 0 0 1 3 20v-9.5z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),

  // User & People
  person: ({ color }) => (
    <>
      <Circle cx={12} cy={7.5} r={4} fill={color} fillOpacity={0.22} stroke={color} strokeWidth={SW} />
      <Path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" fill={color} fillOpacity={0.22} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "person-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={7.5} r={4} stroke={color} strokeWidth={SW} />
      <Path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "person-circle": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} />
      <Circle cx={12} cy={9.5} r={3} stroke={color} strokeWidth={SW} />
      <Path d="M6.8 19a6 6 0 0 1 10.4 0" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "person-circle-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={SW} />
      <Circle cx={12} cy={9.5} r={3} stroke={color} strokeWidth={SW} />
      <Path d="M6.8 19a6 6 0 0 1 10.4 0" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "person-add-outline": ({ color }) => (
    <>
      <Circle cx={9.5} cy={7.5} r={3.5} stroke={color} strokeWidth={SW} />
      <Path d="M3 20a6.5 6.5 0 0 1 13 0" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Path d="M19 8v6M16 11h6" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  people: ({ color }) => (
    <>
      <Circle cx={9} cy={8} r={3.2} fill={color} fillOpacity={0.22} stroke={color} strokeWidth={SW} />
      <Path d="M2.5 19.5a6.5 6.5 0 0 1 13 0" fill={color} fillOpacity={0.22} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Circle cx={16.5} cy={9} r={2.5} stroke={color} strokeWidth={SW} />
      <Path d="M17.5 14a5 5 0 0 1 4 5.5" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "people-outline": ({ color }) => (
    <>
      <Circle cx={9} cy={8} r={3.2} stroke={color} strokeWidth={SW} />
      <Path d="M2.5 19.5a6.5 6.5 0 0 1 13 0" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Circle cx={16.5} cy={9} r={2.5} stroke={color} strokeWidth={SW} />
      <Path d="M17.5 14a5 5 0 0 1 4 5.5" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "man-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={5} r={2.3} stroke={color} strokeWidth={SW} />
      <Path d="M9 9.5h6l.5 6H14v5h-4v-5H8.5L9 9.5z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
    </>
  ),
  "woman-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={5} r={2.3} stroke={color} strokeWidth={SW} />
      <Path d="M9.5 9.5h5l2 6.5H14v4.5h-4V16H7.5l2-6.5z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
    </>
  ),
  "transgender-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={4.5} stroke={color} strokeWidth={SW} />
      <Path d="M15.2 8.8L20 4M16 4h4v4M8.8 8.8L4 4M8 4H4v4M12 16.5V21M9.5 19h5" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),

  // Communication
  call: ({ color }) => (
    <Path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  "call-outline": ({ color }) => (
    <Path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  mail: ({ color }) => (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} />
      <Polyline points="3 7 12 13 21 7" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "mail-outline": ({ color }) => (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2} stroke={color} strokeWidth={SW} />
      <Polyline points="3 7 12 13 21 7" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "mail-unread-outline": ({ color }) => (
    <>
      <Path d="M21 10.5V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h9.5" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Polyline points="3 7 12 13 17.5 9.5" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={19} cy={5} r={2.5} fill={color} />
    </>
  ),
  "chatbubble-outline": ({ color }) => (
    <Path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  "notifications-outline": ({ color }) => (
    <>
      <Path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M13.73 21a2 2 0 0 1-3.46 0" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),

  // Media & Camera
  camera: ({ color }) => (
    <>
      <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Circle cx={12} cy={13} r={4} stroke={color} strokeWidth={SW} />
    </>
  ),
  "camera-outline": ({ color }) => (
    <>
      <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Circle cx={12} cy={13} r={4} stroke={color} strokeWidth={SW} />
    </>
  ),
  "image-outline": ({ color }) => (
    <>
      <Rect x={3} y={3} width={18} height={18} rx={2.5} stroke={color} strokeWidth={SW} />
      <Circle cx={8.5} cy={8.5} r={1.5} fill={color} />
      <Polyline points="21 15 16 10 5 21" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "videocam-outline": ({ color }) => (
    <>
      <Polygon points="23 7 16 12 23 17 23 7" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Rect x={2} y={5} width={14} height={14} rx={2} stroke={color} strokeWidth={SW} />
    </>
  ),

  // Security & Auth
  "lock-closed-outline": ({ color }) => (
    <>
      <Rect x={4} y={11} width={16} height={10} rx={2} stroke={color} strokeWidth={SW} />
      <Path d="M8 11V7a4 4 0 0 1 8 0v4" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "lock-open-outline": ({ color }) => (
    <>
      <Rect x={4} y={11} width={16} height={10} rx={2} stroke={color} strokeWidth={SW} />
      <Path d="M8 11V7a4 4 0 0 1 7.6-1.7" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "key-outline": ({ color }) => (
    <>
      <Circle cx={7.5} cy={15.5} r={4} stroke={color} strokeWidth={SW} />
      <Path d="M10.5 12.5L20 3M17 6l3 3M14.5 8.5l2.5 2.5" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "eye-outline": ({ color }) => (
    <>
      <Path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={SW} />
    </>
  ),
  "eye-off-outline": ({ color }) => (
    <>
      <Path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={1} y1={1} x2={23} y2={23} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "shield-outline": ({ color }) => (
    <Path d="M12 2.8L4.5 6v5.6c0 4.8 3.2 9 7.5 10.2 4.3-1.2 7.5-5.4 7.5-10.2V6L12 2.8z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  "shield-checkmark": ({ color }) => (
    <>
      <Path d="M12 2.8L4.5 6v5.6c0 4.8 3.2 9 7.5 10.2 4.3-1.2 7.5-5.4 7.5-10.2V6L12 2.8z" fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="9 12.2 11 14.2 15.5 9.7" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "shield-checkmark-outline": ({ color }) => (
    <>
      <Path d="M12 2.8L4.5 6v5.6c0 4.8 3.2 9 7.5 10.2 4.3-1.2 7.5-5.4 7.5-10.2V6L12 2.8z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="9 12.2 11 14.2 15.5 9.7" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),

  // Documents & Files
  "document-outline": ({ color }) => (
    <>
      <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="14 2 14 8 20 8" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "document-text-outline": ({ color }) => (
    <>
      <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="14 2 14 8 20 8" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={8} y1={13} x2={16} y2={13} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={8} y1={17} x2={13} y2={17} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "documents-outline": ({ color }) => (
    <>
      <Path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-2" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Rect x={4} y={2} width={12} height={16} rx={2} stroke={color} strokeWidth={SW} />
    </>
  ),
  "document-attach-outline": ({ color }) => (
    <>
      <Path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="14 2 14 7 19 7" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M9.5 13.5v3a2.5 2.5 0 0 0 5 0v-4a1.5 1.5 0 0 0-3 0v3.5" stroke={color} strokeWidth={1.65} strokeLinecap="round" />
    </>
  ),
  "attach-outline": ({ color }) => (
    <Path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  clipboard: ({ color }) => (
    <>
      <Rect x={5} y={4} width={14} height={17} rx={2} fill={color} fillOpacity={0.22} stroke={color} strokeWidth={SW} />
      <Rect x={9} y={2} width={6} height={4} rx={1} stroke={color} strokeWidth={SW} />
    </>
  ),
  "clipboard-outline": ({ color }) => (
    <>
      <Path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Rect x={8} y={2} width={8} height={4} rx={1} stroke={color} strokeWidth={SW} />
    </>
  ),
  "receipt-outline": ({ color }) => (
    <>
      <Path d="M5 3v18l2.5-1.5L10 21l2-1.5L14 21l2.5-1.5L19 21V3H5z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={8.5} y1={8} x2={15.5} y2={8} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={8.5} y1={12} x2={15.5} y2={12} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={8.5} y1={16} x2={12.5} y2={16} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "file-tray-outline": ({ color }) => (
    <>
      <Path d="M4 13V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Path d="M4 13h4.5l1.5 2.5h4l1.5-2.5H20v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
    </>
  ),

  // Education & ERP
  "school-outline": ({ color }) => (
    <>
      <Polygon points="12 3 2 8.5 12 14 22 8.5 12 3" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Path d="M6 11v5.5c0 1.8 2.7 3.5 6 3.5s6-1.7 6-3.5V11" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={22} y1={8.5} x2={22} y2={15} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "book-outline": ({ color }) => (
    <>
      <Path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 0 2 22V5.5z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5a2.5 2.5 0 0 1 2.5 2V5.5z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
    </>
  ),
  "library-outline": ({ color }) => (
    <>
      <Path d="M4 19.5V5a2 2 0 0 1 2-2h2v16.5H6a2 2 0 0 0-2 2z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Rect x={8} y={3} width={4} height={16.5} stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Path d="M12 4l4.5-1 3.5 15.5-4.5 1L12 4z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
    </>
  ),
  "ribbon-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={8.5} r={5.5} stroke={color} strokeWidth={SW} />
      <Path d="M8.5 13l-1.5 8 5-2.5 5 2.5-1.5-8" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "id-card-outline": ({ color }) => (
    <>
      <Rect x={2} y={4.5} width={20} height={15} rx={2.2} stroke={color} strokeWidth={SW} />
      <Circle cx={8.2} cy={10.5} r={2} stroke={color} strokeWidth={1.65} />
      <Path d="M5.5 15.5a3 3 0 0 1 5.4 0" stroke={color} strokeWidth={1.65} strokeLinecap="round" />
      <Line x1={14} y1={10} x2={18.5} y2={10} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={14} y1={14} x2={18.5} y2={14} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  card: ({ color }) => (
    <>
      <Rect x={2} y={5} width={20} height={14} rx={2.2} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} />
      <Line x1={2} y1={10} x2={22} y2={10} stroke={color} strokeWidth={2.1} />
    </>
  ),
  "card-outline": ({ color }) => (
    <>
      <Rect x={2} y={5} width={20} height={14} rx={2.2} stroke={color} strokeWidth={SW} />
      <Line x1={2} y1={10} x2={22} y2={10} stroke={color} strokeWidth={SW} />
    </>
  ),
  "business-outline": ({ color }) => (
    <>
      <Rect x={3} y={7} width={18} height={14} rx={1.5} stroke={color} strokeWidth={SW} />
      <Path d="M9 21V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v17" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Line x1={6} y1={11} x2={6.01} y2={11} stroke={color} strokeWidth={2.2} strokeLinecap="round" />
      <Line x1={6} y1={15} x2={6.01} y2={15} stroke={color} strokeWidth={2.2} strokeLinecap="round" />
      <Line x1={18} y1={11} x2={18.01} y2={11} stroke={color} strokeWidth={2.2} strokeLinecap="round" />
      <Line x1={18} y1={15} x2={18.01} y2={15} stroke={color} strokeWidth={2.2} strokeLinecap="round" />
    </>
  ),
  "briefcase-outline": ({ color }) => (
    <>
      <Rect x={2} y={7} width={20} height={14} rx={2} stroke={color} strokeWidth={SW} />
      <Path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" stroke={color} strokeWidth={SW} />
      <Line x1={2} y1={12} x2={22} y2={12} stroke={color} strokeWidth={SW} />
    </>
  ),

  // Calendar & Time
  "calendar-outline": ({ color }) => (
    <>
      <Rect x={3} y={4} width={18} height={17} rx={2} stroke={color} strokeWidth={SW} />
      <Line x1={16} y1={2} x2={16} y2={6} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={8} y1={2} x2={8} y2={6} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={3} y1={10} x2={21} y2={10} stroke={color} strokeWidth={SW} />
    </>
  ),
  "calendar-clear-outline": ({ color }) => (
    <>
      <Rect x={3} y={4} width={18} height={17} rx={2} stroke={color} strokeWidth={SW} />
      <Line x1={16} y1={2} x2={16} y2={6} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={8} y1={2} x2={8} y2={6} stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={3} y1={10} x2={21} y2={10} stroke={color} strokeWidth={SW} />
    </>
  ),
  time: ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} />
      <Polyline points="12 7 12 12 15.5 14" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "time-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={SW} />
      <Polyline points="12 7 12 12 15.5 14" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),

  // Location & Objects
  "location-outline": ({ color }) => (
    <>
      <Path d="M20 10c0 5.5-8 11.5-8 11.5S4 15.5 4 10a8 8 0 1 1 16 0z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Circle cx={12} cy={10} r={2.8} stroke={color} strokeWidth={SW} />
    </>
  ),
  "pin-outline": ({ color }) => (
    <>
      <Path d="M12 17v5M7 4h10l-1 6 2 3H6l2-3-1-6z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "cube-outline": ({ color }) => (
    <>
      <Path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Polyline points="3.27 6.96 12 12.01 20.73 6.96" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Line x1={12} y1={22.08} x2={12} y2={12} stroke={color} strokeWidth={SW} />
    </>
  ),
  "phone-portrait-outline": ({ color }) => (
    <>
      <Rect x={6} y={2} width={12} height={20} rx={2.5} stroke={color} strokeWidth={SW} />
      <Line x1={11} y1={18.5} x2={13} y2={18.5} stroke={color} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  "hand-left": ({ color }) => (
    <Path d="M18 11V6a1.5 1.5 0 0 0-3 0v4M15 10V4.5a1.5 1.5 0 0 0-3 0V10M12 10V5.5a1.5 1.5 0 0 0-3 0V12M9 12V8.5a1.5 1.5 0 0 0-3 0V15a6 6 0 0 0 12 0v-4z" fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  "hand-left-outline": ({ color }) => (
    <Path d="M18 11V6a1.5 1.5 0 0 0-3 0v4M15 10V4.5a1.5 1.5 0 0 0-3 0V10M12 10V5.5a1.5 1.5 0 0 0-3 0V12M9 12V8.5a1.5 1.5 0 0 0-3 0V15a6 6 0 0 0 12 0v-4z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),

  // Theme, Charts & Rating
  "sunny-outline": ({ color }) => (
    <>
      <Circle cx={12} cy={12} r={4.5} stroke={color} strokeWidth={SW} />
      <Path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "moon-outline": ({ color }) => (
    <Path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  "color-palette-outline": ({ color }) => (
    <>
      <Path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.3-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3c2.6 0 4.7-2.1 4.7-4.7C22 5.9 17.5 2 12 2z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Circle cx={7.5} cy={11.5} r={1.2} fill={color} />
      <Circle cx={10.5} cy={7.5} r={1.2} fill={color} />
      <Circle cx={15.5} cy={8.5} r={1.2} fill={color} />
    </>
  ),
  "stats-chart-outline": ({ color }) => (
    <>
      <Line x1={18} y1={20} x2={18} y2={10} stroke={color} strokeWidth={2.2} strokeLinecap="round" />
      <Line x1={12} y1={20} x2={12} y2={4} stroke={color} strokeWidth={2.2} strokeLinecap="round" />
      <Line x1={6} y1={20} x2={6} y2={14} stroke={color} strokeWidth={2.2} strokeLinecap="round" />
    </>
  ),
  "trending-up": ({ color }) => (
    <>
      <Polyline points="22 7 13.5 15.5 8.5 10.5 2 17" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="16 7 22 7 22 13" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  star: ({ color }) => (
    <Polygon points="12 2.5 14.9 8.6 21.5 9.5 16.7 14.1 17.9 20.7 12 17.5 6.1 20.7 7.3 14.1 2.5 9.5 9.1 8.6 12 2.5" fill={color} stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
  ),
  "star-outline": ({ color }) => (
    <Polygon points="12 2.5 14.9 8.6 21.5 9.5 16.7 14.1 17.9 20.7 12 17.5 6.1 20.7 7.3 14.1 2.5 9.5 9.1 8.6 12 2.5" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
  ),

  // Flags, Trash, Tools, Flash
  flag: ({ color }) => (
    <>
      <Path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V4s-1 1-4 1-5-2-8-2-4 1-4 1z" fill={color} fillOpacity={0.22} stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Line x1={4} y1={22} x2={4} y2={4} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  "flag-outline": ({ color }) => (
    <>
      <Path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V4s-1 1-4 1-5-2-8-2-4 1-4 1z" stroke={color} strokeWidth={SW} strokeLinejoin="round" />
      <Line x1={4} y1={22} x2={4} y2={4} stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  trash: ({ color }) => (
    <>
      <Polyline points="3 6 5 6 21 6" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" fill={color} fillOpacity={0.2} stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  "trash-outline": ({ color }) => (
    <>
      <Polyline points="3 6 5 6 21 6" stroke={color} strokeWidth={SW} strokeLinecap="round" />
      <Path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  construct: ({ color }) => (
    <Path d="M14.7 6.3a4.5 4.5 0 0 0-5.6 5.6l-4.7 4.7a1.5 1.5 0 0 0 2.1 2.1l4.7-4.7a4.5 4.5 0 0 0 5.6-5.6l-2.5 2.5-2.1-2.1 2.5-2.5z" fill={color} fillOpacity={0.22} stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  "construct-outline": ({ color }) => (
    <Path d="M14.7 6.3a4.5 4.5 0 0 0-5.6 5.6l-4.7 4.7a1.5 1.5 0 0 0 2.1 2.1l4.7-4.7a4.5 4.5 0 0 0 5.6-5.6l-2.5 2.5-2.1-2.1 2.5-2.5z" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  flash: ({ color }) => (
    <Polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" fill={color} fillOpacity={0.22} stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  "flash-outline": ({ color }) => (
    <Polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  code: ({ color }) => (
    <Path d="M16 18l6-6-6-6M8 6l-6 6 6 6" stroke={color} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
  ),
  "logo-google": ({ color }) => (
    <Path d="M21.35 11.1h-9.17v3.73h5.27c-.45 2.38-2.53 4.04-5.27 4.04a5.87 5.87 0 1 1 3.8-10.35l2.7-2.62A9.6 9.6 0 1 0 12.18 22c5.54 0 9.27-3.9 9.27-9.4 0-.52-.04-1-.1-1.5z" fill={color} />
  ),
} satisfies Record<string, SvgRenderer>;

export type AppIconName = keyof typeof ICON_REGISTRY;

export interface AppIconProps {
  name: AppIconName | string;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export const AppIcon = memo(function AppIcon({
  name,
  size = 20,
  color = "#6b7280",
  style,
}: AppIconProps) {
  const renderer =
    ICON_REGISTRY[name as AppIconName] ?? ICON_REGISTRY["alert-circle-outline"];
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={style as any}
    >
      {renderer({ color })}
    </Svg>
  );
});

export default AppIcon;
