import { MedicineInfo } from '../types';

export interface SearchResultItem {
  type: 'medicine';
  title: string;
  detail: string;
}

export class VoiceSearchService {
  search(query: string, medicines: MedicineInfo[]): SearchResultItem[] {
    const q = query.toLowerCase();
    const results: SearchResultItem[] = [];

    // 1. Search Medicines
    medicines.forEach((m) => {
      if (m.name.toLowerCase().includes(q) || m.prescribedFor.toLowerCase().includes(q)) {
        results.push({
          type: 'medicine',
          title: m.name,
          detail: `${m.dosage} • ${m.instructions}`
        });
      }
    });

    return results;
  }
}

export const voiceSearchService = new VoiceSearchService();
