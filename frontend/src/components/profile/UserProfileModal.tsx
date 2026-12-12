import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import {
  User,
  Phone,
  ShieldAlert,
  Pill,
  X,
  Edit2,
  Check,
  MapPin,
  Globe,
  Users,
  Sliders,
  Plus,
  Trash2,
} from 'lucide-react-native';
import { UnifiedMicButton } from '../common/UnifiedMicButton';
import { COLORS, ACCESSIBILITY } from '../../theme/designSystem';
import { SUPPORTED_LANGUAGES_META, requestWhisperSTT } from '../../services/voiceAssistantBackend';
import { voiceRecordingService } from '../../services/voiceRecordingService';
import { stopSpeech } from '../../utils/speechUtils';
import { SupportedLanguageCode } from '../../types';

export const UserProfileModal: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const {
    userName,
    setUserName,
    userPhone,
    setUserPhone,
    userLanguage,
    activeLanguageCode,
    setActiveLanguageCode,
    medicalProfile,
    updateMedicalProfile,
    emergencyContacts,
    addEmergencyContact,
    deleteEmergencyContact,
    medicines,
    fontScale,
    speechRate,
    themeMode,
    liveUserPosition,
    liveUserAddress,
    setIsProfileModalOpen,
    setActiveMode,
    setUserRole,
    familyUser,
    voiceState,
    setVoiceState,
    speak,
    stopVoice,
  } = useNavidoorStore();

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(userName);
  const [editPhone, setEditPhone] = useState(userPhone);
  const [editLanguageCode, setEditLanguageCode] = useState<SupportedLanguageCode>(activeLanguageCode);
  const [editBloodGroup, setEditBloodGroup] = useState(medicalProfile.bloodGroup || '');
  const [editAllergies, setEditAllergies] = useState((medicalProfile.allergies || []).join(', '));
  const [editPhysician, setEditPhysician] = useState(medicalProfile.primaryPhysician || '');
  const [showAddContact, setShowAddContact] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactRelation, setNewContactRelation] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isLocationSharing, setIsLocationSharing] = useState(false);

  // Sync local form state from persisted store whenever modal opens or hydrated values change
  useEffect(() => {
    setEditName(userName);
    setEditPhone(userPhone);
    setEditLanguageCode(activeLanguageCode);
    setEditBloodGroup(medicalProfile.bloodGroup || '');
    setEditAllergies((medicalProfile.allergies || []).join(', '));
    setEditPhysician(medicalProfile.primaryPhysician || '');
  }, [visible, userName, userPhone, activeLanguageCode, medicalProfile]);

  useEffect(() => {
    setIsProfileModalOpen(visible);
    if (visible) {
      setIsEditing(false);
      setShowAddContact(false);
      setFormError(null);
      const timer = setTimeout(() => {
        speak(`Profile open for ${userName}. Tap Edit to update your personal, language, medical, or role details.`);
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  if (!visible) return null;

  const handleClose = () => {
    setIsEditing(false);
    setShowAddContact(false);
    setIsProfileModalOpen(false);
    onClose();
  };

  const handleCancelEdit = () => {
    setEditName(userName);
    setEditPhone(userPhone);
    setEditLanguageCode(activeLanguageCode);
    setEditBloodGroup(medicalProfile.bloodGroup || '');
    setEditAllergies((medicalProfile.allergies || []).join(', '));
    setEditPhysician(medicalProfile.primaryPhysician || '');
    setShowAddContact(false);
    setFormError(null);
    setIsEditing(false);
  };

  const handleSave = () => {
    const trimmedName = editName.trim();
    const trimmedPhone = editPhone.trim();

    if (!trimmedName) {
      setFormError('Please enter your name before saving.');
      speak('Please enter your name before saving.');
      Alert.alert('Name required', 'Please enter your name before saving.');
      return;
    }
    setFormError(null);

    if (trimmedPhone && trimmedPhone !== userPhone) {
      // Update name + phone together; setUserPhone sends both updated name and phone to backend & snapshot
      useNavidoorStore.setState({ userName: trimmedName });
      setUserPhone(trimmedPhone);
    } else if (trimmedName !== userName) {
      setUserName(trimmedName);
    }

    if (editLanguageCode !== activeLanguageCode) {
      setActiveLanguageCode(editLanguageCode);
    }

    const parsedAllergies = editAllergies
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    updateMedicalProfile({
      bloodGroup: editBloodGroup.trim() || medicalProfile.bloodGroup || 'Unknown',
      allergies: parsedAllergies,
      primaryPhysician: editPhysician.trim() || undefined,
    });

    setIsEditing(false);
    setShowAddContact(false);
    speak(`Profile saved for ${trimmedName}.`);
  };

  const handleAddContact = () => {
    const name = newContactName.trim();
    const phone = newContactPhone.trim();
    if (!name || !phone) {
      Alert.alert('Missing details', 'Please enter a contact name and phone number.');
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

  const toggleLocationSharing = () => {
    const nextState = !isLocationSharing;
    setIsLocationSharing(nextState);
    if (nextState) {
      speak('Live location sharing activated. Broadcasting to your emergency contacts.');
    } else {
      speak('Live location sharing deactivated.');
    }
  };

  const handleSwitchToFamilyMode = () => {
    setIsEditing(false);
    setIsProfileModalOpen(false);
    onClose();
    setUserRole('family_member');
    speak(
      familyUser
        ? `Switching to Family Caregiver Portal for ${familyUser.name}.`
        : 'Opening Family Member login portal.'
    );
  };

  const handleNavigatePanel = (mode: 'medical' | 'settings') => {
    setIsProfileModalOpen(false);
    onClose();
    setActiveMode(mode);
  };

  const applySpokenProfileTranscript = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) {
      speak('No speech detected. Tap the microphone to speak a name update.');
      return;
    }
    const lower = cleaned.toLowerCase();
    const matchedLang = SUPPORTED_LANGUAGES_META.find(
      (l) => lower.includes(l.name.toLowerCase()) || lower.includes(l.nativeName.toLowerCase())
    );
    if (matchedLang) {
      setEditLanguageCode(matchedLang.code);
      setActiveLanguageCode(matchedLang.code);
      return;
    }
    const nameMatch = cleaned.replace(/^(my name is|name is|i am|call me)\s+/i, '').trim();
    if (nameMatch) {
      const formatted = nameMatch.charAt(0).toUpperCase() + nameMatch.slice(1);
      setEditName(formatted);
      setUserName(formatted);
      speak(`Profile name updated to ${formatted}.`);
    }
  };

  const handleMicPress = async () => {
    stopSpeech();
    if (voiceState === 'listening') {
      setVoiceState('thinking');
      try {
        const { blob, uri, liveTranscript } = await voiceRecordingService.stopRecording();
        let transcript = liveTranscript ? liveTranscript.trim() : '';
        if (!transcript && (blob || uri)) {
          const sttText = await requestWhisperSTT(blob, activeLanguageCode, uri || 'profile_mic');
          if (sttText) transcript = sttText.trim();
        }
        setVoiceState('idle');
        applySpokenProfileTranscript(transcript);
      } catch {
        setVoiceState('idle');
        speak('Could not process voice update. Please try again.');
      }
      return;
    }

    if (voiceState === 'speaking') {
      stopVoice();
      return;
    }

    setVoiceState('listening');
    try {
      await voiceRecordingService.startRecording(activeLanguageCode, async ({ liveTranscript }) => {
        if (liveTranscript && liveTranscript.trim()) {
          setVoiceState('idle');
          applySpokenProfileTranscript(liveTranscript);
        }
      });
    } catch {
      setVoiceState('idle');
    }
  };

  const selectedLanguageMeta = SUPPORTED_LANGUAGES_META.find((l) => l.code === activeLanguageCode);
  const liveFixText =
    liveUserPosition && typeof liveUserPosition.lat === 'number'
      ? `Broadcasting: ${liveUserAddress ? `${liveUserAddress} (` : ''}${liveUserPosition.lat.toFixed(4)}, ${liveUserPosition.lon.toFixed(4)}${liveUserAddress ? ')' : ''}`
      : 'Broadcasting live GPS coordinates';

  const medicalSummaryParts = [
    medicalProfile.bloodGroup ? `Blood Group ${medicalProfile.bloodGroup}` : null,
    medicalProfile.allergies && medicalProfile.allergies.length > 0
      ? `Allergies: ${medicalProfile.allergies.join(', ')}`
      : 'No allergies listed',
    medicalProfile.primaryPhysician ? `Dr. ${medicalProfile.primaryPhysician.replace(/^Dr\.\s*/i, '')}` : null,
  ].filter(Boolean);

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        {/* INTERACTIVE VOICE MIC */}
        <View style={styles.topMicAnchor}>
          <UnifiedMicButton
            voiceState={voiceState}
            onPress={handleMicPress}
            showLabel={true}
            size={64}
            labelOverride={voiceState === 'idle' ? 'VOICE PROFILE' : undefined}
          />
        </View>

        {/* PROFILE SHEET CARD */}
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.titleGroup}>
              <View style={styles.headerIconBadge}>
                <User size={18} color="#FFFFFF" />
              </View>
              <Text style={styles.headerTitle}>PROFILE & PREFERENCES</Text>
            </View>
            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={() => (isEditing ? handleSave() : setIsEditing(true))}
                style={[styles.editHeaderBtn, isEditing && styles.saveHeaderBtn]}
                accessibilityLabel={isEditing ? 'Save profile changes' : 'Edit profile'}
                accessibilityRole="button"
              >
                {isEditing ? <Check size={16} color="#FFFFFF" /> : <Edit2 size={15} color={COLORS.forestGreen} />}
                <Text style={[styles.editHeaderText, isEditing && styles.saveHeaderText]}>
                  {isEditing ? 'Save' : 'Edit'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleClose}
                style={styles.closeBtn}
                accessibilityLabel="Close Profile"
                accessibilityRole="button"
              >
                <X size={22} color={COLORS.forestGreenDark} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>
            {/* User Identity Banner */}
            <View style={styles.avatarRow}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>{(userName || 'N').trim().charAt(0).toUpperCase()}</Text>
              </View>
              <View style={styles.nameGroup}>
                <Text style={styles.userNameText}>{userName}</Text>
                <View style={styles.rolePill}>
                  <Text style={styles.rolePillText}>NAVIDOOR User</Text>
                </View>
                <Text style={styles.userLangText}>
                  {selectedLanguageMeta ? `${selectedLanguageMeta.flag} ` : ''}
                  {userLanguage}
                </Text>
              </View>
            </View>

            {/* Personal & Onboarding Information */}
            <View style={styles.sectionBox}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTag}>PERSONAL & LANGUAGE SETUP</Text>
              </View>

              {isEditing ? (
                <View style={styles.editGroup}>
                  <Text style={styles.fieldLabel}>Full Name</Text>
                  <TextInput
                    style={styles.editInput}
                    value={editName}
                    onChangeText={setEditName}
                    placeholder="Enter your full name"
                    placeholderTextColor={COLORS.oliveMuted}
                    accessibilityLabel="Full Name"
                  />

                  <Text style={styles.fieldLabel}>Phone Number</Text>
                  <TextInput
                    style={styles.editInput}
                    value={editPhone}
                    onChangeText={setEditPhone}
                    keyboardType="phone-pad"
                    placeholder="Enter phone number"
                    placeholderTextColor={COLORS.oliveMuted}
                    accessibilityLabel="Phone Number"
                  />

                  <Text style={styles.fieldLabel}>Preferred Voice Language</Text>
                  <View style={styles.langGrid}>
                    {SUPPORTED_LANGUAGES_META.map((lang) => {
                      const active = editLanguageCode === lang.code;
                      return (
                        <TouchableOpacity
                          key={lang.code}
                          style={[styles.langChip, active && styles.langChipActive]}
                          onPress={() => setEditLanguageCode(lang.code)}
                          accessibilityLabel={`Select language ${lang.name}`}
                          accessibilityRole="button"
                        >
                          <Text style={styles.langFlag}>{lang.flag}</Text>
                          <Text style={[styles.langChipText, active && styles.langChipTextActive]}>
                            {lang.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ) : (
                <View style={styles.detailsStack}>
                  <View style={styles.infoRow}>
                    <User size={16} color={COLORS.forestGreen} />
                    <Text style={styles.infoText}>{userName}</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Phone size={16} color={COLORS.forestGreen} />
                    <Text style={styles.infoText}>{userPhone}</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Globe size={16} color={COLORS.forestGreen} />
                    <Text style={styles.infoText}>{userLanguage}</Text>
                  </View>
                </View>
              )}
            </View>

            {/* Emergency Medical ID (Persisted medicalProfile) */}
            <View style={styles.sectionBox}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTag}>EMERGENCY MEDICAL ID</Text>
                <TouchableOpacity onPress={() => handleNavigatePanel('medical')}>
                  <Text style={styles.inlineLink}>Open Medical Panel</Text>
                </TouchableOpacity>
              </View>

              {isEditing ? (
                <View style={styles.editGroup}>
                  <Text style={styles.fieldLabel}>Blood Group</Text>
                  <TextInput
                    style={styles.editInput}
                    value={editBloodGroup}
                    onChangeText={setEditBloodGroup}
                    placeholder="e.g. O+"
                    placeholderTextColor={COLORS.oliveMuted}
                    accessibilityLabel="Blood Group"
                  />
                  <Text style={styles.fieldLabel}>Allergies (comma separated)</Text>
                  <TextInput
                    style={styles.editInput}
                    value={editAllergies}
                    onChangeText={setEditAllergies}
                    placeholder="e.g. Penicillin, Peanuts"
                    placeholderTextColor={COLORS.oliveMuted}
                    accessibilityLabel="Allergies"
                  />
                  <Text style={styles.fieldLabel}>Primary Physician</Text>
                  <TextInput
                    style={styles.editInput}
                    value={editPhysician}
                    onChangeText={setEditPhysician}
                    placeholder="Physician name"
                    placeholderTextColor={COLORS.oliveMuted}
                    accessibilityLabel="Primary Physician"
                  />
                </View>
              ) : (
                <View style={styles.medIdChip}>
                  <ShieldAlert size={18} color={COLORS.coralSos} />
                  <Text style={styles.medIdText}>{medicalSummaryParts.join(' • ')}</Text>
                </View>
              )}
            </View>

            {formError && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{formError}</Text>
              </View>
            )}

            {isEditing && (
              <View style={styles.editActionBar}>
                <TouchableOpacity
                  style={styles.cancelEditBtn}
                  onPress={handleCancelEdit}
                  accessibilityLabel="Cancel profile changes"
                  accessibilityRole="button"
                >
                  <Text style={styles.cancelEditText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.saveEditBtn}
                  onPress={handleSave}
                  accessibilityLabel="Save profile changes"
                  accessibilityRole="button"
                >
                  <Check size={18} color="#FFFFFF" />
                  <Text style={styles.saveEditText}>Save Profile</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Emergency Contacts */}
            <View style={styles.sectionBox}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTag}>EMERGENCY CONTACTS</Text>
                <TouchableOpacity
                  onPress={() => setShowAddContact((prev) => !prev)}
                  style={styles.addTinyBtn}
                  accessibilityLabel="Add emergency contact"
                  accessibilityRole="button"
                >
                  <Plus size={14} color={COLORS.forestGreen} />
                  <Text style={styles.inlineLink}>{showAddContact ? 'Close' : 'Add'}</Text>
                </TouchableOpacity>
              </View>

              {showAddContact && (
                <View style={[styles.editGroup, { marginBottom: 10 }]}>
                  <TextInput
                    style={styles.editInput}
                    value={newContactName}
                    onChangeText={setNewContactName}
                    placeholder="Contact Name"
                    placeholderTextColor={COLORS.oliveMuted}
                  />
                  <TextInput
                    style={styles.editInput}
                    value={newContactRelation}
                    onChangeText={setNewContactRelation}
                    placeholder="Relationship (e.g. Daughter)"
                    placeholderTextColor={COLORS.oliveMuted}
                  />
                  <TextInput
                    style={styles.editInput}
                    value={newContactPhone}
                    onChangeText={setNewContactPhone}
                    keyboardType="phone-pad"
                    placeholder="Phone Number"
                    placeholderTextColor={COLORS.oliveMuted}
                  />
                  <TouchableOpacity style={styles.saveEditBtn} onPress={handleAddContact}>
                    <Check size={16} color="#FFFFFF" />
                    <Text style={styles.saveEditText}>Save Contact</Text>
                  </TouchableOpacity>
                </View>
              )}

              {emergencyContacts.map((contact) => (
                <View key={contact.id} style={styles.contactChip}>
                  <Phone size={18} color={COLORS.forestGreen} />
                  <View style={styles.contactTextGroup}>
                    <Text style={styles.contactName}>
                      {contact.name} ({contact.relation})
                    </Text>
                    <Text style={styles.contactSub}>{contact.phone}</Text>
                  </View>
                  {emergencyContacts.length > 1 && (
                    <TouchableOpacity
                      onPress={() => deleteEmergencyContact(contact.id)}
                      accessibilityLabel={`Remove ${contact.name}`}
                      style={styles.iconTrashBtn}
                    >
                      <Trash2 size={16} color={COLORS.coralSos} />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>

            {/* Saved Prescription Medicines */}
            <View style={styles.sectionBox}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTag}>SAVED MEDICINES ({medicines.length})</Text>
                <TouchableOpacity onPress={() => handleNavigatePanel('medical')}>
                  <Text style={styles.inlineLink}>Manage</Text>
                </TouchableOpacity>
              </View>
              {medicines.slice(0, 3).map((m) => (
                <View key={m.id} style={styles.medicineChip}>
                  <Pill size={18} color={COLORS.forestGreen} />
                  <View style={styles.contactTextGroup}>
                    <Text style={styles.contactName}>{m.name}</Text>
                    <Text style={styles.contactSub}>
                      {m.dosage} • {m.instructions}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Accessibility & Voice Summary */}
            <View style={styles.sectionBox}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTag}>ACCESSIBILITY PREFERENCES</Text>
                <TouchableOpacity onPress={() => handleNavigatePanel('settings')}>
                  <Text style={styles.inlineLink}>Adjust</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={styles.infoRow}
                onPress={() => handleNavigatePanel('settings')}
                accessibilityLabel="Open accessibility and speech settings"
                accessibilityRole="button"
              >
                <Sliders size={16} color={COLORS.forestGreen} />
                <Text style={styles.infoText}>
                  Font: {fontScale} • Speech: {speechRate}x • Contrast: {themeMode === 'highContrastAmber' ? 'High' : 'Standard'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Live Location Sharing */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTag}>EMERGENCY LOCATION SHARING</Text>
              <TouchableOpacity
                style={[styles.locationChip, isLocationSharing && styles.locationChipActive]}
                onPress={toggleLocationSharing}
                accessibilityLabel="Toggle Live Location Sharing"
                accessibilityRole="button"
              >
                <MapPin size={18} color={isLocationSharing ? '#FFFFFF' : COLORS.forestGreen} />
                <View style={styles.contactTextGroup}>
                  <Text style={[styles.contactName, isLocationSharing && { color: '#FFFFFF' }]}>
                    {isLocationSharing ? 'Live Tracking Active' : 'Share Live Location'}
                  </Text>
                  <Text style={[styles.contactSub, isLocationSharing && { color: '#E4ECE2' }]}>
                    {isLocationSharing ? liveFixText : 'Tap to broadcast location to emergency contacts'}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Family Member Portal Role Switch */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTag}>ACCOUNT ROLE & FAMILY PORTAL</Text>
              <TouchableOpacity
                style={styles.familySwitchBtn}
                onPress={handleSwitchToFamilyMode}
                accessibilityLabel="Switch to Family Member Mode"
                accessibilityHint="Opens the Family Caregiver login and monitoring portal"
                accessibilityRole="button"
              >
                <Users size={20} color="#FFFFFF" />
                <View style={styles.contactTextGroup}>
                  <Text style={styles.familySwitchTitle}>
                    {familyUser ? `Open Family Portal (${familyUser.name})` : 'Switch to Family Member Mode'}
                  </Text>
                  <Text style={styles.familySwitchSub}>
                    Caregiver monitoring, live location & SOS alerts
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 42, 36, 0.6)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  topMicAnchor: {
    marginBottom: 14,
    alignItems: 'center',
    zIndex: 100,
  },
  card: {
    width: '100%',
    maxWidth: 540,
    backgroundColor: COLORS.warmCreamBg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '78%',
    borderTopWidth: 1,
    borderColor: COLORS.sageBorder,
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.sageBorder,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: COLORS.forestGreenDark,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
  },
  saveHeaderBtn: {
    backgroundColor: COLORS.forestGreen,
    borderColor: COLORS.forestGreen,
  },
  editHeaderText: {
    color: COLORS.forestGreen,
    fontSize: 13,
    fontWeight: '800',
  },
  saveHeaderText: {
    color: '#FFFFFF',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    marginBottom: 8,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 16,
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    padding: 14,
    borderRadius: 20,
  },
  avatarCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.forestGreen,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
  },
  nameGroup: {
    flex: 1,
    gap: 3,
  },
  userNameText: {
    color: COLORS.forestGreenDark,
    fontSize: 19,
    fontWeight: '900',
  },
  rolePill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.forestGreen,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  rolePillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  userLangText: {
    color: COLORS.oliveMuted,
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 1,
  },
  sectionBox: {
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sectionTag: {
    color: COLORS.forestGreenMid,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  inlineLink: {
    color: COLORS.forestGreen,
    fontSize: 12.5,
    fontWeight: '800',
  },
  addTinyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detailsStack: {
    gap: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.sageCard,
    padding: 12,
    borderRadius: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
  },
  infoText: {
    color: COLORS.forestGreenDark,
    fontSize: 14.5,
    fontWeight: '700',
    flex: 1,
  },
  editGroup: {
    gap: 8,
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
  },
  fieldLabel: {
    color: COLORS.oliveMuted,
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  editInput: {
    backgroundColor: COLORS.warmCreamBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    color: COLORS.forestGreenDark,
    fontWeight: '700',
    fontSize: 14.5,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  langChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
  },
  langChipActive: {
    backgroundColor: COLORS.forestGreen,
    borderColor: COLORS.forestGreen,
  },
  langFlag: {
    fontSize: 14,
  },
  langChipText: {
    color: COLORS.forestGreenDark,
    fontSize: 12,
    fontWeight: '700',
  },
  langChipTextActive: {
    color: '#FFFFFF',
  },
  editActionBar: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  cancelEditBtn: {
    flex: 1,
    backgroundColor: COLORS.sageCard,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelEditText: {
    color: COLORS.forestGreenDark,
    fontSize: 14,
    fontWeight: '800',
  },
  saveEditBtn: {
    flex: 1.5,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.forestGreen,
    borderRadius: 16,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveEditText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  medIdChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FCEEEB',
    padding: 12,
    borderRadius: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E5A398',
  },
  medIdText: {
    color: '#9A2E1E',
    fontSize: 13.5,
    fontWeight: '800',
    flex: 1,
  },
  contactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.sageCard,
    padding: 12,
    borderRadius: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    marginBottom: 6,
  },
  iconTrashBtn: {
    padding: 6,
  },
  contactTextGroup: {
    flex: 1,
  },
  contactName: {
    color: COLORS.forestGreenDark,
    fontWeight: '800',
    fontSize: 14,
  },
  contactSub: {
    color: COLORS.oliveMuted,
    fontSize: 12.5,
    marginTop: 2,
    fontWeight: '600',
  },
  medicineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.sageCard,
    padding: 12,
    borderRadius: 14,
    gap: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
  },
  locationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.sageCard,
    padding: 12,
    borderRadius: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
  },
  locationChipActive: {
    backgroundColor: COLORS.forestGreen,
    borderColor: COLORS.forestGreenDark,
  },
  familySwitchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.forestGreen,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
    marginBottom: 18,
  },
  familySwitchTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
  },
  familySwitchSub: {
    color: '#D7E5DC',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  errorBanner: {
    backgroundColor: '#FCEEEB',
    borderWidth: 1,
    borderColor: '#E5A398',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  errorBannerText: {
    color: '#9A2E1E',
    fontSize: 13,
    fontWeight: '800',
  },
});
