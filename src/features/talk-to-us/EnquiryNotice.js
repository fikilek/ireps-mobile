import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

export function EnquiryNotice({ children, loading = false, error = false }) {
  return (
    <View style={styles.container} accessibilityLiveRegion="polite">
      {loading && <ActivityIndicator color="#1D4ED8" />}
      <Text accessibilityRole={error ? "alert" : undefined} style={styles.text}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12, alignItems: "center" },
  text: { color: "#334155", textAlign: "center", fontSize: 15 },
});
