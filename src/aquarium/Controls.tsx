import React from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Icon } from "../components/ui";
import { A, S } from "./styles";
export function AquaButton({
  label,
  onPress,
  icon,
  primary,
  disabled,
  busy,
  selected,
  testID,
  compact,
  stacked,
  small,
}: {
  label: string;
  onPress: () => void;
  icon?: string;
  primary?: boolean;
  disabled?: boolean;
  busy?: boolean;
  selected?: boolean;
  testID?: string;
  compact?: boolean;
  stacked?: boolean;
  small?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{
        disabled: !!disabled || !!busy,
        busy: !!busy,
        selected,
      }}
      disabled={disabled || busy}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        S.action,
        small
          ? {
              minHeight: 44,
              paddingVertical: 6,
              paddingHorizontal: 12,
              borderRadius: 6,
            }
          : null,
        compact ? { width: 46, paddingHorizontal: 0 } : null,
        stacked
          ? {
              flexDirection: "column",
              minHeight: 70,
              gap: 6,
              paddingHorizontal: 6,
            }
          : null,
        { opacity: disabled || busy ? 0.5 : pressed ? 0.75 : 1 },
        primary || selected
          ? { backgroundColor: A.accent, borderColor: A.accent }
          : null,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={A.accent} />
      ) : icon ? (
        <Icon
          name={icon}
          size={18}
          color={primary || selected ? A.water : A.ink}
        />
      ) : null}
      {!compact && (
        <Text
          style={[
            S.label,
            small ? { fontSize: 12 } : null,
            { color: primary || selected ? A.water : A.ink },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
export function Sheet({
  title,
  children,
  onClose,
  busy,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  busy?: boolean;
}) {
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={S.backdrop}>
        <View
          style={S.sheet}
          accessibilityViewIsModal
          {...(Platform.OS === "web"
            ? { role: "dialog", "aria-modal": true, "aria-label": title }
            : {})}
        >
          <View style={S.between}>
            <Text accessibilityRole="header" style={S.h2}>
              {title}
            </Text>
            <AquaButton
              compact
              label="Close"
              icon="x"
              onPress={onClose}
              disabled={busy}
            />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 16, paddingBottom: 24 }}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
