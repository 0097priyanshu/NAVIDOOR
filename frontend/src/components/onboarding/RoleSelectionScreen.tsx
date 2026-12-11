import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { Sparkles, Eye, ShieldCheck, Heart, ChevronRight } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

export const RoleSelectionScreen: React.FC = () => {
  const { setUserRole, setIsFirstTimeUser, speak } = useNavidoorStore();

  const handleSelectRole = (role: 'navidoor_user' | 'family_member') => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {}

    setUserRole(role);

    if (role === 'navidoor_user') {
      setIsFirstTimeUser(true);
      speak('Selected Navidoor User mode. Loading setup onboarding.');
    } else {
      setIsFirstTimeUser(false);
    }
  };

  return (
    <View style={styles.fullScreenWrapper}>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.root}>
        <ScrollView 
          style={styles.scroll} 
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Top-Left Brand Header */}
          <View style={styles.topHeaderLeft}>
            <View style={styles.brandRowLeft}>
              <View style={styles.logoCircleSmall}>
                <Sparkles size={22} color="#FFFFFF" />
              </View>
              <Text style={styles.brandTitleLeft}>NAVIDOOR</Text>
            </View>
            <Text style={styles.brandSubLeft}>AI MOBILITY & SAFETY</Text>
          </View>

          {/* Welcome Section */}
          <View style={styles.welcomeSection}>
            <Text style={styles.welcomeTitleCenter}>Welcome</Text>
            <Text style={styles.welcomeSubtitleCenter}>Select your role to proceed:</Text>
          </View>

          {/* Role Cards Container */}
          <View style={styles.cardsContainer}>
            
            {/* Card 1: NAVIDOOR USER */}
            <TouchableOpacity
              style={[styles.card, styles.userCard]}
              onPress={() => handleSelectRole('navidoor_user')}
              activeOpacity={0.85}
              accessibilityLabel="Access as NAVIDOOR User. Voice guidance and camera assist."
              accessibilityRole="button"
            >
              <View style={[styles.iconBox, { backgroundColor: '#153E35' }]}>
                <Eye size={22} color="#FFFFFF" />
              </View>

              <View style={styles.cardTextContent}>
                <Text style={styles.roleTitle}>NAVIDOOR USER</Text>
                <Text style={styles.cardDescription}>Voice navigation & camera vision</Text>
              </View>

              <ChevronRight size={20} color="#153E35" />
            </TouchableOpacity>

            {/* Card 2: FAMILY MEMBER */}
            <TouchableOpacity
              style={[styles.card, styles.familyCard]}
              onPress={() => handleSelectRole('family_member')}
              activeOpacity={0.85}
              accessibilityLabel="Access as Family Companion. Live tracking and emergency alerts."
              accessibilityRole="button"
            >
              <View style={[styles.iconBox, { backgroundColor: '#2E6F5E' }]}>
                <Heart size={22} color="#FFFFFF" />
              </View>

              <View style={styles.cardTextContent}>
                <Text style={styles.roleTitle}>FAMILY MEMBER</Text>
                <Text style={styles.cardDescription}>Live tracking & emergency alerts</Text>
              </View>

              <ChevronRight size={20} color="#2E6F5E" />
            </TouchableOpacity>

          </View>

          {/* Bottom Footer Note */}
          <View style={styles.footer}>
            <ShieldCheck size={16} color="#2E6F5E" />
            <Text style={styles.footerText}>Secure Encrypted Link</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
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
    backgroundColor: '#F7F5EE',
    zIndex: 9999,
  },
  root: {
    flex: 1,
    backgroundColor: '#F7F5EE',
  },
  scroll: {
    flex: 1,
    backgroundColor: '#F7F5EE',
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topHeaderLeft: {
    alignSelf: 'flex-start',
    marginBottom: 14,
  },
  brandRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoCircleSmall: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#153E35',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 4,
  },
  brandTitleLeft: {
    color: '#153E35',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  brandSubLeft: {
    color: '#52655D',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 2,
    letterSpacing: 1.1,
    paddingLeft: 2,
  },
  welcomeSection: {
    width: '100%',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 18,
  },
  welcomeTitleCenter: {
    color: '#112A24',
    fontSize: 26,
    fontWeight: '900',
    marginBottom: 4,
    textAlign: 'center',
  },
  welcomeSubtitleCenter: {
    color: '#52655D',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  cardsContainer: {
    width: '100%',
    maxWidth: 420,
    gap: 12,
    marginBottom: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  userCard: {
    borderColor: '#153E35',
  },
  familyCard: {
    borderColor: '#C7D6C4',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  cardTextContent: {
    flex: 1,
  },
  roleTitle: {
    color: '#112A24',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  cardDescription: {
    color: '#52655D',
    fontSize: 12,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
  },
  footerText: {
    color: '#52655D',
    fontSize: 11.5,
    fontWeight: '700',
  },
});
