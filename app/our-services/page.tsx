"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { motion, AnimatePresence } from "framer-motion"
import { Navbar } from "@/components/navbar"
import { Footer } from "@/components/footer"
import { CONSULTATION_PRICE_DISPLAY } from "@/lib/consultation-price"
import {
  Check,
  Sparkles,
  Globe,
  Bot,
  ArrowRight,
  Send,
  HelpCircle,
  ChevronDown,
  Building2,
  TrendingUp,
  Megaphone,
  Mail,
  X,
  ArrowDown,
  Layers,
} from "lucide-react"
import { FAQS_BY_SERVICE } from "@/lib/faqs-data"

interface PyramidServiceNode {
  id: string
  tierLabel: string
  badge: string
  title: string
  shortSummary: string
  chips: string[]
  icon: "website" | "backend" | "sales" | "ai_inbox" | "marketing" | "b2b"
  tagline: string
  description: string
  connectsNote: string
  benefits: { title: string; desc: string }[]
}

const PYRAMID_SERVICES: Record<
  "website" | "backend" | "sales" | "ai_inbox" | "marketing" | "b2b",
  PyramidServiceNode
> = {
  website: {
    id: "website",
    tierLabel: "Top of the Pyramid • Tier 1",
    badge: "Front-End Storefront",
    title: "Website — What Your Customers See",
    shortSummary:
      "Your digital storefront: your services, location, portfolio, instant bookings, and direct payments — designed to win trust on first glance.",
    chips: ["Services & Location", "Mobile-First", "M-Pesa & Card Payments"],
    icon: "website",
    tagline:
      "A luxury, lightning-fast front-end storefront that makes customers trust your brand immediately and take action in seconds.",
    description:
      "Most business websites are static brochures that just sit online. We build your website as an active digital storefront where clients immediately see your services, location, case studies, and offers — and can book a consultation, take an interactive audit, or pay directly on their phones without waiting for a callback.",
    connectsNote:
      "Every form, booking, payment, and inquiry on your storefront flows automatically down into your private Back-End Office — zero manual copying.",
    benefits: [
      {
        title: "Instant Credibility & Clarity",
        desc: "Showcases your services, location, proof of work, and pricing cleanly so visitors immediately understand why to choose you.",
      },
      {
        title: "Built Mobile-First",
        desc: "Over 80% of buyers browse from their phones. Every page loads fast with clean swipe-friendly navigation and zero clutter.",
      },
      {
        title: "Direct Client Payments & Bookings",
        desc: "Clients can book appointments and pay consultation fees or retainers directly via M-Pesa or Card with instant confirmation.",
      },
      {
        title: "Connected to Your Back-End",
        desc: "Nothing gets lost in email forms — every customer action lands directly inside your internal office ready for your team.",
      },
    ],
  },
  backend: {
    id: "backend",
    tierLabel: "Middle Layer • Tier 2",
    badge: "Private Back-End",
    title: "Internal Team's Office",
    shortSummary:
      "Behind your storefront sits a private, secure workspace where your staff runs daily operations across Sales & Marketing — with zero spreadsheet chaos.",
    chips: ["Private Staff Logins", "Role Permissions", "Live Department Hub"],
    icon: "backend",
    tagline:
      "One private command center behind your website where your internal team collaborates, tracks every customer, and sees business happen in real time.",
    description:
      "While your customers only see your sleek front-end website, you and your staff log into a private back-end office built around your real departments. You control exactly who sees what (Admins, Sales Agents, Marketing Publishers, Analysts), monitor team performance, and keep every customer record in one central place.",
    connectsNote:
      "Your Internal Office branches directly into your Sales CRM, Marketing & Unified Chats Hub, and B2B Outreach Engine below.",
    benefits: [
      {
        title: "Dedicated Department Workspaces",
        desc: "Switch cleanly between Sales, Marketing, and Finance without juggling 6 disconnected subscriptions or passwords.",
      },
      {
        title: "Role-Based Staff Access",
        desc: "Invite team members with clear permissions — everyone sees their own work while leadership gets full executive visibility.",
      },
      {
        title: "Zero Messy Spreadsheets",
        desc: "Replace scattered WhatsApp screenshots and Excel sheets with one live database that updates in real time across your whole team.",
      },
      {
        title: "Full Activity & Accountability",
        desc: "See every follow-up logged, every chat handled, and every deal moving forward — even when you are away from the office.",
      },
    ],
  },
  sales: {
    id: "sales",
    tierLabel: "Foundation Branch 01 • Sales",
    badge: "Sales Department",
    title: "CRM, AI Agents & Pipeline Stages",
    shortSummary:
      "See every lead move through clear pipeline stages with AI sales agents, follow-up reminders, and scheduled consultations in one central place.",
    chips: ["Pipeline Stages", "AI Sales Agents", "Follow-Up Reminders"],
    icon: "sales",
    tagline:
      "Never lose a warm lead again — organize every buyer in visual pipeline stages backed by AI agents and timely follow-up reminders.",
    description:
      "When customer details live across personal phones and scattered DMs, follow-ups slip and repeat sales disappear. Your Sales Department puts every lead in one visual pipeline (Nurture → Booked Consultations → Retainer → Closed Won), equips your team with AI sales agents to draft replies and qualify buyers, and reminds reps exactly who to call next.",
    connectsNote:
      "Leads captured from your Website, Unified Chats, and B2B Outreach automatically land right inside your Sales pipeline with full notes attached.",
    benefits: [
      {
        title: "Visual Pipeline With Clear Stages",
        desc: "Know at a glance who needs nurturing, who booked a consultation, who is on retainer, and who is ready to close.",
      },
      {
        title: "AI Sales Agents & Instant Drafting",
        desc: "Trained AI agents qualify buyers, check availability, and help your team send sharp, personalized follow-ups in seconds.",
      },
      {
        title: "Scheduled Follow-Ups & Reminders",
        desc: "Set exact follow-up dates, reasons, and notes inside each lead drawer so no prospect or past client is ever forgotten.",
      },
      {
        title: "Easier Reselling & Customer History",
        desc: "Because all conversations, scores, and past deals convene in one place, upselling and checking in on past clients becomes effortless.",
      },
    ],
  },
  ai_inbox: {
    id: "ai_inbox",
    tierLabel: "Foundation Branch 02 • 24/7 AI Agents",
    badge: "Autonomous AI Inbox",
    title: "Autonomous AI Agents for Your Inbox",
    shortSummary:
      "An AI agent that knows your live inventory, exact pieces available, and prices — closing e-commerce buyers until they pay, or qualifying real estate buyers and assigning them to your sales team.",
    chips: ["Live Inventory & Price", "E-Commerce: Closes & Collects", "Real Estate: Qualifies & Assigns"],
    icon: "ai_inbox",
    tagline:
      "Trained AI agents inside your inboxes that know what you sell, how many pieces are available, and exact pricing — closing sales or qualifying high-value leads around the clock.",
    description:
      "Instead of making interested customers wait hours for a reply, your Autonomous AI Agent connects directly to your live inventory and responds in seconds across WhatsApp, Instagram, Facebook, Email, and website chat. For e-commerce businesses, it confirms available pieces, quotes prices, collects payment, and simply notifies you once the customer has paid. For real estate and high-ticket sales, it qualifies the prospect with their full name, phone number, budget, and preferences — then automatically assigns them to a Sales Agent or Relationship Manager to nurture to closing.",
    connectsNote:
      "Paid orders and newly qualified leads flow straight into your Sales CRM pipeline and notify the assigned Sales Agent or Relationship Manager immediately.",
    benefits: [
      {
        title: "Knows Your Live Inventory, Stock & Prices",
        desc: "Reads your real-time catalog or listings so it always knows what you are selling, how many pieces or units are left, and the exact price.",
      },
      {
        title: "E-Commerce: Closes & Notifies You Once Paid",
        desc: "Guides the buyer from inquiry to checkout, confirms stock availability, sends payment prompts, and alerts you the moment payment lands.",
      },
      {
        title: "Real Estate: Qualifies & Assigns to Your Team",
        desc: "Collects full name, phone number, budget, location, and preferences — then assigns the qualified buyer to a Sales Agent or Relationship Manager to nurture to a sale.",
      },
      {
        title: "24/7 Instant Replies + Seamless Human Handoff",
        desc: "Answers inquiries day and night across your inboxes and cleanly flags Request Human whenever a client asks to speak with a team member.",
      },
    ],
  },
  marketing: {
    id: "marketing",
    tierLabel: "Foundation Branch 03 • Marketing",
    badge: "Marketing Department",
    title: "Post Everywhere & Control All Chats in One Place",
    shortSummary:
      "Publish across channels from one composer and handle WhatsApp, Email, Instagram & Facebook chats in one inbox — with automatic team member tagging.",
    chips: ["Post From One Place", "WhatsApp • Email • IG • FB", "Team Chat Tagging"],
    icon: "marketing",
    tagline:
      "Publish content everywhere from one dashboard and control every customer conversation across WhatsApp, Email, Instagram, Facebook & YouTube in one unified inbox.",
    description:
      "Stop jumping between 5 phones and 6 apps just to post content and answer messages. From one Marketing Hub, your team uploads once to post or schedule across Instagram, Facebook, LinkedIn, YouTube, TikTok & WhatsApp — and manages every incoming & outgoing chat (including Gmail & Outlook emails) in one live inbox. AI answers first, escalates to Request Human when needed, and the instant a team member replies, that chat is automatically tagged to them.",
    connectsNote:
      "Every warm prospect who messages your social pages or emails can be routed straight to your Sales Department without switching apps.",
    benefits: [
      {
        title: "Post & Schedule From One Place",
        desc: "Upload photos, Reels, or videos once, pick your connected channels, and publish or schedule across all platforms in one click.",
      },
      {
        title: "All Chats in One Unified Inbox",
        desc: "Read and reply to WhatsApp, Gmail, Outlook, Instagram DMs & comments, Facebook Messenger, and YouTube comments from one screen — even across multiple pages.",
      },
      {
        title: "AI-First + Automatic Team Tagging",
        desc: "AI bot handles incoming chats first, flags Request Human when a real person is needed, and automatically tags the exact team member who steps in to reply.",
      },
      {
        title: "Unified Channel Analytics",
        desc: "See combined reach, impressions, views, and team output across all connected accounts in one simple executive view.",
      },
    ],
  },
  b2b: {
    id: "b2b",
    tierLabel: "Foundation Branch 04 • Outbound Growth",
    badge: "B2B Email Marketing",
    title: "Direct-to-Decision-Maker Outreach",
    shortSummary:
      "Targeted B2B email campaigns that land directly in the inboxes of verified CEOs, founders, and department heads ready to buy.",
    chips: ["Verified Decision Makers", "Protected Domains", "Booked B2B Calls"],
    icon: "b2b",
    tagline:
      "Fill your pipeline with pre-qualified meetings with CEOs, founders, and budget holders — without your team wasting hours manually prospecting.",
    description:
      "Waiting for high-value corporate clients to stumble onto your social media leaves revenue on the table. We source verified decision-makers matching your exact industry and role, launch personalized direct email campaigns on protected outreach infrastructure, and convert interested replies straight into booked meetings on your Sales calendar.",
    connectsNote:
      "Every interested decision-maker reply feeds directly into your Sales CRM pipeline so your closers only spend time on warm B2B opportunities.",
    benefits: [
      {
        title: "Direct C-Suite & Decision-Maker Access",
        desc: "Bypass gatekeepers and reach verified CEOs, Managing Directors, and Heads of Department who actually hold budget authority.",
      },
      {
        title: "100% Main Domain Protection",
        desc: "Runs on isolated, warmed outreach domains with SPF, DKIM, and DMARC authentication so your primary company email stays completely safe.",
      },
      {
        title: "Automated Multi-Step Follow-Ups",
        desc: "Polite, tailored follow-up sequences run automatically until a prospect replies — turning cold contacts into warm sales calls.",
      },
      {
        title: "Predictable Monthly Pipeline",
        desc: "Turn irregular word-of-mouth referrals into a steady, measurable flow of high-value B2B conversations every single month.",
      },
    ],
  },
}

