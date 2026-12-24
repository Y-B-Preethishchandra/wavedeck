import { forwardRef, useEffect, useImperativeHandle, useMemo } from "react";
import { Text, View } from "react-native";
import { classifyWebPlaybackError } from "../../utils/iptv/playlist";
import type { VlcStreamPlayerHandle, VlcStreamPlayerProps } from "./VlcStreamPlayer.types";

const VlcStreamPlayer = forwardRef<VlcStreamPlayerHandle, VlcStreamPlayerProps>(
  function VlcStreamPlayer({ uri, style, onError, onLoading, onPlaying }, ref) {
    useImperativeHandle(
      ref,
      () => ({
        startRecording: () => undefined,
        stopRecording: () => undefined,
        snapshot: () => undefined,
        seekToFraction: () => undefined,
      }),
      [],
    );

    const message = useMemo(
      () =>
        classifyWebPlaybackError(uri, {
          pageProtocol:
            typeof globalThis.location?.protocol === "string"
              ? globalThis.location.protocol
              : undefined,
        }),
      [uri],
    );

    useEffect(() => {
      onLoading(false);
      onPlaying(false);
      onError(message);
    }, [message, onError, onLoading, onPlaying]);

    return (
      <View
        style={[
          style,
          {
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          },
        ]}
      >
        <Text style={{ color: "#fff", textAlign: "center" }}>
          {message}
        </Text>
      </View>
    );
  },
);

export default VlcStreamPlayer;
