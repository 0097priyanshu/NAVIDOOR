import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useColorScheme } from 'react-native';
import { Bookmark, RefreshCw } from 'lucide-react-native';
import { useNavidoorStore } from '../../../store/useNavidoorStore';

const CATEGORY_LABELS: Record<string, string> = {
  medicine_label: 'Medicine Mode',
  bus_board: 'Transit Mode',
  hospital_department: 'Hospital Sign',
  door_label: 'Door Label',
  signboard: 'Signboard',
  document: 'Document',
  notice: 'Notice',
  menu: 'Menu',
  product_label: 'Product Label',
};

function formatScanTime(isoDate?: string): string {
  if (!isoDate) return 'Saved Scan';
  try {
    const date = new Date(isoDate);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Saved Scan';
  }
}

export const HistoryPanel = () => {
  const { ocrHistory, speak, refreshOcrHistory, isSyncingData, appearance } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  return (
    <View style={[styles.card, dark && styles.cardDark]}>
      <View style={styles.headerRow}>
        <Text style={[styles.headerTitle, dark && styles.textDark]}>RECENT OCR & VOICE HISTORY ({ocrHistory.length})</Text>
        <TouchableOpacity
          style={[styles.refreshBtn, dark && styles.refreshBtnDark]}
          onPress={() => refreshOcrHistory()}
          accessibilityLabel="Sync reading history from server"
        >
          <RefreshCw size={15} color={dark ? '#A7F3D0' : '#153E35'} />
          <Text style={[styles.refreshText, dark && { color: '#A7F3D0' }]}>{isSyncingData ? 'SYNCING' : 'SYNC'}</Text>
        </TouchableOpacity>
      </View>

      {ocrHistory && ocrHistory.length > 0 ? (
        ocrHistory.map((item) => {
          const catLabel = CATEGORY_LABELS[item.category] || item.category || 'Read Mode';
          const title = item.spokenSummary || item.rawText || 'Scanned Text';
          return (
            <TouchableOpacity
              key={item.id}
              style={[styles.historyItem, dark && styles.historyItemDark]}
              onPress={() => speak(title, true)}
              accessibilityLabel={`Replay scan: ${title}`}
            >
              <Bookmark size={18} color={dark ? '#34D399' : '#153E35'} />
              <View style={styles.historyTextGroup}>
                <Text style={[styles.historyTitle, dark && styles.textDark]} numberOfLines={2}>
                  {title}
                </Text>
                <Text style={[styles.historyTime, dark && styles.textMutedDark]}>
                  {formatScanTime(item.createdAt)} • {catLabel}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })
      ) : (
        <View style={styles.emptyBox}>
          <Bookmark size={24} color={dark ? '#A8B8B0' : '#52655D'} />
          <Text style={[styles.emptyTitle, dark && styles.textDark]}>No saved scans yet</Text>
          <Text style={[styles.emptySubtitle, dark && styles.textMutedDark]}>
            Switch to READ mode and scan any signboard, medicine label, or document to save it here.
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#C7D6C4',
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerTitle: {
    color: '#0F2E27',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E4ECE2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C7D6C4',
  },
  refreshText: {
    color: '#153E35',
    fontSize: 11,
    fontWeight: '800',
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E4ECE2',
    padding: 14,
    borderRadius: 16,
    gap: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#C7D6C4',
  },
  historyTextGroup: {
    flex: 1,
  },
  historyTitle: {
    color: '#0F2E27',
    fontWeight: '800',
    fontSize: 14,
  },
  historyTime: {
    color: '#475D53',
    fontSize: 12,
    marginTop: 2,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 6,
  },
  emptyTitle: {
    color: '#0F2E27',
    fontSize: 14,
    fontWeight: '800',
  },
  emptySubtitle: {
    color: '#475D53',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  cardDark: {
    backgroundColor: '#282E2B',
    borderColor: '#36423D',
  },
  refreshBtnDark: {
    backgroundColor: '#1E2421',
    borderColor: '#36423D',
  },
  historyItemDark: {
    backgroundColor: '#1E2421',
    borderColor: '#36423D',
  },
  textDark: {
    color: '#F1F1ED',
  },
  textMutedDark: {
    color: '#A8B8B0',
  },
});
