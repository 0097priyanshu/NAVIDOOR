const EXIT_COMMAND = /^(?:stop|exit|quiet)$/i;
const HINDI_EXIT_COMMAND = /^(?:रुकें|रुको|थांबा|चुप|शांत|बाहर निकलो|बाहर निकलें|निकास)$/u;

export const isVoiceExitCommand = (text: string): boolean => {
  const command = (text || '').trim().replace(/[.!?,;:।॥]+$/g, '');
  if (!command || command.split(/\s+/).filter(Boolean).length > 3) return false;
  return EXIT_COMMAND.test(command) || HINDI_EXIT_COMMAND.test(command);
};
