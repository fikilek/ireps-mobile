import { functions } from "@/src/firebase";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { httpsCallable } from "firebase/functions";
import { useEffect, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";

const fileExtensions = new Map([["audio/webm", "webm"], ["audio/mp4", "m4a"]]);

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

function VoicePlayback({ uri }) {
  const player = useAudioPlayer({ uri });
  const { didJustFinish, playing } = useAudioPlayerStatus(player);
  const [error, setError] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") player.pause();
    });
    return () => subscription.remove();
  }, [player]);

  async function togglePlayback() {
    setError(false);
    try {
      if (playing) {
        player.pause();
        return;
      }
      if (didJustFinish) await player.seekTo(0);
      player.play();
    } catch {
      setError(true);
    }
  }

  return (
    <View style={styles.controls}>
      <AudioButton title={playing ? "Pause voice clip" : "Play voice clip"} onPress={togglePlayback} />
      {error && <Text accessibilityRole="alert" style={styles.error}>The voice clip could not be played.</Text>}
    </View>
  );
}

export function EnquiryVoiceClip({ enquiryId }) {
  const requestRef = useRef(null);
  const fileRef = useRef(null);
  const [uri, setUri] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => () => {
    requestRef.current = null;
    removeClip(fileRef.current);
  }, []);

  async function openClip() {
    if (requestRef.current) return;
    const request = {};
    requestRef.current = request;
    setLoading(true);
    setError(false);

    let clipUri;
    try {
      const { data: clip } = await httpsCallable(functions, "openTalkToUsDevVoice")({ enquiryId });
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
      if (requestRef.current === request) setError(true);
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }

  if (uri) return <VoicePlayback uri={uri} />;

  return (
    <View style={styles.controls}>
      <AudioButton
        title={loading ? "Opening voice clip…" : "Open voice clip"}
        onPress={openClip}
        disabled={loading}
      />
      {error && <Text accessibilityRole="alert" style={styles.error}>The voice clip could not be opened.</Text>}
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
