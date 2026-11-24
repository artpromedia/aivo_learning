import * as React from 'react';
import type { ScreenProps, Studio } from '../core/types';

type AudioPorts = Pick<ScreenProps, 'speak' | 'playAudio' | 'stopAudio'>;
type Clip = NonNullable<Studio['audio']>[number];

export function useStudioAudio({ speak, playAudio, stopAudio }: AudioPorts) {
  const current = React.useRef<HTMLAudioElement | null>(null);
  const serial = React.useRef(0);
  const [message, setMessage] = React.useState('');
  const halt = React.useCallback(() => {
    serial.current++;
    if (current.current) {
      current.current.pause();
      current.current = null;
    }
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    try {
      stopAudio?.();
    } catch {
      /* A released host player may already be stopped. */
    }
  }, [stopAudio]);

  React.useEffect(() => {
    const visibility = () => {
      if (document.hidden) {
        halt();
        setMessage((value) => (value ? 'Audio stopped.' : ''));
      }
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', halt);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', halt);
      halt();
    };
  }, [halt]);

  const play = async (clip: Clip) => {
    halt();
    const request = serial.current;
    const failure = clip.text
      ? 'Audio is unavailable. Try again or ask a partner to read aloud.'
      : 'This recording could not be played. Try it again or use the activity’s access guidance.';
    const report = (text: string) => {
      if (serial.current === request) setMessage(text);
    };
    report('Audio requested.');
    try {
      if (clip.uri && playAudio) await playAudio(clip.uri);
      else if (clip.uri) {
        const audio = new Audio(clip.uri);
        current.current = audio;
        audio.onplaying = () => report('Playing audio.');
        audio.onended = () => report('Audio finished.');
        audio.onerror = () => report(failure);
        await audio.play();
      } else if (clip.text && speak) await speak(clip.text, clip.language);
      else if (
        clip.text &&
        window.speechSynthesis &&
        typeof window.SpeechSynthesisUtterance === 'function'
      ) {
        const utterance = new window.SpeechSynthesisUtterance(clip.text);
        const lang = clip.language || 'en';
        const voices = window.speechSynthesis.getVoices();
        const voice =
          voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
          voices.find(
            (v) =>
              v.lang.split('-')[0].toLowerCase() ===
              lang.split('-')[0].toLowerCase(),
          );
        if (!voice && lang.split('-')[0].toLowerCase() !== 'en')
          throw new Error('Missing requested voice');
        utterance.lang = lang;
        if (voice) utterance.voice = voice;
        utterance.onstart = () => report('Playing audio.');
        utterance.onend = () => report('Audio finished.');
        utterance.onerror = () => report(failure);
        window.speechSynthesis.speak(utterance);
      } else throw new Error('Missing audio source');
    } catch {
      report(failure);
    }
  };
  return {
    play,
    message,
    stop: () => {
      halt();
      setMessage('Audio stopped.');
    },
  };
}

export function StudioAudioClips({
  clips,
  onPlay,
}: {
  clips?: Clip[];
  onPlay: (clip: Clip) => void;
}) {
  if (!clips?.length) return null;
  const scripts = clips.filter((clip) => clip.text?.trim());
  return (
    <div>
      <div className="aivo-clips">
        {clips.map((clip, i) => (
          <button
            key={i}
            type="button"
            className="aivo-audio-chip"
            onClick={() => onPlay(clip)}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20">
              <path d="m6.5 4 10 6-10 6Z" fill="currentColor" />
            </svg>
            {clip.label}
          </button>
        ))}
      </div>
      {scripts.length > 0 && <PartnerScripts scripts={scripts} />}
    </div>
  );
}

function PartnerScripts({ scripts }: { scripts: Clip[] }) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  React.useEffect(() => {
    const conceal = () => {
      if (document.hidden) setOpen(false);
    };
    document.addEventListener('visibilitychange', conceal);
    return () => document.removeEventListener('visibilitychange', conceal);
  }, []);
  return (
    <div className="aivo-partner-script">
      <button
        type="button"
        className="aivo-inline-action"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Hide partner script' : 'Read aloud as the partner'}
      </button>
      <div id={id} hidden={!open}>
        {open && (
          <>
            <p className="aivo-minor">
              Read aloud while the learner looks away. Hide the script before
              handing the device back.
            </p>
            {scripts.map((clip, i) => (
              <p key={i} lang={clip.language}>
                {clip.text}
              </p>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
