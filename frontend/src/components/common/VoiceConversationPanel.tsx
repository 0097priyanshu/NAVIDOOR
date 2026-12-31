import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, BackHandler, Pressable, ScrollView, StyleSheet,
  Text, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mic, Send, Volume2, X } from 'lucide-react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { FOOTER_NAV_BASE_HEIGHT } from '../navigation/RotatingAIModeWheel';

const copy = {
  en: ['Getting ready…', 'Listening…', 'Thinking…', 'Speaking…', 'Try again', 'Close voice assistant', 'Send now', 'You', 'Voice paused'],
  hi: ['तैयार हो रहा है…', 'सुन रही हूँ…', 'सोच रही हूँ…', 'बोल रही हूँ…', 'फिर कोशिश करें', 'वॉइस असिस्टेंट बंद करें', 'अभी भेजें', 'आप', 'आवाज़ रुकी है'],
  mr: ['तयार होत आहे…', 'ऐकत आहे…', 'विचार करत आहे…', 'बोलत आहे…', 'पुन्हा प्रयत्न करा', 'व्हॉइस असिस्टंट बंद करा', 'आता पाठवा', 'तुम्ही', 'आवाज थांबला आहे'],
};

function Wave({ phase, color }: { phase: number; color: string }) {
  const motion = useRef(new Animated.Value(0)).current;
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => listener.remove();
  }, []);
  useEffect(() => {
    motion.setValue(0);
    if (reduce || phase === 8) return;
    const animation = Animated.loop(Animated.timing(motion, {
      toValue: 1, duration: phase === 2 ? 1450 : 880, useNativeDriver: true, isInteraction: false,
    }));
    animation.start();
    return () => animation.stop();
  }, [motion, phase, reduce]);
  return (
    <View style={styles.wave} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: 17 }, (_, i) => {
        const height = 8 + (8 - Math.abs(i - 8)) * 3;
        const scaleY = motion.interpolate({
          inputRange: [0, .25, .5, .75, 1],
          outputRange: [0, 1, 2, 3, 4].map(n => .65 + .35 * Math.sin(i * (phase === 2 ? .4 : 1.6) - n * Math.PI / 2)),
        });
        return <Animated.View key={i} style={{ height, width: 4, borderRadius: 4, backgroundColor: color, transform: [{ scaleY }] }} />;
      })}
    </View>
  );
}

export function VoiceConversationPanel() {
  const { voiceState, microphoneReady, voiceError, voiceTranscript, voiceReply, themeMode,
    activeLanguageCode, fontScale, setVoiceLoopActive, stopVoiceListening, navigationState } = useNavidoorStore();
  const { height } = useWindowDimensions();
  const { bottom, top } = useSafeAreaInsets();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const dark = themeMode !== 'standard';
  const ink = themeMode === 'highContrastAmber' ? '#FFDA72' : dark ? '#F3FFF9' : '#143A27';
  const surface = dark ? '#10261E' : '#FCFBF7';
  const size = fontScale === 'normal' ? 16 : fontScale === 'large' ? 19 : 22;
  const labels = copy[activeLanguageCode as keyof typeof copy] || copy.en;
  const phase = voiceError ? 8 : voiceState === 'thinking' ? 2 : voiceState === 'speaking' ? 3 :
    voiceState === 'listening' && microphoneReady ? 1 : 0;
  const Icon = phase === 3 ? Volume2 : Mic;
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      setVoiceLoopActive(false);
      return true;
    });
    return () => handler.remove();
  }, [setVoiceLoopActive]);

  // Leave the route confirmation buttons and emergency controls available.
  const compact = navigationState.status === 'CONFIRMING' && !voiceError;
  const offset = FOOTER_NAV_BASE_HEIGHT + Math.max(8, bottom) + 12;
  return (
    <View style={[styles.panel, { backgroundColor: surface, borderColor: ink + '33',
      maxHeight: Math.max(120, height - top - offset - 85) },
      compact ? { top: top + 76 } : { bottom: offset }]}>
      <View style={styles.row}>
        <View style={[styles.orb, { backgroundColor: ink }]}><Icon color={surface} size={23} /></View>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite"
          style={{ flex: 1, fontSize: size + 3, fontWeight: '700', color: ink }}>{labels[phase]}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={labels[5]} onPress={() => setVoiceLoopActive(false)}
          style={({ pressed }) => [styles.close, { backgroundColor: ink + (pressed ? '30' : '10') }]}>
          <X size={24} color={ink} />
        </Pressable>
      </View>
      {!compact && <ScrollView ref={scroll} style={{ maxHeight: height * .36 }} contentContainerStyle={styles.body}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        {!voiceError && <Wave color={ink} phase={phase} />}
        {!!voiceTranscript && <Text style={[styles.bubble, { color: ink, backgroundColor: ink + '10', fontSize: size }]}>
          {labels[7]} · {voiceTranscript}
        </Text>}
        {!!(voiceError || voiceReply) && <Text accessibilityLiveRegion="polite"
          style={{ color: ink, fontSize: size, lineHeight: size * 1.45 }}>{voiceError || voiceReply}</Text>}
        {(phase === 1 || voiceError !== '') && <Pressable accessibilityRole="button"
          onPress={() => voiceError ? setVoiceLoopActive(true) : void stopVoiceListening()}
          style={({ pressed }) => [styles.send, { backgroundColor: ink, opacity: pressed ? .8 : 1 }]}>
          <Send color={surface} size={18} />
          <Text style={{ color: surface, fontWeight: '700', fontSize: size }}>{labels[voiceError ? 4 : 6]}</Text>
        </Pressable>}
      </ScrollView>}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', alignSelf: 'center', width: '94%', maxWidth: 520, padding: 14, borderRadius: 26,
    borderWidth: 1, elevation: 16, zIndex: 11000, shadowColor: '#082C20', shadowOpacity: .18,
    shadowRadius: 22, shadowOffset: { width: 0, height: 6 } },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  orb: { width: 46, height: 46, borderRadius: 23, justifyContent: 'center', alignItems: 'center' },
  close: { width: 52, height: 52, borderRadius: 26, justifyContent: 'center', alignItems: 'center' },
  body: { paddingTop: 8, paddingHorizontal: 4, gap: 12 },
  wave: { height: 36, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 },
  bubble: { alignSelf: 'flex-end', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16 },
  send: { minHeight: 52, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
});
