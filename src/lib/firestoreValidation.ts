import { Timestamp } from 'firebase/firestore';
import type { LeadStatus, McmvTier } from './mcmv';

const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
const PHONE_PATTERN = /^[0-9+\-\s()]+$/;
const UF_PATTERN = /^[A-Z]{2}$/;

export interface LeadDocument {
  id: string;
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
  status: LeadStatus;
  assignedBrokerId: string;
  assignedBrokerName: string;
  scheduledVisitAt: string;
  claimedAt: Timestamp | null;
  brokerResponded: boolean;
  requeuedCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LeadMessageDocument {
  id: string;
  leadId: string;
  leadOwnerId: string;
  assignedBrokerId: string;
  senderId: string;
  senderName: string;
  senderRole: 'buyer' | 'broker' | 'agent';
  text: string;
  createdAt: Timestamp;
}

export function assertValidId(id: string, fieldName: string): string {
  const clean = id.trim();
  if (!clean || clean.length > 128 || !ID_PATTERN.test(clean)) {
    throw new Error(`Identificador inválido em ${fieldName}.`);
  }
  return clean;
}

export function sanitizeLeadCreatePayload(input: {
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
}) {
  const ownerId = assertValidId(input.ownerId, 'ownerId');
  const buyerName = input.buyerName.trim().slice(0, 100);
  if (buyerName.length < 2) {
    throw new Error('Informe seu nome completo (mínimo 2 caracteres).');
  }

  const buyerPhone = input.buyerPhone.trim().slice(0, 25);
  const digitsOnly = buyerPhone.replace(/\D/g, '');
  if (
    buyerPhone.length < 8 ||
    digitsOnly.length < 10 ||
    !PHONE_PATTERN.test(buyerPhone)
  ) {
    throw new Error(
      'Informe um WhatsApp válido com DDD (ex: (11) 99999-9999).'
    );
  }

  const rawEmail = (input.buyerEmail || '').trim().slice(0, 120);
  if (rawEmail.length > 0 && rawEmail.length < 5) {
    throw new Error('E-mail do comprador inválido.');
  }

  const city = (input.city || '').trim().slice(0, 80);
  const rawUf = (input.stateUf || '').trim().toUpperCase().slice(0, 2);
  const stateUf = UF_PATTERN.test(rawUf) ? rawUf : '';

  const monthlyIncome = Math.min(
    1000000,
    Math.max(0, Math.round(Number(input.monthlyIncome) || 0))
  );
  if (monthlyIncome <= 0) {
    throw new Error('Informe sua renda familiar aproximada (maior que R$ 0).');
  }

  if (!input.consentAccepted) {
    throw new Error(
      'Confirme ciência de que a Pitágoras Vendas usará os dados para responder à sua solicitação.'
    );
  }

  const clampNum = (val: number, max: number) =>
    Math.min(max, Math.max(0, Math.round(Number(val) || 0)));

  return {
    ownerId,
    buyerName,
    buyerPhone,
    buyerEmail: rawEmail,
    city,
    stateUf,
    monthlyIncome,
    fgtsBalance: clampNum(input.fgtsBalance, 5000000),
    downPayment: clampNum(input.downPayment, 5000000),
    hasDependents: Boolean(input.hasDependents),
    firstProperty: Boolean(input.firstProperty),
    formalEmployment3Years: Boolean(input.formalEmployment3Years),
    mcmvTier: input.mcmvTier,
    estimatedSubsidy: clampNum(input.estimatedSubsidy, 100000),
    maxPropertyValue: clampNum(input.maxPropertyValue, 1000000),
    estimatedInstallment: clampNum(input.estimatedInstallment, 50000),
    qualificationScore: Math.min(
      100,
      Math.max(0, Math.round(Number(input.qualificationScore) || 0))
    ),
    aiSummary: (input.aiSummary || '').trim().slice(0, 1200),
    interestedDevelopment: (input.interestedDevelopment || '').trim().slice(0, 120),
    consentAccepted: true,
    status: 'novo' as LeadStatus,
    assignedBrokerId: '',
    assignedBrokerName: '',
    scheduledVisitAt: '',
    claimedAt: null,
    brokerResponded: false,
    requeuedCount: 0,
  };
}

export function sanitizeLeadMessagePayload(input: {
  leadId: string;
  leadOwnerId: string;
  assignedBrokerId: string;
  senderId: string;
  senderName: string;
  senderRole: 'buyer' | 'broker' | 'agent';
  text: string;
}) {
  const leadId = assertValidId(input.leadId, 'leadId');
  const leadOwnerId = assertValidId(input.leadOwnerId, 'leadOwnerId');
  const senderId = assertValidId(input.senderId, 'senderId');
  const assignedBrokerId = input.assignedBrokerId
    ? assertValidId(input.assignedBrokerId, 'assignedBrokerId')
    : '';
  const senderName = input.senderName.trim().slice(0, 100) || 'Participante';
  const text = input.text.trim().slice(0, 2000);

  if (text.length < 1) {
    throw new Error('A mensagem não pode estar vazia.');
  }

  return {
    leadId,
    leadOwnerId,
    assignedBrokerId,
    senderId,
    senderName,
    senderRole: input.senderRole,
    text,
  };
}
