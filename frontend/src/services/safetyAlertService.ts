/**
 * Frontend Safety & Telegram Emergency API Client
 *
 * Talks exclusively to NAVIDOOR's Express backend.
 * Telegram Bot tokens and secrets NEVER exist in the frontend bundle.
 */

import { discoverBackendUrl, getBackendUrl } from './voiceAssistantBackend';
import type { EmergencyContact, MedicalProfileInfo, SosDeliverySummary, SosTriggerSource } from '../types';

export interface TelegramPublicStatus {
  configured: boolean;
  botUsername: string | null;
  mode: string;
  pollingActive: boolean;
  webhookSecretConfigured?: boolean;
}

export interface TelegramLinkTokenResponse {
  success: boolean;
  configured?: boolean;
  botUsername?: string;
  contactId?: string;
  deepLink?: string;
  expiresAt?: string;
  code?: string;
  error?: string;
}

async function resolveBaseUrl(): Promise<string> {
  try {
    if (typeof discoverBackendUrl === 'function') {
      return await discoverBackendUrl();
    }
  } catch {}
  try {
    if (typeof getBackendUrl === 'function') {
      return getBackendUrl();
    }
  } catch {}
  return 'http://localhost:5001';
}

async function requestJson<T>(path: string, options: RequestInit = {}, timeoutMs = 8000): Promise<T> {
  const baseUrl = await resolveBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok && typeof data === 'object' && data !== null) {
      return { success: false, ...data } as T;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTelegramStatus(): Promise<TelegramPublicStatus> {
  try {
    const data = await requestJson<{ success: boolean } & Partial<TelegramPublicStatus>>('/api/telegram/status', {}, 5000);
    return {
      configured: Boolean(data?.configured),
      botUsername: data?.botUsername || null,
      mode: data?.mode || 'disabled',
      pollingActive: Boolean(data?.pollingActive),
      webhookSecretConfigured: Boolean(data?.webhookSecretConfigured),
    };
  } catch {
    return { configured: false, botUsername: null, mode: 'offline', pollingActive: false };
  }
}

export async function requestTelegramLinkToken(payload: {
  phone: string;
  userName?: string;
  contactId: string;
  contactName?: string;
  contactPhone?: string;
  contactRelation?: string;
}): Promise<TelegramLinkTokenResponse> {
  try {
    return await requestJson<TelegramLinkTokenResponse>('/api/telegram/link-token', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    return { success: false, error: 'Unable to reach NAVIDOOR backend server. Check your connection.' };
  }
}

export async function fetchEmergencyContactsRemote(phone: string): Promise<EmergencyContact[] | null> {
  if (!phone) return null;
  try {
    const data = await requestJson<{ success: boolean; contacts?: EmergencyContact[] }>(
      `/api/emergency-contacts?phone=${encodeURIComponent(phone)}`,
      {},
      6000
    );
    return Array.isArray(data?.contacts) ? data.contacts : null;
  } catch {
    return null;
  }
}

export async function sendTelegramTestAlert(payload: {
  phone: string;
  userName?: string;
  contactId?: string;
}): Promise<{ success: boolean; sentCount?: number; failedCount?: number; error?: string; code?: string }> {
  try {
    return await requestJson('/api/telegram/test-alert', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    return { success: false, error: 'Unable to reach backend server to send test alert.' };
  }
}

export async function dispatchSosAlertRemote(payload: {
  clientEventId: string;
  phone: string;
  userName?: string;
  triggerSource: SosTriggerSource;
  context?: string;
  destination?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  address?: string;
  timestamp: string;
  medicalProfile?: MedicalProfileInfo;
}): Promise<{
  success: boolean;
  deduplicated?: boolean;
  alert?: { id: string; status: string };
  delivery?: SosDeliverySummary;
  telegramConfigured?: boolean;
  linkedContactCount?: number;
  error?: string;
}> {
  try {
    return await requestJson('/api/sos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 10000);
  } catch {
    return {
      success: false,
      delivery: { status: 'offline', error: 'Backend unreachable. Use WhatsApp fallback or call 112.' },
      error: 'offline',
    };
  }
}

export async function sendSosLocationUpdateRemote(
  alertId: string,
  payload: {
    phone?: string;
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string | null;
    speed?: number | null;
    force?: boolean;
  }
): Promise<{ success: boolean; mapsUrl?: string; updatedChats?: number; throttledChats?: number }> {
  try {
    return await requestJson(`/api/sos/${encodeURIComponent(alertId)}/location`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 7000);
  } catch {
    return { success: false };
  }
}

export async function resolveSosAlertRemote(
  alertId: string,
  reason: 'cancelled' | 'false_alarm' | 'resolved' = 'cancelled'
): Promise<{ success: boolean; deduplicated?: boolean; notifiedChats?: number }> {
  try {
    return await requestJson(`/api/sos/${encodeURIComponent(alertId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }, 7000);
  } catch {
    return { success: false };
  }
}

export async function sendMedicineReminderTelegramAlert(payload: {
  phone: string;
  userName?: string;
  medicationId: string;
  medicationName: string;
  dosage?: string;
  instructions?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  eventType?: 'due' | 'missed';
}): Promise<{ success: boolean; deduplicated?: boolean; sentCount?: number }> {
  try {
    return await requestJson('/api/medicines/reminder-alert', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 6000);
  } catch {
    return { success: false };
  }
}
