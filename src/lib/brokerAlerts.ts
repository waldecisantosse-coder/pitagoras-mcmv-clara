import type { LeadDocument } from './firestoreValidation';
import { formatBRL } from './mcmv';

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

export function getNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return await Notification.requestPermission();
}

export function playLeadAlertChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(880, now, 0.16);
    playTone(1174.66, now + 0.14, 0.24);

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio context errors when blocked by autoplay policy
  }
}

export async function showBrokerLeadNotification(
  lead: LeadDocument,
  onSelectLead?: (leadId: string) => void
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const isRequeued = (lead.requeuedCount || 0) > 0;
  const title = isRequeued
    ? `Lead devolvido à fila: ${lead.buyerName}`
    : `Novo lead qualificado: ${lead.buyerName}`;
  const region = lead.city
    ? `${lead.city}${lead.stateUf ? `/${lead.stateUf}` : ''}`
    : 'Região não informada';
  const body = `${lead.mcmvTier} · Renda aprox. ${formatBRL(
    lead.monthlyIncome
  )} · ${region}`;

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `lead-${lead.id}-${lead.requeuedCount || 0}`,
  };

  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Fallback to standard Notification API below
  }

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      onSelectLead?.(lead.id);
      notification.close();
    };
  } catch {
    // Ignore if blocked in restricted context
  }
}
