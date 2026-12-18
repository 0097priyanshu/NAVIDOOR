import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, TextInput, Platform, ScrollView, Image } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { SUPPORTED_LANGUAGES_META } from '../../services/voiceAssistantBackend';
import Svg, { Path } from 'react-native-svg';
import { Mic, User, Phone, ShieldAlert, Pill, ArrowRight, ArrowLeft, Check, Plus, X, Fingerprint } from 'lucide-react-native';
import { authenticateWithBiometrics, isBiometricAvailable } from '../../services/biometricAuthService';

import { recordingFailure, voiceMessages } from '../../utils/translations';
import { resolveRecordingTranscript } from '../../services/voiceTranscription';
import { voiceRecordingService, type VoiceRecordingResult } from '../../services/voiceRecordingService';
import { requestWhisperSTT } from '../../services/voiceAssistantBackend';
import { stopSpeech } from '../../utils/speechUtils';
import { UnifiedMicButton } from '../common/UnifiedMicButton';

export const VoiceOnboardingModal: React.FC = () => {
  const { 
    userRole,
    setUserRole,
    isFirstTimeUser, 
    setIsFirstTimeUser, 
    userName, 
    setUserName, 
    userPhone, 
    setUserPhone, 
    userLanguage, 
    setUserLanguage,
    activeLanguageCode,
    setActiveLanguageCode, 
    emergencyContacts, 
    addEmergencyContact,
    medicines, 
    addMedicine,
    biometricEnabled,
    setBiometricEnabled,
    speak 
  } = useNavidoorStore();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [inputName, setInputName] = useState(userName);
  const [inputPhone, setInputPhone] = useState(userPhone);
  const [isListening, setIsListening] = useState(false);

  // Step 4: inline Add Emergency Contact state (open by default for first entry)
  const [showAddContact, setShowAddContact] = useState(true);
  const [newContactName, setNewContactName] = useState('');
  const [newContactRelation, setNewContactRelation] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');

  // Step 5: inline Add Medicine state (open by default for first entry)
  const [showAddMedicine, setShowAddMedicine] = useState(true);
  const [newMedName, setNewMedName] = useState('');
  const [newMedDosage, setNewMedDosage] = useState('');
  const [newMedInstructions, setNewMedInstructions] = useState('');

  const recordingId = useRef(0);
  const listening = useRef(false);

  useEffect(() => {
    setIsListening(false);
    return () => {
      recordingId.current++;
      if (listening.current) void voiceRecordingService.stopRecording().catch(() => {});
      listening.current = false;
    };
  }, [step, isFirstTimeUser, userRole]);

  useEffect(() => {
    if (isFirstTimeUser && userRole === 'navidoor_user') {
      setStep(1);
      const timer = setTimeout(() => {
        if (!listening.current) speakPromptForStep(1, userLanguage);
      }, 500);
      return () => clearTimeout(timer);
    } else {
      setStep(1);
    }
  }, [isFirstTimeUser, userRole]);

  const handleSetupBiometrics = async () => {
    const available = await isBiometricAvailable();
    if (!available) {
      speak('Fingerprint or Face ID is not set up in your phone settings yet.');
      return;
    }
    const res = await authenticateWithBiometrics('Enable Face ID or Fingerprint unlock for NAVIDOOR');
    if (res.success) {
      setBiometricEnabled(true);
      speak('Biometric unlock enabled for future sign in.');
    } else {
      speak(res.error || 'Biometric setup cancelled.');
    }
  };

  const handlePrevStep = () => {
    if (step > 1) {
      const prevStep = (step - 1) as 1 | 2 | 3 | 4 | 5;
      setStep(prevStep);
      speakPromptForStep(prevStep);
    } else {
      stopSpeech();
      setIsFirstTimeUser(false);
      setUserRole('undecided');
    }
  };

  const handleSaveNewContact = () => {
    const name = newContactName.trim();
    const phone = newContactPhone.trim();
    if (!name || !phone) {
      speak('Please enter both contact name and phone number.');
      return;
    }
    addEmergencyContact({
      name,
      relation: newContactRelation.trim() || 'Family',
      phone,
      isPrimary: emergencyContacts.length === 0,
    });
    setNewContactName('');
    setNewContactRelation('');
    setNewContactPhone('');
    setShowAddContact(false);
    speak(`Added ${name} to emergency contacts.`);
  };

  const handleSaveNewMedicine = () => {
    const name = newMedName.trim();
    if (!name) {
      speak('Please enter a medicine name.');
      return;
    }
    addMedicine(name, {
      dosage: newMedDosage.trim() || '1 tablet',
      instructions: newMedInstructions.trim() || 'After food',
    });
    setNewMedName('');
    setNewMedDosage('');
    setNewMedInstructions('');
    setShowAddMedicine(false);
    speak(`Added ${name} to your medicine list.`);
  };

  const handleNextStep = () => {
    if (step === 1) {
      setStep(2);
      speakPromptForStep(2);
    } else if (step === 2) {
      setUserName(inputName);
      setStep(3);
      speakPromptForStep(3);
    } else if (step === 3) {
      setUserPhone(inputPhone);
      setStep(4);
      speakPromptForStep(4);
    } else if (step === 4) {
      setStep(5);
      speakPromptForStep(5);
    } else if (step === 5) {
      setStep(6);
      speakPromptForStep(6);
    } else {
      setStep(1);
      setIsFirstTimeUser(false);
      speak('Starting live AI vision assist.');
    }
  };

  const submitSetupAnswer = async (recording: VoiceRecordingResult, id: number) => {
    if (id !== recordingId.current) return;
    listening.current = false;
    setIsListening(false);
    try {
      const answer = (await resolveRecordingTranscript(recording, activeLanguageCode, requestWhisperSTT)).toLowerCase();
      if (id !== recordingId.current) return;
      if (answer) {
        // Voice Back / Previous Step Command
        if (answer.includes('back') || answer.includes('previous') || answer.includes('go back') || answer.includes('पीछे') || answer.includes('मागे')) {
          handlePrevStep();
          return;
        }

        if (step === 1) {
          const matchedLang = SUPPORTED_LANGUAGES_META.find(
            l => answer.includes(l.name.toLowerCase()) || answer.includes(l.nativeName.toLowerCase())
          );
          if (matchedLang) {
            setActiveLanguageCode(matchedLang.code);
            setUserLanguage(matchedLang.name);
            speak(`Language selected: ${matchedLang.name}. Moving to Step 2.`);
          } else {
            speak(`Language set to English. Moving to Step 2.`);
          }
          setStep(2);
        } else if (step === 2) {
          const cleanName = answer.replace(/my name is|i am|name is/gi, '').trim();
          const finalName = cleanName ? cleanName.charAt(0).toUpperCase() + cleanName.slice(1) : inputName;
          setInputName(finalName);
          setUserName(finalName);
          speak(`Name set to ${finalName}. Moving to Step 3.`);
          setStep(3);
        } else if (step === 3) {
          setInputPhone(answer);
          setUserPhone(answer);
          speak(`Phone number saved. Moving to Step 4.`);
          setStep(4);
        } else if (step === 4) {
          speak(`Emergency contact confirmed. Moving to Step 5.`);
          setStep(5);
        } else if (step === 5) {
          speak(`Medicine schedule confirmed. Setup complete.`);
          setStep(6);
        } else {
          setStep(1);
          setIsFirstTimeUser(false);
          speak('Starting live AI vision assist.');
        }
      } else {
        speak(voiceMessages(activeLanguageCode).empty);
      }
    } catch (error) {
      if (id === recordingId.current) speak(recordingFailure(activeLanguageCode, error));
    }
  };

  const handleVoiceSetupAnswer = async () => {
    const id = ++recordingId.current;
    stopSpeech();
    if (listening.current) {
      listening.current = false;
      setIsListening(false);
      try {
        await submitSetupAnswer(await voiceRecordingService.stopRecording(), id);
      } catch (error) {
        if (id === recordingId.current) speak(recordingFailure(activeLanguageCode, error));
      }
      return;
    }
    listening.current = true;
    setIsListening(true);
    const started = await voiceRecordingService.startRecording(
      activeLanguageCode, result => void submitSetupAnswer(result, id),
    ).catch(() => false);
    if (!started && id === recordingId.current) {
      listening.current = false;
      setIsListening(false);
      speak(voiceMessages(activeLanguageCode).mic);
    }
  };

  const speakPromptForStep = (currentStep: number, langChoice = userLanguage) => {
    const isMr = activeLanguageCode === 'mr';
    const isHi = activeLanguageCode === 'hi';
    const isGu = activeLanguageCode === 'gu';

    switch (currentStep) {
      case 1:
        if (isMr) speak('नवीडोअर एआय व्हिजन असिस्टंटमध्ये आपले स्वागत आहे. चला तुमचे प्रोफाईल सेट करूया. टप्पा १: तुमची भाषा निवडा.');
        else if (isHi) speak('नेविडोर एआई विज़न असिस्टेंट में आपका स्वागत है। आइए आपका प्रोफाइल सेट करें। चरण 1: अपनी पसंदीदा भाषा चुनें।');
        else if (isGu) speak('નવીડોર એઆઈ આસિસ્ટન્ટમાં આપનું સ્વાગત છે. ચાલો તમારી પ્રોફાઇલ સેટ કરીએ. પગલું 1: તમારી ભાષા પસંદ કરો.');
        else speak(`Welcome to NAVIDOOR AI Vision Assist. Let's set up your profile. Step 1: Select your preferred voice language.`);
        break;
      case 2:
        if (isMr) speak(`टप्पा २: तुमचे नाव काय आहे? तुमचे नाव बोला किंवा टाइप करा.`);
        else if (isHi) speak(`चरण 2: आपका नाम क्या है? अपना नाम बोलें या नीचे टाइप करें।`);
        else if (isGu) speak(`પગલું 2: તમારું નામ શું છે? તમારું નામ બોલો અથવા નીચે ટાઇપ કરો.`);
        else speak(`Step 2: What is your name? Current name set to ${inputName}.`);
        break;
      case 3:
        if (isMr) speak(`नमस्कार ${inputName}. टप्पा ३: आणीबाणीच्या संदेशांसाठी तुमचा फोन नंबर प्रविष्ट करा.`);
        else if (isHi) speak(`नमस्ते ${inputName}। चरण 3: आपातकालीन अलर्ट के लिए अपना फोन नंबर दर्ज करें।`);
        else if (isGu) speak(`નમસ્તે ${inputName}. પગલું 3: ઈમરજન્સી એલર્ટ માટે તમારો ફોન નંબર દાખલ કરો.`);
        else speak(`Hello ${inputName}. Step 3: Enter your personal phone number for emergency notifications.`);
        break;
      case 4:
        if (isMr) speak(`टप्पा ४: तुमचा प्राथमिक आणीबाणी संपर्क निश्चित करा.`);
        else if (isHi) speak(`चरण 4: अपने प्राथमिक आपातकालीन संपर्क की पुष्टि करें।`);
        else if (isGu) speak(`પગલું 4: તમારા પ્રાથમિક ઈમરજન્સી સંપર્કની પુષ્ટિ કરો.`);
        else speak(`Step 4: Confirm your primary emergency contact.`);
        break;
      case 5:
        if (isMr) speak(`टप्पा ५: औषध ट्रॅकर सेटअप. औषधांचे वेळापत्रक जतन करा.`);
        else if (isHi) speak(`चरण 5: दवा ट्रैकर सेटअप। दवा की समयसारिणी की पुष्टि करें।`);
        else if (isGu) speak(`પગલું 5: દવા ટ્રેકર સેટઅપ. દવાની સમયપત્રકની પુષ્ટિ કરો.`);
        else speak(`Step 5: Medicine tracker setup. Confirm prescription schedule.`);
        break;
      case 6:
        if (isMr) speak(`सेटअप पूर्ण झाला आहे! नवीडोअर एआय व्हिजन असिस्टंट आता चालू झाला आहे.`);
        else if (isHi) speak(`सेटअप पूरा हो गया है! नेविडोर एआई विज़न असिस्टेंट अब सक्रिय है।`);
        else if (isGu) speak(`સેટઅપ પૂર્ણ થયું! નવીડોર એઆઈ વિઝન આસિસ્ટન્ટ હવે સક્રિય છે.`);
        else speak(`Setup complete! NAVIDOOR AI Vision Assist is now active.`);
        break;
    }
  };

  if (!isFirstTimeUser || userRole !== 'navidoor_user') return null;

  return (
    <Modal visible={isFirstTimeUser} transparent statusBarTranslucent animationType="fade">
      <View style={styles.fullScreenWrapper}>
        <StatusBar style="dark" />

        {/* Top-Left Soft Organic Wave (matches Landing Page) */}
        <Svg
          width={190}
          height={170}
          viewBox="0 0 190 170"
          style={styles.topWave}
          pointerEvents="none"
        >
          <Path
            d="M0 0H170C155 45 125 65 92 78C60 90 42 128 0 150V0Z"
            fill="#CFE0D5"
            opacity={0.55}
          />
          <Path
            d="M0 0H125C105 38 78 52 50 68C28 81 18 102 0 112V0Z"
            fill="#B6CEBF"
            opacity={0.45}
          />
        </Svg>

        {/* Bottom-Right Soft Organic Wave (matches Landing Page) */}
        <Svg
          width={210}
          height={160}
          viewBox="0 0 210 160"
          style={styles.bottomWave}
          pointerEvents="none"
        >
          <Path
            d="M210 160H10C38 118 82 104 128 90C165 78 188 44 210 12V160Z"
            fill="#CFE0D5"
            opacity={0.55}
          />
          <Path
            d="M210 160H75C102 128 134 118 168 104C190 95 200 72 210 56V160Z"
            fill="#B6CEBF"
            opacity={0.45}
          />
        </Svg>

        <SafeAreaView style={styles.safeArea}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.container}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            bounces={false}
          >
            {/* Header Branding */}
            <Image
              source={require('../../../assets/navidoor-logo.png')}
              style={{ width: 54, height: 54, marginBottom: 4 }}
              resizeMode="contain"
              accessibilityLabel="NAVIDOOR logo"
            />
            <View style={styles.brandRow}>
              <Text style={styles.brandTitle}>NAVIDOOR</Text>
            </View>
            <Text style={styles.brandSubtitle}>AI Vision Setup</Text>

            {/* Step Progress Dots */}
            <View style={styles.progressRow}>
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <View
                  key={idx}
                  style={[
                    styles.progressDot,
                    idx === step && styles.progressDotActive,
                    idx < step && styles.progressDotDone,
                  ]}
                />
              ))}
            </View>

            {/* STEP 1: LANGUAGE SELECTION */}
            {step === 1 && (
              <View style={styles.stepCard}>
                <Text style={styles.stepTag}>STEP 1 OF 6 • VOICE LANGUAGE (OFFLINE ENGINE)</Text>
                <Text style={styles.stepTitle}>Select Preferred Language</Text>
                
                <View style={styles.langGrid}>
                  {SUPPORTED_LANGUAGES_META.map((lang) => {
                    const isActive = activeLanguageCode === lang.code;
                    return (
                      <TouchableOpacity
                        key={lang.code}
                        style={[styles.langChip, isActive && styles.langChipActive]}
                        onPress={(e) => {
                          e.stopPropagation();
                          setActiveLanguageCode(lang.code);
                          setUserLanguage(lang.name);
                          speak(`Language selected: ${lang.name}`);
                        }}
                        accessibilityLabel={`Select language ${lang.name}`}
                      >
                        <Text style={{ fontSize: 16 }}>{lang.flag}</Text>
                        <Text style={[styles.langText, isActive && styles.langTextActive]}>{lang.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* STEP 2: USER NAME */}
            {step === 2 && (
              <View style={styles.stepCard}>
                <Text style={styles.stepTag}>STEP 2 OF 6 • USER PROFILE</Text>
                <Text style={styles.stepTitle}>What is your name?</Text>
                <Text style={styles.stepDesc}>Speak your full name into the microphone or type below.</Text>
                
                <View style={styles.inputBox}>
                  <User size={20} color="#13412F" />
                  <TextInput
                    style={styles.textInput}
                    value={inputName}
                    onChangeText={setInputName}
                    placeholder="Enter your name..."
                    placeholderTextColor="#52655D"
                  />
                </View>
              </View>
            )}

            {/* STEP 3: USER PHONE */}
            {step === 3 && (
              <View style={styles.stepCard}>
                <Text style={styles.stepTag}>STEP 3 OF 6 • CONTACT INFO</Text>
                <Text style={styles.stepTitle}>Your Phone Number</Text>
                <Text style={styles.stepDesc}>Used for emergency SMS alerts and family caregiver connection.</Text>

                <View style={styles.inputBox}>
                  <Phone size={20} color="#13412F" />
                  <TextInput
                    style={styles.textInput}
                    value={inputPhone}
                    onChangeText={setInputPhone}
                    keyboardType="phone-pad"
                    placeholder="Enter phone number..."
                    placeholderTextColor="#52655D"
                  />
                </View>
              </View>
            )}

            {/* STEP 4: EMERGENCY CONTACT */}
            {step === 4 && (
              <View style={styles.stepCard}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeaderText}>
                    <Text style={styles.stepTag}>STEP 4 OF 6 • EMERGENCY CONTACT</Text>
                    <Text style={styles.stepTitle}>Primary Contacts</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.plusBtn}
                    onPress={() => setShowAddContact((prev) => !prev)}
                    accessibilityRole="button"
                    accessibilityLabel={showAddContact ? 'Close add contact form' : 'Add another emergency contact'}
                  >
                    {showAddContact ? (
                      <X size={20} color="#FFFFFF" strokeWidth={2.5} />
                    ) : (
                      <Plus size={20} color="#FFFFFF" strokeWidth={2.5} />
                    )}
                  </TouchableOpacity>
                </View>

                {showAddContact && (
                  <View style={styles.inlineForm}>
                    <TextInput
                      style={styles.inlineInput}
                      value={newContactName}
                      onChangeText={setNewContactName}
                      placeholder="Contact name (e.g. Sunita)"
                      placeholderTextColor="#52655D"
                    />
                    <TextInput
                      style={styles.inlineInput}
                      value={newContactRelation}
                      onChangeText={setNewContactRelation}
                      placeholder="Relationship (e.g. Daughter)"
                      placeholderTextColor="#52655D"
                    />
                    <TextInput
                      style={styles.inlineInput}
                      value={newContactPhone}
                      onChangeText={setNewContactPhone}
                      keyboardType="phone-pad"
                      placeholder="Phone number"
                      placeholderTextColor="#52655D"
                    />
                    <TouchableOpacity
                      style={styles.inlineSaveBtn}
                      onPress={handleSaveNewContact}
                      accessibilityRole="button"
                      accessibilityLabel="Save emergency contact"
                    >
                      <Check size={16} color="#FFFFFF" strokeWidth={2.5} />
                      <Text style={styles.inlineSaveBtnText}>Save Contact</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {emergencyContacts.map((c) => (
                  <View key={c.id} style={styles.contactItem}>
                    <ShieldAlert size={20} color="#E11D48" />
                    <View style={styles.contactTextGroup}>
                      <Text style={styles.contactName}>{c.name} ({c.relation})</Text>
                      <Text style={styles.contactPhone}>{c.phone}</Text>
                    </View>
                    <Check size={20} color="#13412F" />
                  </View>
                ))}
              </View>
            )}

            {/* STEP 5: MEDICINE SCANNER SETUP */}
            {step === 5 && (
              <View style={styles.stepCard}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeaderText}>
                    <Text style={styles.stepTag}>STEP 5 OF 6 • MEDICINE TRACKER</Text>
                    <Text style={styles.stepTitle}>Prescription Schedule</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.plusBtn}
                    onPress={() => setShowAddMedicine((prev) => !prev)}
                    accessibilityRole="button"
                    accessibilityLabel={showAddMedicine ? 'Close add medicine form' : 'Add another medicine'}
                  >
                    {showAddMedicine ? (
                      <X size={20} color="#FFFFFF" strokeWidth={2.5} />
                    ) : (
                      <Plus size={20} color="#FFFFFF" strokeWidth={2.5} />
                    )}
                  </TouchableOpacity>
                </View>

                {showAddMedicine && (
                  <View style={styles.inlineForm}>
                    <TextInput
                      style={styles.inlineInput}
                      value={newMedName}
                      onChangeText={setNewMedName}
                      placeholder="Medicine name (e.g. Aspirin 75mg)"
                      placeholderTextColor="#52655D"
                    />
                    <TextInput
                      style={styles.inlineInput}
                      value={newMedDosage}
                      onChangeText={setNewMedDosage}
                      placeholder="Dosage (e.g. 1 tablet)"
                      placeholderTextColor="#52655D"
                    />
                    <TextInput
                      style={styles.inlineInput}
                      value={newMedInstructions}
                      onChangeText={setNewMedInstructions}
                      placeholder="Instructions (e.g. After food)"
                      placeholderTextColor="#52655D"
                    />
                    <TouchableOpacity
                      style={styles.inlineSaveBtn}
                      onPress={handleSaveNewMedicine}
                      accessibilityRole="button"
                      accessibilityLabel="Save medicine"
                    >
                      <Check size={16} color="#FFFFFF" strokeWidth={2.5} />
                      <Text style={styles.inlineSaveBtnText}>Save Medicine</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {medicines.length === 0 ? (
                  <Text style={styles.stepDesc}>No medicines added yet. Tap + to add one.</Text>
                ) : (
                  medicines.map((m) => (
                    <View key={m.id} style={styles.medItem}>
                      <Pill size={20} color="#13412F" />
                      <View style={styles.contactTextGroup}>
                        <Text style={styles.contactName}>{m.name}</Text>
                        <Text style={styles.contactPhone}>{m.dosage} • {m.instructions}</Text>
                      </View>
                      <Check size={20} color="#13412F" />
                    </View>
                  ))
                )}
              </View>
            )}

            {/* STEP 6: SETUP COMPLETE */}
            {step === 6 && (
              <View style={styles.stepCard}>
                <Text style={styles.stepTag}>STEP 6 OF 6 • SETUP COMPLETE</Text>
                <Text style={styles.stepTitle}>Ready for AI Vision Assist</Text>
                <Text style={styles.stepSub}>
                  All profile settings, emergency contacts, and language options are configured.
                </Text>

                <TouchableOpacity
                  style={[styles.biometricSetupBtn, biometricEnabled && styles.biometricSetupBtnActive]}
                  onPress={() => void handleSetupBiometrics()}
                  accessibilityRole="button"
                  accessibilityLabel={biometricEnabled ? 'Face ID or Fingerprint unlock enabled' : 'Set up Face ID or Fingerprint unlock'}
                >
                  <Fingerprint size={22} color={biometricEnabled ? '#FFFFFF' : '#13412F'} />
                  <Text style={[styles.biometricSetupText, biometricEnabled && styles.biometricSetupTextActive]}>
                    {biometricEnabled ? 'Face / Fingerprint Unlock Enabled ✓' : 'Enable Face / Fingerprint Unlock'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* ACTION ROW: BACK • MIC • CONTINUE */}
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.prevBtn}
                onPress={(e) => {
                  e.stopPropagation();
                  handlePrevStep();
                }}
                accessibilityLabel={step === 1 ? 'Go back to landing screen' : 'Go back to previous setup step'}
                accessibilityHint={step === 1 ? 'Tap to return to the login selection screen' : 'Tap to return to the previous setup step'}
              >
                <ArrowLeft size={18} color="#112A24" strokeWidth={2.5} />
                <Text style={styles.prevBtnText}>BACK</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.centerMicBtn,
                  isListening && styles.centerMicBtnActive,
                ]}
                onPress={(e) => {
                  e.stopPropagation();
                  handleVoiceSetupAnswer();
                }}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={isListening ? 'Listening for setup answer' : 'Tap to speak setup answer'}
              >
                <Mic size={24} color={isListening ? '#FFFFFF' : '#13412F'} strokeWidth={2.3} />
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.actionBtn}
                onPress={(e) => {
                  e.stopPropagation();
                  handleNextStep();
                }}
                accessibilityLabel="Advance setup step"
              >
                <Text style={styles.actionBtnText} numberOfLines={1}>
                  {step === 6 ? 'START' : 'CONTINUE'}
                </Text>
                <ArrowRight size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  fullScreenWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    backgroundColor: '#F7F8F4',
    zIndex: 9999,
  },
  topWave: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 0,
  },
  bottomWave: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    zIndex: 0,
  },
  safeArea: {
    flex: 1,
    backgroundColor: 'transparent',
    zIndex: 1,
  },
  scroll: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  brandTitle: {
    color: '#0E3526',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  brandSubtitle: {
    color: '#1E4636',
    fontSize: 14.5,
    fontWeight: '600',
    marginTop: 2,
    marginBottom: 14,
    letterSpacing: 0.3,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 20,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#CFE0D5',
  },
  progressDotActive: {
    width: 24,
    backgroundColor: '#13412F',
  },
  progressDotDone: {
    backgroundColor: '#5C7A6B',
  },
  centerMicBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#13412F',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E3526',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  centerMicBtnActive: {
    backgroundColor: '#13412F',
    borderColor: '#CFE0D5',
  },
  stepCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 22,
    marginBottom: 22,
    borderWidth: 1.5,
    borderColor: '#DCE8DF',
    shadowColor: '#0E3526',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 6,
  },
  cardHeaderText: {
    flex: 1,
  },
  plusBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#13412F',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E3526',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
  },
  inlineForm: {
    backgroundColor: '#F2F6F3',
    borderRadius: 20,
    padding: 12,
    gap: 8,
    marginTop: 6,
    marginBottom: 10,
    borderWidth: 1.5,
    borderColor: '#CFE0D5',
  },
  inlineInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    borderWidth: 1,
    borderColor: '#DCE8DF',
    color: '#112A24',
    fontSize: 14.5,
    fontWeight: '600',
  },
  inlineSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#13412F',
    borderRadius: 16,
    paddingVertical: 11,
    marginTop: 2,
  },
  inlineSaveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  stepTag: {
    color: '#13412F',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.3,
    marginBottom: 6,
  },
  stepTitle: {
    color: '#112A24',
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 6,
  },
  stepDesc: {
    color: '#254236',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  stepSub: {
    color: '#254236',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  langChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCE8DF',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#DCE8DF',
  },
  langChipActive: {
    backgroundColor: '#13412F',
    borderColor: '#13412F',
  },
  langText: {
    color: '#112A24',
    fontWeight: '700',
    fontSize: 13.5,
  },
  langTextActive: {
    color: '#FFFFFF',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F2F6F3',
    borderRadius: 20,
    paddingHorizontal: 16,
    height: 56,
    gap: 10,
    marginTop: 6,
    borderWidth: 1.5,
    borderColor: '#CFE0D5',
  },
  textInput: {
    flex: 1,
    color: '#112A24',
    fontSize: 16,
    fontWeight: '700',
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCE8DF',
    padding: 16,
    borderRadius: 22,
    gap: 12,
    marginTop: 10,
  },
  contactTextGroup: {
    flex: 1,
  },
  contactName: {
    color: '#112A24',
    fontWeight: '800',
    fontSize: 15,
  },
  contactPhone: {
    color: '#254236',
    fontSize: 13,
    marginTop: 2,
  },
  medItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCE8DF',
    padding: 16,
    borderRadius: 22,
    gap: 10,
    marginTop: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 420,
    gap: 12,
  },
  prevBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#DCE8DF',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 28,
    minHeight: 58,
    shadowColor: '#0E3526',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  prevBtnText: {
    color: '#112A24',
    fontWeight: '800',
    fontSize: 14.5,
    letterSpacing: 0.6,
  },
  actionBtn: {
    flex: 1,
    backgroundColor: '#13412F',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 14,
    borderRadius: 28,
    gap: 6,
    minHeight: 56,
    shadowColor: '#0E3526',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 5,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
    letterSpacing: 0.4,
  },
  biometricSetupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 16,
    backgroundColor: '#DCE8DF',
    borderWidth: 1.5,
    borderColor: '#13412F',
    borderRadius: 20,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  biometricSetupBtnActive: {
    backgroundColor: '#13412F',
  },
  biometricSetupText: {
    color: '#13412F',
    fontSize: 14,
    fontWeight: '800',
  },
  biometricSetupTextActive: {
    color: '#FFFFFF',
  },
});
