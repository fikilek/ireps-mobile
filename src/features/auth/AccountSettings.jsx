import { useAuth } from "@/src/hooks/useAuth";
import { useTalkToUsAccess } from "@/src/features/talk-to-us/TalkToUsAccessProvider";
import {
  isTalkToUsDevicePush,
  isTalkToUsPushAvailable,
  isTalkToUsPushEnabled,
  isTalkToUsReceiverOptedIn,
  setTalkToUsPushEnabled,
  setTalkToUsReceiverOptIn,
  subscribeTalkToUsPush,
} from "@/src/features/talk-to-us/pushRegistration";
import {
  useSetActiveWorkbaseMutation,
  useSignoutMutation,
  useUpdateProfileMutation,
} from "@/src/redux/authApi";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { Button } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";

export default function AccountSettings({ salesOnly = false }) {
  const authState = useAuth();
  const { profile, activeWorkbase, user, isSales, isSPU } = authState;
  const [updateProfile, { isLoading: isUpdating }] = useUpdateProfileMutation();
  const [setActiveWorkbase] = useSetActiveWorkbaseMutation();
  const [signout, { isLoading: signingOut }] = useSignoutMutation();

  // 📝 EDIT STATE
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({
    name: profile?.profile?.name || "",
    surname: profile?.profile?.surname || "",
    email: profile?.profile?.email || "",
    cell: profile?.contact?.cell || "",
  });

  // 🌍 WORKBASE MODAL STATE
  const [wbModalVisible, setWbModalVisible] = useState(false);

  const { ready: policyReady, pushEnabled: pushPermitted } = useTalkToUsAccess();
  const pushEnabled = useSyncExternalStore(
    subscribeTalkToUsPush,
    () => isTalkToUsDevicePush ? isTalkToUsReceiverOptedIn() : isTalkToUsPushEnabled(user?.uid),
    () => false,
  );
  const showPushSetting = isTalkToUsDevicePush
    ? Boolean(user?.uid && (isSales || isSPU))
    : isTalkToUsPushAvailable && (pushPermitted || pushEnabled);
  const [updatingPush, setUpdatingPush] = useState(false);
  const [pushStatus, setPushStatus] = useState("");
  const pushNote = pushStatus || (
    !isTalkToUsDevicePush && policyReady && !pushPermitted && pushEnabled
      ? "Talk To Us notifications require an account configured to receive alerts."
      : ""
  );

  async function handlePushChange(enabled) {
    if (enabled && !isTalkToUsDevicePush && !pushPermitted) return;
    setUpdatingPush(true);
    setPushStatus("");
    try {
      const active = isTalkToUsDevicePush
        ? await setTalkToUsReceiverOptIn(user.uid, enabled)
        : await setTalkToUsPushEnabled(user.uid, enabled);
      if (enabled && !active) {
        setPushStatus("Allow Talk To Us notifications in Android Settings.");
      }
    } catch (error) {
      setPushStatus(error?.code === "functions/permission-denied"
        ? "Talk To Us notifications require an account configured to receive alerts."
        : "Couldn’t update notifications. Try again.");
    } finally {
      setUpdatingPush(false);
    }
  }

  // 💾 SAVE PROFILE
  const handleSaveProfile = async () => {
    try {
      await updateProfile({
        uid: user.uid,
        updates: {
          "profile.name": editData.name || "NAv",
          "profile.surname": editData.surname || "NAv",
          "profile.email": editData.email || "NAv",
          "profile.displayName":
            `${editData.name || ""} ${editData.surname || ""}`.trim() || "NAv",
          "contact.cell": editData.cell || "NAv",
        },
      }).unwrap();
      setIsEditing(false);
    } catch (err) {
      console.error("Update Failed", err);
    }
  };

  // 🛰️ SWITCH WORKBASE
  const handleSwitchWorkbase = async (wb) => {
    if (salesOnly) return;
    try {
      await setActiveWorkbase({ uid: user.uid, workbase: wb }).unwrap();
      setWbModalVisible(false);
    } catch (err) {
      console.error("Switch Failed", err);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["left", "right"]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Account Settings</Text>
          <TouchableOpacity
            onPress={() =>
              isEditing ? handleSaveProfile() : setIsEditing(true)
            }
            style={[styles.editBtn, isEditing && styles.saveBtn]}
          >
            {isUpdating ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.editBtnText}>
                {isEditing ? "SAVE" : "EDIT"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
        {showPushSetting ? (
          <View style={styles.section}>
            <View style={styles.card}>
              <View style={styles.pushRow}>
                <Text style={styles.rowLabel}>Talk To Us notifications</Text>
                <Switch
                  accessibilityLabel="Talk To Us notifications"
                  disabled={updatingPush}
                  onValueChange={handlePushChange}
                  value={pushEnabled}
                />
              </View>
              {isTalkToUsDevicePush && (
                <Text style={styles.pushNote}>Show Talk To Us alerts on this phone.</Text>
              )}
              {pushNote ? <Text accessibilityLiveRegion="polite" style={styles.pushNote}>{pushNote}</Text> : null}
            </View>
          </View>
        ) : null}

        {/* 👤 PROFILE SECTION */}
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>Sovereign Profile</Text>
          <View style={styles.card}>
            <EditableItem
              icon="account"
              label="Name"
              value={editData.name}
              isEditing={isEditing}
              onChangeText={(t) => setEditData({ ...editData, name: t })}
            />
            <EditableItem
              icon="account-outline"
              label="Surname"
              value={editData.surname}
              isEditing={isEditing}
              onChangeText={(t) => setEditData({ ...editData, surname: t })}
            />
            <EditableItem
              icon="email"
              label="Email"
              value={editData.email}
              isEditing={isEditing}
              onChangeText={(t) => setEditData({ ...editData, email: t })}
            />
            <EditableItem
              icon="phone"
              label="Cell Number"
              value={editData.cell}
              isEditing={isEditing}
              onChangeText={(t) => setEditData({ ...editData, cell: t })}
            />
          </View>
        </View>

        {salesOnly ? (
          <View style={styles.section}>
            <View style={styles.card}>
              <ReadOnlyItem icon="shield-account" label="Role" value={profile?.employment?.role} />
            </View>
            <Button onPress={() => signout()} loading={signingOut} disabled={signingOut}>
              Sign Out
            </Button>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Deployment Info</Text>
            <View style={styles.card}>
              {/* 🛰️ ACTIVE WORKBASE SWITCHER */}
              <TouchableOpacity
                style={styles.wbRow}
                // onPress={() => setWbModalVisible(true)}
              >
                <View style={styles.rowLeft}>
                  <MaterialCommunityIcons
                    name="map-marker-radius"
                    size={20}
                    color="#2563eb"
                  />
                  <Text style={styles.rowLabel}>Active Workbase</Text>
                </View>
                <View style={styles.wbPill}>
                  <Text style={styles.wbPillText}>
                    {activeWorkbase?.name || "Select Base"}
                  </Text>
                </View>
              </TouchableOpacity>

              <View style={styles.divider} />

              <ReadOnlyItem
                icon="shield-account"
                label="Role"
                value={profile?.employment?.role}
              />
              <ReadOnlyItem
                icon="office-building"
                label="Service Provider"
                value={profile?.employment?.serviceProvider?.name}
              />
            </View>
          </View>
        )}
      </ScrollView>

      {!salesOnly && (
        <Modal visible={wbModalVisible} transparent animationType="fade">
          <TouchableWithoutFeedback onPress={() => setWbModalVisible(false)}>
            <View style={styles.modalBackdrop}>
              <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Switch Active Territory</Text>
                <FlatList
                  data={profile?.access?.workbases || []}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={[
                        styles.wbOption,
                        activeWorkbase?.id === item.id && styles.activeWbOption,
                      ]}
                      onPress={() => handleSwitchWorkbase(item)}
                    >
                      <Text
                        style={[
                          styles.wbOptionText,
                          activeWorkbase?.id === item.id && styles.activeWbText,
                        ]}
                      >
                        {item.name}
                      </Text>
                      {activeWorkbase?.id === item.id && (
                        <MaterialCommunityIcons
                          name="check-circle"
                          size={20}
                          color="#2563eb"
                        />
                      )}
                    </TouchableOpacity>
                  )}
                  ListEmptyComponent={
                    <Text style={styles.emptyText}>
                      No other workbases assigned.
                    </Text>
                  }
                />
              </View>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      )}
    </SafeAreaView>
  );
}

