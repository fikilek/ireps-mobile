import { functions } from "@/src/firebase";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { createAudioPlayer } from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { httpsCallable } from "firebase/functions";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";

const fileExtensions = new Map([["audio/webm", "webm"], ["audio/mp4", "m4a"]]);
const downloadTimeout = 20_000;
const playbackTimeout = 10_000;
const openingError = "The voice clip could not be opened.";
const playbackError = "The voice clip could not be played.";
const statusLabels = {
  ready: "Ready to play",
  loading: "Opening voice clip…",
  playing: "Playing",
  paused: "Paused",
  stopping: "Stopping…",
  stopped: "Stopped",
};

function removeClip(uri) {
  if (uri) void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
}

function cleanupNativePlayer(action) {
  try {
    action();
  } catch {
    // The native player may already have been released during screen teardown.
  }
}

function AudioButton({ title, onPress, icon, primary, style, disabled = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, primary && styles.primary, style, disabled && styles.disabled]}
    >
      {icon && (
        <MaterialCommunityIcons
          accessible={false}
          name={icon}
          size={17}
          color={primary ? "#1D4ED8" : "#1B293B"}
        />
      )}
      <Text style={[styles.buttonText, primary && styles.primaryText]}>{title}</Text>
    </Pressable>
  );
}

