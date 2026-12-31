import React from 'react';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { UnifiedMicButton } from '../common/UnifiedMicButton';

// Keep manual submission available for a pending destination or confirmation.
function talk() {
  const state = useNavidoorStore.getState();
  if (state.activeMode !== 'navigate' || state.isProfileOpen || state.isSosModalOpen ||
      state.voiceState === 'thinking') return;
  if (state.voiceState === 'listening') void state.stopVoiceListening();
  else state.setVoiceLoopActive(true);
}

export function NavigationTalkButton({ iconOnly }: { iconOnly: boolean }) {
  const voiceState = useNavidoorStore(state => state.voiceState);
  return (
    <UnifiedMicButton
      voiceState={voiceState}
      onPress={talk}
      showLabel={!iconOnly}
      compactLabel
      size={iconOnly ? 52 : 58}
      accessibilityLabel={voiceState === 'listening' ? 'Finish speaking' :
        voiceState === 'thinking' ? 'Processing your request' : 'Talk to NaviDoor'}
      accessibilityHint="Ask a question or give a walking destination. Pause to submit or tap again."
    />
  );
}
