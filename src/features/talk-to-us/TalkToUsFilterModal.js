import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import {
  EMPTY_ENQUIRY_FILTER,
  ENQUIRY_FILTER_CONTENTS,
  ENQUIRY_FILTER_PERIODS,
  ENQUIRY_FILTER_REASONS,
  getEnquiryFilterSummary,
} from "./enquiryFilters.mjs";

const colors = {
  white: "#FFFFFF",
  heading: "#F4F7FA",
  ink: "#1B293B",
  muted: "#536780",
  divider: "#E9EFF4",
  stroke: "#DCE4ED",
  count: "#EEF3F8",
  apply: "#2563EB",
  disabled: "#67758A",
  danger: "#B4232B",
};

function FilterGroup({ title, options, selected, counts, onToggle }) {
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.groupTitle}>{title}</Text>
      {options.map(({ value, label }) => {
        const checked = selected.includes(value);
        return (
          <Pressable
            key={value}
            accessibilityRole="checkbox"
            accessibilityLabel={`${label}, ${counts[value]}`}
            accessibilityState={{ checked }}
            focusable
            onPress={() => onToggle(value)}
            android_ripple={{ color: colors.count }}
            style={styles.option}
          >
            <Text style={styles.optionLabel}>{label}</Text>
            <Text style={styles.count}>{counts[value]}</Text>
            <MaterialCommunityIcons
              accessible={false}
              name={checked ? "checkbox-marked" : "checkbox-blank-outline"}
              size={22}
              color={checked ? colors.apply : colors.ink}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

function DateFilter({ draft, dateError, setDraft, expanded, setExpanded }) {
  const { period, from, to } = draft;
  const periodLabel = ENQUIRY_FILTER_PERIODS.find(({ value }) => value === period).label;
  let errorMessage = "";
  if (dateError === "order") errorMessage = "Choose an end date on or after the start date.";
  if (dateError === "format" && from.length === 10 && to.length === 10) {
    errorMessage = "Enter valid dates in YYYY-MM-DD format.";
  }

  function selectPeriod(value) {
    setExpanded(false);
    setDraft((current) => ({ ...current, period: value }));
  }

  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.groupTitle}>Date received</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Date received in SAST, ${periodLabel}`}
        accessibilityState={{ expanded }}
        focusable
        onPress={() => setExpanded((current) => !current)}
        style={styles.periodButton}
      >
        <Text style={styles.periodLabel}>{periodLabel}</Text>
        <MaterialCommunityIcons
          accessible={false}
          name={expanded ? "chevron-up" : "chevron-down"}
          size={20}
          color={colors.muted}
        />
      </Pressable>
      {expanded && (
        <View style={styles.periodOptions}>
          {ENQUIRY_FILTER_PERIODS.map(({ value, label }) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: period === value }}
              focusable
              onPress={() => selectPeriod(value)}
              android_ripple={{ color: colors.count }}
              style={styles.periodOption}
            >
              <Text style={styles.periodLabel}>{label}</Text>
              {period === value && (
                <MaterialCommunityIcons accessible={false} name="check" size={18} color={colors.apply} />
              )}
            </Pressable>
          ))}
        </View>
      )}
      {period === "custom" && (
        <>
          <View style={styles.dateFields}>
            {[["from", "From"], ["to", "To"]].map(([key, label]) => (
              <View key={key} style={styles.dateField}>
                <Text style={styles.dateLabel}>{label}</Text>
                <TextInput
                  accessibilityLabel={`${label} date in SAST, YYYY-MM-DD`}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={10}
                  onChangeText={(value) => setDraft((current) => ({ ...current, [key]: value }))}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.muted}
                  style={styles.dateInput}
                  value={draft[key]}
                />
              </View>
            ))}
          </View>
          {errorMessage ? (
            <Text accessibilityLiveRegion="polite" style={styles.dateError}>{errorMessage}</Text>
          ) : null}
        </>
      )}
    </View>
  );
}

export function TalkToUsFilterModal({ enquiries, filters, onApply, onClose }) {
  const [draft, setDraft] = useState(filters);
  const [dateOptionsOpen, setDateOptionsOpen] = useState(false);
  const filterScroll = useRef(null);
  const { reasonCounts, includesCounts, matchCount, dateError } = useMemo(
    () => getEnquiryFilterSummary(enquiries, draft),
    [enquiries, draft],
  );
  const applyLabel = dateError
    ? "Choose a date range"
    : `Apply to ${matchCount} ${matchCount === 1 ? "enquiry" : "enquiries"}`;

  function toggle(group, value) {
    setDraft((current) => {
      const selection = current[group];
      const selected = selection.includes(value);
      return {
        ...current,
        [group]: selected ? selection.filter((item) => item !== value) : [...selection, value],
      };
    });
  }

  function reset() {
    setDraft(EMPTY_ENQUIRY_FILTER);
    setDateOptionsOpen(false);
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          focusable={false}
          onPress={onClose}
          style={styles.scrim}
        />
        <View accessibilityViewIsModal onAccessibilityEscape={onClose} style={styles.panel}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>Tactical Filter</Text>
            <Pressable accessibilityRole="button" focusable onPress={reset} style={styles.resetButton}>
              <Text style={styles.resetLabel}>RESET</Text>
            </Pressable>
          </View>
          <ScrollView
            ref={filterScroll}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => {
              if (dateOptionsOpen) filterScroll.current?.scrollToEnd({ animated: true });
            }}
            style={styles.scroll}
          >
            <FilterGroup
              title="Enquiry reason"
              options={ENQUIRY_FILTER_REASONS}
              selected={draft.reason}
              counts={reasonCounts}
              onToggle={(value) => toggle("reason", value)}
            />
            <FilterGroup
              title="Includes"
              options={ENQUIRY_FILTER_CONTENTS}
              selected={draft.includes}
              counts={includesCounts}
              onToggle={(value) => toggle("includes", value)}
            />
            <DateFilter
              draft={draft}
              dateError={dateError}
              setDraft={setDraft}
              expanded={dateOptionsOpen}
              setExpanded={setDateOptionsOpen}
            />
          </ScrollView>
          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              accessibilityLiveRegion="polite"
              accessibilityState={{ disabled: Boolean(dateError) }}
              disabled={Boolean(dateError)}
              focusable
              onPress={() => onApply(draft)}
              style={[styles.applyButton, dateError && styles.applyDisabled]}
            >
              <Text style={styles.applyLabel}>{applyLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12 },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(13, 26, 45, 0.38)" },
  panel: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "90%",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.stroke,
    borderRadius: 18,
    elevation: 12,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingLeft: 16,
    paddingRight: 12,
    paddingVertical: 6,
    backgroundColor: colors.heading,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  title: { flexShrink: 1, color: colors.ink, fontSize: 20, fontWeight: "700" },
  resetButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 6 },
  resetLabel: { color: colors.danger, fontSize: 12, fontWeight: "700" },
  scroll: { flexShrink: 1 },
  group: { marginTop: 8 },
  groupTitle: { color: colors.ink, fontSize: 14, fontWeight: "600", paddingHorizontal: 16, paddingVertical: 5 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  optionLabel: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: "600" },
  count: {
    minWidth: 30,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    color: colors.muted,
    backgroundColor: colors.count,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  periodButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
    marginHorizontal: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.stroke,
  },
  periodLabel: { flexShrink: 1, color: colors.ink, fontSize: 14 },
  periodOptions: { marginHorizontal: 16, marginTop: 4, borderRadius: 7, borderWidth: 1, borderColor: colors.stroke },
  periodOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  dateFields: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginHorizontal: 16, marginTop: 6 },
  dateField: { flex: 1, minWidth: 110, gap: 3 },
  dateLabel: { color: colors.muted, fontSize: 12 },
  dateInput: {
    color: colors.ink,
    fontSize: 14,
    minHeight: 44,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.stroke,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  dateError: { color: colors.danger, fontSize: 12, marginHorizontal: 16, marginTop: 5 },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 15, backgroundColor: colors.white },
  applyButton: {
    justifyContent: "center",
    alignItems: "center",
    minHeight: 48,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: colors.apply,
  },
  applyDisabled: { backgroundColor: colors.disabled },
  applyLabel: { color: colors.white, textAlign: "center", fontSize: 14, fontWeight: "700" },
});
