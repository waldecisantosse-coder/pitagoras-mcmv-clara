import type { LeadDocument } from './firestoreValidation';
import { STATUS_LABELS } from './mcmv';

function sanitizeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Prevent CSV/Excel formula injection on untrusted user inputs
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  if (/[",\r\n;]/.test(escaped)) {
    return `"${escaped}"`;
  }
  return escaped;
}

function formatTimestampPtBr(lead: LeadDocument): string {
  const date = lead.createdAt?.toDate?.();
  if (!date) return '';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildLeadsCsvContent(leads: LeadDocument[]): string {
  const headers = [
    'ID',
    'Data de Cadastro',
    'Nome',
    'WhatsApp',
    'E-mail',
    'Região / Cidade',
    'UF',
    'Empreendimento de Interesse',
    'Renda Aproximada (R$)',
    'FGTS (R$)',
    'Entrada Adicional (R$)',
    'Faixa MCMV',
    'Subsídio Estimado (R$)',
    'Imóvel Estimado até (R$)',
    'Parcela Estimada (R$)',
    'Score',
    'Status',
    'Corretor Responsável',
    'Visita Agendada',
    'Resumo da Qualificação',
  ];

  const rows = leads.map((lead) => [
    lead.id,
    formatTimestampPtBr(lead),
    lead.buyerName,
    lead.buyerPhone,
    lead.buyerEmail || '',
    lead.city || '',
    lead.stateUf || '',
    lead.interestedDevelopment || '',
    lead.monthlyIncome,
    lead.fgtsBalance,
    lead.downPayment,
    lead.mcmvTier,
    lead.estimatedSubsidy,
    lead.maxPropertyValue,
    lead.estimatedInstallment,
    lead.qualificationScore,
    STATUS_LABELS[lead.status] || lead.status,
    lead.assignedBrokerName || '',
    lead.scheduledVisitAt || '',
    lead.aiSummary || '',
  ]);

  const lines = [headers, ...rows].map((row) =>
    row.map((cell) => sanitizeCsvCell(cell)).join(',')
  );

  // UTF-8 BOM ensures Excel opens Portuguese accents properly
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadLeadsCsv(leads: LeadDocument[]): number {
  if (leads.length === 0) return 0;

  const csvContent = buildLeadsCsvContent(leads);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const today = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `leads-mcmv-pitagoras-${today}.csv`);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return leads.length;
}
