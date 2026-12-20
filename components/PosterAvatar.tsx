import React, { memo, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image as ExpoImage } from "expo-image";
import { useAppTheme } from "@/theme";

interface PosterAvatarProps {
  photoUrl?: string | null;
  name?: string | null;
  size?: number;
}

export const PosterAvatar = memo(function PosterAvatar({
  photoUrl,
  name,
  size = 36,
}: PosterAvatarProps) {
  const { colors } = useAppTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photoUrl]);

  const trimmedUrl = typeof photoUrl === "string" ? photoUrl.trim() : "";
  const showImage = trimmedUrl.length > 0 && !failed;
  const initial = name?.trim()?.[0]?.toUpperCase() || "?";

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: showImage ? colors.surfaceAlt : colors.accentSoft,
          borderColor: showImage ? colors.border : colors.accentBorder,
        },
      ]}
    >
      {showImage ? (
        <ExpoImage
          source={{ uri: trimmedUrl }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          onError={() => setFailed(true)}
          accessibilityLabel={name ? `${name}'s profile photo` : "User profile photo"}
        />
      ) : (
        <Text
          style={[
            styles.fallbackText,
            {
              color: colors.accent,
              fontSize: Math.round(size * 0.39),
            },
          ]}
        >
          {initial}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  fallbackText: {
    fontWeight: "700",
  },
});
