import { functions } from "@/src/firebase";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { httpsCallable } from "firebase/functions";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, Pressable, StyleSheet, Text, View } from "react-native";

const fileExtensions = new Map([["audio/webm", "webm"], ["audio/mp4", "m4a"]]);
const downloadTimeout = 20_000;
const playbackStartTimeout = 10_000;

function removeClip(uri) {
  if (uri) void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
}

function AudioButton({ title, onPress, disabled = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, disabled && styles.disabled]}
    >
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

function VoicePlayback({ uri, onFailure }) {
  const player = useAudioPlayer({ uri });
  const { currentTime, didJustFinish, duration, isLoaded, playbackState, playing } = useAudioPlayerStatus(player);
  const ready = Platform.OS === "android" ? playbackState === "ready" : isLoaded;
  const startOnReady = useRef(true);
  const foreground = useRef(AppState.currentState === "active");
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    foreground.current = AppState.currentState === "active";
    const subscription = AppState.addEventListener("change", (state) => {
      foreground.current = state === "active";
      if (!foreground.current) {
        startOnReady.current = false;
        player.pause();
        setStarting(false);
      }
    });
    return () => {
      foreground.current = false;
      subscription.remove();
    };
  }, [player]);

  useEffect(() => {
    if (!ready || !startOnReady.current) return;
    startOnReady.current = false;
    if (!foreground.current) {
      setStarting(false);
      return;
    }
    try {
      player.play();
    } catch {
      onFailure();
    }
  }, [onFailure, player, ready]);

  useEffect(() => {
    if (playing || didJustFinish) setStarting(false);
  }, [playing, didJustFinish]);

  useEffect(() => {
    if (!starting || playing) return;
    const timeout = setTimeout(onFailure, playbackStartTimeout);
    return () => clearTimeout(timeout);
  }, [onFailure, playing, starting]);

  async function togglePlayback() {
    try {
      if (playing) {
        player.pause();
        return;
      }
      if (didJustFinish || (duration > 0 && currentTime >= duration)) await player.seekTo(0);
      if (!foreground.current) return;
      setStarting(true);
      player.play();
    } catch {
      if (foreground.current) onFailure();
    }
  }

  const title = starting && !playing ? "Opening voice clip…" : playing ? "Pause voice clip" : "Play voice clip";
  return (
    <View style={styles.controls}>
      <AudioButton title={title} onPress={togglePlayback} disabled={starting && !playing} />
    </View>
  );
}

export function EnquiryVoiceClip({ enquiryId }) {
  const requestRef = useRef(null);
  const fileRef = useRef(null);
  const [uri, setUri] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" && requestRef.current) {
        requestRef.current = null;
        setLoading(false);
      }
    });
    return () => {
      subscription.remove();
      requestRef.current = null;
      removeClip(fileRef.current);
    };
  }, []);

  const handlePlaybackFailure = useCallback(() => {
    removeClip(fileRef.current);
    fileRef.current = null;
    setUri(null);
    setError("The voice clip could not be played.");
  }, []);

  async function playClip() {
    if (requestRef.current) return;
    const request = {};
    requestRef.current = request;
    setLoading(true);
    setError("");

    let clipUri;
    try {
      const openClip = httpsCallable(functions, "openTalkToUsDevVoice", { timeout: downloadTimeout });
      const { data: clip } = await openClip({ enquiryId });
      if (requestRef.current !== request) return;
      const extension = fileExtensions.get(clip?.contentType);
      if (!extension || typeof clip?.data !== "string" || !clip.data || !FileSystem.cacheDirectory) {
        throw new Error("Voice clip unavailable");
      }
      const fileName = `talk-to-us-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
      clipUri = `${FileSystem.cacheDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(clipUri, clip.data, { encoding: FileSystem.EncodingType.Base64 });
      if (requestRef.current !== request) {
        removeClip(clipUri);
        return;
      }
      fileRef.current = clipUri;
      setUri(clipUri);
    } catch {
      removeClip(clipUri);
      if (requestRef.current === request) setError("The voice clip could not be opened.");
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }

  if (uri) return <VoicePlayback uri={uri} onFailure={handlePlaybackFailure} />;

  return (
    <View style={styles.controls}>
      <AudioButton
        title={loading ? "Opening voice clip…" : "Play voice clip"}
        onPress={playClip}
        disabled={loading}
      />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { gap: 8, alignItems: "flex-start" },
  button: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#E8EFFF",
  },
  disabled: { opacity: 0.6 },
  buttonText: { fontSize: 14, fontWeight: "600", color: "#1D4ED8" },
  error: { fontSize: 14, color: "#991B1B" },
});
