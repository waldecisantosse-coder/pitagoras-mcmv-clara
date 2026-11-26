import React, { useMemo, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ActiveView, TopBar } from './components/TopBar';
import { HeroSection } from './components/HeroSection';
import { QualificationWorkspace } from './components/QualificationWorkspace';
import { DevelopmentsSection } from './components/DevelopmentsSection';
import { SocialProof } from './components/SocialProof';
import { FaqSection } from './components/FaqSection';
import { BrokerDashboard } from './components/BrokerDashboard';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QualificationInput, calculateMcmvEligibility } from './lib/mcmv';

function MainAppContent() {
  const { authError, clearAuthError } = useAuth();
  const [activeView, setActiveView] = useState<ActiveView>('buyer');
  const [simulationUnlocked, setSimulationUnlocked] = useState(false);

  const [profile, setProfile] = useState<QualificationInput>({
    buyerName: '',
    buyerPhone: '',
    buyerEmail: '',
    city: '',
    stateUf: '',
    monthlyIncome: 0,
    fgtsBalance: 0,
    downPayment: 0,
    hasDependents: false,
    firstProperty: true,
    formalEmployment3Years: false,
    interestedDevelopment: '',
  });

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

  const scrollToSection = (sectionId: string) => {
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleSelectDevelopment = (
    developmentName: string,
    city: string,
    stateUf: string
  ) => {
    setProfile((prev) => ({
      ...prev,
      interestedDevelopment: developmentName,
      city: prev.city || city,
      stateUf: prev.stateUf || stateUf,
    }));
    setActiveView('buyer');
    scrollToSection('qualificacao');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-150">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onScrollToSection={scrollToSection}
      />

      {authError && (
        <div className="bg-red-50 dark:bg-red-950/50 border-b border-red-200 dark:border-red-900/60 px-6 py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 text-xs text-red-700 dark:text-red-300">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="underline font-medium cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeView === 'buyer' && (
          <>
            <HeroSection
              onStartQualification={() => scrollToSection('qualificacao')}
              onOpenBrokerPanel={() => setActiveView('broker')}
            />
            <QualificationWorkspace
              profile={profile}
              onChangeProfile={setProfile}
              simulationUnlocked={simulationUnlocked}
              onSimulationUnlocked={setSimulationUnlocked}
            />
            <DevelopmentsSection
              currentTier={eligibility.mcmvTier}
              maxPropertyValue={eligibility.maxPropertyValue}
              simulationUnlocked={simulationUnlocked}
              selectedDevelopment={profile.interestedDevelopment}
              onSelectDevelopment={handleSelectDevelopment}
            />
            <SocialProof />
            <FaqSection
              onStartQualification={() => scrollToSection('qualificacao')}
            />
          </>
        )}

        {activeView === 'broker' && (
          <BrokerDashboard onBackToBuyer={() => setActiveView('buyer')} />
        )}
      </main>

      <footer className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 py-8 transition-colors duration-150">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-display font-semibold text-slate-700 dark:text-slate-200">
            MCMV Lead Agent · Pitágoras Vendas
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setActiveView('buyer');
                scrollToSection('qualificacao');
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Simulador MCMV
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('buyer');
                scrollToSection('faq');
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Perguntas Frequentes
            </button>
            <button
              type="button"
              onClick={() => setActiveView('broker')}
              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Área do Corretor
            </button>
          </div>
          <span>Estimativas sujeitas à análise de crédito e regras da Caixa</span>
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <MainAppContent />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
