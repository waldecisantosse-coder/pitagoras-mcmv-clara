import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarCheck,
  Check,
  Clock,
  Download,
  Loader2,
  Lock,
  Search,
  Send,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  CLAIM_SLA_MS,
  claimLeadAsBroker,
  releaseExpiredLeadToQueue,
  sendLeadMessage,
  subscribeBrokerLeads,
  subscribeLeadMessages,
  updateLeadStatusAndSchedule,
} from '../lib/firestoreService';
import {
  LeadDocument,
  LeadMessageDocument,
} from '../lib/firestoreValidation';
import {
  BrowserNotificationPermission,
  getNotificationPermission,
  playLeadAlertChime,
  requestBrowserNotificationPermission,
  showBrokerLeadNotification,
} from '../lib/brokerAlerts';
import { LeadsDailyChart } from './LeadsDailyChart';
import { downloadLeadsCsv } from '../lib/csvExport';
import { LeadStatus, McmvTier, STATUS_LABELS, formatBRL } from '../lib/mcmv';

interface BrokerDashboardProps {
  onBackToBuyer: () => void;
}

const STATUS_FILTER_OPTIONS: Array<{ value: 'all' | LeadStatus; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'novo', label: 'Novos' },
  { value: 'em_atendimento', label: 'Em Atendimento' },
  { value: 'visita_agendada', label: 'Visitas' },
  { value: 'aprovado', label: 'Aprovados' },
];

const TIER_FILTER_OPTIONS: Array<'all' | McmvTier> = [
  'all',
  'Faixa 1',
  'Faixa 2',
  'Faixa 3',
  'Acima da Faixa',
];

