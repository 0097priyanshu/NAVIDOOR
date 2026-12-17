/**
 * NAVIDOOR Continuous Vision Manager & Inference Scheduler
 * 
 * Provides production-ready, bounded continuous object detection at about 2 FPS with:
 * - Strict lifecycle-aware single-flight request guard
 * - Bounded frame intervals (220-280ms) and lightweight capture (~320x240)
 * - Temporal Object Tracking (IoU matching, centroid proximity, stable track IDs)
 * - Exponential Moving Average (EMA) distance and coordinate smoothing
 * - Detection noise & occlusion gap tolerance (miss budget up to 2.8s)
 * - Announcement Deduplication: stationary objects spoken ONCE, remaining quiet while unchanged
 * - Material change alerts: triggers speech only on significant approach (>= 0.5m), risk escalation, or path intrusion
 * - Prioritized Speech Queue: CRITICAL alerts preempt routine speech without message bloat
 * - Independent coordination with voice assistant (silences vision guidance while user speaks)
 * - Bounded RAM usage, clean file cleanup, and full lifecycle reset
 */

import { Platform, AppState, AppStateStatus } from 'react-native';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import { yoloVisionService, YoloAnalysisResult, YoloDetection, NavigationPathState } from './yoloVisionService';
import { ScanPacing } from './ocrPacing';
import { ocrVisionService } from './ocrVisionService';
import { OCR_CAPTURE, splitIntoReadableChunks } from './ocrReaderHelper';
import {
  OcrAnnouncementTracker, LiveReading,
  computeFrameSignature,
  isFrameSignificantlyDifferent,
} from './ocrDeduplication';
import { useNavidoorStore } from '../store/useNavidoorStore';
import { addSpeechCompletionListener, getActiveSpeechId, isCriticalSpeechActive, playObstacleBeep, speakAnnouncement, stopSpeech } from '../utils/speechUtils';

export type SpatialZone = 'LEFT' | 'CENTER' | 'RIGHT';
export type RiskLevel = 'CRITICAL' | 'WARNING' | 'INFO' | 'FAR';
export type HazardPriority = 'CRITICAL' | 'WARNING' | 'INFO' | 'TURN';

export interface ContinuousVisionOptions {
  targetIntervalMs?: number; // Target frame interval (default 500ms ~ 2 FPS)
  minIntervalMs?: number;    // Absolute minimum interval between frame captures (default 450ms)
}

export interface TrackedObject {
  trackId: string;
  classLabel: string;
  classId: number;
  confidence: number;
  bbox: [number, number, number, number]; // smoothed [x1, y1, x2, y2]
  normalizedBbox: [number, number, number, number]; // smoothed [nx1, ny1, nx2, ny2]
  distanceMeters: number; // smoothed via Exponential Moving Average (EMA)
  zone: SpatialZone;
  riskLevel: RiskLevel;
  firstSeenTime: number;
  lastSeenTime: number;
  framesSeen: number;
  framesMissed: number;
  isConfirmed: boolean;
  approachSpeedMps: number;
}

interface TrackAnnouncementRecord {
  trackId: string;
  lastAnnouncedTime: number;
  lastAnnouncedDistance: number;
  lastAnnouncedZone: SpatialZone;
  lastAnnouncedRisk: RiskLevel;
  announcementCount: number;
}

interface QueuedSpeechItem {
  id: string;
  text: string;
  priority: HazardPriority;
  timestamp: number;
  trackId?: string;
  interrupt: boolean;
  speechId?: number;
  listenOnceAfterSpeech?: boolean;
}

// Multilingual labels for common everyday navigation objects
const LOCALIZED_OBJECT_NAMES: Record<string, Record<string, string>> = {
  laptop: {
    en: 'Laptop', hi: 'लैपटॉप', mr: 'लॅपटॉप', gu: 'લેપટોપ', pa: 'ਲੈਪਟਾਪ',
    bn: 'ল্যাপটপ', ta: 'மடிக்கணினி', te: 'ల్యాప్‌టాప్', kn: 'ಲ್ಯಾಪ್ಟಾಪ್', ml: 'ലാപ്‌ടോപ്പ്'
  },
  person: {
    en: 'Person', hi: 'व्यक्ति', mr: 'व्यक्ती', gu: 'વ્યક્તિ', pa: 'ਵਿਅਕਤੀ',
    bn: 'ব্যক্তি', ta: 'நபர்', te: 'వ్యక్తి', kn: 'ವ್ಯಕ್ತಿ', ml: 'വ്യക്തി'
  },
  chair: {
    en: 'Chair', hi: 'कुर्सी', mr: 'खुर्ची', gu: 'ખુરશી', pa: 'ਕੁਰਸੀ',
    bn: 'চেয়ার', ta: 'நாற்காலி', te: 'కుర్చీ', kn: 'ಕುರ್ಚಿ', ml: 'കസേര'
  },
  door: {
    en: 'Door', hi: 'दरवाजा', mr: 'दरवाजा', gu: 'દરવાજો', pa: 'ਦਰਵਾਜ਼ਾ',
    bn: 'দরজা', ta: 'கதவு', te: 'ద్వారం', kn: 'ಬಾಗಿಲು', ml: 'വാതിൽ'
  },
  stairs: {
    en: 'Stairs', hi: 'सीढ़ियां', mr: 'पायऱ्या', gu: 'પગથિયાં', pa: 'ਪੌੜੀਆਂ',
    bn: 'সিঁড়ি', ta: 'படிகள்', te: 'మెట్లు', kn: 'ಮೆಟ್ಟಿಲುಗಳು', ml: 'പടികൾ'
  },
  bottle: {
    en: 'Bottle', hi: 'बोतल', mr: 'बाटली', gu: 'બોટલ', pa: 'ਬੋਤਲ',
    bn: 'বোতল', ta: 'பாட்டில்', te: 'సీసా', kn: 'ಬಾಟಲ್', ml: 'കുപ്പി'
  },
  cup: {
    en: 'Cup', hi: 'कप', mr: 'कप', gu: 'કપ', pa: 'ਕੱਪ',
    bn: 'কাপ', ta: 'கோப்பை', te: 'కప్పు', kn: 'ಕಪ್', ml: 'കപ്പ്'
  },
  book: {
    en: 'Book', hi: 'किताब', mr: 'पुस्तक', gu: 'પુસ્તક', pa: 'ਕਿਤਾਬ',
    bn: 'বই', ta: 'புத்தகம்', te: 'పుస్తకం', kn: 'ಪುಸ್ತಕ', ml: 'പുസ്തകം'
  },
  teddy_bear: {
    en: 'Teddy bear', hi: 'खिलौना भालू', mr: 'टेडी बेअर', gu: 'ટેડી રીંછ', pa: 'ਟੈਡੀ ਬੀਅਰ',
    bn: 'টেডি বিয়ার', ta: 'பொம்மை கரடி', te: 'టెడ్డీ బేర్', kn: 'ಟೆಡ್ಡಿ ಬೇರ್', ml: 'ടെഡി ബെയർ'
  },
  cell_phone: {
    en: 'Mobile phone', hi: 'मोबाइल फोन', mr: 'मोबाईल फोन', gu: 'મોબાઇલ ફોન', pa: 'ਮੋਬਾਈਲ ਫੋਨ',
    bn: 'মোবাইল ফোন', ta: 'கைபேசி', te: 'మొబైల్ ఫోన్', kn: 'ಮೊಬೈಲ್ ಫೋನ್', ml: 'മൊബൈൽ ഫോൺ'
  },
  dining_table: {
    en: 'Table', hi: 'मेज', mr: 'टेबल', gu: 'ટેબલ', pa: 'ਮੇਜ਼',
    bn: 'টেবিল', ta: 'மேஜை', te: 'మేజా', kn: 'ಮೇಜು', ml: 'മേശ'
  },
  dog: {
    en: 'Dog', hi: 'कुत्ता', mr: 'कुत्रा', gu: 'કૂતરો', pa: 'ਕੁੱਤਾ',
    bn: 'কুকুর', ta: 'நாய்', te: 'కుక్క', kn: 'ನಾಯಿ', ml: 'പട്ടി'
  },
  pole: {
    en: 'Pole', hi: 'खंभा', mr: 'खांब', gu: 'થાંભલો', pa: 'ਖੰਭਾ',
    bn: 'খুঁটি', ta: 'தூண்', te: 'స్తంభం', kn: 'ಕಂಬ', ml: 'തൂൺ'
  },
  pothole: {
    en: 'Pothole', hi: 'गड्ढा', mr: 'खड्डा', gu: 'ખાડો', pa: 'ਟੋਆ',
    bn: 'গর্ত', ta: 'பள்ளம்', te: 'గుంత', kn: 'ಗುಂಡಿ', ml: 'കുഴി'
  },
  vehicle: {
    en: 'Vehicle', hi: 'वाहन', mr: 'वाहन', gu: 'વાહન', pa: 'ਵਾਹਨ',
    bn: 'যানবাহন', ta: 'வாகனம்', te: 'వాహనం', kn: 'ವಾಹನ', ml: 'വാಹനം'
  },
};

