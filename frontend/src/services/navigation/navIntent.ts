import type { NavigationState } from './navMachine';

export type NavIntent =
  | { type: 'SET_DESTINATION'; query: string; remaining?: string[] }
  | { type: 'SELECT'; index: number }
  | { type: 'CONFIRM' }
  | { type: 'REJECT' }
  | { type: 'REPEAT' }
  | { type: 'STATUS' }
  | { type: 'CANCEL' };

const normalize = (value: string) => value
  .normalize('NFC')
  .toLocaleLowerCase()
  .replace(/[.,!?;:()[\]{}।॥]/gu, ' ')
  .replace(/\s+/g, ' ')
  .replace(/\s+(?:please|कृपया)$/u, '')
  .trim();

const stripDestinationTail = (value: string) => value
  .replace(/[.!?,;:]+$/g, '')
  .replace(/\s+(?:please|कृपया)$/i, '')
  .trim();

function destinationQuery(text: string): string | null {
  if (/^(?:the )?exit gate$/i.test(text)) return text.replace(/^the\s+/i, '');
  const patterns: RegExp[] = [
    /^(?:please )?take me to (.+)$/i,
    /^(?:please )?navigate to (.+)$/i,
    /^(?:please )?go to (.+)$/i,
    /^(?:please )?walk to (.+)$/i,
    /^(?:please )?(?:guide|lead) me to (.+)$/i,
    /^(?:please )?(?:get |give me |show me |find )?directions (?:to |for )(.+)$/i,
    /^(?:please )?(?:show |find |get )?(?:the )?route (?:to |for )(.+)$/i,
    /^(?:how do i|how can i|how to) (?:get to|reach|go to) (.+)$/i,
    /^(?:please )?take me (?:to )?(.+)$/i,
    /^(?:मुझे )?(.+?)\s+(?:तक\s+)?(?:ले चलो|ले चलिए|ले जाओ|पहुँचा दो|पहुंचा दो)$/u,
    /^(?:मुझे )?(.+?)\s+(?:का रास्ता|जाने का रास्ता|के लिए दिशा-निर्देश)(?:\s+(?:बताओ|बताएं|दिखाओ|दिखाएं))?$/u,
    /^(?:मुझे )?(.+?)\s+जाना है$/u,
    /^(?:मला )?(.+?)(?:\s*(?:ला|कडे|पर्यंत|वर))?\s+(?:घेऊन जा|घेऊन चला|न्या|जायचे आहे|जायचं आहे)$/u,
    /^(?:मला )?(.+?)\s+(?:चा|पर्यंतचा|कडे जाण्याचा)\s+(?:मार्ग|रस्ता)\s+(?:दाखवा|सांगा)$/u,
    /^(?:नेव्हिगेट करा|नेव्हिगेशन सुरू करा)\s+(.+)$/u,
    /^(?:find|search for) (?:the )?(?:place|destination) (.+)$/i,
    /^(?:जगह खोजो|ठिकाण शोधा)\s+(.+)$/u,
    /^नेविगेट करो\s+(.+)$/u,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const query = stripDestinationTail(match[1]);
      if (query) return query;
    }
  }
  return null;
}

/** Match mode commands locally, after destination and cancellation intents. */
export function isNavigationModeCommand(input: string): boolean {
  const text = normalize(input);
  if (/\b(?:path clear|clear path)\b|रास्ता साफ|रस्ता (?:मोकळा|साफ)/u.test(text)) return false;
  return /\b(?:navigate|navigation|guide|path|walk|route)\b/u.test(text) ||
    /(?:^|\s)(?:नेव्हिगेशन|नेव्हिगेट|मार्ग|मार्गदर्शन|रस्ता)(?:\s|$)/u.test(text) ||
    /(?:^|\s)(?:नेविगेट|नेविगेशन|रास्ता|दिशा)(?:\s|$)/u.test(text);
}

/** Extracts a place query from typed or spoken direction requests. */
export function extractDestinationQuery(rawInput: string): string {
  const normalized = normalize(rawInput || '');
  if (!normalized) return '';
  return destinationQuery(normalized) || rawInput.trim();
}

