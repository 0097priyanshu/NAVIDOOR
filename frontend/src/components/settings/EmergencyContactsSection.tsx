import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Bell,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Star,
  Trash2,
  Unlink,
  X,
} from 'lucide-react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import {
  cleanPhone,
  contactNumber,
  emergencyWhatsappUrl,
} from '../../services/profile';
import {
  fetchTelegramStatus,
  requestTelegramLinkToken,
  sendTelegramTestAlert,
  type TelegramPublicStatus,
} from '../../services/safetyAlertService';
import { triggerActionHaptic, triggerSelectionHaptic, triggerWarningHaptic } from '../../utils/hapticUtils';
import { announceForScreenReader } from '../../utils/accessibilityUtils';
import type { EmergencyContact } from '../../types';

interface LinkModalState {
  contactId: string;
  contactName: string;
  deepLink: string;
  botUsername: string;
  expiresAt: string;
}

export const EmergencyContactsSection: React.FC<{ dark: boolean }> = ({ dark }) => {
  const emergencyContacts = useNavidoorStore((s) => s.emergencyContacts);
  const userName = useNavidoorStore((s) => s.userName);
  const userPhone = useNavidoorStore((s) => s.userPhone);
  const medicalProfile = useNavidoorStore((s) => s.medicalProfile);
  const liveUserPosition = useNavidoorStore((s) => s.liveUserPosition);
  const liveUserAddress = useNavidoorStore((s) => s.liveUserAddress);
  const medicineTelegramAlertsEnabled = useNavidoorStore((s) => s.medicineTelegramAlertsEnabled);
  const toggleMedicineTelegramAlerts = useNavidoorStore((s) => s.toggleMedicineTelegramAlerts);
  const addEmergencyContact = useNavidoorStore((s) => s.addEmergencyContact);
  const updateEmergencyContact = useNavidoorStore((s) => s.updateEmergencyContact);
  const setPrimaryEmergencyContact = useNavidoorStore((s) => s.setPrimaryEmergencyContact);
  const refreshEmergencyContacts = useNavidoorStore((s) => s.refreshEmergencyContacts);
  const deleteEmergencyContact = useNavidoorStore((s) => s.deleteEmergencyContact);
  const speak = useNavidoorStore((s) => s.speak);

  const [tgStatus, setTgStatus] = useState<TelegramPublicStatus | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRelation, setNewRelation] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [statusIsError, setStatusIsError] = useState(false);
  const [busyContactId, setBusyContactId] = useState<string | null>(null);
  const [linkModal, setLinkModal] = useState<LinkModalState | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const notify = useCallback((msg: string, isError = false) => {
    setStatusMessage(msg);
    setStatusIsError(isError);
    announceForScreenReader(msg);
  }, []);

  const refreshStatus = useCallback(async () => {
    const status = await fetchTelegramStatus();
    setTgStatus(status);
    if (userPhone) {
      await refreshEmergencyContacts();
    }
  }, [userPhone, refreshEmergencyContacts]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  // Poll backend while the Telegram linking dialog is open so UI flips to "Linked" automatically
  useEffect(() => {
    if (!linkModal) {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }

    pollRef.current = setInterval(async () => {
      const remote = await refreshEmergencyContacts();
      const matched = remote?.find((c) => c.id === linkModal.contactId);
      if (matched?.telegramLinked) {
        const msg = `${matched.name} is now linked to Telegram alerts.`;
        setLinkModal(null);
        notify(msg, false);
        void speak(msg, false);
      }
    }, 3000);

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [linkModal, refreshEmergencyContacts, notify, speak]);

  const handleAddContact = () => {
    const trimmedName = newName.trim();
    const cleaned = cleanPhone(newPhone);
    if (!trimmedName) {
      notify('Please enter the contact name.', true);
      return;
    }
    if (!cleaned) {
      notify('Enter a valid phone number (include country code for international numbers).', true);
      return;
    }
    if (emergencyContacts.some((c) => contactNumber(c.phone) === contactNumber(cleaned))) {
      notify('This phone number is already in your emergency contacts.', true);
      return;
    }
    addEmergencyContact({
      name: trimmedName,
      relation: newRelation.trim() || 'Family',
      phone: cleaned,
    });
    setNewName('');
    setNewRelation('');
    setNewPhone('');
    setShowAddForm(false);
    triggerSelectionHaptic();
    notify(`Added ${trimmedName} to emergency contacts.`, false);
    void speak(`Added ${trimmedName} to emergency contacts.`);
  };

  const handleStartTelegramLink = async (contact: EmergencyContact) => {
    if (!userPhone) {
      notify('Add your own mobile number in Profile first so contacts can sync securely.', true);
      return;
    }
    setBusyContactId(contact.id);
    setStatusMessage('');
    try {
      const res = await requestTelegramLinkToken({
        phone: userPhone,
        userName,
        contactId: contact.id,
        contactName: contact.name,
        contactPhone: contact.phone,
        contactRelation: contact.relation,
      });
      if (!res.success || !res.deepLink || !res.botUsername) {
        notify(res.error || 'Could not generate a Telegram link right now.', true);
        return;
      }
      setCopiedLink(false);
      setLinkModal({
        contactId: contact.id,
        contactName: contact.name,
        deepLink: res.deepLink,
        botUsername: res.botUsername,
        expiresAt: res.expiresAt || new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      });
      triggerActionHaptic();
    } finally {
      setBusyContactId(null);
    }
  };

  const handleCopyDeepLink = async () => {
    if (!linkModal) return;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(linkModal.deepLink);
        setCopiedLink(true);
        notify('Secure Telegram link copied. Send it to your contact.', false);
      } else {
        await Linking.openURL(linkModal.deepLink);
      }
    } catch {
      notify('Could not copy link automatically. Tap Open Telegram instead.', true);
    }
  };

  const handleSendTestAlert = async (contact: EmergencyContact) => {
    setBusyContactId(contact.id);
    try {
      const res = await sendTelegramTestAlert({
        phone: userPhone,
        userName,
        contactId: contact.id,
      });
      if (res.success) {
        notify(`Test Telegram alert sent to ${contact.name}.`, false);
        void speak(`Test alert sent to ${contact.name}.`);
      } else {
        notify(res.error || 'Failed to send test alert.', true);
      }
    } finally {
      setBusyContactId(null);
    }
  };

  const handleOpenWhatsAppFallback = (contact: EmergencyContact) => {
    const fix = liveUserPosition
      ? { lat: liveUserPosition.lat, lon: liveUserPosition.lon, timestamp: liveUserPosition.timestamp }
      : null;
    const url = emergencyWhatsappUrl({
      userName,
      userPhone,
      contact,
      fix,
      address: liveUserAddress,
      triggerSource: 'settings_check_in',
      medicalProfile,
    });
    if (!url) {
      notify('No valid phone number for WhatsApp.', true);
      return;
    }
    Linking.openURL(url).catch(() => notify('Could not open WhatsApp.', true));
  };

  const handleCallContact = (contact: EmergencyContact) => {
    const sanitized = cleanPhone(contact.phone);
    if (!sanitized) {
      notify('No valid phone number saved.', true);
      return;
    }
    Linking.openURL(`tel:${sanitized}`).catch(() => notify('Could not open phone dialer.', true));
  };

  const handleRemoveContact = (contact: EmergencyContact) => {
    triggerWarningHaptic();
    deleteEmergencyContact(contact.id);
    notify(`Removed ${contact.name}.`, false);
  };

  return (
    <View style={[styles.card, dark && styles.cardDark]}>
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <ShieldAlert size={18} color={dark ? '#FB7185' : '#E11D48'} />
          <Text style={[styles.sectionTitle, dark && styles.sectionTitleDark]} accessibilityRole="header">
            EMERGENCY CONTACTS & TELEGRAM
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => void refreshStatus()}
          style={[styles.refreshBtn, dark && styles.subDark]}
          accessibilityRole="button"
          accessibilityLabel="Refresh Telegram link status"
        >
          <RefreshCw size={14} color={dark ? '#A7F3D0' : '#153E35'} />
        </TouchableOpacity>
      </View>

      {/* Server-side Bot Status Pill */}
      <View
        style={[
          styles.botStatusPill,
          dark && styles.subDark,
          tgStatus?.configured ? styles.botStatusOk : styles.botStatusWarn,
        ]}
      >
        <Text style={[styles.botStatusText, dark && styles.textDark]}>
          {tgStatus === null
            ? 'Checking Telegram Bot status…'
            : tgStatus.configured
              ? `Telegram Bot Ready${tgStatus.botUsername ? ` (@${tgStatus.botUsername})` : ''} · Alerts automated`
              : 'Telegram Bot not configured on server · WhatsApp & calling active'}
        </Text>
      </View>

      {/* Inline Feedback Banner */}
      {!!statusMessage && (
        <Text
          accessibilityRole="alert"
          style={[
            styles.feedbackBanner,
            statusIsError ? styles.feedbackError : styles.feedbackOk,
          ]}
        >
          {statusMessage}
        </Text>
      )}

      {/* Existing Emergency Contacts List */}
      {emergencyContacts.length === 0 ? (
        <Text style={[styles.emptyText, dark && styles.mutedDark]}>
          No emergency contacts added yet. Add a trusted family member or friend and link their Telegram for instant SOS & live GPS alerts.
        </Text>
      ) : (
        <View style={styles.contactList}>
          {emergencyContacts.map((contact) => {
            const isBusy = busyContactId === contact.id;
            return (
              <View key={contact.id} style={[styles.contactCard, dark && styles.subDark]}>
                <View style={styles.contactTopRow}>
                  <View style={styles.contactMeta}>
                    <View style={styles.nameRow}>
                      <Text style={[styles.contactName, dark && styles.textDark]}>{contact.name}</Text>
                      {contact.isPrimary && (
                        <View style={styles.primaryBadge}>
                          <Star size={10} color="#FFFFFF" fill="#FFFFFF" />
                          <Text style={styles.primaryBadgeText}>PRIMARY</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.contactSub, dark && styles.mutedDark]}>
                      {contact.relation} · {contact.phone}
                    </Text>
                    <View style={styles.linkBadgeRow}>
                      {contact.telegramLinked ? (
                        <View style={styles.linkedBadge}>
                          <CheckCircle2 size={12} color="#15803D" />
                          <Text style={styles.linkedBadgeText}>
                            Telegram Linked{contact.telegramUsername ? ` (@${contact.telegramUsername})` : ''}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.unlinkedBadge}>
                          <Link2 size={12} color="#B45309" />
                          <Text style={styles.unlinkedBadgeText}>Telegram Not Linked</Text>
                        </View>
                      )}
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={() => handleRemoveContact(contact)}
                    style={styles.iconActionBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${contact.name}`}
                  >
                    <Trash2 size={16} color="#E11D48" />
                  </TouchableOpacity>
                </View>

                {/* Alert toggle when linked */}
                {contact.telegramLinked && (
                  <View style={styles.alertToggleRow}>
                    <Text style={[styles.alertToggleLabel, dark && styles.mutedDark]}>
                      Receive Telegram SOS & Medicine alerts
                    </Text>
                    <Switch
                      value={contact.telegramAlertsEnabled !== false}
                      onValueChange={(val) =>
                        updateEmergencyContact(contact.id, { telegramAlertsEnabled: val })
                      }
                      trackColor={{ false: '#94A3B8', true: '#153E35' }}
                      accessibilityRole="switch"
                      accessibilityLabel={`Telegram alerts for ${contact.name}`}
                    />
                  </View>
                )}

                {/* Action buttons */}
                <View style={styles.actionsWrap}>
                  {!contact.telegramLinked ? (
                    <TouchableOpacity
                      style={[styles.actionBtn, styles.telegramBtn]}
                      disabled={isBusy}
                      onPress={() => void handleStartTelegramLink(contact)}
                      accessibilityRole="button"
                      accessibilityLabel={`Link Telegram for ${contact.name}`}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Send size={13} color="#FFFFFF" />
                      )}
                      <Text style={styles.actionBtnWhiteText}>Link Telegram</Text>
                    </TouchableOpacity>
                  ) : (
                    <>
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.primaryBtn]}
                        disabled={isBusy}
                        onPress={() => void handleSendTestAlert(contact)}
                        accessibilityRole="button"
                        accessibilityLabel={`Send test alert to ${contact.name}`}
                      >
                        <Bell size={13} color="#FFFFFF" />
                        <Text style={styles.actionBtnWhiteText}>Test Alert</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.secondaryBtn, dark && styles.secondaryBtnDark]}
                        onPress={() => updateEmergencyContact(contact.id, { unlinkTelegram: true })}
                        accessibilityRole="button"
                        accessibilityLabel={`Unlink Telegram for ${contact.name}`}
                      >
                        <Unlink size={13} color={dark ? '#FCA5A5' : '#B91C1C'} />
                        <Text style={[styles.secondaryBtnText, { color: dark ? '#FCA5A5' : '#B91C1C' }]}>Unlink</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {!contact.isPrimary && (
                    <TouchableOpacity
                      style={[styles.actionBtn, styles.secondaryBtn, dark && styles.secondaryBtnDark]}
                      onPress={() => setPrimaryEmergencyContact(contact.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Make ${contact.name} primary contact`}
                    >
                      <Star size={13} color={dark ? '#A7F3D0' : '#153E35'} />
                      <Text style={[styles.secondaryBtnText, dark && styles.textDark]}>Set Primary</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.actionBtn, styles.secondaryBtn, dark && styles.secondaryBtnDark]}
                    onPress={() => handleCallContact(contact)}
                    accessibilityRole="button"
                    accessibilityLabel={`Call ${contact.name}`}
                  >
                    <Phone size={13} color={dark ? '#A7F3D0' : '#153E35'} />
                    <Text style={[styles.secondaryBtnText, dark && styles.textDark]}>Call</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, styles.whatsappBtn]}
                    onPress={() => handleOpenWhatsAppFallback(contact)}
                    accessibilityRole="button"
                    accessibilityLabel={`Send WhatsApp safety alert to ${contact.name}`}
                  >
                    <MessageCircle size={13} color="#FFFFFF" />
                    <Text style={styles.actionBtnWhiteText}>WhatsApp</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Add Contact Form / Toggle */}
      {showAddForm ? (
        <View style={[styles.addFormBox, dark && styles.subDark]}>
          <TextInput
            style={[styles.input, dark && styles.inputDark]}
            placeholder="Full name"
            placeholderTextColor={dark ? '#9CA3AF' : '#64748B'}
            value={newName}
            onChangeText={setNewName}
            autoCapitalize="words"
            accessibilityLabel="Emergency contact name"
          />
          <TextInput
            style={[styles.input, dark && styles.inputDark]}
            placeholder="Relation (e.g. Daughter, Caregiver)"
            placeholderTextColor={dark ? '#9CA3AF' : '#64748B'}
            value={newRelation}
            onChangeText={setNewRelation}
            accessibilityLabel="Emergency contact relationship"
          />
          <TextInput
            style={[styles.input, dark && styles.inputDark]}
            placeholder="Mobile number (e.g. +919876543210)"
            placeholderTextColor={dark ? '#9CA3AF' : '#64748B'}
            value={newPhone}
            onChangeText={setNewPhone}
            keyboardType="phone-pad"
            accessibilityLabel="Emergency contact mobile number"
          />
          <View style={styles.formBtnRow}>
            <TouchableOpacity
              style={[styles.formBtn, styles.secondaryBtn, dark && styles.secondaryBtnDark]}
              onPress={() => {
                setShowAddForm(false);
                setStatusMessage('');
              }}
              accessibilityRole="button"
            >
              <Text style={[styles.secondaryBtnText, dark && styles.textDark]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.formBtn, styles.primaryBtn]}
              onPress={handleAddContact}
              accessibilityRole="button"
              accessibilityLabel="Save emergency contact"
            >
              <Text style={styles.actionBtnWhiteText}>Save Contact</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity
          style={styles.addTriggerBtn}
          onPress={() => {
            triggerSelectionHaptic();
            setShowAddForm(true);
            setStatusMessage('');
          }}
          accessibilityRole="button"
          accessibilityLabel="Add emergency contact"
        >
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.addTriggerText}>Add Emergency Contact</Text>
        </TouchableOpacity>
      )}

      {/* Medicine Reminders Telegram Toggle */}
      <View style={[styles.medicineToggleRow, dark && styles.medicineToggleRowDark]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.medicineToggleTitle, dark && styles.textDark]}>
            Medicine Reminders on Telegram
          </Text>
          <Text style={[styles.medicineToggleSub, dark && styles.mutedDark]}>
            Notify linked contacts when scheduled doses are due or missed
          </Text>
        </View>
        <Switch
          value={medicineTelegramAlertsEnabled}
          onValueChange={() => {
            triggerSelectionHaptic();
            toggleMedicineTelegramAlerts();
          }}
          trackColor={{ false: '#94A3B8', true: '#153E35' }}
          accessibilityRole="switch"
          accessibilityLabel="Send medicine reminder alerts to linked Telegram contacts"
          accessibilityState={{ checked: medicineTelegramAlertsEnabled }}
        />
      </View>

      {/* Secure One-Time Telegram Linking Modal */}
      <Modal
        visible={Boolean(linkModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setLinkModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, dark && styles.cardDark]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, dark && styles.textDark]}>
                Link {linkModal?.contactName} on Telegram
              </Text>
              <TouchableOpacity
                onPress={() => setLinkModal(null)}
                accessibilityRole="button"
                accessibilityLabel="Close Telegram link dialog"
              >
                <X size={22} color={dark ? '#F1F1ED' : '#0F2E27'} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalBody, dark && styles.mutedDark]}>
              Share this one-time secure link with {linkModal?.contactName} (or open it on their phone). When they tap <Text style={{ fontWeight: '800' }}>Start</Text> in <Text style={{ fontWeight: '800' }}>@{linkModal?.botUsername}</Text>, they will be linked automatically.
            </Text>

            <View style={[styles.linkBox, dark && styles.subDark]}>
              <Text selectable style={[styles.linkText, dark && styles.textDark]} numberOfLines={2}>
                {linkModal?.deepLink}
              </Text>
            </View>

            <Text style={[styles.expiryHint, dark && styles.mutedDark]}>
              Single-use token · Expires in 10 minutes · Waiting for Telegram confirmation…
            </Text>

            <TouchableOpacity
              style={[styles.modalActionBtn, styles.telegramBtn]}
              onPress={() => linkModal && void Linking.openURL(linkModal.deepLink)}
              accessibilityRole="button"
            >
              <ExternalLink size={16} color="#FFFFFF" />
              <Text style={styles.actionBtnWhiteText}>Open in Telegram</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalActionBtn, styles.primaryBtn]}
              onPress={() => void handleCopyDeepLink()}
              accessibilityRole="button"
            >
              <Copy size={16} color="#FFFFFF" />
              <Text style={styles.actionBtnWhiteText}>
                {copiedLink ? 'Copied!' : 'Copy Secure Link'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalActionBtn, styles.secondaryBtn, dark && styles.secondaryBtnDark]}
              onPress={() => void refreshEmergencyContacts()}
              accessibilityRole="button"
            >
              <RefreshCw size={15} color={dark ? '#A7F3D0' : '#153E35'} />
              <Text style={[styles.secondaryBtnText, dark && styles.textDark]}>Check Link Status</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(20,58,39,0.06)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 12,
    elevation: 2,
    gap: 10,
  },
  cardDark: {
    backgroundColor: '#242925',
    borderColor: 'rgba(255,255,255,0.09)',
  },
  subDark: {
    backgroundColor: '#1B201D',
    borderColor: '#36423D',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  sectionTitle: {
    color: '#153E35',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  sectionTitleDark: { color: '#A7F3D0' },
  refreshBtn: {
    padding: 8,
    borderRadius: 10,
    backgroundColor: '#E4ECE2',
  },
  botStatusPill: {
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
  },
  botStatusOk: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  botStatusWarn: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  botStatusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F2E27',
  },
  feedbackBanner: {
    fontSize: 12.5,
    fontWeight: '700',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  feedbackOk: {
    backgroundColor: '#DCFCE7',
    color: '#166534',
  },
  feedbackError: {
    backgroundColor: '#FEE2E2',
    color: '#991B1B',
  },
  emptyText: {
    color: '#475D53',
    fontSize: 13,
    lineHeight: 19,
  },
  contactList: {
    gap: 10,
  },
  contactCard: {
    backgroundColor: '#F7F5EE',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DCE5DA',
    gap: 8,
  },
  contactTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  contactMeta: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  contactName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F2E27',
  },
  primaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#153E35',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  primaryBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  contactSub: {
    fontSize: 12.5,
    color: '#475D53',
    fontWeight: '600',
  },
  linkBadgeRow: {
    marginTop: 2,
    flexDirection: 'row',
  },
  linkedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  linkedBadgeText: {
    color: '#166534',
    fontSize: 11.5,
    fontWeight: '800',
  },
  unlinkedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  unlinkedBadgeText: {
    color: '#92400E',
    fontSize: 11.5,
    fontWeight: '800',
  },
  iconActionBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#FFE4E6',
  },
  alertToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(20,58,39,0.08)',
  },
  alertToggleLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    flex: 1,
  },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    minHeight: 36,
  },
  telegramBtn: {
    backgroundColor: '#0088CC',
  },
  primaryBtn: {
    backgroundColor: '#153E35',
  },
  whatsappBtn: {
    backgroundColor: '#16A34A',
  },
  secondaryBtn: {
    backgroundColor: '#E4ECE2',
    borderWidth: 1,
    borderColor: '#C7D6C4',
  },
  secondaryBtnDark: {
    backgroundColor: '#28302C',
    borderColor: '#3B4842',
  },
  actionBtnWhiteText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  secondaryBtnText: {
    color: '#153E35',
    fontSize: 12,
    fontWeight: '800',
  },
  addTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#143A27',
    paddingVertical: 13,
    borderRadius: 12,
  },
  addTriggerText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  addFormBox: {
    backgroundColor: '#F7F5EE',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#DCE5DA',
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F2E27',
    fontWeight: '600',
  },
  inputDark: {
    backgroundColor: '#121614',
    borderColor: '#36423D',
    color: '#F1F1ED',
  },
  formBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  formBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 10,
  },
  medicineToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E4ECE2',
  },
  medicineToggleRowDark: {
    borderTopColor: '#36423D',
  },
  medicineToggleTitle: {
    color: '#0F2E27',
    fontSize: 13.5,
    fontWeight: '800',
  },
  medicineToggleSub: {
    color: '#475D53',
    fontSize: 11.5,
    marginTop: 2,
  },
  textDark: { color: '#F1F1ED' },
  mutedDark: { color: '#A8B8B0' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,46,39,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    gap: 12,
    borderWidth: 1.5,
    borderColor: '#153E35',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalTitle: {
    color: '#0F2E27',
    fontSize: 17,
    fontWeight: '900',
    flex: 1,
  },
  modalBody: {
    color: '#475D53',
    fontSize: 13.5,
    lineHeight: 20,
  },
  linkBox: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  linkText: {
    color: '#0F2E27',
    fontSize: 12,
    fontWeight: '700',
  },
  expiryHint: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  modalActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
});
