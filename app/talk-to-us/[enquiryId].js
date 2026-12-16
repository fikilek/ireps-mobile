import { db } from "@/src/firebase";
import {
  formatEnquiryReceipt,
  isTalkToUsEnquiryId,
  TALK_TO_US_COLLECTION,
  TALK_TO_US_LIST_HREF,
  talkToUsReasonLabel,
} from "@/src/features/talk-to-us/enquiries.mjs";
import { useEnquirySnapshot } from "@/src/features/talk-to-us/enquirySnapshots";
import { useTalkToUsAccess } from "@/src/features/talk-to-us/TalkToUsAccessProvider";
import { EnquiryNotice } from "@/src/features/talk-to-us/EnquiryNotice";
import { EnquiryVoiceClip } from "@/src/features/talk-to-us/EnquiryVoiceClip";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { HeaderBackButton } from "@react-navigation/elements";
import { useIsFocused } from "@react-navigation/native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { doc } from "firebase/firestore";
import { useCallback, useMemo } from "react";
import { BackHandler, ScrollView, StyleSheet, Text, View } from "react-native";

const colors = {
  surface: "#FFFFFF",
  canvas: "#F4F7FA",
  ink: "#192639",
  muted: "#4F637B",
  line: "#DCE5EF",
  purple: "#6531A2",
  purpleTint: "#F0E9FA",
};

function FieldLabel({ icon, label, style, voice = false, heading = false }) {
  const color = voice ? colors.ink : colors.muted;
  return (
    <View style={[styles.fieldLabel, style]}>
      <MaterialCommunityIcons accessible={false} name={icon} size={15} color={color} />
      <Text accessibilityRole={heading ? "header" : undefined} style={[styles.label, voice && styles.voiceLabel]}>
        {label}
      </Text>
    </View>
  );
}

