import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import {
  CURATED_DEVELOPMENTS,
  McmvTier,
  formatBRL,
} from '../lib/mcmv';

interface DevelopmentsSectionProps {
  currentTier: McmvTier;
  maxPropertyValue: number;
  simulationUnlocked: boolean;
  selectedDevelopment: string;
  onSelectDevelopment: (developmentName: string, city: string, stateUf: string) => void;
}

export function DevelopmentsSection({
  currentTier,
  maxPropertyValue,
  simulationUnlocked,
  selectedDevelopment,
  onSelectDevelopment,
}: DevelopmentsSectionProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <section
      id="empreendimentos"
      className="py-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors duration-150"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-1">
              02. Empreendimentos de Referência no Programa
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Imóveis enquadrados no Minha Casa Minha Vida
            </h2>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {simulationUnlocked ? (
              <>
                <span>Faixa estimada: {currentTier}</span>
                <span aria-hidden="true" className="mx-2">·</span>
                <span>Teto estimado: {formatBRL(maxPropertyValue)}</span>
              </>
            ) : (
              <span>Conclua o cadastro acima para comparar com sua estimativa</span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {CURATED_DEVELOPMENTS.map((dev) => {
            const fitsBudget =
              simulationUnlocked && maxPropertyValue >= dev.startingPrice * 0.92;
            const isSelected = selectedDevelopment === dev.name;

            return (
              <article
                key={dev.id}
                className={`border rounded-xl overflow-hidden bg-white dark:bg-slate-950 flex flex-col justify-between transition-colors ${
                  isSelected
                    ? 'border-emerald-700 dark:border-emerald-500'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {!failedImages[dev.id] ? (
                      <img
                        src={dev.imageUrl}
                        alt={`${dev.name} em ${dev.city}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [dev.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 p-6 text-center">
                        <Building2 className="w-8 h-8 text-emerald-700 dark:text-emerald-400 mb-2" />
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {dev.name}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                      <span>{dev.city}/{dev.stateUf}</span>
                      <span aria-hidden="true">·</span>
                      <span>{dev.neighborhood}</span>
                      <span aria-hidden="true">·</span>
                      <span>{dev.deliveryLabel}</span>
                    </div>

                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">
                      {dev.name}
                    </h3>

                    <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
                      {dev.bedrooms} quartos · {dev.areaSqm} m² ·{' '}
                      {dev.highlights.join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Valor de referência a partir de
                    </p>
                    <p className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatBRL(dev.startingPrice)}
                    </p>
                    <p
                      className={`text-[11px] mt-0.5 ${
                        fitsBudget
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {!simulationUnlocked
                        ? 'Simule acima para verificar compatibilidade'
                        : fitsBudget
                          ? 'Dentro da estimativa simulada'
                          : 'Acima da estimativa atual'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onSelectDevelopment(dev.name, dev.city, dev.stateUf)
                    }
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-700 dark:bg-emerald-600 text-white'
                        : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white'
                    }`}
                  >
                    {isSelected ? 'Selecionado' : 'Simular Imóvel'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
