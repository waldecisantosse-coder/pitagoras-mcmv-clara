import React, { useState } from 'react';
import camilaPhoto from '../assets/images/testimonial_camila_souza_1795699548164.jpg';
import marcosPhoto from '../assets/images/testimonial_marcos_oliveira_1795699549342.jpg';
import julianaRafaelPhoto from '../assets/images/testimonial_juliana_rafael_1795699549698.jpg';

interface TestimonialItem {
  id: string;
  name: string;
  initials: string;
  roleOrContext: string;
  location: string;
  tierAndOutcome: string;
  quote: string;
  photoUrl: string;
}

const TESTIMONIALS: TestimonialItem[] = [
  {
    id: 'camila-souza',
    name: 'Camila Ferreira Souza',
    initials: 'CS',
    roleOrContext: 'Técnica em Enfermagem · Jardim Horizonte',
    location: 'Campinas/SP',
    tierAndOutcome: 'Exemplo ilustrativo · Faixa 2 · Subsídio estimado na simulação',
    quote:
      'Eu pagava R$ 1.450 de aluguel e achava que minha renda não seria suficiente. A Clara mostrou uma estimativa do meu enquadramento, usei meu FGTS na entrada após análise da Caixa e fechei o contrato.',
    photoUrl: camilaPhoto,
  },
  {
    id: 'marcos-oliveira',
    name: 'Marcos Vinícius Oliveira',
    initials: 'MO',
    roleOrContext: 'Analista de Logística · Parque Alvorada',
    location: 'São Paulo/SP',
    tierAndOutcome: 'Exemplo ilustrativo · Faixa 3 · Uso de tempo de FGTS',
    quote:
      'Como trabalho com carteira assinada há 5 anos, pude verificar a redução na taxa de juros pelo tempo de FGTS. Quando o corretor assumiu meu atendimento, já estava com os dados da pré-análise organizados.',
    photoUrl: marcosPhoto,
  },
  {
    id: 'juliana-rafael',
    name: 'Juliana & Rafael Mendes',
    initials: 'JR',
    roleOrContext: 'Professora e Eletricista · Jardim Tropical',
    location: 'Belo Horizonte/MG',
    tierAndOutcome: 'Exemplo ilustrativo · Faixa 2 · Composição de renda',
    quote:
      'Somamos nossas duas rendas na simulação inicial para estimar o valor máximo do imóvel de 2 quartos. Depois seguimos com a validação documental completa junto ao corretor até a assinatura.',
    photoUrl: julianaRafaelPhoto,
  },
];

export function SocialProof() {
  const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});

  return (
    <section
      id="depoimentos"
      className="py-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors duration-150"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-1">
              03. Exemplos Ilustrativos de Jornadas no MCMV
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
              Como famílias utilizam o simulador para planejar a casa própria
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Depoimentos fictícios e exemplos ilustrativos · Sujeito à análise bancária
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TESTIMONIALS.map((item) => (
            <article
              key={item.id}
              className="border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-center gap-3.5 mb-4">
                  {!failedPhotos[item.id] ? (
                    <img
                      src={item.photoUrl}
                      alt={`Retrato ilustrativo representando ${item.name}`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedPhotos((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="w-14 h-14 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-emerald-700 dark:bg-emerald-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {item.initials}
                    </div>
                  )}

                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {item.name}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                      {item.roleOrContext}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.location}
                    </p>
                  </div>
                </div>

                <blockquote className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  “{item.quote}”
                </blockquote>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                {item.tierAndOutcome}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
