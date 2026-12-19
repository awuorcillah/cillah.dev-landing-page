'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { CalendarDays, CheckCircle2, Clock, Loader2, Video, AlertCircle } from 'lucide-react'

interface SlotItem {
  time: string
  available: boolean
  reason?: string
}

interface DayAvailability {
  value: string
  label: string
  slots: SlotItem[]
  hasAvailableSlots: boolean
}

interface AppointmentSummary {
  id: string
  title: string
  clientName: string
  clientEmail: string
  scheduledAt: string
  status: string
  clientConfirmationStatus: string
  meetingLink: string
}

function formatEat(iso: string) {
  try {
    return (
      new Date(iso).toLocaleString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Africa/Nairobi',
      }) + ' EAT'
    )
  } catch {
    return iso
  }
}

export default function RescheduleConsultationPage() {
  const params = useParams<{ token: string }>()
  const token = String(params?.token || '')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [appointment, setAppointment] = useState<AppointmentSummary | null>(null)
  const [days, setDays] = useState<DayAvailability[]>([])
  const [selectedDate, setSelectedDate] = useState<string>('')
  const [selectedTime, setSelectedTime] = useState<string>('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmedResult, setConfirmedResult] = useState<{
    scheduledAtEat: string
    meetingLink: string
  } | null>(null)

  useEffect(() => {
    if (!token) return
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)
      try {
        const [aptRes, slotsRes] = await Promise.all([
          fetch(`/api/consultation/reschedule/${encodeURIComponent(token)}`, { cache: 'no-store' }),
          fetch('/api/calendar/slots', { cache: 'no-store' }),
        ])
        const aptJson = await aptRes.json().catch(() => ({}))
        if (!aptRes.ok || !aptJson?.appointment) {
          if (!cancelled) {
            setError(aptJson?.error || 'This reschedule link is invalid or has expired.')
          }
          return
        }
        const slotsJson = await slotsRes.json().catch(() => ({}))
        const list: DayAvailability[] = Array.isArray(slotsJson?.days) ? slotsJson.days : []
        if (!cancelled) {
          setAppointment(aptJson.appointment)
          setDays(list)
          const firstOpenDay = list.find((d) => d.hasAvailableSlots) || list[0]
          if (firstOpenDay) setSelectedDate(firstOpenDay.value)
        }
      } catch {
        if (!cancelled) {
          setError('Could not load your appointment details. Please refresh and try again.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [token])

  const activeDay = days.find((d) => d.value === selectedDate) || null

  async function handleConfirm() {
    if (!selectedDate || !selectedTime) {
      setSubmitError('Please select a date and time slot first.')
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await fetch(`/api/consultation/reschedule/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: selectedDate, time: selectedTime }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json?.success) {
        setSubmitError(json?.error || 'Could not update your consultation time. Please try again.')
        return
      }
      setConfirmedResult({
        scheduledAtEat: json.scheduledAtEat,
        meetingLink: json.meetingLink,
      })
    } catch {
      setSubmitError('Network error while rescheduling. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#141414] text-[#F9F7F6] px-4 py-12 flex items-center justify-center">
      <div className="w-full max-w-2xl rounded-2xl border border-[#C9A66B]/25 bg-[#1C1C1C] p-6 md:p-8 shadow-2xl">
        <div className="mb-6">
          <p className="text-xs uppercase tracking-[0.2em] text-[#C9A66B] font-semibold">
            Cillah AI Automation
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-light text-[#F9F7F6]">
            Reschedule Your Consultation
          </h1>
          <p className="mt-1 text-sm text-[#F9F7F6]/65">
            Your consultation is already paid — pick any new available date and time below at no
            extra charge.
          </p>
        </div>

        {loading && (
          <div className="py-12 flex flex-col items-center gap-3 text-[#F9F7F6]/70">
            <Loader2 className="h-6 w-6 animate-spin text-[#C9A66B]" />
            <p className="text-sm">Loading live calendar availability...</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm text-red-200">{error}</p>
              <Link
                href="/book-consultation"
                className="inline-block mt-3 text-sm text-[#C9A66B] hover:underline"
              >
                Go to Booking Page →
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && confirmedResult && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-6 space-y-4">
            <div className="flex items-center gap-3 text-emerald-300">
              <CheckCircle2 className="h-6 w-6 shrink-0" />
              <h2 className="text-lg font-medium">Appointment Rescheduled!</h2>
            </div>
            <p className="text-sm text-[#F9F7F6]/85">
              Hi {appointment?.clientName}, your 1-on-1 AI Strategy &amp; Architecture Call is now
              confirmed for:
            </p>
            <div className="rounded-lg bg-[#141414] border border-[#F9F7F6]/10 p-4 space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[#C9A66B]" />
                <span>{confirmedResult.scheduledAtEat}</span>
              </div>
              <div className="flex items-center gap-2">
                <Video className="h-4 w-4 text-[#C9A66B]" />
                <a
                  href={confirmedResult.meetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#C9A66B] hover:underline break-all"
                >
                  {confirmedResult.meetingLink}
                </a>
              </div>
            </div>
            <p className="text-xs text-[#F9F7F6]/60">
              A fresh calendar invite (.ics) has been sent to your email and your WhatsApp
              reminders have been updated for the new time.
            </p>
            <Link
              href="/"
              className="inline-block rounded-lg bg-[#C9A66B] px-5 py-2.5 text-sm font-semibold text-[#141414] hover:opacity-90 transition"
            >
              Back to cillah.dev
            </Link>
          </div>
        )}

        {!loading && !error && appointment && !confirmedResult && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#F9F7F6]/10 bg-[#141414] p-4 text-sm space-y-1">
              <div className="text-xs uppercase tracking-wider text-[#F9F7F6]/50">
                Current Appointment ({appointment.clientName})
              </div>
              <div className="font-medium text-[#F9F7F6]">{formatEat(appointment.scheduledAt)}</div>
              <div className="text-xs text-emerald-400">Paid • No extra payment required</div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#F9F7F6]/85 mb-2">
                1. Choose a new date
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {days.map((day) => {
                  const isSelected = day.value === selectedDate
                  return (
                    <button
                      key={day.value}
                      type="button"
                      disabled={!day.hasAvailableSlots}
                      onClick={() => {
                        setSelectedDate(day.value)
                        setSelectedTime('')
                        setSubmitError(null)
                      }}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition text-left ${
                        isSelected
                          ? 'border-[#C9A66B] bg-[#C9A66B]/15 text-[#C9A66B]'
                          : day.hasAvailableSlots
                          ? 'border-[#F9F7F6]/15 bg-[#141414] text-[#F9F7F6]/85 hover:border-[#C9A66B]/50'
                          : 'border-[#F9F7F6]/5 bg-[#141414]/40 text-[#F9F7F6]/30 cursor-not-allowed'
                      }`}
                    >
                      {day.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {activeDay && (
              <div>
                <label className="block text-sm font-medium text-[#F9F7F6]/85 mb-2">
                  2. Choose a time (EAT — Nairobi)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {activeDay.slots.map((slot) => {
                    const isSelected = slot.time === selectedTime
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => {
                          setSelectedTime(slot.time)
                          setSubmitError(null)
                        }}
                        className={`rounded-lg border px-3 py-2.5 text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                          isSelected
                            ? 'border-[#C9A66B] bg-[#C9A66B] text-[#141414]'
                            : slot.available
                            ? 'border-[#F9F7F6]/15 bg-[#141414] text-[#F9F7F6]/90 hover:border-[#C9A66B]/50'
                            : 'border-[#F9F7F6]/5 bg-[#141414]/40 text-[#F9F7F6]/25 line-through cursor-not-allowed'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {slot.time}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {submitError && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                {submitError}
              </div>
            )}

            <button
              type="button"
              disabled={!selectedDate || !selectedTime || submitting}
              onClick={handleConfirm}
              className="w-full rounded-xl bg-[#C9A66B] px-6 py-3.5 text-sm font-semibold text-[#141414] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating Calendar...
                </>
              ) : (
                'Confirm New Date & Time (No Extra Payment)'
              )}
            </button>
          </div>
        )}
      </div>
    </main>
  )
}