function VoiceClipPlayer({ enquiryId, onClose }) {
  const foreground = useRef(AppState.currentState === "active");
  const closed = useRef(false);
  const operationRef = useRef(null);
  const fileRef = useRef(null);
  const playerRef = useRef(null);
  const resumePosition = useRef(0);
  const [phase, setPhase] = useState("ready");
  const [error, setError] = useState("");

  const clearOperation = useCallback(() => {
    if (operationRef.current) clearTimeout(operationRef.current.timer);
    operationRef.current = null;
  }, []);

  const discardFile = useCallback(() => {
    removeClip(fileRef.current);
    fileRef.current = null;
  }, []);

  const detachPlayer = useCallback((keepPosition = false) => {
    const entry = playerRef.current;
    if (!entry) return;
    playerRef.current = null;
    cleanupNativePlayer(() => entry.subscription?.remove());
    const { player } = entry;
    if (keepPosition) {
      cleanupNativePlayer(() => {
        const { currentTime, didJustFinish } = player.currentStatus;
        if (didJustFinish) resumePosition.current = 0;
        else if (currentTime > 0) resumePosition.current = currentTime;
      });
    }
    cleanupNativePlayer(() => player.pause());
    // Expo Audio 1.1 resumes registered Android players on foreground. Remove
    // this instance before release so it can only resume after an explicit Play.
    cleanupNativePlayer(() => player.remove());
    cleanupNativePlayer(() => player.release());
  }, []);

  const dispose = useCallback(() => {
    closed.current = true;
    clearOperation();
    detachPlayer();
    discardFile();
  }, [clearOperation, detachPlayer, discardFile]);

  const close = useCallback(() => {
    dispose();
    onClose();
  }, [dispose, onClose]);

  useEffect(() => {
    closed.current = false;
    foreground.current = AppState.currentState === "active";
    const subscription = AppState.addEventListener("change", (state) => {
      foreground.current = state === "active";
      if (foreground.current) return;
      const stopping = operationRef.current?.stage === "stopping";
      clearOperation();
      detachPlayer(!stopping);
      setPhase((current) => {
        if (current === "playing") return "paused";
        if (current === "loading") return fileRef.current ? "paused" : "ready";
        if (current === "stopping") return "stopped";
        return current;
      });
    });
    return () => {
      subscription.remove();
      dispose();
    };
  }, [clearOperation, detachPlayer, dispose]);

  const fail = useCallback((operation, message) => {
    if (operationRef.current !== operation || closed.current) return;
    clearOperation();
    detachPlayer();
    discardFile();
    resumePosition.current = 0;
    setPhase("ready");
    setError(message);
  }, [clearOperation, detachPlayer, discardFile]);

  const advancePlayback = useCallback(async (entry) => {
    if (!foreground.current || closed.current || playerRef.current !== entry) return;
    const { player } = entry;
    const current = player.currentStatus;
    const operation = operationRef.current;
    if (!operation) {
      if (!entry.playing || current.playing) return;
      if (current.didJustFinish) {
        entry.playing = false;
        setPhase("ready");
      } else if (Platform.OS === "android" && current.playbackState === "idle") {
        fail(null, playbackError);
      } else if (Platform.OS === "android" && current.playbackState === "ready") {
        entry.playing = false;
        setPhase("paused");
      }
      return;
    }
    if (operation.stage === "starting" && (current.playing || current.didJustFinish)) {
      clearOperation();
      entry.playing = current.playing;
      setPhase(current.playing ? "playing" : "ready");
      return;
    }
    const ready = Platform.OS === "android" ? current.playbackState === "ready" : current.isLoaded;
    if (operation.stage !== "preparing" || !ready) return;
    operation.stage = "restoring";
    try {
      if (resumePosition.current > 0) {
        await player.seekTo(resumePosition.current);
      }
      if (operationRef.current !== operation || playerRef.current !== entry) return;
      resumePosition.current = 0;
      operation.stage = "starting";
      player.play();
    } catch {
      fail(operation, playbackError);
    }
  }, [clearOperation, fail]);

  async function play() {
    if (operationRef.current || closed.current || !foreground.current || playerRef.current?.playing) return;
    const operation = { stage: "fetching", timer: null };
    operationRef.current = operation;
    setError("");
    setPhase("loading");

    let clipUri;
    try {
      if (!fileRef.current) {
        operation.timer = setTimeout(() => fail(operation, openingError), downloadTimeout);
        const openClip = httpsCallable(functions, "openTalkToUsDevVoice", { timeout: downloadTimeout });
        const { data: clip } = await openClip({ enquiryId });
        if (operationRef.current !== operation) return;
        const extension = fileExtensions.get(clip?.contentType);
        if (!extension || typeof clip.data !== "string" || !clip.data || !FileSystem.cacheDirectory) {
          throw new Error(openingError);
        }
        const fileName = `talk-to-us-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
        clipUri = `${FileSystem.cacheDirectory}${fileName}`;
        await FileSystem.writeAsStringAsync(clipUri, clip.data, { encoding: FileSystem.EncodingType.Base64 });
        if (operationRef.current !== operation) {
          removeClip(clipUri);
          return;
        }
        fileRef.current = clipUri;
      }

      clearTimeout(operation.timer);
      operation.stage = "loadingSource";
      operation.timer = setTimeout(() => fail(operation, playbackError), playbackTimeout);
      let entry = playerRef.current;
      if (!entry) {
        entry = { player: createAudioPlayer({ uri: fileRef.current }), subscription: null, playing: false };
        playerRef.current = entry;
        entry.subscription = entry.player.addListener("playbackStatusUpdate", () => void advancePlayback(entry));
      }
      const { player } = entry;
      const current = player.currentStatus;
      if (current.didJustFinish || (current.duration > 0 && current.currentTime >= current.duration)) {
        await player.seekTo(0);
      }
      if (operationRef.current !== operation) return;
      operation.stage = "preparing";
      void advancePlayback(entry);
    } catch {
      if (clipUri !== fileRef.current) removeClip(clipUri);
      fail(operation, operation.stage === "fetching" ? openingError : playbackError);
    }
  }

  function pause() {
    if (!foreground.current || closed.current) return;
    clearOperation();
    const entry = playerRef.current;
    if (entry) {
      entry.playing = false;
      try {
        entry.player.pause();
      } catch {
        fail(null, playbackError);
        return;
      }
    }
    setPhase("paused");
  }

  async function stop() {
    if (closed.current || operationRef.current?.stage === "stopping") return;
    clearOperation();
    resumePosition.current = 0;
    const entry = playerRef.current;
    if (!entry) {
      setPhase("stopped");
      return;
    }
    entry.playing = false;
    const operation = { stage: "stopping", timer: null };
    operationRef.current = operation;
    setPhase("stopping");
    operation.timer = setTimeout(() => fail(operation, playbackError), playbackTimeout);
    try {
      entry.player.pause();
      await entry.player.seekTo(0);
      if (operationRef.current !== operation) return;
      clearOperation();
      setPhase("stopped");
    } catch {
      fail(operation, playbackError);
    }
  }

  const playing = phase === "playing";
  const loading = phase === "loading";
  const stopping = phase === "stopping";
  return (
    <Modal transparent visible animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View accessible={false} accessibilityViewIsModal style={styles.dialog}>
          <View style={styles.playerHeader}>
            <View style={styles.playerIcon}>
              <MaterialCommunityIcons accessible={false} name="microphone-outline" size={20} color="#195BAF" />
            </View>
            <View style={styles.playerHeading}>
              <Text accessibilityRole="header" style={styles.title}>Voice clip</Text>
              <Text accessibilityLiveRegion="polite" style={styles.status}>{statusLabels[phase]}</Text>
            </View>
          </View>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <View style={styles.playerControls}>
            <AudioButton title="Play" icon="play" onPress={play} primary style={styles.control} disabled={playing || loading || stopping} />
            <AudioButton title="Pause" icon="pause" onPress={pause} style={styles.control} disabled={!playing} />
            <AudioButton title="Stop" icon="stop" onPress={stop} style={styles.control} disabled={!playing && !loading && phase !== "paused"} />
          </View>
          <AudioButton title="Cancel" onPress={close} style={styles.cancel} />
        </View>
      </View>
    </Modal>
  );
}

export function EnquiryVoiceClip({ enquiryId }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <AudioButton title="Open voice clip" onPress={() => setOpen(true)} primary style={styles.open} />
      {open && <VoiceClipPlayer enquiryId={enquiryId} onClose={close} />}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#DBE4EF",
    backgroundColor: "#F7F9FC",
  },
  buttonText: { flexShrink: 1, fontSize: 13, fontWeight: "700", color: "#1B293B" },
  primary: { backgroundColor: "#E8EFFF" },
  primaryText: { color: "#1D4ED8" },
  disabled: { opacity: 0.52 },
  open: { alignSelf: "flex-start", paddingHorizontal: 12 },
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    backgroundColor: "rgba(20, 34, 55, 0.35)",
  },
  dialog: {
    width: "100%",
    maxWidth: 330,
    padding: 16,
    gap: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DBE4EF",
    borderRadius: 15,
    elevation: 8,
  },
  playerHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  playerIcon: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "#E9F2FF",
  },
  playerHeading: { flex: 1 },
  title: { fontSize: 17, fontWeight: "700", color: "#1B293B" },
  status: { fontSize: 13, color: "#536780" },
  playerControls: { flexDirection: "row", gap: 7, marginTop: 6 },
  control: { flex: 1 },
  cancel: { backgroundColor: "#FFFFFF" },
  error: { fontSize: 14, color: "#991B1B" },
});
