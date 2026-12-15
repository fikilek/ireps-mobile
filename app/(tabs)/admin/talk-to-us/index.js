import { db } from "@/src/firebase";
import { TALK_TO_US_COLLECTION, TALK_TO_US_DETAIL_HREF } from "@/src/features/talk-to-us/enquiries.mjs";
import { useEnquirySnapshot, useTalkToUsAccess } from "@/src/features/talk-to-us/enquirySnapshots";
import { EnquiryNotice } from "@/src/features/talk-to-us/EnquiryNotice";
import { TalkToUsCard } from "@/src/features/talk-to-us/TalkToUsCard";
import { useRouter } from "expo-router";
import { collection, orderBy, query } from "firebase/firestore";
import { useMemo } from "react";
import { FlatList, StyleSheet } from "react-native";

function EnquiryList() {
  const router = useRouter();
  const reference = useMemo(
    () => query(collection(db, TALK_TO_US_COLLECTION), orderBy("receivedAt", "desc")),
    [],
  );
  const { snapshot, error } = useEnquirySnapshot(reference);

  if (error) return <EnquiryNotice error>Enquiries could not be loaded.</EnquiryNotice>;
  if (!snapshot) return <EnquiryNotice loading>Loading enquiries…</EnquiryNotice>;

  return (
    <FlatList
      contentContainerStyle={styles.list}
      data={snapshot.docs}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={<EnquiryNotice>No enquiries yet.</EnquiryNotice>}
      renderItem={({ item }) => (
        <TalkToUsCard
          enquiry={item.data()}
          onPress={() => router.navigate({
            pathname: TALK_TO_US_DETAIL_HREF,
            params: { enquiryId: item.id },
          })}
        />
      )}
    />
  );
}

export default function TalkToUsScreen() {
  const { ready, scope } = useTalkToUsAccess();

  if (!ready) return <EnquiryNotice loading>Loading enquiries…</EnquiryNotice>;
  if (!scope) return <EnquiryNotice error>Your account cannot access Talk To Us enquiries.</EnquiryNotice>;

  return <EnquiryList key={scope} />;
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10 },
});
