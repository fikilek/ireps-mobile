import { db } from "@/src/firebase";
import { FilterCountPods } from "@/src/features/filters/FilterHeaderBase";
import { FilterSearchOverlay } from "@/src/features/filters/FilterSearchOverlay";
import { TALK_TO_US_COLLECTION, TALK_TO_US_DETAIL_HREF, searchEnquiries } from "@/src/features/talk-to-us/enquiries.mjs";
import {
  EMPTY_ENQUIRY_FILTER,
  enquiryFilterGroupCount,
  filterEnquiries,
} from "@/src/features/talk-to-us/enquiryFilters.mjs";
import { useEnquirySnapshot, useTalkToUsAccess } from "@/src/features/talk-to-us/enquirySnapshots";
import { endEnquiryFirstTrialOnBlur } from "@/src/features/talk-to-us/enquiryFirstTrial";
import { createEnquiryTiming } from "@/src/features/talk-to-us/enquiryTiming";
import { EnquiryNotice } from "@/src/features/talk-to-us/EnquiryNotice";
import { TalkToUsCard } from "@/src/features/talk-to-us/TalkToUsCard";
import { TalkToUsFilterModal } from "@/src/features/talk-to-us/TalkToUsFilterModal";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { Stack, useRouter } from "expo-router";
import { collection, orderBy, query } from "firebase/firestore";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { FlatList, Keyboard, Pressable, StyleSheet, Text, View } from "react-native";

function EnquiryList({ timing }) {
  const router = useRouter();
  const focused = useIsFocused();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState(EMPTY_ENQUIRY_FILTER);
  const reference = useMemo(
    () => query(collection(db, TALK_TO_US_COLLECTION), orderBy("receivedAt", "desc")),
    [],
  );
  const { snapshot, error } = useEnquirySnapshot(reference, timing);
  useEffect(() => {
    if (!focused) endEnquiryFirstTrialOnBlur();
  }, [focused]);
  useEffect(() => {
    if (snapshot) timing?.finish("list committed", { records: snapshot.size });
  }, [snapshot, timing]);
  const enquiries = useMemo(
    () => snapshot?.docs.map((doc) => ({ ...doc.data(), enquiryId: doc.id })) ?? [],
    [snapshot],
  );
  const searched = useMemo(() => searchEnquiries(enquiries, searchText), [enquiries, searchText]);
  const filtered = useMemo(() => filterEnquiries(searched, filters), [searched, filters]);
  const filterCount = enquiryFilterGroupCount(filters);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  function openFilter() {
    Keyboard.dismiss();
    setFilterOpen(true);
  }

  function openEnquiry(enquiryId) {
    Keyboard.dismiss();
    router.navigate({
      pathname: TALK_TO_US_DETAIL_HREF,
      params: { enquiryId },
    });
  }

  const showList = Boolean(snapshot) && !error;
  const isFiltering = filterCount > 0 || Boolean(searchText.trim());
  const emptyLabel = isFiltering
    ? "No enquiries match your search or filters."
    : "No enquiries yet.";

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: showList ? () => (
            <View style={styles.headerActions}>
              <FilterCountPods
                totalCount={enquiries.length}
                filteredCount={filtered.length}
                isFiltering={isFiltering}
                compact
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Search enquiries"
                accessibilityState={{ selected: searchOpen }}
                onPress={() => setSearchOpen(true)}
                style={styles.headerButton}
              >
                <MaterialCommunityIcons name="magnify" size={22} color="#2563eb" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={filterCount ? `Filters, ${filterCount} active groups` : "Filters"}
                onPress={openFilter}
                style={styles.headerButton}
              >
                <MaterialCommunityIcons name="filter-variant" size={22} color="#2563eb" />
                {filterCount > 0 && <Text style={styles.filterCount}>{filterCount}</Text>}
              </Pressable>
            </View>
          ) : undefined,
        }}
      />
      {showList && (
        <FlatList
          contentContainerStyle={[styles.list, searchOpen && styles.listWithSearch]}
          data={filtered}
          keyExtractor={(item) => item.enquiryId}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<EnquiryNotice>{emptyLabel}</EnquiryNotice>}
          renderItem={({ item }) => (
            <TalkToUsCard enquiry={item} onPress={() => openEnquiry(item.enquiryId)} />
          )}
        />
      )}
      {error && <EnquiryNotice error>Enquiries could not be loaded.</EnquiryNotice>}
      {!snapshot && !error && <EnquiryNotice loading>Loading enquiries…</EnquiryNotice>}
      <FilterSearchOverlay
        visible={showList && focused && searchOpen}
        onClose={closeSearch}
        value={searchText}
        onChange={setSearchText}
        placeholder="Search name, organisation or ID..."
      />
      {filterOpen && showList && (
        <TalkToUsFilterModal
          enquiries={searched}
          filters={filters}
          onApply={(selection) => {
            setFilters(selection);
            setFilterOpen(false);
          }}
          onClose={() => setFilterOpen(false)}
        />
      )}
    </View>
  );
}

export default function TalkToUsScreen() {
  const { ready, scope } = useTalkToUsAccess();
  const timing = useMemo(createEnquiryTiming, []);
  useLayoutEffect(() => {
    if (!timing) return;
    timing.mark("screen opened");
    return timing.startSampling();
  }, [timing]);
  useLayoutEffect(() => {
    if (!ready || !timing) return;
    if (scope) timing.mark("account ready", { allowed: true });
    else timing.finish("account ready", { allowed: false });
  }, [ready, scope, timing]);

  if (!ready) return <EnquiryNotice loading>Loading enquiries…</EnquiryNotice>;
  if (!scope) return <EnquiryNotice error>Your account cannot access Talk To Us enquiries.</EnquiryNotice>;

  return <EnquiryList key={scope} timing={timing} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { padding: 12, gap: 10 },
  listWithSearch: { paddingBottom: 92 },
  headerActions: { flexDirection: "row", alignItems: "center" },
  headerButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  filterCount: {
    position: "absolute",
    top: 1,
    right: 0,
    minWidth: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: "#2563eb",
    color: "#FFFFFF",
    fontSize: 10,
    lineHeight: 16,
    fontWeight: "700",
    textAlign: "center",
  },
});
