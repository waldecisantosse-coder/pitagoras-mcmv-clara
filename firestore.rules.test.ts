/**
 * Adversarial "Dirty Dozen" Firestore Rules Verification Spec
 * Maps each payload in security_spec.md to its expected PERMISSION_DENIED outcome
 * against the deployed rules in firestore.rules.
 */
export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: {
    uid: string;
    email?: string;
    email_verified?: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const dirtyDozenPayloads: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Public Visitor Attempts Lead Read',
    operation: 'get',
    path: '/leads/lead_1',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Public Visitor Attempts Queue Scraping',
    operation: 'list',
    path: '/leads',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    operation: 'list',
    path: '/leads',
    auth: { uid: 'spoof_uid', email: 'waldecisantose@gmail.com', email_verified: false },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Self-Assigned Admin Role',
    operation: 'create',
    path: '/users/buyer_1',
    auth: { uid: 'buyer_1', email: 'buyer1@example.com', email_verified: true },
    payload: { uid: 'buyer_1', displayName: 'Buyer One', role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection on Public Lead',
    operation: 'create',
    path: '/leads/lead_shadow_2',
    auth: null,
    payload: { ownerId: 'public_web', buyerName: 'Buyer One', isVipApproved: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Missing Pitagoras Vendas Consent',
    operation: 'create',
    path: '/leads/lead_noconsent',
    auth: null,
    payload: { ownerId: 'public_web', buyerName: 'Buyer One', consentAccepted: false },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Pre-Assigned Broker Forgery on Create',
    operation: 'create',
    path: '/leads/lead_forged',
    auth: null,
    payload: { ownerId: 'public_web', status: 'em_atendimento', assignedBrokerId: 'broker_1' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Path ID Poisoning',
    operation: 'create',
    path: '/leads/bad$id!poison',
    auth: null,
    payload: { ownerId: 'public_web' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/leads/lead_ts_4',
    auth: null,
    payload: { ownerId: 'public_web', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Second Broker Overwrites Claimed Lead',
    operation: 'update',
    path: '/leads/lead_claimed',
    auth: { uid: 'broker_b', email: 'brokerb@example.com', email_verified: true },
    payload: { status: 'em_atendimento', assignedBrokerId: 'broker_b' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Premature 5-Minute SLA Steal',
    operation: 'update',
    path: '/leads/lead_claimed',
    auth: { uid: 'broker_b', email: 'brokerb@example.com', email_verified: true },
    payload: { status: 'novo', assignedBrokerId: '' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-Tenant Buyer Read',
    operation: 'get',
    path: '/leads/lead_b',
    auth: { uid: 'buyer_a', email: 'buyera@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
];
