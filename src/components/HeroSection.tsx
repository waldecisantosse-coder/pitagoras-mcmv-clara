import React, { useState } from 'react';
import { ArrowRight, Building2 } from 'lucide-react';
import heroResidenceImg from '../assets/images/hero_mcmv_residence_1795607395861.jpg';

interface HeroSectionProps {
  onStartQualification: () => void;
  onOpenBrokerPanel: () => void;
}

const MCMV_TIERS = [
  {
    label: 'Faixa 1',
    incomeRange: 'Até R$ 2.850 / mês',
    detail: 'Subsídio de até R$ 55.000 · Juros a partir de 4,00% a.a.',
  },
  {
    label: 'Faixa 2',
    incomeRange: 'R$ 2.850 a R$ 4.700',
    detail: 'Subsídio proporcional · Uso imediato de FGTS na entrada',
  },
  {
    label: 'Faixa 3',
    incomeRange: 'R$ 4.700 a R$ 8.600',
    detail: 'Imóveis até R$ 350.000 · Taxas reduzidas de até 8,16% a.a.',
  },
  {
    label: 'Atendimento Direto',
    incomeRange: 'Conexão em Tempo Real',
    detail: 'Dossiê qualificado entregue ao corretor sem espera',
  },
];

export function HeroSection({
  onStartQualification,
  onOpenBrokerPanel,
}: HeroSectionProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <section
      id="inicio"
      className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors duration-150"
    >
      <div className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 tracking-wide mb-4">
                Programa Minha Casa Minha Vida · Qualificação & Conexão em Tempo Real
              </p>
              <h1 className="font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance] mb-5">
                Descubra seu subsídio e fale com um corretor agora.
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mb-8">
                Nossa agente virtual calcula sua faixa no Minha Casa Minha Vida, estima o subsídio federal e o valor máximo do imóvel pelo seu FGTS, e transfere sua ficha pronta para atendimento imediato com corretores credenciados.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onStartQualification}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Iniciar Qualificação
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenBrokerPanel}
                  className="px-5 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Acessar Painel do Corretor
                </button>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Estimativa baseada nas regras vigentes da Caixa</span>
              <span aria-hidden="true">·</span>
              <span>Simulação gratuita sem consulta ao SPC/Serasa</span>
              <span aria-hidden="true">·</span>
              <span>Canal direto com corretor CRECI</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 relative">
              {!imageError ? (
                <img
                  src={heroResidenceImg}
                  alt="Condomínio residencial moderno elegível ao programa Minha Casa Minha Vida com área verde e famílias"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-emerald-50 dark:from-slate-800 dark:to-slate-900 text-slate-600 dark:text-slate-300 p-8 text-center">
                  <Building2 className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mb-3" />
                  <p className="font-display font-semibold text-slate-900 dark:text-slate-100">
                    Residenciais Minha Casa Minha Vida
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Apartamentos de 2 dormitórios com área de lazer e uso de FGTS
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          {MCMV_TIERS.map((tier) => (
            <div key={tier.label} className="p-5">
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-1">
                {tier.label}
              </p>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mb-1.5">
                {tier.incomeRange}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {tier.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