function EnquiryDetails({ enquiryId }) {
  const focused = useIsFocused();
  const reference = useMemo(() => doc(db, TALK_TO_US_COLLECTION, enquiryId), [enquiryId]);
  const { snapshot, error } = useEnquirySnapshot(reference);

  if (error) return <EnquiryNotice error>The enquiry could not be opened.</EnquiryNotice>;
  if (!snapshot) return <EnquiryNotice loading>Loading enquiry…</EnquiryNotice>;
  if (!snapshot.exists()) return <EnquiryNotice>Enquiry unavailable.</EnquiryNotice>;

  const enquiry = snapshot.data();
  const sender = [enquiry.name, enquiry.surname].filter(Boolean).join(" ");
  const contactDetails = [
    { icon: "email-outline", label: "Email address", value: enquiry.email },
    { icon: "phone-outline", label: "Voice-call number", value: enquiry.voiceCallNumber },
    { icon: "message-outline", label: "WhatsApp number", value: enquiry.whatsAppNumber },
  ].filter(({ value }) => String(value ?? "").trim());
  const referralSource = typeof enquiry.referralSource === "string" ? enquiry.referralSource.trim() : "";
  const hasMessage = Boolean(String(enquiry.message ?? "").trim());
  const showVoiceClip = Boolean(enquiry.voiceClip) && focused;

  return (
    <ScrollView style={styles.canvas} contentContainerStyle={styles.scroll}>
      <View style={styles.panel}>
        <View style={styles.sender}>
          <View style={styles.identityIcon}>
            <MaterialCommunityIcons accessible={false} name="account-outline" size={21} color={colors.purple} />
          </View>
          <View style={styles.senderDetails}>
            <Text selectable style={styles.name} accessibilityRole="header">{sender}</Text>
            {enquiry.organisation && (
              <Text selectable style={styles.organisation}>{enquiry.organisation}</Text>
            )}
          </View>
        </View>
        <Text style={styles.reason}>{talkToUsReasonLabel(enquiry.reasonCode)}</Text>
        {enquiry.otherReason && (
          <View style={styles.contextField}>
            <Text style={styles.label}>Other reason</Text>
            <Text selectable style={styles.detailValue}>{enquiry.otherReason}</Text>
          </View>
        )}
        {referralSource && (
          <View style={styles.contextField}>
            <Text style={styles.label}>How did you hear about iREPS?</Text>
            <Text selectable style={styles.detailValue}>{referralSource}</Text>
          </View>
        )}
        <View style={styles.metadata}>
          <View style={styles.metadataColumn}>
            <FieldLabel icon="clock-outline" label="Received" />
            <Text selectable style={styles.metadataValue}>{formatEnquiryReceipt(enquiry.receivedAt)}</Text>
          </View>
          <View style={styles.metadataColumn}>
            <FieldLabel icon="pound" label="Reference" />
            <Text selectable style={styles.metadataValue}>{enquiryId}</Text>
          </View>
        </View>
      </View>

      {contactDetails.length > 0 && (
        <View style={styles.panel}>
          <Text style={styles.heading} accessibilityRole="header">Contact details</Text>
          <View style={styles.contacts}>
            {contactDetails.map(({ icon, label, value }, index) => (
              <View
                key={label}
                style={[
                  styles.contact,
                  index > 0 && styles.divider,
                  index === contactDetails.length - 1 && styles.lastContact,
                ]}
              >
                <FieldLabel icon={icon} label={label} style={styles.contactLabel} />
                <Text selectable style={[styles.detailValue, styles.contactValue]}>{value}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {(hasMessage || showVoiceClip) && (
        <View style={styles.panel}>
          {hasMessage && (
            <>
              <Text style={styles.heading} accessibilityRole="header">Message</Text>
              <Text selectable style={styles.message}>{enquiry.message}</Text>
            </>
          )}
          {showVoiceClip && (
            <View style={[styles.voiceRow, hasMessage && styles.voiceDivider]}>
              <FieldLabel icon="microphone-outline" label="Voice clip" voice heading={!hasMessage} />
              <View style={styles.voiceAction}>
                <EnquiryVoiceClip enquiryId={enquiryId} />
              </View>
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}

function EnquiryDetailContent({ enquiryId }) {
  const { ready, scope } = useTalkToUsAccess();
  if (!ready) return <EnquiryNotice loading>Loading enquiry…</EnquiryNotice>;
  if (!scope) return <EnquiryNotice error>Your account cannot access Talk To Us enquiries.</EnquiryNotice>;
  if (!isTalkToUsEnquiryId(enquiryId)) return <EnquiryNotice>Enquiry unavailable.</EnquiryNotice>;

  return <EnquiryDetails key={`${scope}:${enquiryId}`} enquiryId={enquiryId} />;
}

export default function TalkToUsEnquiryScreen() {
  const { enquiryId } = useLocalSearchParams();
  const router = useRouter();
  const showList = useCallback(() => router.dismissTo(TALK_TO_US_LIST_HREF), [router]);

  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      showList();
      return true;
    });
    return () => subscription.remove();
  }, [showList]));

  return (
    <>
      <Stack.Screen
        options={{
          headerBackVisible: false,
          headerLeft: ({ tintColor }) => (
            <HeaderBackButton
              accessibilityLabel="Back to Talk To Us"
              onPress={showList}
              tintColor={tintColor}
            />
          ),
        }}
      />
      <EnquiryDetailContent enquiryId={enquiryId} />
    </>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: colors.canvas },
  scroll: { padding: 12, gap: 10 },
  panel: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
  },
  sender: { flexDirection: "row", alignItems: "center", gap: 11 },
  identityIcon: {
    width: 41,
    height: 41,
    borderRadius: 11,
    backgroundColor: colors.purpleTint,
    alignItems: "center",
    justifyContent: "center",
  },
  senderDetails: { flex: 1, minWidth: 0, gap: 4 },
  name: { color: colors.ink, fontSize: 21, lineHeight: 24, fontWeight: "700" },
  organisation: { color: colors.muted, fontSize: 13 },
  reason: {
    alignSelf: "flex-start",
    marginTop: 11,
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: colors.purpleTint,
    color: colors.purple,
    fontSize: 12,
    fontWeight: "700",
  },
  contextField: { marginTop: 9, gap: 4 },
  metadata: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  metadataColumn: { flex: 1, minWidth: 0, gap: 4 },
  metadataValue: { color: colors.ink, fontSize: 12 },
  fieldLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  label: { flexShrink: 1, color: colors.muted, fontSize: 12, fontWeight: "600" },
  heading: { color: colors.ink, fontSize: 15, fontWeight: "700" },
  contacts: { marginTop: 7 },
  contact: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingVertical: 9 },
  contactLabel: { flex: 0.92, minWidth: 0 },
  contactValue: { flex: 1.08, minWidth: 0 },
  detailValue: { color: colors.ink, fontSize: 13, fontWeight: "500" },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  lastContact: { paddingBottom: 1 },
  message: { marginTop: 7, color: colors.ink, fontSize: 14, lineHeight: 22 },
  voiceRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  voiceDivider: { marginTop: 12, paddingTop: 9, borderTopWidth: 1, borderTopColor: colors.line },
  voiceLabel: { color: colors.ink, fontSize: 14, fontWeight: "700" },
  voiceAction: { maxWidth: "100%", marginLeft: "auto" },
});
