'use client'

import { useState } from 'react'
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ComposedChart,
  Area,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts'
import { Target, Filter, PieChart as PieIcon, Activity, Sparkles } from 'lucide-react'
import { MarketingChannelLogo } from '@/components/marketing/channel-brand-logo'
import type { OrgInsightsGoals } from '@/lib/org-insights-goals'
import type {
  ChannelSignalSummary,
  FunnelStageItem,
  ResolutionSlice,
  TrendSeriesPoint,
  ValueAttributionSlice,
} from './types'

interface BenchmarkGaugeProps {
  label: string
  value: number
  target: number
  unit?: '%' | ''
  sublabel?: string
  invertStatus?: boolean
}

export function BenchmarkGauge({
  label,
  value,
  target,
  unit = '%',
  sublabel,
  invertStatus = false,
}: BenchmarkGaugeProps) {
  const pctFill = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0
  const isHealthy = invertStatus ? value <= target : value >= target
  const isClose = invertStatus ? value <= target * 1.25 : value >= target * 0.75

  const statusTone =
    value === 0
      ? 'bg-slate-600'
      : isHealthy
      ? 'bg-emerald-400'
      : isClose
      ? 'bg-amber-400'
      : 'bg-rose-400'

  const textTone =
    value === 0
      ? 'text-slate-400'
      : isHealthy
      ? 'text-emerald-400'
      : isClose
      ? 'text-amber-300'
      : 'text-rose-400'

  return (
    <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-300 truncate">{label}</span>
        <span className={`text-sm font-black ${textTone}`}>
          {value.toLocaleString()}
          {unit}
        </span>
      </div>

      <div className="relative h-2 w-full rounded-full bg-slate-800/90 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${statusTone}`}
          style={{ width: `${Math.max(value > 0 ? 4 : 0, pctFill)}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
        <span className="truncate">{sublabel || 'Benchmark gauge'}</span>
        <span className="shrink-0 font-semibold text-slate-400">
          Target: {target.toLocaleString()}
          {unit}
        </span>
      </div>
    </div>
  )
}

interface ConversionFunnelCardProps {
  title: string
  subtitle: string
  stages: FunnelStageItem[]
}

export function ConversionFunnelCard({ title, subtitle, stages }: ConversionFunnelCardProps) {
  const maxVal = Math.max(
    1,
    ...stages.filter((s) => !s.isPct).map((s) => s.value)
  )

  return (
    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 shadow-xl flex flex-col justify-between">
      <div className="mb-4">
        <h4 className="text-sm font-bold text-white flex items-center gap-2">
          <Filter className="w-4 h-4 text-[#C9A66B]" /> {title}
        </h4>
        <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
      </div>

      <div className="space-y-3">
        {stages.map((stage, idx) => {
          const widthPct = stage.isPct
            ? Math.min(100, Math.max(stage.value > 0 ? 10 : 4, stage.value))
            : stage.value > 0
            ? Math.max(12, Math.round((stage.value / maxVal) * 100))
            : 4

          const prev = idx > 0 ? stages[idx - 1] : null
          const showStepRatio =
            prev &&
            !prev.isPct &&
            !stage.isPct &&
            prev.value > 0 &&
            stage.value > 0

          const stepRatio = showStepRatio
            ? `${((stage.value / prev.value) * 100).toFixed(stage.value / prev.value < 0.1 ? 1 : 0)}%`
            : null

          return (
            <div key={stage.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-slate-950 border border-slate-700 text-[10px] font-bold text-slate-300 flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="font-semibold text-white truncate">{stage.label}</span>
                  {stepRatio && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 shrink-0">
                      {stepRatio} pass-through
                    </span>
                  )}
                </div>
                <span className="font-black text-white shrink-0">
                  {stage.value.toLocaleString()}
                  {stage.isPct ? '%' : ''}
                </span>
              </div>

              <div className="h-3 w-full rounded-lg bg-slate-950/90 border border-slate-800/80 overflow-hidden">
                <div
                  className="h-full rounded-lg transition-all duration-500"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: stage.color,
                    opacity: stage.value > 0 ? 0.9 : 0.25,
                  }}
                />
              </div>
              <p className="text-[11px] text-slate-400 pl-7">{stage.sublabel}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

interface ValueAttributionDonutProps {
  selectedChannel: string
  valueAttribution: ValueAttributionSlice[]
  resolutions: ResolutionSlice[]
  filteredSignals: ChannelSignalSummary
  orgGoals?: OrgInsightsGoals
}

export function ValueAttributionDonut({
  selectedChannel,
  valueAttribution,
  resolutions,
  orgGoals,
}: ValueAttributionDonutProps) {
  const [metricTab, setMetricTab] = useState<'all' | 'secondary' | 'primary'>('all')
  const primaryLabel = orgGoals?.primaryGoalLabel || 'Booked Consultations'
  const secondaryLabel = orgGoals?.secondaryGoalLabel || 'Signups'

  const isOutreach = selectedChannel === 'outreach'
  const hasResolutions = resolutions.some((r) => r.value > 0)
  const isResolutionsMode = isOutreach && hasResolutions

  interface DonutSlice {
    channel: string
    name: string
    value: number
    color: string
    signups: number
    bookedConsultations: number
  }

  const scopedAttribution =
    selectedChannel === 'all'
      ? valueAttribution
      : valueAttribution.filter((v) => v.channel === selectedChannel)

  const crmSlices: DonutSlice[] = scopedAttribution
    .slice(0, 6)
    .map((v) => {
      const signups = v.signups ?? v.leads ?? 0
      const bookedConsultations = v.bookedConsultations ?? v.bookedCalls ?? 0
      const displayValue =
        metricTab === 'secondary'
          ? signups
          : metricTab === 'primary'
          ? bookedConsultations
          : signups + bookedConsultations
      return {
        channel: v.channel,
        name: v.shortLabel || v.label,
        value: displayValue,
        color: v.color,
        signups,
        bookedConsultations,
      }
    })
    .filter((s) => s.value > 0)

  const resolutionSlices: DonutSlice[] = resolutions
    .filter((r) => r.value > 0)
    .map((r) => ({
      channel: 'outreach',
      name: r.name,
      value: r.value,
      color: r.color,
      signups: 0,
      bookedConsultations: 0,
    }))

  const slices = isResolutionsMode ? resolutionSlices : crmSlices
  const total = slices.reduce((acc, s) => acc + s.value, 0)

  const heading = isResolutionsMode
    ? 'Call & Outreach Outcomes'
    : 'Where Customers Came From'

  const subtitle = isResolutionsMode
    ? 'Advance, Disqualify, or Close Loop'
    : `${secondaryLabel} & ${primaryLabel} from CRM`

  const centerLabel = isResolutionsMode
    ? 'Resolutions'
    : metricTab === 'secondary'
    ? secondaryLabel
    : metricTab === 'primary'
    ? primaryLabel
    : 'CRM Customers'

  const emptyMetricLabel =
    metricTab === 'secondary'
      ? secondaryLabel.toLowerCase()
      : metricTab === 'primary'
      ? primaryLabel.toLowerCase()
      : `${secondaryLabel.toLowerCase()} or ${primaryLabel.toLowerCase()}`

  return (
    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 shadow-xl flex flex-col justify-between">
      <div className="mb-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div>
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <PieIcon className="w-4 h-4 text-[#C9A66B]" /> {heading}
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        {!isResolutionsMode && (
          <div className="inline-flex items-center rounded-xl bg-slate-950 border border-slate-800 p-1 self-start shrink-0">
            <button
              type="button"
              onClick={() => setMetricTab('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                metricTab === 'all'
                  ? 'bg-[#C9A66B] text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setMetricTab('secondary')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                metricTab === 'secondary'
                  ? 'bg-purple-500/25 text-purple-200 border border-purple-500/40'
                  : 'text-slate-400 hover:text-purple-200'
              }`}
            >
              {secondaryLabel}
            </button>
            <button
              type="button"
              onClick={() => setMetricTab('primary')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                metricTab === 'primary'
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/40'
                  : 'text-slate-400 hover:text-emerald-200'
              }`}
            >
              {primaryLabel}
            </button>
          </div>
        )}
      </div>

      {slices.length > 0 && total > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
          <div className="relative h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={80}
                  paddingAngle={3}
                  stroke="none"
                >
                  {slices.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.color}
                      stroke={entry.channel === 'tiktok' ? '#25F4EE' : 'none'}
                      strokeWidth={entry.channel === 'tiktok' ? 1.5 : 0}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
              <span className="text-xl font-black text-white">{total.toLocaleString()}</span>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold truncate max-w-[100px]">
                {centerLabel}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            {slices.map((slice) => {
              const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0
              const splitTotal = slice.signups + slice.bookedConsultations
              const signupPct =
                splitTotal > 0 ? Math.round((slice.signups / splitTotal) * 100) : 0
              const consultPct = splitTotal > 0 ? 100 - signupPct : 0
              const borderAccent = slice.channel === 'tiktok' ? '#25F4EE' : slice.color

              return (
                <div
                  key={slice.name}
                  style={{ borderLeftWidth: 3, borderLeftColor: borderAccent }}
                  className="rounded-xl bg-slate-950/75 border border-slate-800/80 px-3 py-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {!isResolutionsMode ? (
                        <MarketingChannelLogo channel={slice.channel} className="w-6 h-6" />
                      ) : (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                      )}
                      <p className="text-xs font-bold text-white truncate">{slice.name}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-black text-white">
                        {slice.value.toLocaleString()}
                      </span>
                      <span className="text-[10px] text-slate-400 ml-1.5">({pct}%)</span>
                    </div>
                  </div>

                  {!isResolutionsMode && (
                    <>
                      <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden flex">
                        {slice.signups > 0 && (
                          <div
                            className="h-full bg-purple-500 transition-all duration-300"
                            style={{ width: `${signupPct}%` }}
                          />
                        )}
                        {slice.bookedConsultations > 0 && (
                          <div
                            className="h-full bg-emerald-400 transition-all duration-300"
                            style={{ width: `${consultPct}%` }}
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px]">
                        <span className="inline-flex items-center gap-1 text-purple-300 font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                          {slice.signups} {secondaryLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          {slice.bookedConsultations} {primaryLabel}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="h-52 flex flex-col items-center justify-center text-center px-6 border border-dashed border-slate-800 rounded-xl bg-slate-950/50">
          <Target className="w-6 h-6 text-[#C9A66B] mb-2" />
          <p className="text-xs font-semibold text-slate-200">
            No {emptyMetricLabel} recorded in CRM for this period yet.
          </p>
        </div>
      )}
    </div>
  )
}

interface MomentumAndRetentionChartProps {
  trendSeries: TrendSeriesPoint[]
  activeChannelLabel: string
}

export function MomentumAndRetentionChart({
  trendSeries,
  activeChannelLabel,
}: MomentumAndRetentionChartProps) {
  const [chartTab, setChartTab] = useState<'attention' | 'pipeline'>('attention')

  return (
    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 shadow-xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#C9A66B]" />
            {chartTab === 'attention' ? 'Reach & Retention' : 'Leads & Actions Over Time'}
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            {chartTab === 'attention'
              ? `Daily reach and watch retention for ${activeChannelLabel}`
              : `Saves, Shares, DMs, Leads & Calls for ${activeChannelLabel}`}
          </p>
        </div>

        <div className="inline-flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setChartTab('attention')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              chartTab === 'attention'
                ? 'bg-[#C9A66B] text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Reach &amp; Retention
          </button>
          <button
            type="button"
            onClick={() => setChartTab('pipeline')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              chartTab === 'pipeline'
                ? 'bg-[#C9A66B] text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Leads &amp; Actions
          </button>
        </div>
      </div>

      {trendSeries && trendSeries.length > 0 ? (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartTab === 'attention' ? (
              <ComposedChart data={trendSeries}>
                <defs>
                  <linearGradient id="mktGoldArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                <YAxis yAxisId="left" stroke="#94a3b8" fontSize={11} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  stroke="#C9A66B"
                  fontSize={11}
                  unit="%"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="reach"
                  name="Reach / Views"
                  stroke="#38bdf8"
                  fill="url(#mktGoldArea)"
                  strokeWidth={2}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="retentionPct"
                  name="Retention %"
                  stroke="#C9A66B"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#C9A66B' }}
                />
              </ComposedChart>
            ) : (
              <BarChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Bar
                  dataKey="highIntent"
                  name="High-Intent Signals"
                  fill="#C9A66B"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="leads"
                  name="CRM Leads"
                  fill="#a855f7"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="bookedCalls"
                  name="Booked Calls"
                  fill="#34d399"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="h-56 flex flex-col items-center justify-center text-center px-6 border border-dashed border-slate-800 rounded-xl bg-slate-950/50">
          <Sparkles className="w-6 h-6 text-[#C9A66B] mb-2" />
          <p className="text-xs font-semibold text-slate-200">
            Daily trend data appears here automatically as activity comes in.
          </p>
        </div>
      )}
    </div>
  )
}
