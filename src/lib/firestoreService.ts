import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import {
  LeadDocument,
  LeadMessageDocument,
  assertValidId,
  sanitizeLeadCreatePayload,
  sanitizeLeadMessagePayload,
} from './firestoreValidation';
import type { LeadStatus, McmvTier } from './mcmv';

export const CLAIM_SLA_MS = 5 * 60 * 1000;

export function generateClientLeadId(): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  return `lead_${raw.slice(0, 24)}`;
}

export async function createPublicQualifiedLead(
  leadId: string,
  input: {
    ownerId: string;
    buyerName: string;
    buyerPhone: string;
    buyerEmail: string;
    city: string;
    stateUf: string;
    monthlyIncome: number;
    fgtsBalance: number;
    downPayment: number;
    hasDependents: boolean;
    firstProperty: boolean;
    formalEmployment3Years: boolean;
    mcmvTier: McmvTier;
    estimatedSubsidy: number;
    maxPropertyValue: number;
    estimatedInstallment: number;
    qualificationScore: number;
    aiSummary: string;
    interestedDevelopment: string;
    consentAccepted: boolean;
  }
): Promise<{ leadId: string; alreadyRecorded: boolean }> {
  const cleanLeadId = assertValidId(leadId, 'leadId');
  const sanitized = sanitizeLeadCreatePayload(input);
  const path = `leads/${cleanLeadId}`;

  try {
    await setDoc(doc(db, 'leads', cleanLeadId), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { leadId: cleanLeadId, alreadyRecorded: false };
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    // If a prior retry actually succeeded on the server, avoid creating a duplicate
    if (code === 'already-exists') {
      return { leadId: cleanLeadId, alreadyRecorded: true };
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function sendLeadMessage(input: {
  leadId: string;
  leadOwnerId: string;
  assignedBrokerId: string;
  senderId: string;
  senderName: string;
  senderRole: 'buyer' | 'broker' | 'agent';
  text: string;
}): Promise<void> {
  const sanitized = sanitizeLeadMessagePayload(input);
  const path = `leads/${sanitized.leadId}/messages`;
  try {
    await addDoc(collection(db, 'leads', sanitized.leadId, 'messages'), {
      ...sanitized,
      createdAt: serverTimestamp(),
    });
    if (sanitized.senderRole === 'broker') {
      await updateDoc(doc(db, 'leads', sanitized.leadId), {
        brokerResponded: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function claimLeadAsBroker(input: {
  leadId: string;
  brokerUid: string;
  brokerName: string;
}): Promise<void> {
  const leadId = assertValidId(input.leadId, 'leadId');
  const brokerUid = assertValidId(input.brokerUid, 'brokerUid');
  const brokerName = input.brokerName.trim().slice(0, 100) || 'Corretor Credenciado';
  const path = `leads/${leadId}`;
  const leadRef = doc(db, 'leads', leadId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(leadRef);
      if (!snap.exists()) {
        throw new Error('Lead não encontrado.');
      }
      const data = snap.data() as Omit<LeadDocument, 'id'>;
      if (data.status !== 'novo' || data.assignedBrokerId !== '') {
        throw new Error(
          'Este lead já foi assumido por outro corretor neste momento.'
        );
      }

      tx.update(leadRef, {
        assignedBrokerId: brokerUid,
        assignedBrokerName: brokerName,
        status: 'em_atendimento',
        claimedAt: serverTimestamp(),
        brokerResponded: false,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('já foi assumido por outro corretor')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function releaseExpiredLeadToQueue(leadId: string): Promise<boolean> {
  const cleanLeadId = assertValidId(leadId, 'leadId');
  const path = `leads/${cleanLeadId}`;
  const leadRef = doc(db, 'leads', cleanLeadId);

  try {
    let released = false;
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(leadRef);
      if (!snap.exists()) return;
      const data = snap.data() as Omit<LeadDocument, 'id'>;
      if (
        data.status !== 'em_atendimento' ||
        data.brokerResponded ||
        !data.claimedAt
      ) {
        return;
      }
      const claimedMs = data.claimedAt.toMillis();
      if (Date.now() - claimedMs < CLAIM_SLA_MS) {
        return;
      }

      tx.update(leadRef, {
        assignedBrokerId: '',
        assignedBrokerName: '',
        status: 'novo',
        claimedAt: null,
        requeuedCount: (Number(data.requeuedCount) || 0) + 1,
        updatedAt: serverTimestamp(),
      });
      released = true;
    });
    return released;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLeadStatusAndSchedule(input: {
  leadId: string;
  status: LeadStatus;
  scheduledVisitAt: string;
}): Promise<void> {
  const leadId = assertValidId(input.leadId, 'leadId');
  const path = `leads/${leadId}`;
  try {
    await updateDoc(doc(db, 'leads', leadId), {
      status: input.status,
      scheduledVisitAt: (input.scheduledVisitAt || '').trim().slice(0, 60),
      brokerResponded: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertBrokerProfile(input: {
  uid: string;
  name: string;
  creci: string;
  city: string;
  specialty: string;
  isOnline: boolean;
  isNew: boolean;
}): Promise<void> {
  const uid = assertValidId(input.uid, 'uid');
  const path = `brokers/${uid}`;
  try {
    if (input.isNew) {
      await setDoc(doc(db, 'brokers', uid), {
        uid,
        name: input.name.trim().slice(0, 100),
        creci: input.creci.trim().slice(0, 30),
        city: input.city.trim().slice(0, 80),
        specialty: input.specialty.trim().slice(0, 120),
        isOnline: input.isOnline,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'brokers', uid), {
        city: input.city.trim().slice(0, 80),
        specialty: input.specialty.trim().slice(0, 120),
        isOnline: input.isOnline,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function sortLeadsDesc(rows: LeadDocument[]): LeadDocument[] {
  return [...rows].sort((a, b) => {
    const aMs = a.updatedAt?.toMillis?.() ?? 0;
    const bMs = b.updatedAt?.toMillis?.() ?? 0;
    return bMs - aMs;
  });
}

export function subscribeBuyerLeads(
  ownerId: string,
  onData: (leads: LeadDocument[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const cleanUid = assertValidId(ownerId, 'ownerId');
  const path = 'leads';
  const q = query(collection(db, path), where('ownerId', '==', cleanUid));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LeadDocument, 'id'>),
      }));
      onData(sortLeadsDesc(rows));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeBrokerLeads(
  isAdmin: boolean,
  brokerUid: string,
  onData: (leads: LeadDocument[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'leads';
  const q = isAdmin
    ? query(collection(db, path), orderBy('updatedAt', 'desc'))
    : query(
        collection(db, path),
        where('assignedBrokerId', '==', assertValidId(brokerUid, 'brokerUid'))
      );

  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LeadDocument, 'id'>),
      }));
      onData(sortLeadsDesc(rows));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeLeadMessages(
  leadId: string,
  onData: (messages: LeadMessageDocument[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const cleanLeadId = assertValidId(leadId, 'leadId');
  const path = `leads/${cleanLeadId}/messages`;
  const q = query(
    collection(db, 'leads', cleanLeadId, 'messages'),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LeadMessageDocument, 'id'>),
      }));
      onData(rows);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}
