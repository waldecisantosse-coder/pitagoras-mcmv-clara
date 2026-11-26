import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { PWAInstallButton } from './PWAInstallButton';

export type ActiveView = 'buyer' | 'channel' | 'broker';

interface TopBarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  onScrollToSection: (sectionId: string) => void;
}

export function TopBar({
  activeView,
  onSelectView,
  onScrollToSection,
}: TopBarProps) {
  const { theme, toggleTheme } = useTheme();

  const handlePrimaryAction = () => {
    if (activeView === 'buyer') {
      onScrollToSection('qualificacao');
      return;
    }
    onSelectView('buyer');
    onScrollToSection('qualificacao');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 transition-colors duration-150">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="#inicio"
          onClick={(e) => {
            e.preventDefault();
            onSelectView('buyer');
            onScrollToSection('inicio');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          MCMV Lead Agent
        </a>

        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          <button
            type="button"
            onClick={() => {
              onSelectView('buyer');
              onScrollToSection('qualificacao');
            }}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Agente Virtual
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectView('buyer');
              onScrollToSection('empreendimentos');
            }}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Empreendimentos
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectView('buyer');
              onScrollToSection('faq');
            }}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Perguntas
          </button>
          <button
            type="button"
            onClick={() => onSelectView('broker')}
            className={`hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'broker'
                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                : ''
            }`}
          >
            Painel Corretor
          </button>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'dark'
                ? 'Alternar para tema claro'
                : 'Alternar para tema escuro'
            }
            title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>Claro</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-slate-600" />
                <span>Escuro</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrimaryAction}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {activeView === 'buyer' ? 'Simular Agora' : 'Simulador Público'}
          </button>
        </div>
      </div>
    </header>
  );
}
