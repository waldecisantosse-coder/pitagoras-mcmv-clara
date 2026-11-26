import jardimHorizonteImg from '../assets/images/condo_jardim_horizonte_1795607395567.jpg';
import parqueAlvoradaImg from '../assets/images/condo_parque_alvorada_1795607396744.jpg';
import heroResidenceImg from '../assets/images/hero_mcmv_residence_1795607395861.jpg';

export type McmvTier = 'Faixa 1' | 'Faixa 2' | 'Faixa 3' | 'Acima da Faixa';

export type LeadStatus =
  | 'novo'
  | 'em_atendimento'
  | 'visita_agendada'
  | 'aprovado'
  | 'arquivado';

export interface QualificationInput {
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
  interestedDevelopment: string;
}

export interface EligibilityResult {
  mcmvTier: McmvTier;
  estimatedSubsidy: number;
  maxPropertyValue: number;
  estimatedInstallment: number;
  annualRatePercent: number;
  qualificationScore: number;
  tierCeiling: number;
}

export interface DevelopmentItem {
  id: string;
  name: string;
  city: string;
  stateUf: string;
  neighborhood: string;
  startingPrice: number;
  bedrooms: number;
  areaSqm: number;
  deliveryLabel: string;
  eligibleTiers: McmvTier[];
  highlights: string[];
  imageUrl: string;
}

export const CURATED_DEVELOPMENTS: DevelopmentItem[] = [
  {
    id: 'jardim-horizonte',
    name: 'Residencial Jardim Horizonte',
    city: 'Campinas',
    stateUf: 'SP',
    neighborhood: 'Parque Prado Sul',
    startingPrice: 238000,
    bedrooms: 2,
    areaSqm: 46,
    deliveryLabel: 'Entrega Dez/2026',
    eligibleTiers: ['Faixa 1', 'Faixa 2', 'Faixa 3'],
    highlights: ['Varanda privativa', 'Portaria 24h', 'Entrada parcelada em 48x'],
    imageUrl: jardimHorizonteImg,
  },
  {
    id: 'parque-alvorada',
    name: 'Condomínio Parque Alvorada',
    city: 'São Paulo',
    stateUf: 'SP',
    neighborhood: 'Vila Ema Leste',
    startingPrice: 312000,
    bedrooms: 2,
    areaSqm: 51,
    deliveryLabel: 'Pronto para Morar',
    eligibleTiers: ['Faixa 2', 'Faixa 3'],
    highlights: ['Piscina e deck', 'A 600m do metrô', 'Aceita FGTS na entrada'],
    imageUrl: parqueAlvoradaImg,
  },
  {
    id: 'jardim-tropical',
    name: 'Edifício Jardim Tropical',
    city: 'Belo Horizonte',
    stateUf: 'MG',
    neighborhood: 'Pampulha Nova',
    startingPrice: 279000,
    bedrooms: 2,
    areaSqm: 48,
    deliveryLabel: 'Obras Avançadas',
    eligibleTiers: ['Faixa 1', 'Faixa 2', 'Faixa 3'],
    highlights: ['Bosque arborizado', 'Espaço gourmet', 'Documentação gratuita'],
    imageUrl: heroResidenceImg,
  },
];

export function calculateMcmvEligibility(input: {
  monthlyIncome: number;
  fgtsBalance: number;
  downPayment: number;
  hasDependents: boolean;
  firstProperty: boolean;
  formalEmployment3Years: boolean;
  buyerName?: string;
  buyerPhone?: string;
  city?: string;
}): EligibilityResult {
  const income = Math.max(0, Number(input.monthlyIncome) || 0);
  const fgts = Math.max(0, Number(input.fgtsBalance) || 0);
  const downPayment = Math.max(0, Number(input.downPayment) || 0);

  let mcmvTier: McmvTier = 'Faixa 1';
  let baseAnnualRate = 4.25;
  let tierCeiling = 264000;
  let estimatedSubsidy = 0;

  if (income <= 2850) {
    mcmvTier = 'Faixa 1';
    baseAnnualRate = 4.25;
    tierCeiling = 264000;
    if (input.firstProperty) {
      const incomeFactor = Math.max(0, 1 - income / 3200);
      const dependentBonus = input.hasDependents ? 14000 : 4000;
      estimatedSubsidy = Math.min(55000, Math.round(24000 + incomeFactor * 22000 + dependentBonus));
    }
  } else if (income <= 4700) {
    mcmvTier = 'Faixa 2';
    baseAnnualRate = income <= 3600 ? 5.25 : 6.75;
    tierCeiling = 264000;
    if (input.firstProperty) {
      const progress = (income - 2850) / (4700 - 2850);
      const baseSub = Math.round(32000 * (1 - progress * 0.72));
      const dependentBonus = input.hasDependents ? 11000 : 0;
      estimatedSubsidy = Math.min(55000, Math.max(2500, baseSub + dependentBonus));
    }
  } else if (income <= 8600) {
    mcmvTier = 'Faixa 3';
    baseAnnualRate = 7.95;
    tierCeiling = 350000;
    estimatedSubsidy = 0;
  } else {
    mcmvTier = 'Acima da Faixa';
    baseAnnualRate = 10.49;
    tierCeiling = 650000;
    estimatedSubsidy = 0;
  }

  const fgtsRateDiscount = input.formalEmployment3Years && mcmvTier !== 'Acima da Faixa' ? 0.5 : 0;
  const annualRatePercent = Number(Math.max(3.75, baseAnnualRate - fgtsRateDiscount).toFixed(2));
  const monthlyRate = annualRatePercent / 100 / 12;
  const months = 360;

  const maxInstallment = Math.round(income * 0.3);
  const pvFactor =
    monthlyRate > 0 ? (1 - Math.pow(1 + monthlyRate, -months)) / monthlyRate : months;
  const financingCapacity = Math.round(maxInstallment * pvFactor);

  const usableFgts = input.firstProperty ? fgts : 0;
  const totalBuyingPower = financingCapacity + estimatedSubsidy + usableFgts + downPayment;
  const maxPropertyValue = Math.min(tierCeiling, Math.max(0, Math.round(totalBuyingPower)));

  // Score calculation (0-100)
  let score = 20;
  if (income >= 1800 && income <= 8600) score += 30;
  else if (income > 8600) score += 22;
  else if (income > 0) score += 15;

  if (input.firstProperty) score += 15;
  if (usableFgts + downPayment >= 15000) score += 15;
  else if (usableFgts + downPayment > 0) score += 8;
  if (input.formalEmployment3Years) score += 8;
  if (input.hasDependents) score += 4;
  if ((input.buyerName || '').trim().length >= 2 && (input.buyerPhone || '').trim().length >= 8) {
    score += 8;
  }

  return {
    mcmvTier,
    estimatedSubsidy,
    maxPropertyValue,
    estimatedInstallment: maxInstallment,
    annualRatePercent,
    qualificationScore: Math.min(100, Math.max(0, score)),
    tierCeiling,
  };
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export const STATUS_LABELS: Record<LeadStatus, string> = {
  novo: 'Aguardando Corretor',
  em_atendimento: 'Em Atendimento',
  visita_agendada: 'Visita Agendada',
  aprovado: 'Crédito Aprovado',
  arquivado: 'Arquivado',
};
