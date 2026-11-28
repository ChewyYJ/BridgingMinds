import { useCallback } from "react";
import { useAudioPlayer } from "expo-audio";

export function useStanceSound() {
  const player = useAudioPlayer(
    require("../../assets/sounds/stance-wheel.wav"),
  );
  const play = useCallback(() => {
    void player
      .seekTo(0)
      .then(() => player.play())
      .catch(() => undefined);
  }, [player]);
  const stop = useCallback(() => player.pause(), [player]);
  return { play, stop };
}
