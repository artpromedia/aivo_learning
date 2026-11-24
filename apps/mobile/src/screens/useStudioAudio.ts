import { useCallback, useEffect, useRef } from 'react';
import { createAudioPlayer } from 'expo-audio';
import * as Files from 'expo-file-system/legacy';
import * as Speech from 'expo-speech';
import { nativeAssets } from '../../../../packages/studio-slices/src/reference/nativeAssets';

let clipId = 0;
const prefix = 'data:audio/wav;base64,';
const cleanupFile = (uri: string) => Files.deleteAsync(uri, { idempotent: true }).catch(() => {});

/** Playback only, using shipped audio and WAV clips synthesized by this instrument. */
export function useStudioAudio() {
  const active = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const temporary = useRef<string | null>(null);
  const generation = useRef(0);
  const release = useCallback(() => {
    const player = active.current;
    active.current = null;
    player?.remove();
    if (temporary.current) {
      const previous = temporary.current;
      temporary.current = null;
      void cleanupFile(previous);
    }
  }, []);
  const cancel = useCallback(() => {
    ++generation.current;
    release();
    return Speech.stop();
  }, [release]);
  const stopAudio = useCallback(() => { void cancel().catch(() => {}); }, [cancel]);
  useEffect(() => stopAudio, [stopAudio]);
  const playAudio = useCallback(async (uri: string) => {
    const stopping = cancel();
    const turn = generation.current;
    await stopping;
    if (turn !== generation.current) return;
    let source: number | { uri: string };
    if (uri.startsWith(prefix)) {
      const payload = uri.slice(prefix.length);
      if (!Files.cacheDirectory || !payload.startsWith('UklGR') || payload.length > 1048576 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) {
        throw new Error('Unsupported audio data');
      }
      const temp = Files.cacheDirectory + 'aivo-studio-' + Date.now() + '-' + ++clipId + '.wav';
      try {
        await Files.writeAsStringAsync(temp, payload, { encoding: Files.EncodingType.Base64 });
      } catch (error) {
        await cleanupFile(temp);
        throw error;
      }
      if (turn !== generation.current) { await cleanupFile(temp); return; }
      temporary.current = temp;
      source = { uri: temp };
    } else {
      if (!Object.prototype.hasOwnProperty.call(nativeAssets, uri) || !uri.endsWith('.wav')) throw new Error('Clip unavailable');
      source = nativeAssets[uri];
    }
    try {
      const player = createAudioPlayer(source);
      active.current = player;
      player.addListener('playbackStatusUpdate', status => {
        if (status.didJustFinish && player === active.current) release();
      });
      player.play();
    } catch (error) { release(); throw error; }
  }, [cancel, release]);
  const speak = useCallback(async (text: string, language?: string) => {
    const stopping = cancel();
    const turn = generation.current;
    await stopping;
    if (turn !== generation.current) return;
    await new Promise<void>((resolve, reject) => {
      Speech.speak(text, { language, onDone: resolve, onStopped: resolve, onError: reject });
    });
  }, [cancel]);
  return { speak, playAudio, stopAudio };
}
