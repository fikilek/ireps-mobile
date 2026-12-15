import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { enquiryContents, formatEnquiryReceipt, talkToUsReasonLabel } from "./enquiries.mjs";

export function TalkToUsCard({ enquiry, onPress }) {
  const { reasonCode, receivedAt, name, surname, organisation } = enquiry;
  const visitor = [name, surname].filter(Boolean).join(" ");

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.reasonRow}>
        <Text style={styles.reason}>{talkToUsReasonLabel(reasonCode)}</Text>
        <MaterialCommunityIcons
          accessible={false}
          name="chevron-right"
          color="#475569"
          size={22}
        />
      </View>
      <Text style={styles.visitor}>{visitor}</Text>
      <Text style={styles.organisation}>{organisation}</Text>
      <Text style={styles.received}>{formatEnquiryReceipt(receivedAt)}</Text>
      <View style={styles.contents}>
        {enquiryContents(enquiry).map((content) => (
          <Text key={content} style={styles.content}>{content}</Text>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    gap: 4,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderColor: "#DBE4EF",
    borderWidth: 1,
  },
  pressed: { backgroundColor: "#EEF2FF" },
  reasonRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  reason: { flex: 1, fontSize: 16, fontWeight: "700", color: "#0F172A" },
  visitor: { fontSize: 15, fontWeight: "600", color: "#1E293B" },
  organisation: { fontSize: 14, color: "#334155" },
  received: { fontSize: 13, color: "#475569", marginTop: 4 },
  contents: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 5 },
  content: {
    color: "#334155",
    backgroundColor: "#F1F5F9",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 12,
    fontWeight: "600",
  },
});
