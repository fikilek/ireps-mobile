import { db } from "@/src/firebase";
import {
  formatEnquiryReceipt,
  isTalkToUsEnquiryId,
  TALK_TO_US_COLLECTION,
  TALK_TO_US_LIST_HREF,
  talkToUsReasonLabel,
} from "@/src/features/talk-to-us/enquiries.mjs";
import {
  useEnquirySnapshot,
  useTalkToUsAccess,
} from "@/src/features/talk-to-us/enquirySnapshots";
import { EnquiryNotice } from "@/src/features/talk-to-us/EnquiryNotice";
import { EnquiryVoiceClip } from "@/src/features/talk-to-us/EnquiryVoiceClip";
import { HeaderBackButton } from "@react-navigation/elements";
import { useIsFocused } from "@react-navigation/native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { doc } from "firebase/firestore";
import { useCallback, useMemo } from "react";
import { BackHandler, ScrollView, StyleSheet, Text, View } from "react-native";

function Field({ label, value }) {
  if (!value) return null;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text selectable style={styles.value}>{value}</Text>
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

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.panel}>
        <Text style={styles.reason} accessibilityRole="header">
          {talkToUsReasonLabel(enquiry.reasonCode)}
        </Text>
        <Field label="Received" value={formatEnquiryReceipt(enquiry.receivedAt)} />
        <Field label="Reference" value={enquiryId} />
        <Field label="Other reason" value={enquiry.otherReason} />
      </View>

      <View style={styles.panel}>
        <Text style={styles.heading} accessibilityRole="header">Contact details</Text>
        <Field label="Name" value={[enquiry.name, enquiry.surname].filter(Boolean).join(" ")} />
        <Field label="Organisation" value={enquiry.organisation} />
        <Field label="Email address" value={enquiry.email} />
        <Field label="Voice-call number" value={enquiry.voiceCallNumber} />
        <Field label="WhatsApp number" value={enquiry.whatsAppNumber} />
      </View>

      {enquiry.message && (
        <View style={styles.panel}>
          <Text style={styles.heading} accessibilityRole="header">Message</Text>
          <Text selectable style={styles.value}>{enquiry.message}</Text>
        </View>
      )}

      {enquiry.voiceClip && focused && (
        <View style={styles.panel}>
          <Text style={styles.heading} accessibilityRole="header">Voice clip</Text>
          <EnquiryVoiceClip enquiryId={enquiryId} />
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
  scroll: { padding: 16, gap: 12 },
  panel: {
    padding: 16,
    gap: 12,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderColor: "#DBE4EF",
    borderWidth: 1,
  },
  reason: { fontSize: 19, fontWeight: "700", color: "#0F172A" },
  heading: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  field: { gap: 3 },
  label: { fontSize: 13, fontWeight: "600", color: "#475569" },
  value: { fontSize: 15, color: "#1E293B", lineHeight: 22 },
});