function renderNodeIcon(icon: PyramidServiceNode["icon"], className = "h-5 w-5 text-[#C9A66B]") {
  switch (icon) {
    case "website":
      return <Globe className={className} />
    case "backend":
      return <Building2 className={className} />
    case "sales":
      return <TrendingUp className={className} />
    case "ai_inbox":
      return <Bot className={className} />
    case "marketing":
      return <Megaphone className={className} />
    case "b2b":
      return <Mail className={className} />
  }
}

export default function ServicesPage() {
  const [activeCategory, setActiveCategory] = useState<string>("all")
  const [openFaq, setOpenFaq] = useState<string | null>("web-1")
  const [heroSceneIdx, setHeroSceneIdx] = useState<number>(0)
  const [extraScenesReady, setExtraScenesReady] = useState<boolean>(false)
  const [selectedService, setSelectedService] = useState<PyramidServiceNode | null>(null)

  const openServiceDetail = (service: PyramidServiceNode) => {
    setSelectedService(service)
    if (typeof window !== "undefined" && window.location.hash !== `#service-${service.id}`) {
      window.history.pushState(
        { serviceId: service.id },
        "",
        `${window.location.pathname}${window.location.search}#service-${service.id}`
      )
    }
  }

  const closeServiceDetail = () => {
    if (typeof window !== "undefined" && window.location.hash.startsWith("#service-")) {
      window.history.back()
      return
    }
    setSelectedService(null)
  }

  // Pressing phone Back button while reading a service placecard closes it back to the pyramid
  useEffect(() => {
    if (typeof window === "undefined") return
    const syncFromHash = () => {
      const hash = window.location.hash
      if (hash.startsWith("#service-")) {
        const id = hash.replace("#service-", "") as keyof typeof PYRAMID_SERVICES
        if (PYRAMID_SERVICES[id]) {
          setSelectedService(PYRAMID_SERVICES[id])
          return
        }
      }
      setSelectedService(null)
    }
    syncFromHash()
    window.addEventListener("popstate", syncFromHash)
    return () => window.removeEventListener("popstate", syncFromHash)
  }, [])

  useEffect(() => {
    const t = window.setTimeout(() => setExtraScenesReady(true), 350)
    return () => window.clearTimeout(t)
  }, [])

  // Close "Read more" placecard modal on Escape
  useEffect(() => {
    if (!selectedService) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeServiceDetail()
    }
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = ""
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [selectedService])

  const heroScenes = [
    {
      src: "/images/services-nairobi-1.jpg",
      alt: "Kenyan software architect designing business systems in a modern Nairobi studio",
      objectPosition: "object-[72%_25%]",
      durationMs: 4500,
      fromScale: 1.0,
      toScale: 1.07,
    },
    {
      src: "/images/services-nairobi-2.jpg",
      alt: "Modern Nairobi sales and marketing team collaborating around a unified live dashboard",
      objectPosition: "object-[52%_25%]",
      durationMs: 4500,
      fromScale: 1.06,
      toScale: 1.0,
    },
    {
      src: "/images/services-nairobi-3.jpg",
      alt: "Business founder overlooking Nairobi skyline at dusk while automated systems work after hours",
      objectPosition: "object-[70%_20%]",
      durationMs: 5500,
      fromScale: 1.0,
      toScale: 1.06,
    },
  ]

  useEffect(() => {
    const timer = setTimeout(() => {
      setHeroSceneIdx((prev) => (prev + 1) % heroScenes.length)
    }, heroScenes[heroSceneIdx].durationMs)
    return () => clearTimeout(timer)
  }, [heroSceneIdx])

  const countByCategory = (cat: string) =>
    FAQS_BY_SERVICE.filter((item) => item.category === cat).length

  const categories = [
    { id: "all", label: `All Questions (${FAQS_BY_SERVICE.length})` },
    { id: "web-apps", label: `Web & Backend (${countByCategory("web-apps")})` },
    { id: "ai-agents", label: `AI Inbox Automation (${countByCategory("ai-agents")})` },
    { id: "automation", label: `AI Workflow Automation (${countByCategory("automation")})` },
    { id: "outreach", label: `B2B Cold Email Outreach (${countByCategory("outreach")})` },
  ]

  const filteredFaqs =
    activeCategory === "all"
      ? FAQS_BY_SERVICE
      : FAQS_BY_SERVICE.filter((item) => item.category === activeCategory)

  const baseDepartments: PyramidServiceNode[] = [
    PYRAMID_SERVICES.sales,
    PYRAMID_SERVICES.ai_inbox,
    PYRAMID_SERVICES.marketing,
    PYRAMID_SERVICES.b2b,
  ]

  return (
    <>
      <Navbar />

      <main className="min-h-screen bg-[#07070B] text-[#F9F7F6] overflow-x-hidden font-sans font-light relative pb-20 selection:bg-[#C9A66B]/30">
        {/* Ambient background glows */}
        <div className="absolute top-0 right-1/4 w-[500px] h-[500px] rounded-full bg-[#C9A66B]/5 blur-[140px] pointer-events-none -z-10" />
        <div className="absolute top-1/2 left-1/4 w-[600px] h-[600px] rounded-full bg-[#C9A66B]/3 blur-[160px] pointer-events-none -z-10" />

        {/* HERO HEADER (Exact header image reel & words preserved) */}
        <section className="relative min-h-[72vh] md:min-h-[80vh] pt-36 pb-20 md:pt-44 md:pb-24 flex flex-col items-center justify-center border-b border-white/5 overflow-hidden">
          {/* 3-Scene Cinematic Nairobi Systems Background Reel */}
          <div
            className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden"
            aria-hidden="true"
          >
            {heroScenes.map((scene, idx) => {
              if (idx > 0 && !extraScenesReady) return null
              const isActive = idx === heroSceneIdx
              return (
                <motion.div
                  key={scene.src}
                  initial={false}
                  animate={{
                    opacity: isActive ? 1 : 0,
                    scale: isActive ? scene.toScale : scene.fromScale,
                  }}
                  transition={{
                    opacity: { duration: 1.1, ease: "easeInOut" },
                    scale: { duration: scene.durationMs / 1000 + 1.1, ease: "easeOut" },
                  }}
                  className="absolute inset-0 will-change-transform"
                >
                  <Image
                    src={scene.src}
                    alt={scene.alt}
                    fill
                    priority={idx === 0}
                    fetchPriority={idx === 0 ? "high" : "low"}
                    quality={75}
                    sizes="100vw"
                    className={`object-cover ${scene.objectPosition}`}
                  />
                </motion.div>
              )
            })}

            {/* Luxury Dark Editorial Overlays for Crisp Readability */}
            <div className="absolute inset-0 bg-[#07070B]/52" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#07070B]/80 via-[#07070B]/35 to-[#07070B]" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(7,7,11,0.60)_0%,rgba(7,7,11,0.22)_65%,rgba(7,7,11,0.75)_100%)]" />
          </div>

          <div className="container mx-auto max-w-5xl px-6 md:px-12 relative z-10 text-center flex flex-col items-center">
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#07070B]/60 border border-[#C9A66B]/40 backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-[#C9A66B]" />
                <span className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#C9A66B]">
                  Building Software Systems for Business
                </span>
              </div>

              <h1 className="font-heading font-light text-[32px] sm:text-[44px] md:text-[52px] leading-[1.15] text-[#F9F7F6] text-balance drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
                Everything your business needs to <br className="hidden sm:inline" />
                <span className="text-[#C9A66B] font-normal italic">
                  capture leads, qualify buyers, close deals,
                </span>{" "}
                and run automatically.
              </h1>

              <p className="text-[15px] sm:text-[17px] leading-relaxed text-[#F9F7F6]/88 max-w-2xl mx-auto font-light pt-2 drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
                We build the central digital headquarters, 24/7 AI systems, and outbound client
                acquisition engines that turn customer interest into revenue while saving your team
                hundreds of manual hours.
              </p>
            </div>

            {/* Subtle Story Scene Indicators */}
            <div className="mt-10 flex items-center gap-2.5" aria-label="Services hero scenes">
              {heroScenes.map((scene, idx) => (
                <button
                  key={scene.src}
                  type="button"
                  onClick={() => setHeroSceneIdx(idx)}
                  aria-label={`View scene ${idx + 1}`}
                  className={`h-1 rounded-full transition-all duration-500 ${
                    idx === heroSceneIdx
                      ? "w-10 bg-[#C9A66B]"
                      : "w-4 bg-white/30 hover:bg-white/55"
                  }`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* INTERACTIVE BUSINESS SYSTEM PYRAMID */}
        <section className="py-16 sm:py-24 relative overflow-hidden">
          {/* Subtle architectural golden pyramid backdrop on desktop */}
          <div
            className="hidden lg:block pointer-events-none absolute inset-x-0 top-28 bottom-12 mx-auto max-w-6xl opacity-35"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 1200 760"
              fill="none"
              className="w-full h-full"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="pyramidFill" x1="600" y1="0" x2="600" y2="760" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#C9A66B" stopOpacity="0.16" />
                  <stop offset="55%" stopColor="#C9A66B" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#C9A66B" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="pyramidStroke" x1="600" y1="0" x2="600" y2="760" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#C9A66B" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#C9A66B" stopOpacity="0.08" />
                </linearGradient>
              </defs>
              <polygon
                points="600,12 1175,748 25,748"
                fill="url(#pyramidFill)"
                stroke="url(#pyramidStroke)"
                strokeWidth="1.25"
              />
            </svg>
          </div>

          <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-10 relative z-10">
            {/* Section Intro */}
            <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16 space-y-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-[#C9A66B]/30 text-[11px] font-heading font-semibold uppercase tracking-[0.2em] text-[#C9A66B]">
                <Layers className="w-3.5 h-3.5" />
                <span>How Your Digital System Fits Together</span>
              </div>
              <h2 className="font-heading font-light text-[28px] sm:text-[38px] md:text-[42px] text-[#F9F7F6] leading-tight">
                One Connected Business Pyramid
              </h2>
              <p className="text-sm sm:text-base text-white/65 font-light">
                Start at the storefront your customers see, then follow how everything flows into
                your private internal office and departments. Tap{" "}
                <span className="text-[#E5C687] font-medium">Read more</span> on any card to explore
                that service.
              </p>
            </div>

            {/* ═══ TIER 1 (APEX): WEBSITE FRONT-END STOREFRONT ═══ */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.5 }}
              className="mx-auto w-full max-w-[340px] sm:max-w-lg"
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => openServiceDetail(PYRAMID_SERVICES.website)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    openServiceDetail(PYRAMID_SERVICES.website)
                  }
                }}
                className="group relative rounded-[26px] bg-gradient-to-b from-[#17161D] to-[#0D0F18] border border-[#C9A66B]/55 p-6 sm:p-7 shadow-[0_18px_50px_rgba(201,166,107,0.14)] hover:border-[#E5C687] hover:shadow-[0_20px_60px_rgba(201,166,107,0.24)] transition-all duration-300 cursor-pointer text-center"
              >
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#C9A66B] text-[#07070B] text-[10px] font-heading font-bold uppercase tracking-[0.18em] shadow-md whitespace-nowrap">
                  <span>▲ Tier 1 &bull; Front-End Storefront</span>
                </div>

                <div className="mt-2 flex flex-col items-center space-y-3">
                  <div className="h-12 w-12 rounded-2xl bg-[#C9A66B]/15 border border-[#C9A66B]/40 flex items-center justify-center shadow-inner">
                    {renderNodeIcon("website", "h-6 w-6 text-[#E5C687]")}
                  </div>

                  <h3 className="text-xl sm:text-2xl font-heading font-medium text-white">
                    {PYRAMID_SERVICES.website.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-white/70 leading-relaxed font-light">
                    {PYRAMID_SERVICES.website.shortSummary}
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                    {PYRAMID_SERVICES.website.chips.map((chip) => (
                      <span
                        key={chip}
                        className="px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/10 text-[10px] font-medium text-[#E5C687]"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>

                  <div className="pt-2">
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C9A66B]/15 border border-[#C9A66B]/45 text-[#E5C687] group-hover:bg-[#C9A66B] group-hover:text-[#07070B] text-xs font-semibold transition-all duration-200">
                      <span>Read more</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* CONNECTOR 1 → 2 */}
            <div className="flex flex-col items-center py-3 sm:py-4" aria-hidden="true">
              <div className="w-px h-6 sm:h-8 bg-gradient-to-b from-[#C9A66B] to-[#C9A66B]/40" />
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0D0F18] border border-[#C9A66B]/35 text-[10px] font-medium tracking-wider uppercase text-[#C9A66B]">
                <ArrowDown className="w-3 h-3" />
                <span>Feeds directly into your private office</span>
              </div>
              <div className="w-px h-5 sm:h-6 bg-gradient-to-b from-[#C9A66B]/40 to-[#C9A66B]" />
            </div>

            {/* ═══ TIER 2 (MIDDLE): BACK-END INTERNAL TEAM'S OFFICE ═══ */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="mx-auto w-full max-w-md sm:max-w-3xl"
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => openServiceDetail(PYRAMID_SERVICES.backend)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    openServiceDetail(PYRAMID_SERVICES.backend)
                  }
                }}
                className="group relative rounded-[26px] bg-[#0D0F18]/95 border border-[#C9A66B]/35 p-6 sm:p-8 shadow-2xl hover:border-[#C9A66B]/70 transition-all duration-300 cursor-pointer"
              >
                <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#C9A66B]/60 to-transparent" />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div className="space-y-2.5 text-center sm:text-left">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C9A66B]/12 border border-[#C9A66B]/35 text-[10px] font-heading font-semibold uppercase tracking-[0.18em] text-[#E5C687]">
                      {renderNodeIcon("backend", "h-3.5 w-3.5 text-[#C9A66B]")}
                      <span>Tier 2 &bull; Private Back-End</span>
                    </div>

                    <h3 className="text-xl sm:text-2xl font-heading font-medium text-white">
                      {PYRAMID_SERVICES.backend.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-white/70 leading-relaxed font-light max-w-xl">
                      {PYRAMID_SERVICES.backend.shortSummary}
                    </p>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-1">
                      {PYRAMID_SERVICES.backend.chips.map((chip) => (
                        <span
                          key={chip}
                          className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[10px] font-medium text-slate-200"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-center sm:justify-end shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/[0.05] border border-[#C9A66B]/45 text-[#E5C687] group-hover:bg-[#C9A66B] group-hover:text-[#07070B] text-xs font-semibold transition-all duration-200 whitespace-nowrap">
                      <span>Read more</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* BRANCHING CONNECTOR 2 → 3 */}
            <div className="relative py-3 sm:py-5" aria-hidden="true">
              {/* Desktop 4-way SVG tree branch */}
              <div className="hidden lg:block max-w-6xl mx-auto">
                <svg viewBox="0 0 1200 72" fill="none" className="w-full h-16">
                  <path
                    d="M600 0 V32 M150 32 H1050 M150 32 V72 M450 32 V72 M750 32 V72 M1050 32 V72"
                    stroke="#C9A66B"
                    strokeOpacity="0.55"
                    strokeWidth="1.75"
                  />
                  <circle cx="600" cy="32" r="4" fill="#C9A66B" />
                  <circle cx="150" cy="68" r="3.5" fill="#E5C687" />
                  <circle cx="450" cy="68" r="3.5" fill="#E5C687" />
                  <circle cx="750" cy="68" r="3.5" fill="#E5C687" />
                  <circle cx="1050" cy="68" r="3.5" fill="#E5C687" />
                </svg>
              </div>

              {/* Mobile clean vertical branch label */}
              <div className="flex lg:hidden flex-col items-center">
                <div className="w-px h-5 bg-gradient-to-b from-[#C9A66B] to-[#C9A66B]/40" />
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0D0F18] border border-[#C9A66B]/35 text-[10px] font-medium tracking-wider uppercase text-[#C9A66B]">
                  <ArrowDown className="w-3 h-3" />
                  <span>Branches into 4 Core Growth Engines</span>
                </div>
                <div className="w-px h-5 bg-gradient-to-b from-[#C9A66B]/40 to-[#C9A66B]" />
              </div>
            </div>

            {/* ═══ TIER 3 (BASE): 4 INTERACTIVE DEPARTMENT PLACECARDS ═══ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {baseDepartments.map((dept, index) => (
                <motion.div
                  key={dept.id}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.45, delay: index * 0.08 }}
                  role="button"
                  tabIndex={0}
                  onClick={() => openServiceDetail(dept)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      openServiceDetail(dept)
                    }
                  }}
                  className="group relative rounded-[24px] bg-[#0D0F18]/90 border border-white/12 p-6 sm:p-7 shadow-xl hover:border-[#C9A66B]/60 hover:bg-[#101320] transition-all duration-300 cursor-pointer flex flex-col justify-between gap-5"
                >
                  <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#C9A66B]/40 to-transparent opacity-70 group-hover:opacity-100 transition-opacity" />

                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2.5 rounded-xl bg-[#C9A66B]/12 border border-[#C9A66B]/30">
                          {renderNodeIcon(dept.icon, "h-5 w-5 text-[#C9A66B]")}
                        </div>
                        <span className="text-[10px] font-heading font-semibold uppercase tracking-[0.18em] text-[#C9A66B]">
                          {dept.badge}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-white/35 font-semibold">
                        0{index + 1}
                      </span>
                    </div>

                    <h3 className="text-lg sm:text-xl font-heading font-medium text-white leading-snug">
                      {dept.title}
                    </h3>

                    <p className="text-xs sm:text-[13.5px] text-white/68 leading-relaxed font-light">
                      {dept.shortSummary}
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {dept.chips.map((chip) => (
                        <span
                          key={chip}
                          className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[10px] font-medium text-slate-200"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between">
                    <span className="text-[11px] text-white/45">Tap to see full breakdown</span>
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.05] border border-[#C9A66B]/40 text-[#E5C687] group-hover:bg-[#C9A66B] group-hover:text-[#07070B] text-xs font-semibold transition-all duration-200">
                      <span>Read more</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Quick Pyramid CTA Strip */}
            <div className="mt-10 sm:mt-14 rounded-2xl bg-white/[0.03] border border-[#C9A66B]/25 p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
              <div className="space-y-1">
                <p className="text-sm sm:text-base font-heading font-medium text-white">
                  Not sure which layer your business should start with?
                </p>
                <p className="text-xs sm:text-sm text-white/60 font-light">
                  Take our 60-second Free AI Audit and get an instant score showing your biggest
                  revenue bottleneck.
                </p>
              </div>
              <a
                href="/audit"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C9A66B] hover:bg-[#d6b67d] text-[#07070B] font-heading font-semibold text-xs sm:text-sm tracking-wide transition-all shrink-0 shadow-[0_0_20px_rgba(201,166,107,0.28)]"
              >
                <Bot className="w-4 h-4" />
                <span>Take Free 60-Sec Audit</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </section>

        {/* 20 DETAILED FAQS TAGGED BY SERVICE (AEO & LLM CITED) */}
        <section
          id="services-faq"
          className="py-24 border-t border-b border-white/5 bg-[#090A10] relative overflow-hidden"
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-[#C9A66B]/5 blur-[160px] pointer-events-none rounded-full" />

          <div className="container mx-auto max-w-5xl px-6 md:px-12 relative z-10">
            {/* Header */}
            <div className="text-center max-w-3xl mx-auto mb-12">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/10 text-xs font-heading font-medium tracking-widest uppercase text-[#C9A66B] mb-4">
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Service Knowledge Base &bull; 20 Direct Answers</span>
              </div>
              <h2 className="font-heading font-light text-[30px] sm:text-[38px] md:text-[44px] text-[#F9F7F6] leading-tight mb-4">
                Frequently Asked Questions
              </h2>
              <p className="text-[15px] sm:text-[17px] text-[#F9F7F6]/60 font-light max-w-2xl mx-auto">
                Detailed, transparent answers for decision-makers evaluating our core systems.
                Tagged by service for instant clarity.
              </p>
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center justify-center gap-2 mb-10">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-4 py-2 rounded-full text-xs font-medium tracking-wide transition-all cursor-pointer ${
                    activeCategory === cat.id
                      ? "bg-[#C9A66B] text-[#07070B] font-semibold shadow-[0_0_15px_rgba(201,166,107,0.3)]"
                      : "bg-white/5 text-[#F9F7F6]/70 hover:bg-white/10 hover:text-[#F9F7F6] border border-white/5"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Accordion List */}
            <div className="space-y-4">
              {filteredFaqs.map((faq) => {
                const isOpen = openFaq === faq.id
                return (
                  <div
                    key={faq.id}
                    className={`rounded-[20px] border transition-all duration-300 overflow-hidden ${
                      isOpen
                        ? "bg-white/[0.04] border-[#C9A66B]/40 shadow-[0_4px_24px_rgba(0,0,0,0.4)]"
                        : "bg-white/[0.015] border-white/10 hover:border-white/20 hover:bg-white/[0.03]"
                    }`}
                  >
                    <button
                      onClick={() => setOpenFaq(isOpen ? null : faq.id)}
                      className="w-full p-6 text-left flex items-start justify-between gap-4 cursor-pointer focus:outline-none"
                      aria-expanded={isOpen}
                    >
                      <div className="space-y-2 pr-4">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#C9A66B]/10 border border-[#C9A66B]/25 text-[10px] font-mono tracking-wider uppercase text-[#C9A66B]">
                          <span>{faq.serviceTag}</span>
                        </div>
                        <h3 className="font-heading font-medium text-[16px] sm:text-[18px] text-[#F9F7F6] leading-snug">
                          {faq.question}
                        </h3>
                      </div>
                      <div
                        className={`h-8 w-8 rounded-full border border-white/10 flex items-center justify-center shrink-0 mt-1 transition-transform duration-300 ${
                          isOpen ? "rotate-180 bg-[#C9A66B]/15 border-[#C9A66B]/50" : "bg-white/5"
                        }`}
                      >
                        <ChevronDown
                          className={`w-4 h-4 ${isOpen ? "text-[#C9A66B]" : "text-[#F9F7F6]/60"}`}
                        />
                      </div>
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.25, ease: "easeInOut" }}
                        >
                          <div className="px-6 pb-6 pt-2 text-[14px] sm:text-[15px] leading-relaxed text-[#F9F7F6]/75 font-light border-t border-white/5 space-y-3">
                            <p className="text-[#F9F7F6]/90 font-normal">{faq.shortAnswer}</p>
                            <p className="text-[13px] sm:text-[14px] text-[#C9A66B]/90 font-light pl-3 border-l-2 border-[#C9A66B]/40">
                              <span className="font-medium text-[#C9A66B]">
                                The Value to Your Business:{" "}
                              </span>
                              {faq.valueAnswer}
                            </p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}
            </div>

            {/* Schema.org FAQPage for Answer Engine Optimization (AEO) */}
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "FAQPage",
                  mainEntity: FAQS_BY_SERVICE.map((faq) => ({
                    "@type": "Question",
                    name: faq.question,
                    acceptedAnswer: {
                      "@type": "Answer",
                      text: `${faq.shortAnswer} The Value to Your Business: ${faq.valueAnswer}`,
                    },
                  })),
                }),
              }}
            />
          </div>
        </section>

        {/* BOTTOM EXECUTIVE CTA */}
        <section className="py-16 md:py-24">
          <div className="container mx-auto max-w-4xl px-6 text-center space-y-6">
            <h2 className="text-2xl sm:text-4xl font-heading font-light text-white leading-tight">
              Ready to give your business an <br className="hidden sm:inline" />
              <span className="text-[#C9A66B] font-normal italic">unfair advantage</span>?
            </h2>

            <p className="text-sm sm:text-base text-white/65 max-w-xl mx-auto font-light leading-relaxed">
              Book a private 1-on-1 Strategy & Architecture Call. We will analyze your current lead
              flow, map out your automated digital headquarters, and show you exactly how to scale
              without adding manual workload.
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <a
                href="/audit"
                className="inline-flex items-center justify-center px-6 py-4 rounded-xl bg-white/[0.05] border border-[#C9A66B]/45 text-[#E5C687] hover:bg-[#C9A66B]/15 font-heading font-semibold text-sm tracking-wide transition-all"
              >
                <span>Start Free 60-Sec AI Audit</span>
              </a>
              <a
                href="/book-consultation"
                className="inline-flex items-center justify-center px-8 py-4 rounded-xl bg-[#C9A66B] text-[#07070B] font-heading font-semibold text-sm tracking-wide hover:bg-[#b59357] transition-all shadow-[0_0_25px_rgba(201,166,107,0.3)] hover:scale-[1.02] active:scale-[0.98]"
              >
                <span>Book a 1-on-1 Strategy Call ({CONSULTATION_PRICE_DISPLAY})</span>
                <ArrowRight className="w-4 h-4 ml-2" />
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* PLACECARD "READ MORE" DETAIL MODAL */}
      <AnimatePresence>
        {selectedService && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-6"
            onClick={closeServiceDetail}
          >
            <motion.div
              initial={{ opacity: 0, y: 32, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              transition={{ duration: 0.24, ease: "easeOut" }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#0D0F18] border border-[#C9A66B]/40 shadow-[0_24px_80px_rgba(0,0,0,0.9)] p-6 sm:p-8 space-y-6 relative"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C9A66B]/15 border border-[#C9A66B]/35 text-[10px] font-heading font-semibold uppercase tracking-[0.18em] text-[#E5C687]">
                    {renderNodeIcon(selectedService.icon, "h-3.5 w-3.5 text-[#C9A66B]")}
                    <span>{selectedService.tierLabel}</span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-heading font-medium text-white leading-tight">
                    {selectedService.title}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={closeServiceDetail}
                  aria-label="Close service details"
                  className="h-10 w-10 rounded-xl bg-white/[0.06] border border-white/10 text-slate-300 hover:text-white hover:border-[#C9A66B]/50 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm sm:text-base text-[#E5C687] font-medium leading-relaxed">
                {selectedService.tagline}
              </p>

              <p className="text-xs sm:text-sm text-white/75 leading-relaxed font-light">
                {selectedService.description}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {selectedService.benefits.map((b) => (
                  <div
                    key={b.title}
                    className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                      <h4 className="text-sm font-heading font-medium text-white">{b.title}</h4>
                    </div>
                    <p className="text-xs text-white/65 leading-relaxed font-light">{b.desc}</p>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-2xl bg-[#C9A66B]/10 border border-[#C9A66B]/30 text-xs sm:text-sm text-[#F9F7F6]/90 leading-relaxed">
                <span className="font-semibold text-[#E5C687]">How it connects: </span>
                {selectedService.connectsNote}
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 border-t border-white/10">
                <a
                  href="/audit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/[0.05] border border-[#C9A66B]/45 text-[#E5C687] hover:bg-[#C9A66B]/15 text-xs sm:text-sm font-semibold transition-all"
                >
                  <span>Take Free 60-Sec AI Audit</span>
                </a>
                <a
                  href="/book-consultation"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C9A66B] hover:bg-[#d6b67d] text-[#07070B] text-xs sm:text-sm font-semibold transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Book 1-on-1 Strategy Call ({CONSULTATION_PRICE_DISPLAY})</span>
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Footer />
    </>
  )
}