const affirmative = new Set(['yes', 'yeah', 'yep', 'yup', 'correct', 'हाँ', 'हां', 'जी हाँ', 'जी हां', 'सही', 'ठीक है', 'हो', 'होय', 'हो चालेल', 'बरोबर']);
const negative = new Set(['no', 'nope', 'nah', 'नहीं', 'नही', 'ना', 'जी नहीं', 'जी नही', 'नाही', 'नको']);
const choiceWords = new Map<string, number>([
  ['१', 1], ['एक नंबर', 1], ['पहिला', 1], ['पहिले', 1],
  ['२', 2], ['दुसरा', 2], ['दुसरी', 2], ['दुसरे', 2], ['दोन', 2],
  ['३', 3], ['तिसरा', 3], ['तिसरी', 3], ['तिसरे', 3],
  ['one', 1], ['1', 1], ['first', 1], ['first one', 1], ['the first one', 1],
  ['number one', 1], ['option one', 1], ['पहला', 1], ['पहली', 1], ['पहला वाला', 1],
  ['पहली वाली', 1], ['पहले वाला', 1], ['एक', 1], ['पहला नंबर', 1], ['पहला विकल्प', 1],
  ['two', 2], ['2', 2], ['second', 2], ['second one', 2], ['the second one', 2],
  ['number two', 2], ['option two', 2], ['दूसरा', 2], ['दूसरी', 2], ['दूसरा वाला', 2],
  ['दूसरी वाली', 2], ['दूसरे वाले', 2], ['दो', 2], ['दूसरा नंबर', 2], ['दूसरा विकल्प', 2],
  ['three', 3], ['3', 3], ['third', 3], ['third one', 3], ['the third one', 3],
  ['number three', 3], ['option three', 3], ['तीसरा', 3], ['तीसरी', 3], ['तीसरा वाला', 3],
  ['तीसरी वाली', 3], ['तीसरे वाले', 3], ['तीन', 3], ['तीसरा नंबर', 3], ['तीसरा विकल्प', 3],
]);

/** Parses navigation-specific speech without consuming unrelated commands. */
export function parseNavIntent(transcript: string, navState: Pick<NavigationState, 'status'>): NavIntent | null {
  const text = normalize(transcript || '');
  if (!text) return null;

  // A destination phrase wins over words like "stop" or "exit" in its place name.
  const query = destinationQuery(text);
  if (query) return { type: 'SET_DESTINATION', query };

  if (/^(?:cancel|stop navigation|stop the navigation|cancel navigation|cancel the navigation|navigation cancel|navigation stop)$/i.test(text) ||
      /^(?:नेव्हिगेशन|मार्गदर्शन|प्रवास)\s+(?:बंद करा|थांबवा|रद्द करा)$/u.test(text) ||
      /^(?:नेविगेशन|नेविगेशन को|नेविगेट करना)\s+(?:बंद करो|बंद करें|रद्द करो|रद्द करें|रोको|रोकें)$/u.test(text)) {
    return { type: 'CANCEL' };
  }
  if (navState.status !== 'IDLE' && /^(?:close|back|go back|cancel|रद्द करा|रद्द करें|मागे जा)$/i.test(text)) {
    return { type: 'CANCEL' };
  }

  // Standalone voice-exit phrases retain their old speech-silencing behavior.
  if (/^(?:stop|exit|quiet|halt|shut up|pause|रुकें|रुको|थांबा|चुप|शांत|बाहर निकलो|बाहर निकलें|निकास)$/u.test(text)) {
    return null;
  }

  if (navState.status !== 'IDLE') {
    if (/^(?:repeat|again|say again|पुन्हा सांगा|फिर से बोलो|फिर से कहो|दोहराएं|दोहराओ)$/u.test(text)) {
      return { type: 'REPEAT' };
    }
    if (/^(?:how far|how far is it|what is the distance|किती अंतर बाकी आहे|किती दूर आहे|किती अंतर आहे|दूरी कितनी है|कितनी दूर है|कितना दूर है)$/u.test(text)) {
      return { type: 'STATUS' };
    }
  }

  if (navState.status === 'CHOOSING') {
    const index = choiceWords.get(text);
    if (index !== undefined) return { type: 'SELECT', index };
  }
  if (navState.status === 'CHOOSING' || navState.status === 'CONFIRMING') {
    if (affirmative.has(text)) return { type: 'CONFIRM' };
    if (negative.has(text)) return { type: 'REJECT' };
  }
  return null;
}

export function nearbyChoice(input: string) {
  return choiceWords.get(normalize(input).replace(/^(?:(?:walk|go) to |take me to )?(?:the )?/i, '').replace(/^(first|second|third) one$/, '$1'));
}
