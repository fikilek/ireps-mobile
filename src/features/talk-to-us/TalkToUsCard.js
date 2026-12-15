import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { enquiryContents, formatEnquiryReceipt, talkToUsReasonLabel } from "./enquiries.mjs";

const colors = {
  surface: "#FFFFFF",
  footer: "#F7F9FC",
  stroke: "#DCE4ED",
  divider: "#E9EFF4",
  ink: "#1B293B",
  muted: "#536780",
  blue: "#195BAF",
  blueTint: "#E9F2FF",
  purple: "#6733A5",
  purpleTint: "#F0E9FA",
};

const attachmentAppearance = {
  Message: { icon: "file-document-outline", color: colors.blue, backgroundColor: colors.blueTint },
  "Voice clip": { icon: "microphone-outline", color: colors.purple, backgroundColor: colors.purpleTint },
  "Contact only": { icon: "card-account-details-outline", color: colors.muted },
};

export function TalkToUsCard({ enquiry, onPress }) {
  const { reasonCode, receivedAt, name, surname, organisation } = enquiry;
  const visitor = [name, surname].filter(Boolean).join(" ");
  const reason = talkToUsReasonLabel(reasonCode);
  const received = formatEnquiryReceipt(receivedAt);
  const contents = enquiryContents(enquiry);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[visitor, organisation, reason, ...contents, received].filter(Boolean).join(", ")}
      accessibilityHint="Opens enquiry details"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.body}>
        <View style={styles.enquiryIcon}>
          <MaterialCommunityIcons accessible={false} name="message-reply-text-outline" color={colors.purple} size={18} />
        </View>
        <View style={styles.identity}>
          <Text style={styles.visitor}>{visitor}</Text>
          <Text style={styles.organisation}>{organisation}</Text>
          <Text style={styles.reason}>{reason}</Text>
        </View>
        <View style={styles.viewRail}>
          <View style={styles.chevron}>
            <MaterialCommunityIcons accessible={false} name="chevron-right" color={colors.blue} size={19} />
          </View>
          <Text style={styles.viewLabel}>View</Text>
        </View>
      </View>
      <View style={styles.footer}>
        <View style={styles.contents}>
          {contents.map((content) => {
            const { icon, color, backgroundColor } = attachmentAppearance[content];
            return (
              <View
                key={content}
                style={[styles.content, backgroundColor && { backgroundColor }]}
              >
                <MaterialCommunityIcons accessible={false} name={icon} color={color} size={12} />
                <Text style={[styles.contentLabel, { color }]}>{content}</Text>
              </View>
            );
          })}
        </View>
        <View style={styles.receipt}>
          <MaterialCommunityIcons accessible={false} name="clock-outline" color={colors.muted} size={12} />
          <Text style={styles.received}>{received}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderColor: colors.stroke,
    borderWidth: 1,
    elevation: 2,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
  },
  pressed: { backgroundColor: colors.blueTint },
  body: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    paddingTop: 9,
    paddingHorizontal: 10,
    paddingBottom: 8,
  },
  enquiryIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.purpleTint,
    alignItems: "center",
    justifyContent: "center",
  },
  identity: { flex: 1, minWidth: 0, gap: 1 },
  visitor: { fontSize: 16, fontWeight: "700", color: colors.ink },
  organisation: { fontSize: 12, color: colors.muted },
  reason: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    marginTop: 3,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.purpleTint,
    color: colors.purple,
    fontSize: 11,
    fontWeight: "700",
  },
  viewRail: {
    alignSelf: "stretch",
    minWidth: 37,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingLeft: 6,
    borderLeftWidth: 1,
    borderLeftColor: colors.divider,
  },
  chevron: {
    width: 25,
    height: 25,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.blueTint,
  },
  viewLabel: { color: colors.blue, fontSize: 10, fontWeight: "700" },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
    minHeight: 31,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    backgroundColor: colors.footer,
  },
  contents: { flexDirection: "row", flexWrap: "wrap", maxWidth: "100%", gap: 4 },
  content: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    gap: 3,
  },
  receipt: {
    flexDirection: "row",
    alignItems: "center",
    marginLeft: "auto",
    maxWidth: "100%",
    gap: 3,
  },
  contentLabel: { fontSize: 11, fontWeight: "700" },
  received: { color: colors.muted, fontSize: 11, fontWeight: "600", flexShrink: 1 },
});