function formatRemainingSla(claimedAtMs: number | undefined, nowMs: number): string | null {
  if (!claimedAtMs) return null;
  const remaining = CLAIM_SLA_MS - (nowMs - claimedAtMs);
  if (remaining <= 0) return 'Devolvendo à fila...';
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function BrokerDashboard({ onBackToBuyer }: BrokerDashboardProps) {
  const {
    user,
    authReady,
    isAdmin,
    isBroker,
    serverVerifiedBroker,
    serverAuthChecking,
    serverAuthError,
    signingIn,
    signInWithGoogle,
    signOutUser,
  } = useAuth();

  const [leads, setLeads] = useState<LeadDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [tierFilter, setTierFilter] = useState<'all' | McmvTier>('all');

  const [messages, setMessages] = useState<LeadMessageDocument[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [visitDateInput, setVisitDateInput] = useState('');
  const [statusInput, setStatusInput] = useState<LeadStatus>('em_atendimento');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [notifPermission, setNotifPermission] =
    useState<BrowserNotificationPermission>(() => getNotificationPermission());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mcmv_broker_sound') !== 'off';
    } catch {
      return true;
    }
  });
  const [incomingAlertLead, setIncomingAlertLead] =
    useState<LeadDocument | null>(null);
  const seenLeadStatusRef = useRef<Map<string, LeadStatus> | null>(null);
  const soundEnabledRef = useRef<boolean>(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const isAuthorizedBroker =
    Boolean(user?.emailVerified) &&
    serverVerifiedBroker &&
    (isAdmin || isBroker);

  useEffect(() => {
    if (!authReady || !isAuthorizedBroker) {
      setLeads([]);
      seenLeadStatusRef.current = null;
      setIncomingAlertLead(null);
      return;
    }

    setLoading(true);
    setLoadError(null);
    const unsub = subscribeBrokerLeads(
      isAdmin,
      user!.uid,
      (rows) => {
        setLeads(rows);
        setLoading(false);

        const prevMap = seenLeadStatusRef.current;
        const nextMap = new Map<string, LeadStatus>();
        for (const r of rows) {
          nextMap.set(r.id, r.status);
        }

        if (prevMap !== null) {
          const newlyQueued = rows.filter(
            (r) => r.status === 'novo' && prevMap.get(r.id) !== 'novo'
          );
          if (newlyQueued.length > 0) {
            const latest = newlyQueued[0];
            setIncomingAlertLead(latest);
            if (soundEnabledRef.current) {
              playLeadAlertChime();
            }
            void showBrokerLeadNotification(latest, (leadId) => {
              setSelectedLeadId(leadId);
              setIncomingAlertLead(null);
            });
          }
        }
        seenLeadStatusRef.current = nextMap;

        setSelectedLeadId((prev) => {
          if (prev && rows.some((r) => r.id === prev)) return prev;
          return rows[0]?.id ?? null;
        });
      },
      (err) => {
        setLoading(false);
        setLoadError(err.message);
      }
    );

    return () => unsub();
  }, [authReady, isAuthorizedBroker, isAdmin, user]);

  // 1-second timer for SLA countdown display + 15-second sweep returning unresponded >5m leads to queue
  useEffect(() => {
    if (!isAuthorizedBroker) return;
    const tick = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(tick);
  }, [isAuthorizedBroker]);

  useEffect(() => {
    if (!isAuthorizedBroker || leads.length === 0) return;

    const runSweep = () => {
      const now = Date.now();
      for (const lead of leads) {
        if (
          lead.status === 'em_atendimento' &&
          !lead.brokerResponded &&
          lead.claimedAt
        ) {
          const claimedMs = lead.claimedAt.toMillis();
          if (now - claimedMs >= CLAIM_SLA_MS) {
            void releaseExpiredLeadToQueue(lead.id).catch((err) => {
              console.error('Erro ao devolver lead expirado para a fila:', err);
            });
          }
        }
      }
    };

    runSweep();
    const sweepInterval = setInterval(runSweep, 15000);
    return () => clearInterval(sweepInterval);
  }, [isAuthorizedBroker, leads]);

  const filteredLeads = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (tierFilter !== 'all' && l.mcmvTier !== tierFilter) return false;
      if (!term) return true;
      return (
        l.buyerName.toLowerCase().includes(term) ||
        l.city.toLowerCase().includes(term) ||
        l.interestedDevelopment.toLowerCase().includes(term)
      );
    });
  }, [leads, searchTerm, statusFilter, tierFilter]);

  const activeLead =
    filteredLeads.find((l) => l.id === selectedLeadId) ||
    leads.find((l) => l.id === selectedLeadId) ||
    null;

  useEffect(() => {
    if (activeLead) {
      setStatusInput(activeLead.status);
      setVisitDateInput(activeLead.scheduledVisitAt || '');
      setActionError(null);
      setActionFeedback(null);
    }
  }, [activeLead?.id, activeLead?.status, activeLead?.scheduledVisitAt]);

  useEffect(() => {
    if (!activeLead || !isAuthorizedBroker) {
      setMessages([]);
      return;
    }

    const unsub = subscribeLeadMessages(
      activeLead.id,
      (rows) => setMessages(rows),
      (err) => setActionError(err.message)
    );

    return () => unsub();
  }, [activeLead?.id, isAuthorizedBroker]);

  const kpis = useMemo(() => {
    const active = leads.filter((l) => l.status !== 'arquivado');
    const waiting = leads.filter((l) => l.status === 'novo').length;
    const scheduled = leads.filter((l) => l.status === 'visita_agendada').length;
    const totalVgv = active.reduce((acc, l) => acc + (l.maxPropertyValue || 0), 0);
    return {
      totalActive: active.length,
      waiting,
      scheduled,
      totalVgv,
    };
  }, [leads]);

  const handleEnableNotifications = async () => {
    const perm = await requestBrowserNotificationPermission();
    setNotifPermission(perm);
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('mcmv_broker_sound', next ? 'on' : 'off');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleClaim = async () => {
    if (!user || !activeLead || claiming) return;
    setClaiming(true);
    setActionFeedback(null);
    setActionError(null);
    try {
      await claimLeadAsBroker({
        leadId: activeLead.id,
        brokerUid: user.uid,
        brokerName: user.displayName || user.email || 'Corretor Pitágoras Vendas',
      });
      setActionFeedback(
        'Lead assumido com exclusividade. Você tem 5 minutos para registrar a primeira resposta ou atualizar o status.'
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Não foi possível assumir este lead.'
      );
    } finally {
      setClaiming(false);
    }
  };

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead || savingStatus) return;
    setSavingStatus(true);
    setActionFeedback(null);
    setActionError(null);
    try {
      await updateLeadStatusAndSchedule({
        leadId: activeLead.id,
        status: statusInput,
        scheduledVisitAt: visitDateInput,
      });
      setActionFeedback('Status e agendamento atualizados.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erro ao atualizar status.'
      );
    } finally {
      setSavingStatus(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeLead || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    setActionFeedback(null);
    setActionError(null);
    try {
      await sendLeadMessage({
        leadId: activeLead.id,
        leadOwnerId: activeLead.ownerId,
        assignedBrokerId: activeLead.assignedBrokerId,
        senderId: user.uid,
        senderName: user.displayName || user.email || 'Corretor Pitágoras Vendas',
        senderRole: 'broker',
        text: replyText,
      });
      setReplyText('');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erro ao registrar anotação.'
      );
    } finally {
      setSendingReply(false);
    }
  };

  if (!authReady || serverAuthChecking) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-16 flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Validando permissão de corretor no servidor...
      </div>
    );
  }

  if (!user) {
    return (
      <section className="max-w-3xl mx-auto px-6 py-16">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
          <Lock className="w-9 h-9 text-slate-700 dark:text-slate-300 mx-auto mb-4" />
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">
            Painel Restrito — Pitágoras Vendas
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-6">
            Acesso exclusivo para corretores autorizados. Autentique-se com sua conta Google corporativa para consultar e assumir leads da fila.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors cursor-pointer disabled:opacity-60"
            >
              {signingIn ? 'Autenticando...' : 'Entrar com Google'}
            </button>
            <button
              type="button"
              onClick={onBackToBuyer}
              className="px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Voltar ao Simulador
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!isAuthorizedBroker) {
    return (
      <section className="max-w-3xl mx-auto px-6 py-16">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
          <div className="flex items-center gap-3 mb-3">
            <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Acesso restrito a corretores autorizados
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
            {serverAuthError ||
              `A conta ${user.email} não possui autorização de corretor para ler a fila de leads da Pitágoras Vendas.`}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onBackToBuyer}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 transition-colors cursor-pointer"
            >
              Voltar ao Simulador Público
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Trocar conta Google
            </button>
          </div>
        </div>
      </section>
    );
  }

  const activeSlaLabel =
    activeLead?.status === 'em_atendimento' && !activeLead.brokerResponded
      ? formatRemainingSla(activeLead.claimedAt?.toMillis(), nowMs)
      : null;

  return (
    <section className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-1">
            CRM Pitágoras Vendas · Fila Protegida (SLA 5 min)
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Fila de Leads Qualificados
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Corretor autorizado: {user.displayName || user.email}
            <span aria-hidden="true" className="mx-2">·</span>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="underline hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Sair
            </button>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {notifPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={() => {
                if (notifPermission === 'default') {
                  void handleEnableNotifications();
                }
              }}
              disabled={notifPermission === 'denied'}
              title={
                notifPermission === 'granted'
                  ? 'Alertas do navegador ativos para novos leads'
                  : notifPermission === 'denied'
                    ? 'Permissão de notificação bloqueada nas configurações do navegador'
                    : 'Ativar alertas do navegador quando chegar novo lead'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                notifPermission === 'granted'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : notifPermission === 'denied'
                    ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer'
              }`}
            >
              {notifPermission === 'denied' ? (
                <BellOff className="w-3.5 h-3.5" />
              ) : (
                <Bell className="w-3.5 h-3.5" />
              )}
              <span>
                {notifPermission === 'granted'
                  ? 'Alertas Ativos'
                  : notifPermission === 'denied'
                    ? 'Alertas Bloqueados'
                    : 'Ativar Alertas'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleSound}
            title={soundEnabled ? 'Silenciar alerta sonoro' : 'Ativar alerta sonoro'}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span className="hidden sm:inline">
              {soundEnabled ? 'Som Ativo' : 'Mudo'}
            </span>
          </button>

          <button
            type="button"
            onClick={onBackToBuyer}
            className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Visualizar Simulador Público
          </button>
        </div>
      </div>

      {incomingAlertLead && (
        <div
          role="status"
          className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-100">
            <Bell className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {(incomingAlertLead.requeuedCount || 0) > 0
                  ? 'Lead devolvido à fila por tempo limite:'
                  : 'Novo lead disponível na fila:'}{' '}
                {incomingAlertLead.buyerName}
              </p>
              <p className="text-emerald-800 dark:text-emerald-300 mt-0.5">
                {incomingAlertLead.mcmvTier} · Renda aprox.{' '}
                {formatBRL(incomingAlertLead.monthlyIncome)} ·{' '}
                {incomingAlertLead.city
                  ? `${incomingAlertLead.city}${incomingAlertLead.stateUf ? `/${incomingAlertLead.stateUf}` : ''}`
                  : 'Região não informada'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedLeadId(incomingAlertLead.id);
                setIncomingAlertLead(null);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 transition-colors cursor-pointer"
            >
              Abrir Lead
            </button>
            <button
              type="button"
              onClick={() => setIncomingAlertLead(null)}
              aria-label="Dispensar alerta"
              className="p-1.5 text-emerald-700 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Leads Ativos</p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
            {kpis.totalActive}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Disponíveis na Fila
          </p>
          <p className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
            {kpis.waiting}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Visitas Agendadas
          </p>
          <p className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
            {kpis.scheduled}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Potencial Estimado (VGV)
          </p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
            {formatBRL(kpis.totalVgv)}
          </p>
        </div>
      </div>

      {/* Evolução Diária de Leads */}
      <LeadsDailyChart leads={leads} loading={loading} />

      {/* Filtros e Busca */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {STATUS_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === opt.value
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as 'all' | McmvTier)}
            aria-label="Filtrar por faixa MCMV"
            className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500"
          >
            {TIER_FILTER_OPTIONS.map((tier) => (
              <option key={tier} value={tier}>
                {tier === 'all' ? 'Todas as faixas' : tier}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar nome ou região..."
              className="pl-8 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500 w-56"
            />
          </div>

          <button
            type="button"
            onClick={() => downloadLeadsCsv(filteredLeads)}
            disabled={loading || filteredLeads.length === 0}
            title="Baixar leads filtrados em arquivo CSV"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Exportar CSV ({filteredLeads.length})</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-lg p-4 text-xs text-red-700 dark:text-red-300">
          {loadError}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 h-[520px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
          <div className="lg:col-span-7 h-[520px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
        </div>
      ) : filteredLeads.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Nenhum lead encontrado com os filtros atuais
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Assim que um visitante enviar o cadastro no simulador público, ele aparecerá na fila instantaneamente.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Lista de Leads */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 max-h-[680px] overflow-y-auto">
            {filteredLeads.map((lead) => {
              const selected = activeLead?.id === lead.id;
              const slaText =
                lead.status === 'em_atendimento' && !lead.brokerResponded
                  ? formatRemainingSla(lead.claimedAt?.toMillis(), nowMs)
                  : null;
              return (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => setSelectedLeadId(lead.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-medium text-slate-600 dark:text-slate-400">
                      {lead.mcmvTier} · Score {lead.qualificationScore}/100
                    </span>
                    <span
                      className={`font-medium ${
                        lead.status === 'novo'
                          ? 'text-amber-700 dark:text-amber-400'
                          : lead.status === 'aprovado'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {STATUS_LABELS[lead.status]}
                    </span>
                  </div>
                  <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {lead.buyerName}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    <span className="truncate">
                      {lead.city ? `${lead.city}${lead.stateUf ? `/${lead.stateUf}` : ''}` : 'Região não informada'} · {lead.buyerPhone}
                    </span>
                    <span className="font-mono font-medium text-slate-800 dark:text-slate-200 shrink-0">
                      {formatBRL(lead.maxPropertyValue)}
                    </span>
                  </div>
                  {slaText && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 tabular-nums flex items-center gap-1">
                      <Clock className="w-3 h-3 shrink-0" />
                      SLA 1ª resposta: {slaText}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Dossiê + Anotações / Registro */}
          {activeLead && (
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      WhatsApp: {activeLead.buyerPhone}
                      {activeLead.buyerEmail ? ` · ${activeLead.buyerEmail}` : ''}
                    </p>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {activeLead.buyerName}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {activeLead.city
                        ? `${activeLead.city}${activeLead.stateUf ? `/${activeLead.stateUf}` : ''}`
                        : 'Região não informada'}
                      {activeLead.interestedDevelopment
                        ? ` · Interesse em ${activeLead.interestedDevelopment}`
                        : ''}
                      {activeLead.requeuedCount > 0
                        ? ` · Retornou à fila ${activeLead.requeuedCount}x`
                        : ''}
                    </p>
                  </div>

                  {!activeLead.assignedBrokerId &&
                    activeLead.status === 'novo' && (
                      <button
                        type="button"
                        onClick={() => void handleClaim()}
                        disabled={claiming}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <UserPlus className="w-4 h-4" />
                        {claiming ? 'Assumindo...' : 'Assumir Atendimento'}
                      </button>
                    )}
                </div>

                {activeSlaLabel && (
                  <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 tabular-nums">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>
                      Responda ou atualize o status em até <strong>{activeSlaLabel}</strong> para manter a exclusividade antes do retorno à fila.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Renda Aproximada
                    </p>
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatBRL(activeLead.monthlyIncome)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      FGTS + Entrada
                    </p>
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatBRL(activeLead.fgtsBalance + activeLead.downPayment)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Subsídio Est.
                    </p>
                    <p className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatBRL(activeLead.estimatedSubsidy)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Imóvel Est. até
                    </p>
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatBRL(activeLead.maxPropertyValue)}
                    </p>
                  </div>
                </div>

                {activeLead.aiSummary && (
                  <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Resumo da Qualificação:
                    </span>{' '}
                    {activeLead.aiSummary}
                  </div>
                )}

                <form
                  onSubmit={handleSaveStatus}
                  className="flex flex-wrap items-end gap-3 pt-2"
                >
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Status do Funil
                    </label>
                    <select
                      value={statusInput}
                      onChange={(e) => setStatusInput(e.target.value as LeadStatus)}
                      className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500"
                    >
                      <option value="novo">Aguardando Corretor</option>
                      <option value="em_atendimento">Em Atendimento</option>
                      <option value="visita_agendada">Visita Agendada</option>
                      <option value="aprovado">Crédito Aprovado</option>
                      <option value="arquivado">Arquivado</option>
                    </select>
                  </div>

                  <div className="flex-1 min-w-[180px]">
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Data / Horário da Visita
                    </label>
                    <input
                      type="text"
                      value={visitDateInput}
                      onChange={(e) => setVisitDateInput(e.target.value)}
                      placeholder="Ex: Sábado, 10h00 - Plantão"
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingStatus}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <CalendarCheck className="w-3.5 h-3.5" />
                    {savingStatus ? 'Salvando...' : 'Atualizar'}
                  </button>
                </form>

                {actionFeedback && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5" />
                    {actionFeedback}
                  </p>
                )}

                {actionError && (
                  <p className="text-xs text-red-700 dark:text-red-300">
                    {actionError}
                  </p>
                )}
              </div>

              <div className="h-[260px] overflow-y-auto p-5 space-y-3 bg-slate-50/50 dark:bg-slate-950/60">
                {messages.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
                    Registre o primeiro contato ou anotações do atendimento abaixo (também confirma a primeira resposta do SLA de 5 minutos).
                  </p>
                ) : (
                  messages.map((m) => {
                    const isBrokerMsg = m.senderRole === 'broker';
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isBrokerMsg ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-xl px-4 py-2.5 text-xs sm:text-sm ${
                            isBrokerMsg
                              ? 'bg-emerald-700 dark:bg-emerald-600 text-white'
                              : m.senderRole === 'buyer'
                                ? 'bg-slate-900 dark:bg-slate-700 text-white'
                                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          <p
                            className={`text-[10px] mb-1 ${
                              isBrokerMsg
                                ? 'text-emerald-100'
                                : m.senderRole === 'buyer'
                                  ? 'text-slate-300'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {m.senderName}
                          </p>
                          <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSendReply}
                className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-white dark:bg-slate-900 rounded-b-xl"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Registrar contato / observação do atendimento..."
                  className="flex-1 min-w-0 px-4 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900"
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  Registrar
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
