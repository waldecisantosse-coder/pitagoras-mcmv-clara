import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import type { LeadDocument } from '../lib/firestoreValidation';

interface LeadsDailyChartProps {
  leads: LeadDocument[];
  loading?: boolean;
}

type DayRange = 7 | 14 | 30;

interface DailyLeadPoint {
  dateKey: string;
  label: string;
  fullDate: string;
  total: number;
  inProgress: number;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortBrDate(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

function formatFullBrDate(date: Date): string {
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: DailyLeadPoint }>;
}

function DailyLeadsTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
        {point.fullDate}
      </p>
      <p className="text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
        Captados: <strong>{point.total}</strong>
      </p>
      {point.total > 0 && (
        <p className="text-slate-600 dark:text-slate-400 font-mono tabular-nums mt-0.5">
          Em atendimento/avanço: <strong>{point.inProgress}</strong>
        </p>
      )}
    </div>
  );
}

export function LeadsDailyChart({ leads, loading = false }: LeadsDailyChartProps) {
  const { theme } = useTheme();
  const [rangeDays, setRangeDays] = useState<DayRange>(14);

  const chartData = useMemo<DailyLeadPoint[]>(() => {
    const countsByDay = new Map<string, { total: number; inProgress: number }>();

    for (const lead of leads) {
      const createdDate = lead.createdAt?.toDate?.();
      if (!createdDate) continue;
      const key = toLocalDateKey(createdDate);
      const current = countsByDay.get(key) || { total: 0, inProgress: 0 };
      current.total += 1;
      if (
        lead.status === 'em_atendimento' ||
        lead.status === 'visita_agendada' ||
        lead.status === 'aprovado'
      ) {
        current.inProgress += 1;
      }
      countsByDay.set(key, current);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const points: DailyLeadPoint[] = [];
    for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = toLocalDateKey(d);
      const stats = countsByDay.get(key) || { total: 0, inProgress: 0 };
      points.push({
        dateKey: key,
        label: formatShortBrDate(d),
        fullDate: formatFullBrDate(d),
        total: stats.total,
        inProgress: stats.inProgress,
      });
    }

    return points;
  }, [leads, rangeDays]);

  const summary = useMemo(() => {
    const periodTotal = chartData.reduce((acc, p) => acc + p.total, 0);
    const peak = chartData.reduce((max, p) => (p.total > max ? p.total : max), 0);
    const avg = periodTotal / rangeDays;
    return { periodTotal, peak, avg };
  }, [chartData, rangeDays]);

  const isDark = theme === 'dark';
  const strokeColor = isDark ? '#34d399' : '#047857';
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const axisColor = isDark ? '#94a3b8' : '#64748b';

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 h-[310px] animate-pulse" />
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Evolução Diária de Novos Leads
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {summary.periodTotal} {summary.periodTotal === 1 ? 'lead' : 'leads'} nos últimos {rangeDays} dias
            <span aria-hidden="true" className="mx-2">·</span>
            Média: {summary.avg.toFixed(1)}/dia
            <span aria-hidden="true" className="mx-2">·</span>
            Pico diário: {summary.peak}
          </p>
        </div>

        <div
          role="group"
          aria-label="Período do gráfico"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto"
        >
          {([7, 14, 30] as DayRange[]).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                rangeDays === days
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {days}d
            </button>
          ))}
        </div>
      </div>

      {leads.length === 0 ? (
        <div className="h-[220px] flex flex-col items-center justify-center text-center px-4">
          <BarChart3 className="w-7 h-7 text-slate-300 dark:text-slate-600 mb-2" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Ainda não há leads registrados para exibir a evolução diária
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Assim que os primeiros visitantes enviarem a simulação pública, o volume diário aparecerá aqui.
          </p>
        </div>
      ) : (
        <div className="w-full h-[220px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={{ top: 8, right: 10, left: -20, bottom: 0 }}
            >
              <defs>
                <linearGradient id="mcmvLeadsGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.25} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={gridColor}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridColor }}
                minTickGap={16}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<DailyLeadsTooltip />} />
              <Area
                type="monotone"
                dataKey="total"
                name="Leads captados"
                stroke={strokeColor}
                strokeWidth={2}
                fill="url(#mcmvLeadsGradient)"
                activeDot={{ r: 4, strokeWidth: 0, fill: strokeColor }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
