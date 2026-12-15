import { MedicineInfo } from '../types';

export interface SearchResultItem {
  type: 'medicine';
  title: string;
  detail: string;
}

export class VoiceSearchService {
  search(query: string, medicines: MedicineInfo[]): SearchResultItem[] {
    const q = query.normalize('NFC').trim().toLowerCase();
    if (!q) return [];
    const results: SearchResultItem[] = [];

    // 1. Search Medicines
    medicines.forEach((m) => {
      if ([m.name, m.prescribedFor].some(value => value?.normalize('NFC').toLowerCase().includes(q))) {
        results.push({
          type: 'medicine',
          title: m.name,
          detail: `${m.dosage} • ${m.instructions}`
        });
      }
    });

    return results.sort((a, b) => Number(b.title.toLowerCase() === q) - Number(a.title.toLowerCase() === q));
  }
}

export const voiceSearchService = new VoiceSearchService();