/**
 * 1. LIGHTWEIGHT TEMPORAL OBJECT TRACKER
 */
class TemporalTracker {
  private activeTracks: Map<string, TrackedObject> = new Map();
  private nextTrackId: number = 1;

  update(rawDetections: any[], now: number): TrackedObject[] {
    const matchedTrackIds = new Set<string>();
    const matchedDetectionIndices = new Set<number>();
    const trackList = Array.from(this.activeTracks.values());
    const candidates: Array<{ trackId: string; detIdx: number; score: number }> = [];

    for (let dIdx = 0; dIdx < rawDetections.length; dIdx++) {
      const det = rawDetections[dIdx];
      const detClass = (det.class || '').toLowerCase().trim();

      for (const track of trackList) {
        const trackClass = track.classLabel.toLowerCase().trim();
        if (detClass !== trackClass && !this.isCompatibleClass(detClass, trackClass)) {
          continue;
        }

        const iou = this.calculateIoU(track.bbox, det.bbox || [0, 0, 0, 0]);
        const dist = this.calculateCentroidDistance(
          track.normalizedBbox,
          det.normalized_bbox || [0.1, 0.1, 0.4, 0.4]
        );

        let score = 0;
        if (iou >= 0.20) {
          score = 0.65 * iou + 0.35 * Math.max(0, 1 - dist);
        } else if (dist <= 0.25) {
          score = 0.50 * Math.max(0, 1 - dist);
        }

        if (score > 0.15) {
          candidates.push({ trackId: track.trackId, detIdx: dIdx, score });
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);

    for (const match of candidates) {
      if (matchedTrackIds.has(match.trackId) || matchedDetectionIndices.has(match.detIdx)) {
        continue;
      }
      matchedTrackIds.add(match.trackId);
      matchedDetectionIndices.add(match.detIdx);

      const track = this.activeTracks.get(match.trackId)!;
      const det = rawDetections[match.detIdx];
      this.updateTrack(track, det, now);
    }

    // New candidate tracks
    for (let dIdx = 0; dIdx < rawDetections.length; dIdx++) {
      if (!matchedDetectionIndices.has(dIdx)) {
        const det = rawDetections[dIdx];
        const newTrack = this.createTrack(det, now);
        this.activeTracks.set(newTrack.trackId, newTrack);
      }
    }

    // Missed and expired tracks (keep alive during brief 2.8s dropouts)
    const expired: string[] = [];
    for (const [id, track] of this.activeTracks.entries()) {
      if (!matchedTrackIds.has(id)) {
        track.framesMissed++;
        if (now - track.lastSeenTime > 2800 || track.framesMissed > 12) {
          expired.push(id);
        }
      }
    }
    for (const id of expired) {
      this.activeTracks.delete(id);
    }

    return Array.from(this.activeTracks.values());
  }

  private updateTrack(track: TrackedObject, det: any, now: number) {
    const rawDist = det.distance_meters || 2.0;
    const smoothedDist = Math.round((track.distanceMeters * 0.65 + rawDist * 0.35) * 10) / 10;
    const rawBbox = det.bbox || track.bbox;
    const rawNorm = det.normalized_bbox || track.normalizedBbox;

    track.distanceMeters = smoothedDist;
    track.confidence = Number((track.confidence * 0.7 + (det.confidence || 0.8) * 0.3).toFixed(2));
    track.bbox = [
      Math.round(track.bbox[0] * 0.6 + rawBbox[0] * 0.4),
      Math.round(track.bbox[1] * 0.6 + rawBbox[1] * 0.4),
      Math.round(track.bbox[2] * 0.6 + rawBbox[2] * 0.4),
      Math.round(track.bbox[3] * 0.6 + rawBbox[3] * 0.4),
    ];
    track.normalizedBbox = [
      Number((track.normalizedBbox[0] * 0.6 + rawNorm[0] * 0.4).toFixed(3)),
      Number((track.normalizedBbox[1] * 0.6 + rawNorm[1] * 0.4).toFixed(3)),
      Number((track.normalizedBbox[2] * 0.6 + rawNorm[2] * 0.4).toFixed(3)),
      Number((track.normalizedBbox[3] * 0.6 + rawNorm[3] * 0.4).toFixed(3)),
    ];
    track.zone = this.determineZone(track.normalizedBbox);
    track.riskLevel = smoothedDist <= 1.2 ? 'CRITICAL' : (smoothedDist <= 2.5 ? 'WARNING' : 'INFO');
    track.lastSeenTime = now;
    track.framesSeen++;
    track.framesMissed = 0;

    if (track.framesSeen >= 2) {
      track.isConfirmed = true;
    }
  }

  private createTrack(det: any, now: number): TrackedObject {
    const id = `trk_${this.nextTrackId++}`;
    const norm = det.normalized_bbox || [0.1, 0.1, 0.4, 0.4];
    const dist = Math.round((det.distance_meters || 2.0) * 10) / 10;

    return {
      trackId: id,
      classLabel: (det.class || 'object').toLowerCase().trim(),
      classId: det.class_id || 0,
      confidence: det.confidence || 0.8,
      bbox: det.bbox ? [det.bbox[0], det.bbox[1], det.bbox[2], det.bbox[3]] : [0, 0, 100, 100],
      normalizedBbox: [norm[0], norm[1], norm[2], norm[3]],
      distanceMeters: dist,
      zone: det.zone || this.determineZone(norm),
      riskLevel: det.risk_level || (dist <= 1.2 ? 'CRITICAL' : (dist <= 2.5 ? 'WARNING' : 'INFO')),
      firstSeenTime: now,
      lastSeenTime: now,
      framesSeen: 1,
      framesMissed: 0,
      isConfirmed: (det.confidence || 0) >= 0.45,
      approachSpeedMps: 0,
    };
  }

  private calculateIoU(a: [number, number, number, number], b: [number, number, number, number]): number {
    const xA = Math.max(a[0], b[0]);
    const yA = Math.max(a[1], b[1]);
    const xB = Math.min(a[2], b[2]);
    const yB = Math.min(a[3], b[3]);
    const inter = Math.max(0, xB - xA) * Math.max(0, yB - yA);
    if (inter <= 0) return 0;
    const areaA = (a[2] - a[0]) * (a[3] - a[1]);
    const areaB = (b[2] - b[0]) * (b[3] - b[1]);
    return inter / (areaA + areaB - inter);
  }

  private calculateCentroidDistance(a: [number, number, number, number], b: [number, number, number, number]): number {
    const cAx = (a[0] + a[2]) / 2;
    const cAy = (a[1] + a[3]) / 2;
    const cBx = (b[0] + b[2]) / 2;
    const cBy = (b[1] + b[3]) / 2;
    return Math.hypot(cAx - cBx, cAy - cBy);
  }

  private determineZone(norm: [number, number, number, number]): SpatialZone {
    const cx = (norm[0] + norm[2]) / 2;
    if (cx < 0.35) return 'LEFT';
    if (cx > 0.65) return 'RIGHT';
    return 'CENTER';
  }

  private isCompatibleClass(a: string, b: string): boolean {
    if (a === b) return true;
    const groups = [
      ['laptop', 'computer'],
      ['cell phone', 'phone', 'mobile phone'],
      ['chair', 'couch', 'sofa', 'seat'],
      ['person', 'man', 'woman'],
    ];
    return groups.some((g) => g.includes(a) && g.includes(b));
  }

  getConfirmedTracks(): TrackedObject[] {
    return Array.from(this.activeTracks.values()).filter((t) => t.isConfirmed);
  }

  reset() {
    this.activeTracks.clear();
    this.nextTrackId = 1;
  }
}

/**
 * 2. CENTRALIZED HAZARD & ANNOUNCEMENT GATEKEEPER
 */
class AnnouncementManager {
  private trackRecords: Map<string, TrackAnnouncementRecord> = new Map();
  private lastGlobalSpokenTime: number = 0;
  private lastClearPathSpokenTime: number = 0;
  private lastVisibilitySpokenTime: number = 0;
  private lastSurfaceSpokenTime: number = 0;
  private hadActiveHazards: boolean = false;
  private primaryTrackId: string | null = null;

  public sortByFocusAndRisk(tracks: TrackedObject[]): TrackedObject[] {
    const focusScore = (t: TrackedObject) => {
      const cx = (t.normalizedBbox[0] + t.normalizedBbox[2]) / 2;
      const cy = (t.normalizedBbox[1] + t.normalizedBbox[3]) / 2;
      const centerDist = Math.hypot(cx - 0.5, cy - 0.5);
      const isCentered = t.zone === 'CENTER' && centerDist <= 0.30;
      const boxArea =
        Math.max(0, t.normalizedBbox[2] - t.normalizedBbox[0]) *
        Math.max(0, t.normalizedBbox[3] - t.normalizedBbox[1]);
      // Prioritize centered, well-framed objects over peripheral corner fragments
      return (isCentered ? 2.0 : 0.0) - centerDist * 3.0 + Math.min(boxArea, 0.4) * 1.5 + t.confidence * 0.5;
    };

    return [...tracks].sort((a, b) => focusScore(b) - focusScore(a));
  }

  evaluate(
    confirmedTracks: TrackedObject[],
    languageCode: string,
    now: number,
    pathState: NavigationPathState = 'UNKNOWN',
    isFlatSurface: boolean = false,
    visibilityIssue: string | null = null
  ): { shouldAnnounce: boolean; text: string; priority: HazardPriority; trackId?: string; interrupt: boolean } {
    // 1. Prune ancient records (> 15 seconds), never prune on single missing frames
    for (const [id, rec] of this.trackRecords.entries()) {
      if (now - rec.lastAnnouncedTime > 15000) {
        this.trackRecords.delete(id);
      }
    }

    // 2. Navigation State Handling when no confirmed object tracks exist
    if (confirmedTracks.length === 0) {
      this.primaryTrackId = null;

      // PATH_CLEAR: Only declare clear path when explicitly verified by perception engine
      if (
        pathState === 'PATH_CLEAR' &&
        this.hadActiveHazards &&
        now - this.lastClearPathSpokenTime > 12000 &&
        now - this.lastGlobalSpokenTime > 4000
      ) {
        this.hadActiveHazards = false;
        this.lastClearPathSpokenTime = now;
        this.lastGlobalSpokenTime = now;
        return {
          shouldAnnounce: true,
          text: this.getClearPathMessage(languageCode),
          priority: 'INFO',
          interrupt: false,
        };
      }

      // VISIBILITY_REDUCED: Inform user of fog, dark, or obscured view
      if (
        pathState === 'VISIBILITY_REDUCED' &&
        now - this.lastVisibilitySpokenTime >= 15000 &&
        now - this.lastGlobalSpokenTime > 4000
      ) {
        this.lastVisibilitySpokenTime = now;
        this.lastGlobalSpokenTime = now;
        return {
          shouldAnnounce: true,
          text: this.getVisibilityMessage(languageCode, visibilityIssue),
          priority: 'WARNING',
          interrupt: false,
        };
      }

      // PATH_OBSTRUCTED: Flat surface (wall/closed door) vs unrecognized obstacle
      if (
        pathState === 'PATH_OBSTRUCTED' &&
        now - this.lastSurfaceSpokenTime > 10000 &&
        now - this.lastGlobalSpokenTime > 4000
      ) {
        this.lastSurfaceSpokenTime = now;
        this.lastGlobalSpokenTime = now;
        return {
          shouldAnnounce: true,
          text: isFlatSurface ? this.getSurfaceMessage(languageCode) : this.getObstacleMessage(languageCode),
          priority: isFlatSurface ? 'CRITICAL' : 'INFO',
          interrupt: false,
        };
      }

      // UNKNOWN (default for empty detections / lack of evidence): REMAIN QUIET!
      // A lack of detections must never be treated as proof that path is clear.
      this.hadActiveHazards = false;
      return { shouldAnnounce: false, text: '', priority: 'INFO', interrupt: false };
    }

    this.hadActiveHazards = true;

    // 3. Strict Global Speech Cooldown: Never speak more frequently than every 2.0 seconds!
    if (now - this.lastGlobalSpokenTime < 2000) {
      return { shouldAnnounce: false, text: '', priority: 'INFO', interrupt: false };
    }

    // 4. Sort confirmed tracks: prioritize centered, in-focus objects over peripheral fragments
    const sorted = this.sortByFocusAndRisk(confirmedTracks);

    // 5. Primary track hysteresis: don't rapidly swap between two tracks of similar distance
    let primary = sorted[0];
    if (this.primaryTrackId) {
      const existingPrimary = sorted.find((t) => t.trackId === this.primaryTrackId);
      if (existingPrimary && primary.distanceMeters >= existingPrimary.distanceMeters - 0.4) {
        primary = existingPrimary;
      }
    }
    this.primaryTrackId = primary.trackId;

    const prev = this.trackRecords.get(primary.trackId);
    const priority: HazardPriority = primary.distanceMeters <= 1.2 ? 'CRITICAL' : (primary.distanceMeters <= 2.5 ? 'WARNING' : 'INFO');

    let shouldAnnounce = false;

    if (!prev) {
      // RULE 1: First confirmed detection of persistent obstacle -> announce once!
      shouldAnnounce = true;
    } else {
      // RULE 2: Material change detection
      const distanceDecreased = prev.lastAnnouncedDistance - primary.distanceMeters;
      const riskEscalated = prev.lastAnnouncedRisk !== 'CRITICAL' && primary.riskLevel === 'CRITICAL';
      const pathIntruded = prev.lastAnnouncedZone !== 'CENTER' && primary.zone === 'CENTER';

      if (riskEscalated) {
        shouldAnnounce = true;
      } else if (distanceDecreased >= 0.6) {
        shouldAnnounce = true;
      } else if (pathIntruded) {
        shouldAnnounce = true;
      } else {
        // RULE 3: Stationary & unchanged (e.g. laptop/chair remains stationary):
        // REMAIN QUIET! Do not repeat every frame or every second.
        shouldAnnounce = false;
      }
    }

    if (shouldAnnounce) {
      this.lastGlobalSpokenTime = now;
      const text = this.formatGuidance(primary, priority, languageCode);
      this.trackRecords.set(primary.trackId, {
        trackId: primary.trackId,
        lastAnnouncedTime: now,
        lastAnnouncedDistance: primary.distanceMeters,
        lastAnnouncedZone: primary.zone,
        lastAnnouncedRisk: primary.riskLevel,
        announcementCount: (prev ? prev.announcementCount : 0) + 1,
      });

      return {
        shouldAnnounce: true,
        text,
        priority,
        trackId: primary.trackId,
        interrupt: false, // Never interrupt mid-word; let sentences speak cleanly
      };
    }

    return { shouldAnnounce: false, text: '', priority: 'INFO', interrupt: false };
  }

  formatGuidance(track: TrackedObject, priority: HazardPriority, languageCode: string): string {
    const lang = languageCode.split('-')[0].toLowerCase();
    const labelLower = track.classLabel.toLowerCase().trim();
    const isWallOrDoor = labelLower === 'door' || labelLower === 'wall';
    const useCaution = priority === 'CRITICAL' && isWallOrDoor;
    const normalizedLabel = (labelLower === 'object' || labelLower === 'unknown') ? 'obstacle' : labelLower;
    const nameMap = LOCALIZED_OBJECT_NAMES[normalizedLabel.replace(/\s+/g, '_')];
    const readableFallback = normalizedLabel.replace(/_/g, ' ');
    const name = (nameMap && nameMap[lang]) || (readableFallback.charAt(0).toUpperCase() + readableFallback.slice(1));
    const dist = track.distanceMeters.toFixed(1);

    if (lang === 'hi') {
      const z = track.zone === 'LEFT' ? 'बाईं ओर' : (track.zone === 'RIGHT' ? 'दाईं ओर' : 'सीधे सामने');
      return useCaution ? `सावधान! ${z} लगभग ${dist} मीटर पर ${name} है।` : `${z} ${dist} मीटर पर ${name} है।`;
    }
    if (lang === 'mr') {
      const z = track.zone === 'LEFT' ? 'डाव्या बाजूला' : (track.zone === 'RIGHT' ? 'उजव्या बाजूला' : 'समोर');
      return useCaution ? `सावधान! ${z} सुमारे ${dist} मीटरवर ${name} आहे.` : `${z} ${dist} मीटरवर ${name} आहे.`;
    }
    if (lang === 'gu') {
      const z = track.zone === 'LEFT' ? 'ડાબી બાજુ' : (track.zone === 'RIGHT' ? 'જમણી બાજુ' : 'સામે');
      return useCaution ? `સાવધાન! ${z} આશરે ${dist} મીટર પર ${name} છે.` : `${z} ${dist} મીટર પર ${name} છે.`;
    }
    if (lang === 'pa') {
      const z = track.zone === 'LEFT' ? 'ਖੱਬੇ ਪਾਸੇ' : (track.zone === 'RIGHT' ? 'ਸੱਜੇ ਪਾਸੇ' : 'ਸਾਹਮਣੇ');
      return useCaution ? `ਧਿਆਨ ਦਿਓ! ${z} ਲਗਭਗ ${dist} ਮੀਟਰ 'ਤੇ ${name} ਹੈ।` : `${z} ${dist} ਮੀਟਰ 'ਤੇ ${name} ਹੈ।`;
    }
    if (lang === 'bn') {
      const z = track.zone === 'LEFT' ? 'বামে' : (track.zone === 'RIGHT' ? 'ডানে' : 'সামনে');
      return useCaution ? `সাবধান! ${z} প্রায় ${dist} মিটারে ${name} আছে।` : `${z} ${dist} মিটারে ${name} আছে।`;
    }
    if (lang === 'ta') {
      const z = track.zone === 'LEFT' ? 'இடதுபுறம்' : (track.zone === 'RIGHT' ? 'வலதுபுறம்' : 'நேரெதிரே');
      return useCaution ? `எச்சரிக்கை! ${z} சுமார் ${dist} மீட்டரில் ${name} உள்ளது.` : `${z} ${dist} மீட்டரில் ${name} உள்ளது.`;
    }
    if (lang === 'te') {
      const z = track.zone === 'LEFT' ? 'ఎడమవైపు' : (track.zone === 'RIGHT' ? 'కుడివైపు' : 'ఎదురుగా');
      return useCaution ? `హెచ్చరిక! ${z} దాదాపు ${dist} మీటర్లలో ${name} ఉంది.` : `${z} ${dist} మీటర్ల దూరంలో ${name} ఉంది.`;
    }
    if (lang === 'kn') {
      const z = track.zone === 'LEFT' ? 'ಎಡಭಾಗದಲ್ಲಿ' : (track.zone === 'RIGHT' ? 'ಬಲಭಾಗದಲ್ಲಿ' : 'ನೇರವಾಗಿ ಮುಂದೆ');
      return useCaution ? `ಎಚ್ಚರಿಕೆ! ${z} ಸುಮಾರು ${dist} ಮೀಟರ್‌ನಲ್ಲಿ ${name} ಇದೆ.` : `${z} ${dist} ಮೀಟರ್‌ನಲ್ಲಿ ${name} ಇದೆ.`;
    }
    if (lang === 'ml') {
      const z = track.zone === 'LEFT' ? 'ഇടതുവശത്ത്' : (track.zone === 'RIGHT' ? 'വലതുവശത്ത്' : 'നേരെ മുന്നിൽ');
      return useCaution ? `ശ്രദ്ധിക്കുക! ${z} ഏകദേശം ${dist} മീറ്ററിൽ ${name} ഉണ്ട്.` : `${z} ${dist} മീറ്ററിൽ ${name} ഉണ്ട്.`;
    }

    const z = track.zone === 'LEFT' ? 'on your left' : (track.zone === 'RIGHT' ? 'on your right' : 'directly ahead');
    return useCaution
      ? `Caution, ${name} ${z}, approximately ${dist} meters.`
      : `${name} ${z}, approximately ${dist} meters.`;
  }

  getClearPathMessage(languageCode: string): string {
    const lang = languageCode.split('-')[0].toLowerCase();
    const map: Record<string, string> = {
      en: 'Path appears clear ahead.',
      hi: 'सामने रास्ता साफ लग रहा है।',
      mr: 'समोर चालण्यासाठी वाट मोकळी दिसते.',
      gu: 'સામે રસ્તો સાફ જણાય છે.',
      pa: 'ਸਾਹਮਣੇ ਰਸਤਾ ਸਾਫ਼ ਲੱਗਦਾ ਹੈ।',
      bn: 'সামনে হাঁটার পথ পরিষ্কার দেখাচ্ছে।',
      ta: 'முன்னால் பாதை தெளிவாகத் தெரிகிறது.',
      te: 'ముందు దారి స్పష్టంగా కనిపిస్తోంది.',
      kn: 'ಮುಂದೆ ಹಾದಿ ಸ್ಪಷ್ಟವಾಗಿ ಕಾಣಿಸುತ್ತಿದೆ.',
      ml: 'മുന്നിൽ വഴി വ്യക്തമായി തോന്നുന്നു.',
    };
    return map[lang] || map.en;
  }

  getVisibilityMessage(languageCode: string, visibilityIssue: string | null = null): string {
    const lang = languageCode.split('-')[0].toLowerCase();
    if (visibilityIssue === 'FOG') {
      const fogMap: Record<string, string> = {
        en: 'Fog detected ahead. Visibility is reduced.',
        hi: 'आगे कोहरा है। दृश्यता कम है।',
        mr: 'समोर धुके आहे. दृश्यमानता कमी आहे.',
        gu: 'આગળ ધુમ્મસ છે. દૃશ્યતા ઓછી છે.',
        pa: 'ਅੱਗੇ ਧੁੰਦ ਹੈ। ਦਿਖਾਈ ਘੱਟ ਦੇ ਰਿਹਾ ਹੈ।',
        bn: 'সামনে কুয়াশা রয়েছে। দৃশ্যমানতা কম।',
        ta: 'முன்னால் பனிமூட்டம் உள்ளது. பார்வை குறைந்துள்ளது.',
        te: 'ముందు పొగమంచు ఉంది. దృశ్యమానత తక్కువగా ఉంది.',
        kn: 'ಮುಂದೆ ಮಂಜು ಇದೆ. ಗೋಚರತೆ ಕಡಿಮೆಯಾಗಿದೆ.',
        ml: 'മുന്നിൽ മൂടൽമഞ്ഞുണ്ട്. കാഴ്ച കുറവാണ്.',
      };
      return fogMap[lang] || fogMap.en;
    }
    const map: Record<string, string> = {
      en: 'Low visibility. Lighting is too low or camera view is obscured.',
      hi: 'कम रोशनी। दृश्य स्पष्ट नहीं दिख रहा है।',
      mr: 'कमी प्रकाश. दृश्य स्पष्ट दिसत नाही.',
      gu: 'ઓછો પ્રકાશ. કેમેરા દ્રશ્ય સ્પષ્ટ નથી.',
      pa: 'ਘੱਟ ਰੋਸ਼ਨੀ। ਕੈਮਰਾ ਦ੍ਰਿਸ਼ ਸਾਫ਼ ਨਹੀਂ ਹੈ।',
      bn: 'কম আলো। ক্যামেরা দৃশ্য পরিষ্কার নয়।',
      ta: 'குறைந்த வெளிச்சம். கேமரா காட்சி தெளிவாக இல்லை.',
      te: 'తక్కువ వెలుతురు. కెమెరా దృశ్యం స్పష్టంగా లేదు.',
      kn: 'ಕಡಿಮೆ ಬೆಳಕು. ಕ್ಯಾಮೆರಾ ದೃಶ್ಯ ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ.',
      ml: 'കുറഞ്ഞ വെളിച്ചം. കാഴ്ച വ്യക്തമല്ല.',
    };
    return map[lang] || map.en;
  }

  getSurfaceMessage(languageCode: string): string {
    const lang = languageCode.split('-')[0].toLowerCase();
    const map: Record<string, string> = {
      en: 'Caution, wall or door ahead. Please stop.',
      hi: 'सावधान! सामने दीवार या दरवाजा है। कृपया रुकें।',
      mr: 'सावधान! समोर भिंत किंवा दार आहे. कृपया थांबा.',
      gu: 'સાવધાન! સામે દીવાલ કે દરવાજો છે. કૃપા કરીને થોભો.',
      pa: 'ਧਿਆਨ ਦਿਓ! ਸਾਹਮਣੇ ਕੰਧ ਜਾਂ ਦਰਵਾਜ਼ा ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਰੁਕੋ।',
      bn: 'সাবধান! সামনে দেয়াল বা দরজা আছে। অনুগ্রহ করে থামুন।',
      ta: 'எச்சரிக்கை! முன்னால் சுவர் அல்லது கதவு உள்ளது. தயவுசெய்து நிற்கவும்.',
      te: 'హెచ్చరిక! ముందు గోడ లేదా తలుపు ఉంది. దయచేసి ఆగండి.',
      kn: 'ಎಚ್ಚರಿಕೆ! ಮುಂದೆ ಗೋಡೆ ಅಥವಾ ಬಾಗಿಲು ಇದೆ. ದಯವಿಟ್ಟು ನಿಲ್ಲಿ.',
      ml: 'ശ്രദ്ധിക്കുക! മുന്നിൽ ഭിത്തിയോ വാതിലോ ഉണ്ട്. ദയവായി നിൽക്കൂ.',
    };
    return map[lang] || map.en;
  }

  getObstacleMessage(languageCode: string): string {
    const lang = languageCode.split('-')[0].toLowerCase();
    const map: Record<string, string> = {
      en: 'Obstacle directly ahead.',
      hi: 'सामने बाधा है।',
      mr: 'समोर अडथळा आहे.',
      gu: 'સામે અવરોધ છે.',
      pa: 'ਸਾਹਮਣੇ ਰੁਕਾਵਟ ਹੈ।',
      bn: 'সামনে বাধা আছে।',
      ta: 'முன்னால் தடை உள்ளது.',
      te: 'ముందు అడ్డంకి ఉంది.',
      kn: 'ಮುಂದೆ ಅಡೆತಡೆ ಇದೆ.',
      ml: 'മുന്നിൽ തടസ്സമുണ്ട്.',
    };
    return map[lang] || map.en;
  }

  getUnknownMessage(languageCode: string): string {
    const lang = languageCode.split('-')[0].toLowerCase();
    const map: Record<string, string> = {
      en: 'No recognized obstacles in view. Path clearance unverified.',
      hi: 'कोई रुकावट नहीं दिखी। रास्ते की पुष्टि नहीं हो सकी।',
      mr: 'कोणताही अडथळा दिसला नाही. वाट सुरक्षित आहे की नाही याची खात्री नाही.',
      gu: 'કોઈ અડચણ દેખાતી નથી. રસ્તાની ખાતરી થઈ નથી.',
      pa: 'ਕੋਈ ਰੁਕਾਵਟ ਨਹੀਂ ਦਿੱਸੀ। ਰਸਤੇ ਦੀ ਪੁਸ਼ਟੀ ਨਹੀਂ ਹੋ ਸਕੀ।',
      bn: 'কোনো বাধা দেখা যায়নি। পথের নিশ্চয়তা পাওয়া যায়নি।',
      ta: 'தடைகள் எதுவும் தெரியவில்லை. பாதை உறுதிப்படுத்தப்படவில்லை.',
      te: 'ఎలాంటి అడ్డంకులు కనిపించలేదు. మార్గం నిర్ధారించబడలేదు.',
      kn: 'ಯಾವುದೇ ಅಡೆತಡೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ. ಹಾದಿ ದೃಢಪಟ್ಟಿಲ್ಲ.',
      ml: 'തടസ്സങ്ങളൊന്നും കാണുന്നില്ല. വഴി ഉറപ്പാക്കാനായില്ല.',
    };
    return map[lang] || map.en;
  }

  reset() {
    this.trackRecords.clear();
    this.lastClearPathSpokenTime = 0;
    this.lastVisibilitySpokenTime = 0;
    this.lastSurfaceSpokenTime = 0;
    this.hadActiveHazards = false;
  }
}

/**
 * 3. PRIORITIZED SPEECH QUEUE & PLAYBACK COORDINATOR
 */
class SpeechQueueManager {
  private activeItem: QueuedSpeechItem | null = null;
  private pendingQueue: Map<HazardPriority | 'SOS', QueuedSpeechItem> = new Map();
  private isProcessing: boolean = false;
  private safetyTimer: any = null;
  private nextItemId: number = 1;

  isSpeaking() {
    return Boolean(this.activeItem);
  }

  flush() {
    this.processNext();
  }

  constructor() {
    addSpeechCompletionListener((_event, speechId) => {
      if (this.activeItem && this.activeItem.speechId !== undefined && this.activeItem.speechId !== speechId) return;
      if (this.safetyTimer) {
        clearTimeout(this.safetyTimer);
        this.safetyTimer = null;
      }
      if (this.activeItem) {
        this.activeItem = null;
        this.isProcessing = false;
      }
      if (useNavidoorStore.getState().voiceState === 'speaking') {
        useNavidoorStore.setState({ voiceState: 'idle' });
      }
      this.processNext();
    });
  }

  enqueue(text: string, priority: HazardPriority, options: { trackId?: string; interrupt?: boolean; listenOnceAfterSpeech?: boolean; emergency?: boolean } = {}) {
    const clean = (text || '').trim();
    if (!clean) return;

    const store = useNavidoorStore.getState();

    // Recover if voiceState was externally reset to idle (e.g. voice assistant stopVoice())
    if (this.activeItem && store.voiceState === 'idle' && !isCriticalSpeechActive()) {
      if (this.safetyTimer) {
        clearTimeout(this.safetyTimer);
        this.safetyTimer = null;
      }
      this.activeItem = null;
      this.isProcessing = false;
    }

    if (this.activeItem && this.activeItem.text === clean) return;
    // A later camera frame must never replace a waiting SOS announcement.
    const slot = options.emergency ? 'SOS' : priority;
    const existing = this.pendingQueue.get(slot);
    if (existing && existing.text === clean) return;

    const item: QueuedSpeechItem = {
      id: `spch_${this.nextItemId++}`,
      text: clean,
      priority,
      timestamp: Date.now(),
      trackId: options.trackId,
      interrupt: false,
      listenOnceAfterSpeech: options.listenOnceAfterSpeech,
    };
    if (priority === 'CRITICAL' && !isCriticalSpeechActive()) {
      // Resume an unanswered question after the hazard, never an obsolete turn.
      if (this.activeItem?.listenOnceAfterSpeech && !this.pendingQueue.has('TURN')) {
        this.pendingQueue.set('TURN', this.activeItem);
      }
      this.interruptAndPlay(item);
      return;
    }
    this.pendingQueue.set(slot, item);
    this.processNext();
  }

  private interruptAndPlay(item: QueuedSpeechItem) {
    if (this.safetyTimer) {
      clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
    this.activeItem = null;
    this.isProcessing = true;
    // Discard microphone input before playing the alert to avoid recording our own voice.
    const store = useNavidoorStore.getState();
    if (store.voiceState === 'listening') store.cancelVoiceInput();
    useNavidoorStore.setState({ voiceState: 'thinking' });
    stopSpeech();
    this.executeSpeech(item);
  }

  private processNext() {
    if (this.activeItem || this.isProcessing || isCriticalSpeechActive()) return;
    const voiceState = useNavidoorStore.getState().voiceState;
    if (voiceState === 'listening' || voiceState === 'thinking' || voiceState === 'speaking') return;
    let next: QueuedSpeechItem | null = null;
    for (const p of ['SOS', 'CRITICAL', 'WARNING', 'INFO', 'TURN'] as const) {
      if (this.pendingQueue.has(p)) {
        next = this.pendingQueue.get(p)!;
        this.pendingQueue.delete(p);
        break;
      }
    }
    if (!next) return;
    const maxAgeMs = next.priority === 'TURN' ? 15000 : 12000;
    if (Date.now() - next.timestamp > maxAgeMs) {
      console.log('[VISION] Skipping stale queued guidance');
      this.processNext();
      return;
    }
    this.executeSpeech(next);
  }

  clearNavigationPrompts() {
    this.pendingQueue.delete('TURN');
    if (this.activeItem?.priority !== 'TURN') return;
    if (this.safetyTimer) clearTimeout(this.safetyTimer);
    this.safetyTimer = null;
    this.activeItem = null;
    this.isProcessing = false;
    useNavidoorStore.setState({ voiceState: 'thinking' });
    stopSpeech();
    useNavidoorStore.setState({ voiceState: 'idle', listenOnceAfterSpeech: false });
    this.processNext();
  }

  private executeSpeech(item: QueuedSpeechItem) {
    this.activeItem = item;
    this.isProcessing = true;

    const store = useNavidoorStore.getState();
    const activeLang = store.activeLanguageCode || 'en';

    useNavidoorStore.setState({
      lastAnnouncement: item.text,
      voiceState: 'speaking',
      listenOnceAfterSpeech: !!item.listenOnceAfterSpeech,
    });

    const speechRequest = speakAnnouncement(item.text, {
      rate: store.speechRate || 1.0,
      pitch: 1.0,
      interrupt: item.interrupt,
      critical: item.priority === 'CRITICAL',
      languageCode: activeLang as any,
    });
    item.speechId = getActiveSpeechId();
    void speechRequest.then((speechId) => {
      if (this.activeItem === item && speechId !== undefined) item.speechId = speechId;
    });

    if (this.safetyTimer) {
      clearTimeout(this.safetyTimer);
    }
    const maxWaitMs = Math.max(5000, item.text.length * 85 + 1500);
    this.safetyTimer = setTimeout(() => {
      this.safetyTimer = null;
      if (this.activeItem === item) {
        if (item.speechId === getActiveSpeechId()) stopSpeech(true);
        this.activeItem = null;
        this.isProcessing = false;
        if (useNavidoorStore.getState().voiceState === 'speaking') {
          useNavidoorStore.setState({ voiceState: 'idle' });
        }
        this.processNext();
      }
    }, maxWaitMs);
  }

  clearPendingVision() {
    // Camera shutdown does not own the current playback, its watchdog, or the nav question.
    this.pendingQueue.delete('CRITICAL');
    this.pendingQueue.delete('WARNING');
    this.pendingQueue.delete('INFO');
  }
}

/**
 * 4. CONTINUOUS VISION MANAGER ENGINE
 */
class ContinuousVisionManager {
  private isRunning: boolean = false;
  private sessionId: number = 0;
  private isRequestInFlight: boolean = false;
  private timerHandle: any = null;
  private abortController: AbortController | null = null;
  private consecutiveErrors: number = 0;

  // Frame timing
  private targetIntervalMs: number = 500; // ~2 FPS
  private minIntervalMs: number = 450;
  private lastFrameStartTime: number = 0;

  private pacing = new ScanPacing();
  public getOcrMetrics() { return this.pacing.snapshot(); }
  private readZoom = false;
  private zoomRevision = 0;

  public setReadZoom(enabled: boolean) {
    if (this.readZoom === enabled) return;
    this.readZoom = enabled;
    this.zoomRevision++;
    this.clearPendingRead();
    this.readingSource = '';
  }

  private lastOcrSignature: string | null = null;
  private lastOcrSkippedAt: number = 0;
  private pendingReadTimer: ReturnType<typeof setTimeout> | null = null;
  private clearPendingRead() {
    if (this.pendingReadTimer) clearTimeout(this.pendingReadTimer);
    this.pendingReadTimer = null;
  }

  // Recognition can finish while the mode introduction or previous sign is
  // playing. Only the newest visible result may be spoken when audio frees up.
  private queueRead(text: string, session: number, source: string) {
    this.clearPendingRead();
    const expires = Date.now() + 15000;
    const speakWhenReady = () => {
      this.pendingReadTimer = null;
      const state = useNavidoorStore.getState();
      if (!this.isRunning || session !== this.sessionId || state.activeMode !== 'read' ||
          source !== String(state.phoneOcr) + '/' + state.activeLanguageCode ||
          state.activeReadText !== text || state.isOcrScanning || state.isDocumentReaderOpen ||
          state.isReadingAloud || !this.isPerceptionNeeded() || Date.now() >= expires) return;
      if (state.voiceState !== 'idle' || isCriticalSpeechActive()) {
        this.pendingReadTimer = setTimeout(speakWhenReady, 100);
        return;
      }
      if (state.isVoiceMuted || !this.ocrDedup.shouldAnnounce(text, text)) return;
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      // Speak the recognized text directly. Translation would add a network round trip.
      void state.speak(text, false, true);
    };
    speakWhenReady();
  }

  private liveReading = new LiveReading();
  private readingSource = '';
  private ocrDedup = new OcrAnnouncementTracker(9000);

  // Camera references
  private cameraRef: any = null;
  private videoRef: HTMLVideoElement | null = null;
  private persistentCanvas: HTMLCanvasElement | null = null;

  // Audio & Tactile Beep timing
  private lastBeepTime: number = 0;

  // Vision Pipeline Subsystems
  private tracker = new TemporalTracker();
  private announcementManager = new AnnouncementManager();
  private speechQueue = new SpeechQueueManager();

  isSpeakingQueuedGuidance() {
    return this.speechQueue.isSpeaking();
  }

  flushQueuedGuidance() {
    this.speechQueue.flush();
  }

  // AppState subscription
  private appStateSubscription: any = null;

  constructor() {
    this.handleAppStateChange = this.handleAppStateChange.bind(this);
    if (Platform.OS !== 'web') {
      this.appStateSubscription = AppState.addEventListener('change', this.handleAppStateChange);
    }
  }

  enqueueEmergencyPrompt(text: string) {
    this.speechQueue.enqueue(text, 'CRITICAL', { emergency: true });
  }

  enqueueNavigationPrompt(text: string, listenOnceAfterSpeech = false) {
    this.speechQueue.enqueue(text, 'TURN', { listenOnceAfterSpeech });
  }

  clearNavigationPrompts() {
    this.speechQueue.clearNavigationPrompts();
  }

  setCameraRef(ref: any) {
    this.cameraRef = ref;
  }

  setVideoRef(ref: HTMLVideoElement | null) {
    this.videoRef = ref;
  }

  /**
   * Captures a single JPEG base64 frame from either Web <video> or Native Expo CameraView.
   * Used by on-demand OCR scans across Web, Android, and iOS.
   */
  public async captureFrameBase64(options?: {
    quality?: number;
    maxWidth?: number;
  }): Promise<{ base64: string | null; uri: string | null; cleanup?: () => Promise<void> }> {
    const quality = options?.quality ?? 0.65;
    const maxWidth = options?.maxWidth ?? 960;
    const store = useNavidoorStore.getState();

    if (store.isSimulatedCamera) {
      return { base64: null, uri: null };
    }

    if (Platform.OS === 'web') {
      const video =
        this.videoRef ||
        (typeof document !== 'undefined' ? (document.querySelector('video') as HTMLVideoElement | null) : null);

      if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
        return { base64: null, uri: null };
      }

      const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
      const targetW = Math.max(1, Math.round(video.videoWidth * scale));
      const targetH = Math.max(1, Math.round(video.videoHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return { base64: null, uri: null };

      ctx.drawImage(video, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : null;
      return { base64, uri: dataUrl };
    }

    const cam = this.cameraRef || store.cameraRef;
    if (!cam || typeof cam.takePictureAsync !== 'function') {
      return { base64: null, uri: null };
    }

    try {
      const zoom = this.readZoom && useNavidoorStore.getState().activeMode === 'read';
      const original = await cam.takePictureAsync({
        base64: !zoom,
        quality: zoom ? 0.97 : quality,
        shutterSound: false,
        skipProcessing: false,
      });
      let photo = original;
      if (zoom && original?.uri) {
        try {
          const width = Math.floor(original.width / 2);
          const height = Math.floor(original.height / 2);
          const crop = { width, height, originX: Math.floor((original.width - width) / 2),
            originY: Math.floor((original.height - height) / 2) };
          // Enlarge small lettering before segmentation, preserving aspect ratio.
          const edge = Math.min(1280, Math.max(width, height) * 2);
          const resize = width >= height ? { width: edge } : { height: edge };
          photo = await manipulateAsync(original.uri, [{ crop }, { resize }],
            { compress: 0.95, format: SaveFormat.JPEG, base64: true });
        } finally {
          await FileSystem.deleteAsync(original.uri, { idempotent: true }).catch(() => {});
        }
      }
      const uri = photo?.uri || null;
      return {
        base64: photo?.base64 || null,
        uri,
        cleanup: async () => {
          if (uri && typeof FileSystem.deleteAsync === 'function') {
            await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
          }
        },
      };
    } catch (err) {
      console.warn('[ContinuousVisionManager] captureFrameBase64 error:', err);
      return { base64: null, uri: null };
    }
  }

  public isPerceptionNeeded(): boolean {
    const store = useNavidoorStore.getState();
    const isVisionMode = ['assist', 'read', 'transport'].includes(store.activeMode);
    const isProfileOrModalActive =
      store.isFirstTimeUser ||
      store.isProfileOpen ||
      store.isSosModalOpen ||
      store.isFamilyCompanionOpen ||
      store.isDesignSystemOpen ||
      Boolean(store.isCapturedPhotoModalOpen) ||
      store.userRole !== 'navidoor_user';

    const enabled = store.activeMode === 'read' ? store.liveReadEnabled : store.isDetectionActive;
    return isVisionMode && enabled && !isProfileOrModalActive;
  }

  // Aborting fetch does not release Python's inference lock. Let the current
  // tick finish silently while the store blocks the next tick.
  private liveOcr: Promise<void> | null = null;

  public async waitForLiveOcr() {
    await this.liveOcr;
  }

  private handleAppStateChange(nextState: AppStateStatus) {
    if (nextState !== 'active') {
      if (this.isRunning) {
        this.pause();
      }
    } else {
      if (this.isPerceptionNeeded() && !this.isRunning) {
        this.start();
      }
    }
  }

  start(options?: ContinuousVisionOptions) {
    if (!this.isPerceptionNeeded()) {
      if (this.isRunning) {
        this.stop();
      }
      return;
    }
    if (this.isRunning) return;
    this.sessionId++;
    this.isRunning = true;
    this.consecutiveErrors = 0;

    if (options?.targetIntervalMs) this.targetIntervalMs = options.targetIntervalMs;
    if (options?.minIntervalMs) this.minIntervalMs = options.minIntervalMs;

    yoloVisionService.setContinuousActive(true);
    this.scheduleNextFrame(50);
  }

  stop() {
    this.sessionId++;
    this.isRunning = false;
    yoloVisionService.setContinuousActive(false);

    if (this.timerHandle) {
      clearTimeout(this.timerHandle);
      this.timerHandle = null;
    }

    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    this.isRequestInFlight = false;

    // Reset vision tracking, announcements, and speech queues
    this.tracker.reset();
    this.announcementManager.reset();
    this.speechQueue.clearPendingVision();
    this.ocrDedup.reset();
    this.readingSource = '';
    this.clearPendingRead();
    this.lastOcrSignature = null;
    this.lastOcrSkippedAt = 0;
  }

  pause() {
    this.stop();
  }

  resume() {
    this.start();
  }

  private scheduleNextFrame(delayMs: number) {
    if (!this.isRunning) return;

    if (this.timerHandle) {
      clearTimeout(this.timerHandle);
    }

    this.timerHandle = setTimeout(() => {
      this.timerHandle = null;
      this.processSingleTick();
    }, Math.max(20, delayMs));
  }

  private async processSingleTick() {
    if (!this.isRunning) return;

    const currentSession = this.sessionId;
    const now = Date.now();
    const store = useNavidoorStore.getState();

    // The OCR scheduler has a separate interval from obstacle detection.
    if (store.activeMode === 'read') {
      if (
        this.isRequestInFlight ||
        ocrVisionService.isBusy ||
        store.isOcrScanning ||
        store.isDocumentReaderOpen || store.isReadingAloud ||
        (store.phoneOcr && store.phoneState !== 'ready')
      ) {
        this.scheduleNextFrame(store.phoneOcr ? 250 : 600);
        return;
      }

      if (!this.isPerceptionNeeded()) {
        this.stop();
        return;
      }

      const tick = this.runContinuousOcrTick(currentSession);
      this.liveOcr = tick;
      try {
        await tick;
      } finally {
        if (this.liveOcr === tick) this.liveOcr = null;
      }
      return;
    }

    const elapsedSinceLast = now - this.lastFrameStartTime;
    if (elapsedSinceLast < this.minIntervalMs) {
      const waitNeeded = this.minIntervalMs - elapsedSinceLast;
      this.scheduleNextFrame(waitNeeded);
      return;
    }

    if (this.isRequestInFlight || yoloVisionService.isBusy) {
      yoloVisionService.recordDroppedFrame();
      this.scheduleNextFrame(100);
      return;
    }

    if (!this.isPerceptionNeeded()) {
      this.stop();
      return;
    }

    this.isRequestInFlight = true;
    this.lastFrameStartTime = Date.now();
    let base64Image: string | null = null;
    let tempPhotoUri: string | null = null;

    try {
      if (Platform.OS === 'web') {
        if (this.videoRef && this.videoRef.videoWidth > 0 && this.videoRef.videoHeight > 0) {
          if (!this.persistentCanvas) {
            this.persistentCanvas = document.createElement('canvas');
            this.persistentCanvas.width = 640;
            this.persistentCanvas.height = 480;
          }
          const canvas = this.persistentCanvas;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(this.videoRef, 0, 0, 640, 480);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
            if (dataUrl && dataUrl.includes(',')) {
              base64Image = dataUrl.split(',')[1];
            }
          }
        }
      } else {
        const cam = this.cameraRef || store.cameraRef;
        if (cam && typeof cam.takePictureAsync === 'function') {
          try {
            const photo = await cam.takePictureAsync({
              quality: 0.25,
              shutterSound: false,
              exif: false,
              skipProcessing: true,
              base64: true,
            });

            if (photo && photo.base64) {
              base64Image = photo.base64;
              tempPhotoUri = photo.uri || null;
            }
          } catch (camErr) { }
        }
      }

      if (!this.isRunning || this.sessionId !== currentSession) {
        return;
      }

      if (base64Image) {
        this.abortController = new AbortController();
        const yoloResult = await yoloVisionService.analyzeFrame(
          base64Image,
          store.activeLanguageCode || 'en',
          store.activeMode,
          this.abortController.signal
        );

        if (!this.isRunning || this.sessionId !== currentSession) {
          return;
        }

        if (yoloResult && yoloResult.success) {
          if (this.consecutiveErrors > 0) console.log(`[VISION LOOP] Detection recovered after ${this.consecutiveErrors} failed frame(s)`);
          this.consecutiveErrors = 0;
          this.handleDetectionsResult(yoloResult, false);
        } else if (yoloResult && yoloResult.busy) {
          this.consecutiveErrors = Math.min(this.consecutiveErrors + 1, 5);
        } else {
          this.consecutiveErrors = Math.min(this.consecutiveErrors + 1, 10);
          if (this.consecutiveErrors === 1 || this.consecutiveErrors % 5 === 0) {
            console.error(`[VISION LOOP] Frame request failed (${this.consecutiveErrors} consecutive): ${yoloResult?.error || 'unknown YOLO error'}`);
          }
        }
      }
    } catch (err) {
      this.consecutiveErrors = Math.min(this.consecutiveErrors + 1, 10);
    } finally {
      if (tempPhotoUri && Platform.OS !== 'web' && typeof FileSystem.deleteAsync === 'function') {
        FileSystem.deleteAsync(tempPhotoUri, { idempotent: true }).catch(() => { });
      }
      base64Image = null;
      tempPhotoUri = null;
      this.isRequestInFlight = false;
      this.abortController = null;

      const totalElapsed = Date.now() - this.lastFrameStartTime;
      let nextDelay = Math.max(this.targetIntervalMs - totalElapsed, 40);

      if (this.consecutiveErrors > 2) {
        nextDelay = Math.min(nextDelay * (this.consecutiveErrors - 1), 2000);
      }

      if (this.isRunning) {
        this.scheduleNextFrame(nextDelay);
      }
    }
  }

  /**
   * Bounded continuous OCR tick for READ mode:
   * - Single-flight protected
   * - Rechecks stationary frames after 1.2s on the phone or 2.5s on the server
   * - Deduplicates spoken announcements across a 9s cooldown
   */
  private async runContinuousOcrTick(currentSession: number) {
    const store = useNavidoorStore.getState();
    const revision = this.zoomRevision;
    const shouldDiscard = () => {
      if (revision !== this.zoomRevision) return true;
      const current = useNavidoorStore.getState();
      return !this.isRunning || this.sessionId !== currentSession ||
        current.activeMode !== 'read' || current.isReadingAloud || current.isOcrScanning ||
        current.isDocumentReaderOpen || current.phoneOcr !== store.phoneOcr ||
        current.activeLanguageCode !== store.activeLanguageCode;
    };
    this.isRequestInFlight = true;
    const source = String(store.phoneOcr) + '/' + store.activeLanguageCode;
    if (this.readingSource !== source) {
      this.clearPendingRead();
      this.readingSource = source;
      this.lastOcrSignature = null;
      this.liveReading = new LiveReading();
      this.pacing = new ScanPacing();
      this.ocrDedup.reset();
    }
    const started = Date.now();
    let outcome: 'text' | 'quiet' | 'error' | 'skip' = 'error';
    let cleanupFn: (() => Promise<void>) | undefined;

    try {
      const captured = await this.captureFrameBase64(OCR_CAPTURE.glance);
      cleanupFn = captured?.cleanup;
      const base64 = captured?.base64;

      if (shouldDiscard()) {
        return;
      }

      if (base64) {
        const nextSig = computeFrameSignature(base64);
        const changed = isFrameSignificantlyDifferent(this.lastOcrSignature, nextSig);
        const sinceSkip = Date.now() - this.lastOcrSkippedAt;

        if (!changed && sinceSkip < (store.phoneOcr ? 650 : 1200)) {
          outcome = 'skip';
          return;
        }

        this.abortController = new AbortController();

        const ocrResult = await ocrVisionService.analyzeFrame(
          base64,
          store.activeLanguageCode || 'en',
          'glance',
          undefined,
          false,
          this.abortController.signal,
          true, store.phoneOcr
        );

        if (shouldDiscard()) {
          return;
        }

        if (ocrResult?.busy || ocrResult?.cancelled) {
          return;
        }

        if (ocrResult?.starting) return;

        if (ocrResult && ocrResult.success) {
          this.lastOcrSignature = nextSig;
          this.lastOcrSkippedAt = Date.now();
          outcome = 'quiet';
          const latest = useNavidoorStore.getState();
          const lines = ocrResult.lines || [];
          const confidence = ocrResult.recognitionConfidence ?? (lines.length
            ? lines.reduce((sum, line) => sum + line.confidence, 0) / lines.length : undefined);
          const decision = this.liveReading.observe(ocrResult.text, latest.activeReadText, confidence, Date.now(), store.phoneOcr);
          if (decision === 'hold') {
            // Request confirmation promptly, even if the camera stayed still.
            this.lastOcrSignature = null;
            if (ocrResult.text) outcome = 'text';
            return;
          }
          if (decision === 'guide') {
            this.clearPendingRead();
            const hint = 'No clear text. Center the words, hold steady, or try zoom.';
            this.ocrDedup.reset();
            latest.clearOcrResults();
            useNavidoorStore.setState({ lastAnnouncement: hint });
            if (latest.voiceState === 'idle') latest.speak(hint, false, true);
            return;
          }
          if (decision === 'show') {
            outcome = 'text';
            const announcement = ocrResult.text;
            const sentences = splitIntoReadableChunks(ocrResult.text, ocrResult.lines || []);
            useNavidoorStore.setState({
              ocrLines: ocrResult.lines || [],
              ocrSentences: sentences.length > 0 ? sentences : [announcement],
              ocrSentenceIndex: 0,
              detectedOcrCategory: ocrResult.category,
              ocrStructuredData: ocrResult.structuredData,
              ocrLanguageInfo: ocrResult.languageInfo || null,
              activeReadText: ocrResult.text,
              currentInsight: { id: `ocr-live-${Date.now()}`, text: announcement, type: 'info' },
            });
            this.queueRead(announcement, currentSession, source);
          }
        }
      }
    } catch {
      outcome = 'error';
    } finally {
      if (cleanupFn) {
        await cleanupFn().catch(() => {});
      }
      // A stopped session must never clear a newer session's controller.
      if (this.isRunning && this.sessionId === currentSession) {
        this.isRequestInFlight = false;
        this.abortController = null;
        const delay = this.pacing.next(store.phoneOcr, Date.now() - started, outcome);
        if (outcome === 'error' && this.pacing.snapshot().consecutiveErrors === 3 && !shouldDiscard()) {
          const message = store.phoneOcr ? 'Phone reader unavailable. Check reader status.'
            : 'Reading service unavailable. Check the server or select offline reading on Android.';
          if (useNavidoorStore.getState().voiceState === 'idle') store.speak(message, false);
        }
        this.scheduleNextFrame(delay);
      }
    }
  }

  /**
   * Handles detection response: updates temporal tracker, UI objects, and coordinates speech
   */
  private handleDetectionsResult(result: YoloAnalysisResult, isForcedScan: boolean = false) {
    const rawDetections = (result.detections || []) as any[];
    const now = Date.now();

    // 1. Update temporal object tracker
    const activeTracks = this.tracker.update(rawDetections, now);
    const confirmedTracks = this.tracker.getConfirmedTracks();

    // 2. Map only the single highest-focus confirmed track to UI objects
    const prioritizedTracks = this.announcementManager.sortByFocusAndRisk(confirmedTracks);

    const mappedObjects = prioritizedTracks.slice(0, 1).map((t: TrackedObject) => ({
      id: t.trackId,
      classId: t.classId,
      label: t.classLabel,
      emojiIcon: this.getEmojiForClass(t.classLabel),
      category: this.getCategoryForClass(t.classLabel),
      confidence: t.confidence,
      distanceMeters: t.distanceMeters,
      direction: t.zone.toLowerCase() as any,
      xRatio: t.normalizedBbox[0],
      yRatio: t.normalizedBbox[1],
      x2Ratio: t.normalizedBbox[2],
      y2Ratio: t.normalizedBbox[3],
      isHazard: t.riskLevel === 'CRITICAL' || t.riskLevel === 'WARNING',
    }));

    // 3. Always update store visual indicators
    const visionSnapshot = {
      capturedAt: now,
      objects: rawDetections.map((detection: any) => {
        const bbox = detection.normalized_bbox || detection.bbox || [0, 0, 1, 1];
        const centerX = (Number(bbox[0]) + Number(bbox[2])) / 2;
        return {
          label: detection.class || detection.label || 'object',
          confidence: Number(detection.confidence) || 0,
          bbox,
          position: centerX < 0.4 ? 'left' : centerX > 0.6 ? 'right' : 'center',
          distanceMeters: Number(detection.distance_meters ?? detection.distanceMeters) || null,
        };
      }),
      guidance: result.voice_guidance || '',
      pathState: result.safe_path?.path_state || 'UNKNOWN',
      visibilityIssue: result.safe_path?.scene_metrics?.visibility_issue || null,
    };
    console.log(`[VISION] Latest snapshot updated: objects=${visionSnapshot.objects.length} labels=${visionSnapshot.objects.map((o: any) => o.label).join(',') || '<none>'} path=${visionSnapshot.pathState}`);
    useNavidoorStore.setState({ detectedObjects: mappedObjects, visionSnapshot });

    // 4. Centralized Announcement & Prioritized Speech Coordination
    this.coordinateVisionSpeech(confirmedTracks, result, isForcedScan, now);
  }

  /**
   * Centralized audio guidance and hazard alert coordinator
   */
  private coordinateVisionSpeech(
    confirmedTracks: TrackedObject[],
    rawResult: YoloAnalysisResult,
    isForcedScan: boolean,
    now: number
  ) {
    const store = useNavidoorStore.getState();

    const pathState = rawResult.safe_path?.path_state || 'UNKNOWN';
    const isFlatSurface = Boolean(rawResult.safe_path?.scene_metrics?.is_flat_surface);
    const visibilityIssue = rawResult.safe_path?.scene_metrics?.visibility_issue || null;

    // Forced scan on demand
    if (isForcedScan) {
      let scanText = '';
      if (confirmedTracks.length > 0) {
        const primary = confirmedTracks[0];
        scanText = this.announcementManager.formatGuidance(primary, 'INFO', store.activeLanguageCode || 'en');
      } else if (pathState === 'PATH_OBSTRUCTED') {
        scanText = isFlatSurface
          ? this.announcementManager.getSurfaceMessage(store.activeLanguageCode || 'en')
          : this.announcementManager.getObstacleMessage(store.activeLanguageCode || 'en');
      } else if (pathState === 'VISIBILITY_REDUCED') {
        scanText = this.announcementManager.getVisibilityMessage(store.activeLanguageCode || 'en', visibilityIssue);
      } else if (pathState === 'PATH_CLEAR') {
        scanText = this.announcementManager.getClearPathMessage(store.activeLanguageCode || 'en');
      } else {
        scanText = this.announcementManager.getUnknownMessage(store.activeLanguageCode || 'en');
      }
      this.speechQueue.enqueue(scanText, 'INFO', { interrupt: true });
      return;
    }

    // Centralized Announcement Manager Decision
    const decision = this.announcementManager.evaluate(
      confirmedTracks,
      store.activeLanguageCode || 'en',
      now,
      pathState,
      isFlatSurface,
      visibilityIssue
    );

    if (!decision.shouldAnnounce || !decision.text) {
      return;
    }

    // Tactile Obstacle Beep
    if (decision.priority === 'CRITICAL') {
      if (now - this.lastBeepTime > 800) {
        this.lastBeepTime = now;
        try { playObstacleBeep(880, 120); } catch (e) { }
      }
    } else if (decision.priority === 'WARNING') {
      if (now - this.lastBeepTime > 1500) {
        this.lastBeepTime = now;
        try { playObstacleBeep(600, 100); } catch (e) { }
      }
    }

    // Enqueue in prioritized speech queue
    this.speechQueue.enqueue(decision.text, decision.priority, {
      trackId: decision.trackId,
      interrupt: decision.interrupt,
    });
  }

  async forceScan() {
    if (!this.isPerceptionNeeded()) {
      console.log('[ContinuousVisionManager] Force scan ignored: perception not currently needed or profile setup is active.');
      return;
    }
    const store = useNavidoorStore.getState();
    if (store.activeMode !== 'read' && !store.isDetectionActive) {
      store.toggleDetection();
      this.start();
    }
    if (!this.isRunning) {
      this.start();
    }
    if (store.activeMode === 'read') {
      this.lastOcrSignature = null;
      this.ocrDedup.reset();
      this.pacing = new ScanPacing();
    }
    this.processSingleTick();
  }

  private getEmojiForClass(cls: string = ''): string {
    const c = cls.toLowerCase();
    if (c.includes('person')) return '🚶';
    if (c.includes('car') || c.includes('bus') || c.includes('truck')) return '🚌';
    if (c.includes('chair') || c.includes('couch') || c.includes('sofa')) return '🪑';
    if (c.includes('bottle') || c.includes('medicine') || c.includes('cup')) return '💊';
    if (c.includes('dog') || c.includes('cat')) return '🐕';
    if (c.includes('door')) return '🚪';
    if (c.includes('tv') || c.includes('laptop') || c.includes('cell')) return '📱';
    return '📦';
  }

  private getCategoryForClass(cls: string = ''): 'obstacle' | 'person' | 'door' | 'text' | 'sign' | 'furniture' | 'hazard' {
    const c = cls.toLowerCase();
    if (c.includes('person')) return 'person';
    if (c.includes('door')) return 'door';
    if (c.includes('chair') || c.includes('couch') || c.includes('table')) return 'furniture';
    if (c.includes('car') || c.includes('bus') || c.includes('truck')) return 'hazard';
    return 'obstacle';
  }

  destroy() {
    this.stop();
    if (this.appStateSubscription && typeof this.appStateSubscription.remove === 'function') {
      this.appStateSubscription.remove();
    }
    this.persistentCanvas = null;
  }
}

export const continuousVisionManager = new ContinuousVisionManager();
