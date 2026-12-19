'use client'

import { Suspense, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  AUDIT_BOTTLENECKS,
  AUDIT_BUDGET_TIERS,
  AUDIT_INDUSTRIES,
  AUDIT_TEAM_SIZES,
  type AuditBottleneckId,
  type AuditBudgetTier,
  type AuditEvaluationResult,
  type AuditTeamSize,
} from '@/lib/audit-scoring'
import { COUNTRY_DIAL_CODES } from '@/lib/country-codes'
import { CONSULTATION_PRICE_KES_FORMATTED } from '@/lib/consultation-price'
import { toast } from 'sonner'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Layers,
  Loader2,
  Rocket,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react'

type AuditStep = 1 | 2 | 3 | 4 | 5 | 6

function AuditFunnelInner() {
  const searchParams = useSearchParams()
  const sourceChannel = useMemo(() => {
    const raw =
      searchParams.get('src') ||
      searchParams.get('utm_source') ||
      searchParams.get('ref') ||
      ''
    const clean = raw.toLowerCase().replace(/[^a-z0-9_-]/g, '')
    if (!clean) return 'website_form'
    return `${clean}_audit`
  }, [searchParams])

  const [step, setStep] = useState<AuditStep>(1)

  // Quiz Answers
  const [industry, setIndustry] = useState<string>('')
  const [teamSize, setTeamSize] = useState<AuditTeamSize | ''>('')
  const [bottlenecks, setBottlenecks] = useState<AuditBottleneckId[]>([])
  const [budgetTier, setBudgetTier] = useState<AuditBudgetTier | ''>('')

  // Contact Capture (Step 5)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phonePrefix, setPhonePrefix] = useState('+254')
  const [phone, setPhone] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [website, setWebsite] = useState('')
  const [primaryGoal, setPrimaryGoal] = useState('')

  // Result State (Step 6)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<{
    evaluation: AuditEvaluationResult
    consultationUrl: string
    signupUrl: string
  } | null>(null)

  const toggleBottleneck = (id: AuditBottleneckId) => {
    setBottlenecks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleSubmitAudit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fullName.trim() || !email.trim()) {
      toast.error('Enter your name and email to unlock your custom AI audit.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          industry: industry || 'other',
          teamSize: teamSize || 'small_2_10',
          bottlenecks,
          budgetTier: budgetTier || 'exploring',
          fullName: fullName.trim(),
          email: email.trim(),
          phonePrefix,
          phone: phone.trim(),
          companyName: companyName.trim(),
          website: website.trim(),
          primaryGoal: primaryGoal.trim(),
          sourceChannel,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.evaluation) {
        throw new Error(json.error || 'Could not generate your audit report.')
      }

      setResult({
        evaluation: json.evaluation,
        consultationUrl: json.consultationUrl,
        signupUrl: json.signupUrl,
      })
      setStep(6)
    } catch (err: any) {
      toast.error(err?.message || 'Could not complete audit. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const progressPct = step === 6 ? 100 : Math.round(((step - 1) / 5) * 100)

  return (
    <div className="min-h-screen bg-[#090B12] text-slate-100 relative overflow-hidden flex flex-col">
      {/* Warm luxury obsidian-gold backdrop */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[560px] h-[360px] bg-[#C9A66B]/[0.08] rounded-full blur-[130px] pointer-events-none" />

      {/* Minimal Header */}
      <header className="relative z-10 border-b border-white/[0.06] bg-[#090B12]/80 backdrop-blur-xl">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full overflow-hidden border border-[#C9A66B]/45 shadow-md">
              <img
                src="/images/cillah-emblem.png"
                alt="cillah.dev"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="leading-tight">
              <span className="text-sm font-black tracking-tight text-white block">cillah.dev</span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C9A66B] block">
                60-Second AI Audit
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3 text-xs">
            <Link
              href="/signup"
              className="hidden sm:inline-flex items-center gap-1.5 text-slate-300 hover:text-[#E5C687] font-semibold transition-colors"
            >
              Launch Workspace
            </Link>
            <Link
              href="/book-consultation"
              className="px-3.5 py-1.5 rounded-full bg-[#C9A66B]/15 border border-[#C9A66B]/40 text-[#E5C687] font-bold hover:bg-[#C9A66B]/25 transition-colors"
            >
              Book Call
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-2xl space-y-6">
          {/* Progress Header (Steps 1–5) */}
          {step < 6 && (
            <div className="space-y-3 text-center">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C9A66B]/12 border border-[#C9A66B]/35 text-[11px] font-bold text-[#E5C687]">
                <Clock className="w-3.5 h-3.5" />
                <span>60-Second AI Readiness &amp; ROI Check</span>
              </div>

              <div className="w-full max-w-md mx-auto space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                  <span>Step {step} of 5</span>
                  <span>{progressPct}% complete</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#C9A66B] to-[#E5C687] transition-all duration-300"
                    style={{ width: `${Math.max(12, progressPct)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: INDUSTRY */}
          {step === 1 && (
            <div className="rounded-3xl bg-[#0F1422] border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="space-y-1.5 text-center">
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  What type of business are you scaling?
                </h1>
                <p className="text-xs sm:text-sm text-slate-400">
                  We tailor your AI automation roadmap to your exact industry workflows.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {AUDIT_INDUSTRIES.map((item) => {
                  const selected = industry === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setIndustry(item.id)
                        setStep(2)
                      }}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        selected
                          ? 'bg-[#C9A66B]/15 border-[#C9A66B] text-white'
                          : 'bg-[#090B12] border-white/10 hover:border-[#C9A66B]/60 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xl">{item.icon}</span>
                        <span className="text-sm font-bold">{item.label}</span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* STEP 2: TEAM SIZE */}
          {step === 2 && (
            <div className="rounded-3xl bg-[#0F1422] border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="space-y-1.5 text-center">
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  How big is your team right now?
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  Helps us calculate your weekly time savings and ideal architecture.
                </p>
              </div>

              <div className="space-y-2.5">
                {AUDIT_TEAM_SIZES.map((item) => {
                  const selected = teamSize === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTeamSize(item.id)
                        setStep(3)
                      }}
                      className={`w-full p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        selected
                          ? 'bg-[#C9A66B]/15 border-[#C9A66B]'
                          : 'bg-[#090B12] border-white/10 hover:border-[#C9A66B]/60'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-bold text-white">{item.label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{item.subtitle}</p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            </div>
          )}

          {/* STEP 3: BOTTLENECKS (MULTI-SELECT) */}
          {step === 3 && (
            <div className="rounded-3xl bg-[#0F1422] border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="space-y-1.5 text-center">
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Where are you losing the most time or revenue?
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  Select all bottlenecks that apply to your business right now.
                </p>
              </div>

              <div className="space-y-2.5">
                {AUDIT_BOTTLENECKS.map((item) => {
                  const selected = bottlenecks.includes(item.id)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleBottleneck(item.id)}
                      className={`w-full p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-start justify-between gap-3 ${
                        selected
                          ? 'bg-[#C9A66B]/15 border-[#C9A66B]'
                          : 'bg-[#090B12] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-bold text-white">{item.label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{item.subtitle}</p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                          selected
                            ? 'bg-[#C9A66B] border-[#C9A66B] text-[#090B12]'
                            : 'border-white/25'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <button
                  type="button"
                  disabled={bottlenecks.length === 0}
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#C9A66B] to-[#E5C687] text-[#090B12] font-black text-xs shadow-lg shadow-[#C9A66B]/20 cursor-pointer disabled:opacity-40"
                >
                  Continue <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: INVESTMENT READINESS FILTER */}
          {step === 4 && (
            <div className="rounded-3xl bg-[#0F1422] border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="space-y-1.5 text-center">
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  What monthly investment range fits your automation goal?
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  So we recommend the smartest path — free resources, modular SaaS, or a custom build.
                </p>
              </div>

              <div className="space-y-2.5">
                {AUDIT_BUDGET_TIERS.map((item) => {
                  const selected = budgetTier === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setBudgetTier(item.id)
                        setStep(5)
                      }}
                      className={`w-full p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        selected
                          ? 'bg-[#C9A66B]/15 border-[#C9A66B]'
                          : 'bg-[#090B12] border-white/10 hover:border-[#C9A66B]/60'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-bold text-white">{item.label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{item.subtitle}</p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            </div>
          )}

          {/* STEP 5: CONTACT CAPTURE */}
          {step === 5 && (
            <form
              onSubmit={handleSubmitAudit}
              className="rounded-3xl bg-[#0F1422] border border-white/10 p-6 sm:p-8 shadow-2xl space-y-5"
            >
              <div className="space-y-1.5 text-center">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C9A66B]">
                  Almost Done
                </p>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Unlock Your Personalized AI Audit Score
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  See your readiness score, estimated hours saved, and tailored next step instantly.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">Work Email *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2">
                <div className="col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">Country Code</label>
                  <select
                    value={phonePrefix}
                    onChange={(e) => setPhonePrefix(e.target.value)}
                    className="w-full h-11 px-2 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                  >
                    {COUNTRY_DIAL_CODES.map((c) => (
                      <option key={`${c.iso}-${c.code}`} value={c.code} className="bg-[#0F1422]">
                        {c.flag} {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-3 space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">
                    WhatsApp / Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="712 345 678"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">
                    Company / Organization Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Acme Enterprises Ltd"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">
                    Website / LinkedIn (Optional)
                  </label>
                  <input
                    type="text"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://yourcompany.com"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 block">
                  #1 Outcome You Want in the Next 90 Days (Optional)
                </label>
                <textarea
                  rows={2}
                  value={primaryGoal}
                  onChange={(e) => setPrimaryGoal(e.target.value)}
                  placeholder="e.g. Stop losing Instagram/WhatsApp leads and automate client follow-ups..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#C9A66B] to-[#E5C687] hover:opacity-95 text-[#090B12] font-black text-xs sm:text-sm shadow-lg shadow-[#C9A66B]/25 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Scoring Your Audit...
                    </>
                  ) : (
                    <>
                      See My AI Audit Report <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* STEP 6: PERSONALIZED DIAGNOSIS & SMART ROUTING */}
          {step === 6 && result && (
            <div className="space-y-5">
              <div className="rounded-3xl bg-[#0F1422] border border-[#C9A66B]/40 p-6 sm:p-8 shadow-2xl space-y-6">
                {/* Score & Tier Banner */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
                  <div className="space-y-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase border ${
                        result.evaluation.tier === 'hot'
                          ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                          : result.evaluation.tier === 'warm'
                          ? 'bg-[#C9A66B]/15 border-[#C9A66B]/50 text-[#E5C687]'
                          : 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                      }`}
                    >
                      {result.evaluation.tier === 'hot' ? (
                        <Flame className="w-3.5 h-3.5" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{result.evaluation.tierLabel}</span>
                    </span>
                    <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                      {result.evaluation.headline}
                    </h1>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="rounded-2xl bg-[#090B12] border border-[#C9A66B]/40 px-4 py-2.5 text-center">
                      <p className="text-2xl sm:text-3xl font-black text-[#E5C687]">
                        {result.evaluation.score}
                        <span className="text-xs text-slate-400 font-semibold">/100</span>
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                        AI Score
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#090B12] border border-emerald-500/30 px-4 py-2.5 text-center">
                      <p className="text-2xl sm:text-3xl font-black text-emerald-400">
                        ~{result.evaluation.hoursSavedPerWeek}h
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                        Saved / Wk
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tailored Findings */}
                <div className="space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#C9A66B] flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5" /> Key Findings for{' '}
                    {companyName || fullName.split(' ')[0]}
                  </p>
                  <ul className="space-y-2.5">
                    {result.evaluation.findings.map((finding) => (
                      <li
                        key={finding}
                        className="flex items-start gap-2.5 rounded-2xl bg-[#090B12]/80 border border-white/[0.07] p-3.5 text-xs text-slate-200 leading-relaxed"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{finding}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Recommended Departments & Investment */}
                <div className="rounded-2xl bg-[#090B12] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <span className="text-slate-400 block text-[11px]">
                      Recommended Workspace Modules
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {result.evaluation.recommendedDepartments.map((d) => (
                        <span
                          key={d}
                          className="px-2.5 py-0.5 rounded-full bg-[#C9A66B]/15 border border-[#C9A66B]/40 text-[#E5C687] font-bold capitalize"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-slate-400 block text-[11px]">Estimated Investment</span>
                    <span className="font-bold text-white">
                      {result.evaluation.recommendedInvestmentLabel}
                    </span>
                  </div>
                </div>

                {/* SMART FILTERED CTA ROUTING */}
                <div className="space-y-3 pt-2">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {result.evaluation.summary}
                  </p>

                  {result.evaluation.recommendedPath === 'consultation' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Link
                        href={result.consultationUrl}
                        className="flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-gradient-to-r from-[#C9A66B] to-[#E5C687] hover:opacity-95 text-[#090B12] font-black text-xs sm:text-sm shadow-lg shadow-[#C9A66B]/25 transition-all"
                      >
                        <Calendar className="w-4 h-4 shrink-0" />
                        <span>Book 1-on-1 Strategy Call ({CONSULTATION_PRICE_KES_FORMATTED})</span>
                      </Link>
                      <Link
                        href={result.signupUrl}
                        className="flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/15 text-white font-bold text-xs sm:text-sm transition-colors"
                      >
                        <Rocket className="w-4 h-4 text-[#C9A66B]" />
                        <span>Launch Self-Serve Workspace</span>
                      </Link>
                    </div>
                  )}

                  {result.evaluation.recommendedPath === 'signup' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Link
                        href={result.signupUrl}
                        className="flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-gradient-to-r from-[#C9A66B] to-[#E5C687] hover:opacity-95 text-[#090B12] font-black text-xs sm:text-sm shadow-lg shadow-[#C9A66B]/25 transition-all"
                      >
                        <Rocket className="w-4 h-4 shrink-0" />
                        <span>Launch Recommended Workspace</span>
                      </Link>
                      <Link
                        href={result.consultationUrl}
                        className="flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/15 text-white font-bold text-xs sm:text-sm transition-colors"
                      >
                        <Calendar className="w-4 h-4 text-[#C9A66B]" />
                        <span>Book Strategy Call ({CONSULTATION_PRICE_KES_FORMATTED})</span>
                      </Link>
                    </div>
                  )}

                  {result.evaluation.recommendedPath === 'nurture' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Link
                        href="/use-cases"
                        className="flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-gradient-to-r from-[#C9A66B] to-[#E5C687] hover:opacity-95 text-[#090B12] font-black text-xs sm:text-sm shadow-lg shadow-[#C9A66B]/25 transition-all"
                      >
                        <Layers className="w-4 h-4 shrink-0" />
                        <span>Explore Real AI Case Studies</span>
                      </Link>
                      <Link
                        href="/articles"
                        className="flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/15 text-white font-bold text-xs sm:text-sm transition-colors"
                      >
                        <BookOpen className="w-4 h-4 text-[#C9A66B]" />
                        <span>Read Free Automation Guides</span>
                      </Link>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5 pt-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      Your details are pre-filled so you will not have to type them again.
                    </span>
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

export default function AuditPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#090B12] flex items-center justify-center text-[#C9A66B] text-sm gap-2">
          <Sparkles className="w-5 h-5 animate-spin" />
          <span>Loading 60-second AI audit...</span>
        </div>
      }
    >
      <AuditFunnelInner />
    </Suspense>
  )
}
