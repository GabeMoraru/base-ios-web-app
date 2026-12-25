/* Speech to text with the browser's own recognizer (on an iPhone: Apple's, the one behind the keyboard's microphone).
   Reports conflict on whether it hears anything in a Home Screen app (WebKit bug 225298): it may refuse, or start and
   stay silent forever. A refusal is remembered for this version of the browser: canListen() is then false and the app
   points at the keyboard's microphone. Silence only ends the listening: he may have been thinking. */
import {afterPaced} from './pace.svelte.ts';
import {loadSaved, save, storageKey} from './storage.ts';

interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
  onerror: ((event: {error: string}) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognizerClass = new () => Recognizer;
const recognizerClass = () =>
  (window as unknown as {webkitSpeechRecognition?: RecognizerClass}).webkitSpeechRecognition;

/** hearing nothing for this long ends it: nobody should talk to a button that is not listening */
const QUIET_AFTER_MS = 12_000;
/** not started for this long: it never will. Long, because iOS may be asking him to allow the microphone. */
const NOT_STARTED_AFTER_MS = 30_000;
const REFUSED_KEY = storageKey('speechRefused', 1);
export const canListen = () => !!recognizerClass() && loadSaved<string>(REFUSED_KEY) !== navigator.userAgent;

/** done: he stopped it, or it stopped after hearing something. quiet: it heard nothing. blocked: he refused it the
    microphone. unsupported: it doesn't work here (canListen() is false from now on) */
export type ListeningEnd = 'done' | 'quiet' | 'blocked' | 'unsupported';
export interface Listening {
  /** he is done talking: the last words still arrive, then `onEnd` */
  stop(): void;
  /** stop now, nothing more arrives */
  cancel(): void;
}
/** Listens until stopped (start it from a tap: iOS refuses otherwise). onWords: everything heard so far, corrected as he
    goes. onEnd: once, unless cancelled. onStart: the microphone is on; until then don't say it is listening. */
export function listen(
  onWords: (words: string) => void,
  onEnd: (how: ListeningEnd) => void,
  onStart: () => void,
): Listening {
  const Recognizer = recognizerClass();
  if (!Recognizer) throw new Error('No speech recognition in this browser');
  const recognizer = new Recognizer();
  let heard = false,
    stopped = false,
    ended = false;
  const end = (how: ListeningEnd) => {
    if (ended) return;
    ended = true;
    stopWaiting();
    if (how === 'unsupported') save(REFUSED_KEY, navigator.userAgent);
    onEnd(how);
  };
  const giveUpIfQuiet = () => {
    if (heard) return;
    end('quiet');
    recognizer.abort();
  };
  let stopWaiting = afterPaced(NOT_STARTED_AFTER_MS, giveUpIfQuiet);
  recognizer.onstart = () => {
    if (ended) return;
    stopWaiting();
    stopWaiting = afterPaced(QUIET_AFTER_MS, giveUpIfQuiet);
    onStart();
  };
  recognizer.lang = navigator.language;
  recognizer.continuous = true;
  recognizer.interimResults = true;
  recognizer.onresult = ({results}) => {
    if (ended) return;
    heard = true;
    const parts = Array.from(results, (result) => result[0].transcript.trim());
    onWords(parts.filter(Boolean).join(' '));
  };
  recognizer.onerror = ({error}) => {
    if (error === 'not-allowed') end('blocked');
    else if (error === 'service-not-allowed') end('unsupported');
  };
  recognizer.onend = () => end(heard || stopped ? 'done' : 'quiet');
  try {
    recognizer.start();
  } catch (error) {
    console.warn('Speech recognition would not start', error);
    // after the caller has its handle
    queueMicrotask(() => end('unsupported'));
  }
  return {
    stop() {
      stopped = true;
      recognizer.stop();
      // a recognizer that never answers never says it ended either
      if (!heard) end('done');
    },
    cancel() {
      ended = true;
      stopWaiting();
      recognizer.abort();
    },
  };
}