/* ---------------- UI HELPERS ---------------- */

const EditableItem = ({ icon, label, value, isEditing, onChangeText }) => (
  <View style={styles.row}>
    <View style={styles.rowLeft}>
      <MaterialCommunityIcons name={icon} size={20} color="#64748b" />
      <Text style={styles.rowLabel}>{label}</Text>
    </View>
    {isEditing ? (
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={`Enter ${label}`}
      />
    ) : (
      <Text style={styles.rowValue}>{value || "---"}</Text>
    )}
  </View>
);

const ReadOnlyItem = ({ icon, label, value }) => (
  <View style={styles.row}>
    <View style={styles.rowLeft}>
      <MaterialCommunityIcons name={icon} size={20} color="#94a3b8" />
      <Text style={styles.rowLabel}>{label}</Text>
    </View>
    <Text style={[styles.rowValue, { color: "#94a3b8" }]}>
      {value || "N/A"}
    </Text>
  </View>
);

/* ---------------- STYLES ---------------- */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  scrollContent: { padding: 16, paddingBottom: 40 },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  title: { fontSize: 24, fontWeight: "900", color: "#1e293b" },
  editBtn: {
    backgroundColor: "#1e293b",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  saveBtn: { backgroundColor: "#059669" },
  editBtnText: { color: "#fff", fontSize: 12, fontWeight: "900" },
  section: { marginBottom: 24 },
  sectionHeader: {
    fontSize: 11,
    fontWeight: "900",
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 8,
    paddingLeft: 4,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 16,
    borderBottomWidth: 1,
    borderColor: "#f1f5f9",
    alignItems: "center",
  },
  wbRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 16,
    alignItems: "center",
  },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowLabel: { fontSize: 14, fontWeight: "700", color: "#334155" },
  pushRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 12 },
  pushNote: { color: "#475569", paddingHorizontal: 12, paddingBottom: 12 },
  rowValue: { fontSize: 13, color: "#64748b", fontWeight: "600" },
  input: {
    flex: 1,
    textAlign: "right",
    fontSize: 14,
    color: "#2563eb",
    fontWeight: "700",
    padding: 0,
  },
  wbPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#eff6ff",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 4,
  },
  wbPillText: { fontSize: 12, fontWeight: "900", color: "#2563eb" },
  divider: { height: 1, backgroundColor: "#f1f5f9" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    maxHeight: "60%",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#1e293b",
    marginBottom: 16,
  },
  wbOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderColor: "#f1f5f9",
  },
  activeWbOption: { backgroundColor: "#f8fafc" },
  wbOptionText: { fontSize: 15, fontWeight: "600", color: "#475569" },
  activeWbText: { color: "#2563eb", fontWeight: "800" },
  emptyText: { textAlign: "center", color: "#94a3b8", marginTop: 20 },
});
