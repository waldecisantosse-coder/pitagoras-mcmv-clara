import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  MessageSquare,
  RotateCcw,
  Send,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  createPublicQualifiedLead,
  generateClientLeadId,
} from '../lib/firestoreService';
import {
  QualificationInput,
  calculateMcmvEligibility,
  formatBRL,
} from '../lib/mcmv';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface QualificationWorkspaceProps {
  profile: QualificationInput;
  onChangeProfile: React.Dispatch<React.SetStateAction<QualificationInput>>;
  simulationUnlocked: boolean;
  onSimulationUnlocked: (unlocked: boolean) => void;
}

const QUICK_PROMPTS = [
  'Meu nome é Ana, WhatsApp (11) 98765-4321, renda de R$ 3.400',
  'Tenho interesse na região de Campinas/SP e R$ 15 mil de FGTS',
  'Quais faixas existem no Minha Casa Minha Vida?',
];

export function QualificationWorkspace({
  profile,
  onChangeProfile,
  simulationUnlocked,
  onSimulationUnlocked,
}: QualificationWorkspaceProps) {
  const { user } = useAuth();

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Olá! Sou a Clara, agente virtual da Pitágoras Vendas. Posso tirar suas dúvidas sobre o Minha Casa Minha Vida e ajudar você a estimar seu enquadramento. Para liberar o resultado estimado da simulação, informe no formulário ao lado seu nome, WhatsApp com DDD e renda aproximada (a região é opcional).',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [loadingChat, setLoadingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(true);

  const [pendingLeadId, setPendingLeadId] = useState<string>(() =>
    generateClientLeadId()
  );
  const [submittingLead, setSubmittingLead] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const chatScrollRef = useRef<HTMLDivElement>(null);

  const eligibility = useMemo(
    () =>
      calculateMcmvEligibility({
        monthlyIncome: profile.monthlyIncome,
        fgtsBalance: profile.fgtsBalance,
        downPayment: profile.downPayment,
        hasDependents: profile.hasDependents,
        firstProperty: profile.firstProperty,
        formalEmployment3Years: profile.formalEmployment3Years,
        buyerName: profile.buyerName,
        buyerPhone: profile.buyerPhone,
        city: profile.city,
      }),
    [profile]
  );

  const sendMessageToAgent = async (textOverride?: string) => {
    const clean = (textOverride ?? inputText).trim();
    if (!clean || loadingChat) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: clean,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInputText('');
    setChatError(null);
    setLoadingChat(true);

    setTimeout(() => {
      chatScrollRef.current?.scrollTo({
        top: chatScrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }, 40);

    try {
      const response = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          currentProfile: profile,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Falha ao consultar agente virtual.');
      }

      if (data.extractedData && typeof data.extractedData === 'object') {
        const ex = data.extractedData;
        onChangeProfile((prev) => ({
          ...prev,
          buyerName:
            typeof ex.buyerName === 'string' && ex.buyerName.trim()
              ? ex.buyerName.trim()
              : prev.buyerName,
          buyerPhone:
            typeof ex.buyerPhone === 'string' && ex.buyerPhone.trim()
              ? ex.buyerPhone.trim()
              : prev.buyerPhone,
          city:
            typeof ex.city === 'string' && ex.city.trim()
              ? ex.city.trim()
              : prev.city,
          stateUf:
            typeof ex.stateUf === 'string' && /^[A-Za-z]{2}$/.test(ex.stateUf.trim())
              ? ex.stateUf.trim().toUpperCase()
              : prev.stateUf,
          monthlyIncome:
            typeof ex.monthlyIncome === 'number' && ex.monthlyIncome > 0
              ? ex.monthlyIncome
              : prev.monthlyIncome,
          fgtsBalance:
            typeof ex.fgtsBalance === 'number' && ex.fgtsBalance >= 0
              ? ex.fgtsBalance
              : prev.fgtsBalance,
          downPayment:
            typeof ex.downPayment === 'number' && ex.downPayment >= 0
              ? ex.downPayment
              : prev.downPayment,
          hasDependents:
            typeof ex.hasDependents === 'boolean'
              ? ex.hasDependents
              : prev.hasDependents,
          firstProperty:
            typeof ex.firstProperty === 'boolean'
              ? ex.firstProperty
              : prev.firstProperty,
          formalEmployment3Years:
            typeof ex.formalEmployment3Years === 'boolean'
              ? ex.formalEmployment3Years
              : prev.formalEmployment3Years,
          interestedDevelopment:
            typeof ex.interestedDevelopment === 'string' && ex.interestedDevelopment.trim()
              ? ex.interestedDevelopment.trim()
              : prev.interestedDevelopment,
        }));
      }

      if (typeof data.aiSummary === 'string' && data.aiSummary.trim()) {
        setAiSummary(data.aiSummary.trim());
      }

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content:
          data.reply ||
          'Recebi suas informações. Preencha seu nome, WhatsApp com DDD e renda aproximada ao lado para registrar o cadastro e ver sua estimativa.',
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err.message
          : 'Erro de comunicação com a agente virtual.'
      );
    } finally {
      setLoadingChat(false);
      setTimeout(() => {
        chatScrollRef.current?.scrollTo({
          top: chatScrollRef.current.scrollHeight,
          behavior: 'smooth',
        });
      }, 60);
    }
  };

  const handleSaveAndSimulate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submittingLead) return;
    setSubmitError(null);

    const resolvedName = profile.buyerName.trim();
    const resolvedPhone = profile.buyerPhone.trim();
    const digitsOnly = resolvedPhone.replace(/\D/g, '');

    if (resolvedName.length < 2) {
      setSubmitError('Informe seu nome completo para visualizar a estimativa.');
      return;
    }
    if (digitsOnly.length < 10) {
      setSubmitError(
        'Informe seu WhatsApp com DDD válido (ex: (11) 99999-9999).'
      );
      return;
    }
    if (!profile.monthlyIncome || profile.monthlyIncome <= 0) {
      setSubmitError(
        'Informe sua renda familiar aproximada (maior que R$ 0) para simular.'
      );
      return;
    }
    if (!consentAccepted) {
      setSubmitError(
        'Confirme ciência do uso dos dados pela Pitágoras Vendas para continuar.'
      );
      return;
    }

    setSubmittingLead(true);
    try {
      const regionLabel = profile.city.trim()
        ? `${profile.city.trim()}${profile.stateUf.trim() ? `/${profile.stateUf.trim()}` : ''}`
        : 'Região não informada';

      const generatedSummary =
        aiSummary ||
        `Lead público Pitágoras Vendas (${regionLabel}): renda aproximada ${formatBRL(
          profile.monthlyIncome
        )}, FGTS informado ${formatBRL(profile.fgtsBalance)}, estimativa inicial ${
          eligibility.mcmvTier
        }.`;

      const ownerId =
        user && user.emailVerified ? user.uid : 'public_web';

      const result = await createPublicQualifiedLead(pendingLeadId, {
        ownerId,
        buyerName: resolvedName,
        buyerPhone: resolvedPhone,
        buyerEmail: user?.email || '',
        city: profile.city.trim(),
        stateUf: profile.stateUf.trim().toUpperCase(),
        monthlyIncome: profile.monthlyIncome,
        fgtsBalance: profile.fgtsBalance,
        downPayment: profile.downPayment,
        hasDependents: profile.hasDependents,
        firstProperty: profile.firstProperty,
        formalEmployment3Years: profile.formalEmployment3Years,
        mcmvTier: eligibility.mcmvTier,
        estimatedSubsidy: eligibility.estimatedSubsidy,
        maxPropertyValue: eligibility.maxPropertyValue,
        estimatedInstallment: eligibility.estimatedInstallment,
        qualificationScore: eligibility.qualificationScore,
        aiSummary: generatedSummary,
        interestedDevelopment: profile.interestedDevelopment,
        consentAccepted: true,
      });

      setSavedBanner(
        result.alreadyRecorded
          ? 'Seu cadastro já estava gravado com segurança. A equipe da Pitágoras Vendas responderá pelo WhatsApp informado.'
          : 'Cadastro gravado com sucesso! A Pitágoras Vendas já recebeu sua solicitação e entrará em contato pelo WhatsApp informado.'
      );
      onSimulationUnlocked(true);
    } catch (err) {
      console.error('Erro ao gravar lead no Firestore:', err);
      onSimulationUnlocked(false);
      setSavedBanner(null);
      setSubmitError(
        'Não foi possível gravar seu cadastro no banco de dados agora. Verifique sua conexão e clique em "Tentar novamente" — seu registro não será duplicado.'
      );
    } finally {
      setSubmittingLead(false);
    }
  };

  const handleStartAnotherSimulation = () => {
    setPendingLeadId(generateClientLeadId());
    setSavedBanner(null);
    setSubmitError(null);
    onSimulationUnlocked(false);
  };

  return (
    <section
      id="qualificacao"
      className="py-14 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 transition-colors duration-150"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-1">
              01. Atendimento com a Clara e Simulação Estimada
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Converse com a Clara e solicite sua simulação
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
            Acesso aberto ao público sem necessidade de login. Os cálculos exibidos são estimativas preliminares sujeitas à análise da Caixa.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Chat Conversacional com Clara (Gemini no servidor) */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col h-[660px]">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-emerald-700 dark:bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    Clara — Agente Virtual Pitágoras Vendas
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Orientação estimada sobre faixas MCMV, FGTS e próximos passos
                  </p>
                </div>
              </div>
            </div>

            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/50 dark:bg-slate-950/60"
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-slate-900 dark:bg-slate-700 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}

              {loadingChat && (
                <div className="flex justify-start">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-700 dark:text-emerald-400" />
                    Clara está preparando sua resposta...
                  </div>
                </div>
              )}

              {chatError && (
                <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-lg px-4 py-3 text-xs text-red-700 dark:text-red-300">
                  {chatError}
                </div>
              )}
            </div>

            <div className="px-6 pt-3 pb-5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-b-xl">
              <div className="flex flex-wrap gap-2 mb-3">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={loadingChat}
                    onClick={() => void sendMessageToAgent(prompt)}
                    className="text-xs px-3 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessageToAgent();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Tire dúvidas com a Clara ou informe sua renda e WhatsApp..."
                  className="flex-1 min-w-0 px-4 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 transition-colors"
                />
                <button
                  type="submit"
                  disabled={loadingChat || !inputText.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  Enviar
                </button>
              </form>
            </div>
          </div>

          {/* Formulário Obrigatório -> Gravação Confirmada -> Resultado Estimado */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            {!simulationUnlocked ? (
              <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>Etapa única antes do resultado</span>
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Preencha para ver sua simulação estimada
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Informe seu nome, WhatsApp com DDD e renda aproximada. Após salvar o registro, exibimos os valores estimados de referência.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {savedBanner && (
                  <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{savedBanner}</span>
                  </div>
                )}

                <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Faixa Estimada (Referência)
                    </p>
                    <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {eligibility.mcmvTier}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleStartAnotherSimulation}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Nova simulação
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4 py-2 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Subsídio Estimado
                    </p>
                    <p className="font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                      {formatBRL(eligibility.estimatedSubsidy)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Imóvel Estimado até
                    </p>
                    <p className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                      {formatBRL(eligibility.maxPropertyValue)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Parcela Máxima Estimada
                    </p>
                    <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                      {formatBRL(eligibility.estimatedInstallment)}/mês
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Taxa Base de Referência
                    </p>
                    <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                      {eligibility.annualRatePercent.toFixed(2)}% a.a.
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3">
                  Importante: os valores acima são apenas estimativas preliminares e não representam promessa ou garantia de aprovação de crédito, subsídio ou entrada. A análise oficial depende da documentação e das regras da Caixa Econômica Federal.
                </p>
              </div>
            )}

            <form onSubmit={handleSaveAndSimulate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nome completo *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={simulationUnlocked}
                    value={profile.buyerName}
                    onChange={(e) =>
                      onChangeProfile((p) => ({ ...p, buyerName: e.target.value }))
                    }
                    placeholder="Seu nome completo"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500 disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    WhatsApp com DDD *
                  </label>
                  <input
                    type="tel"
                    required
                    disabled={simulationUnlocked}
                    value={profile.buyerPhone}
                    onChange={(e) =>
                      onChangeProfile((p) => ({
                        ...p,
                        buyerPhone: e.target.value,
                      }))
                    }
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500 disabled:opacity-70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Renda aproximada (R$) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={100000}
                    step={100}
                    disabled={simulationUnlocked}
                    value={profile.monthlyIncome || ''}
                    onChange={(e) =>
                      onChangeProfile((p) => ({
                        ...p,
                        monthlyIncome: Number(e.target.value) || 0,
                      }))
                    }
                    placeholder="Ex: 3400"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500 disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Saldo FGTS aproximado (opcional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500000}
                    step={500}
                    disabled={simulationUnlocked}
                    value={profile.fgtsBalance || ''}
                    onChange={(e) =>
                      onChangeProfile((p) => ({
                        ...p,
                        fgtsBalance: Number(e.target.value) || 0,
                      }))
                    }
                    placeholder="Ex: 15000"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500 disabled:opacity-70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Região de interesse (opcional)
                  </label>
                  <input
                    type="text"
                    disabled={simulationUnlocked}
                    value={profile.city}
                    onChange={(e) =>
                      onChangeProfile((p) => ({ ...p, city: e.target.value }))
                    }
                    placeholder="Ex: Campinas, Zona Leste..."
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500 disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    UF (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    disabled={simulationUnlocked}
                    value={profile.stateUf}
                    onChange={(e) =>
                      onChangeProfile((p) => ({
                        ...p,
                        stateUf: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="SP"
                    className="w-full px-3 py-2 text-sm uppercase font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-500 disabled:opacity-70"
                  />
                </div>
              </div>

              {!simulationUnlocked && (
                <>
                  <div className="space-y-2 pt-1">
                    <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={profile.firstProperty}
                        onChange={(e) =>
                          onChangeProfile((p) => ({
                            ...p,
                            firstProperty: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-700"
                      />
                      Primeiro imóvel residencial (sem imóvel próprio atual)
                    </label>
                    <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={profile.hasDependents}
                        onChange={(e) =>
                          onChangeProfile((p) => ({
                            ...p,
                            hasDependents: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-700"
                      />
                      Possui dependentes ou composição de renda familiar
                    </label>
                    <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={profile.formalEmployment3Years}
                        onChange={(e) =>
                          onChangeProfile((p) => ({
                            ...p,
                            formalEmployment3Years: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-700"
                      />
                      3+ anos sob regime do FGTS
                    </label>
                  </div>

                  {profile.interestedDevelopment && (
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
                      <span>Imóvel de interesse: {profile.interestedDevelopment}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeProfile((p) => ({
                            ...p,
                            interestedDevelopment: '',
                          }))
                        }
                        className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline cursor-pointer"
                      >
                        Remover
                      </button>
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-700"
                    />
                    <span>
                      Estou ciente de que a <strong className="text-slate-900 dark:text-slate-100">Pitágoras Vendas</strong> utilizará meus dados para analisar minha solicitação e responder pelo WhatsApp informado.
                    </span>
                  </label>

                  {submitError && (
                    <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-lg p-3 text-xs text-red-700 dark:text-red-300 space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{submitError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveAndSimulate()}
                        disabled={submittingLead}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Tentar novamente
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submittingLead}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    {submittingLead ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Gravando cadastro e calculando...
                      </>
                    ) : (
                      'Enviar cadastro e ver estimativa'
                    )}
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
