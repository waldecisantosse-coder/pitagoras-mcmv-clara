import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
}

const MCMV_FAQS: FaqItem[] = [
  {
    id: 'faixas-renda',
    category: 'Elegibilidade',
    question:
      'Quem pode participar do Minha Casa Minha Vida e quais são as faixas de renda?',
    answer:
      'Famílias brasileiras que não possuam imóvel próprio residencial nem financiamento habitacional ativo em qualquer lugar do país. Em áreas urbanas, a Faixa 1 atende rendas brutas de até R$ 2.850/mês, a Faixa 2 vai de R$ 2.850,01 a R$ 4.700/mês, e a Faixa 3 contempla rendas de R$ 4.700,01 até R$ 8.600/mês.',
  },
  {
    id: 'subsidio',
    category: 'Subsídio',
    question:
      'Como funciona o subsídio do governo e quem recebe o valor máximo?',
    answer:
      'O subsídio é um desconto concedido pelo governo federal que abate diretamente o valor do imóvel e não precisa ser devolvido. Nas Faixas 1 e 2, ele pode chegar a R$ 55.000, variando conforme a renda familiar mensal, o município do imóvel e a existência de dependentes ou composição de renda.',
  },
  {
    id: 'fgts',
    category: 'FGTS e Juros',
    question:
      'Posso usar o saldo do FGTS na entrada e conseguir juros menores?',
    answer:
      'Sim. O saldo do FGTS pode ser usado para compor a entrada, abater o saldo devedor ou reduzir prestações, desde que o comprador tenha pelo menos 3 anos de trabalho sob regime do FGTS (somando períodos consecutivos ou não). Essa condição também garante um desconto de 0,5% ao ano na taxa de juros do financiamento.',
  },
  {
    id: 'autonomo',
    category: 'Comprovação',
    question:
      'Autônomos e MEIs podem financiar pelo Minha Casa Minha Vida?',
    answer:
      'Sim. Trabalhadores autônomos, profissionais liberais e microempreendedores individuais (MEI) têm acesso ao programa. A comprovação de renda pode ser feita por meio da Declaração de Imposto de Renda, extratos bancários dos últimos meses, pró-labore ou DECORE emitido por contador.',
  },
  {
    id: 'composicao',
    category: 'Renda Familiar',
    question:
      'É possível somar a renda com outra pessoa para aumentar o poder de compra?',
    answer:
      'Sim. É permitido compor renda com cônjuge, companheiro(a), pais, filhos, irmãos ou até amigos, somando os rendimentos brutos mensais para elevar o valor financiável. Vale lembrar que a soma das rendas define a faixa de enquadramento e o limite de subsídio.',
  },
  {
    id: 'documentacao',
    category: 'Atendimento',
    question:
      'O que acontece depois que finalizo a qualificação com a Clara?',
    answer:
      'Sua ficha de elegibilidade vai imediatamente para a fila ao vivo do corretor credenciado, já com faixa estimada, subsídio e teto do imóvel. No canal em tempo real, o corretor solicita apenas a conferência documental básica (RG/CPF, comprovante de residência, estado civil e comprovante de renda) para aprovar o crédito junto à Caixa e agendar sua visita.',
  },
];

interface FaqSectionProps {
  onStartQualification: () => void;
}

export function FaqSection({ onStartQualification }: FaqSectionProps) {
  const [openId, setOpenId] = useState<string>(MCMV_FAQS[0].id);

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? '' : id));
  };

  return (
    <section
      id="faq"
      className="py-14 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 transition-colors duration-150"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-4 lg:sticky lg:top-24">
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-1">
              04. Perguntas Frequentes
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance] mb-3">
              Dúvidas comuns sobre o Minha Casa Minha Vida
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
              Reunimos as principais regras de renda, subsídio, uso do FGTS e aprovação de crédito para você simular com segurança antes de falar com o corretor.
            </p>
            <button
              type="button"
              onClick={onStartQualification}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Simular minha elegibilidade
            </button>
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {MCMV_FAQS.map((item, idx) => {
              const isOpen = openId === item.id;
              const panelId = `faq-panel-${item.id}`;
              const buttonId = `faq-btn-${item.id}`;

              return (
                <div key={item.id}>
                  <h3>
                    <button
                      id={buttonId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleItem(item.id)}
                      className="w-full px-6 py-5 text-left flex items-start justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-emerald-700 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}. {item.category}
                        </span>
                        <span className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {item.question}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0 mt-1 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-emerald-700 dark:text-emerald-400' : ''
                        }`}
                      />
                    </button>
                  </h3>

                  {isOpen && (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      className="px-6 pb-6 pt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
                    >
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
