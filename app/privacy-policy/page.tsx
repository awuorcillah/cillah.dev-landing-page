"use client"

import { motion } from "framer-motion"
import { Navbar } from "@/components/navbar"
import { Footer } from "@/components/footer"

export default function PrivacyPolicy() {
  return (
    <>
      <Navbar />

      <main className="relative min-h-screen bg-[#1C1C1C] text-[#F9F7F6]">
        {/* HERO SECTION */}
        <section className="relative pt-44 pb-20 overflow-hidden flex flex-col items-center justify-center">
          <div className="container mx-auto max-w-4xl px-6 relative z-10 text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: "easeOut" }}
            >
              <h1 className="font-heading font-light text-[36px] md:text-[52px] leading-tight text-[#F9F7F6] mb-4">
                Privacy Policy
              </h1>
              <p className="text-sm text-[#F9F7F6]/50 uppercase tracking-widest font-sans font-medium">
                Last Updated: December 19, 2026 &bull; Cillah AI Automation (cillah.dev)
              </p>
            </motion.div>
          </div>
        </section>

        {/* POLICY CONTENT */}
        <section className="pb-32 bg-[#1C1C1C]">
          <div className="container mx-auto max-w-3xl px-6">
            <div className="prose prose-invert max-w-none space-y-12 font-sans font-light text-[17px] leading-relaxed text-[#F9F7F6]/75">
              <div>
                <h2 className="font-heading font-normal text-[24px] text-[#F9F7F6] mb-4 border-b border-[#F4E7E7]/10 pb-2">
                  1. Who We Are &amp; Information We Collect
                </h2>
                <p>
                  Cillah AI Automation (&ldquo;Cillah&rdquo;, &ldquo;cillah.dev&rdquo;, &ldquo;we&rdquo;,
                  &ldquo;our&rdquo;) provides a multi-tenant software platform for CRM pipeline
                  management, client booking, omnichannel social media publishing, and unified customer
                  messaging. When you register or use our platform, we collect:
                </p>
                <ul className="list-disc pl-6 space-y-2 mt-4">
                  <li>
                    <strong className="text-[#F9F7F6]">Account &amp; Organization Information:</strong>{" "}
                    Full name, business email address, phone number, organization name, and role
                    permissions.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Workspace &amp; CRM Data:</strong> Customer
                    inquiry records, consultation bookings, uploaded media/documents, and chat messages
                    explicitly submitted or synced by authorized team members.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Authorized OAuth 2.0 Credentials &amp; Connected Account Data:</strong>{" "}
                    Access tokens, refresh tokens, account identifiers, and only the specific channel
                    data authorized by you via official OAuth consent screens.
                  </li>
                </ul>
              </div>

              <div>
                <h2 className="font-heading font-normal text-[24px] text-[#F9F7F6] mb-4 border-b border-[#F4E7E7]/10 pb-2">
                  2. Google User Data &amp; Connected Third-Party Accounts
                </h2>
                <p className="mb-4">
                  Authorized administrators within a Cillah client organization may voluntarily connect
                  third-party accounts through official OAuth 2.0 consent screens. We access and use
                  connected account data solely to deliver the user-facing features you explicitly
                  enable:
                </p>
                <ul className="list-disc pl-6 space-y-3">
                  <li>
                    <strong className="text-[#F9F7F6]">Google &amp; YouTube APIs (YouTube Data API v3, YouTube Analytics API, Google Calendar API, and Gmail API):</strong>{" "}
                    When you connect a Google account, Cillah accesses only the scopes you explicitly
                    approve:
                    <ul className="list-disc pl-6 space-y-1.5 mt-2 text-[15px] text-[#F9F7F6]/70">
                      <li>
                        <strong>YouTube:</strong> Upload videos and Shorts you author, display your
                        channel&apos;s performance metrics inside your private Marketing Analytics view,
                        and read/reply to comments on your own videos inside your Chats inbox. No
                        external MCP server, public API, external connector, or outside AI agent can
                        read YouTube data or perform any action on YouTube (such as uploading,
                        posting, or replying) through Cillah. Optional in-app AI writing tools only
                        generate editable draft text suggestions; every YouTube video upload,
                        scheduled post, and comment reply requires explicit human review and manual
                        approval by the authenticated user before any request is sent to YouTube API
                        Services.
                      </li>
                      <li>
                        <strong>Gmail:</strong> Read incoming/outgoing email threads and send threaded
                        replies you initiate inside your organization&apos;s unified Chats inbox.
                      </li>
                      <li>
                        <strong>Google Calendar:</strong> Check real-time slot availability and create
                        confirmed consultation events when a client books with you.
                      </li>
                    </ul>
                    <p className="mt-2.5 text-[15px] text-[#F9F7F6]/80">
                      Cillah&apos;s use and transfer to any other app of information received from Google
                      APIs strictly adheres to the{" "}
                      <a
                        href="https://developers.google.com/terms/api-services-user-data-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#C9A66B] hover:underline font-medium"
                      >
                        Google API Services User Data Policy
                      </a>
                      , including the <strong className="text-[#F9F7F6]">Limited Use</strong>{" "}
                      requirements. We do <strong className="text-[#F9F7F6]">not</strong> use Google user
                      data for advertising, do <strong className="text-[#F9F7F6]">not</strong> sell or
                      transfer Google user data to third-party data brokers, and do{" "}
                      <strong className="text-[#F9F7F6]">not</strong> use Google Workspace or Google API
                      data to develop, improve, or train generalized artificial intelligence (AI) or
                      machine learning (ML) models.
                    </p>
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Meta (Facebook Pages &amp; Instagram Business/Creator):</strong>{" "}
                    Used strictly to list Pages/accounts you manage, publish posts/media/Reels you author
                    or schedule, display performance insights, and read/reply to DMs and post comments in
                    your organization&apos;s Chats inbox.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Meta messaging data:</strong> When you connect
                    Instagram, Facebook Pages, or WhatsApp, we process the names, profile pictures,
                    usernames, and message content of people who message your business, only to display
                    and manage those conversations in your Chats inbox for you.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Microsoft Outlook / Microsoft 365:</strong> Used
                    strictly to read email threads and send replies you initiate inside your
                    organization&apos;s Chats inbox.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">LinkedIn &amp; TikTok:</strong> Used strictly to
                    publish posts or upload videos you explicitly submit to your authorized account.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">WhatsApp Business:</strong> Used strictly for lead
                    notifications, client messaging workflows, and customer chat replies configured by
                    your organization.
                  </li>
                </ul>
              </div>

              <div id="data-protection" className="scroll-mt-32">
                <h2 className="font-heading font-normal text-[24px] text-[#F9F7F6] mb-4 border-b border-[#F4E7E7]/10 pb-2">
                  3. Data Protection Mechanisms for Sensitive &amp; Google User Data
                </h2>
                <p className="mb-4">
                  Comprehensive technical, administrative, and organizational security procedures are in
                  place to protect the confidentiality, integrity, and availability of your sensitive
                  data and Google user data:
                </p>
                <ul className="list-disc pl-6 space-y-3">
                  <li>
                    <strong className="text-[#F9F7F6]">Encryption in Transit (TLS/HTTPS):</strong> All
                    data transmitted between your browser, Cillah servers, databases, storage buckets,
                    and Google/third-party APIs is encrypted in transit using HTTPS over TLS 1.2+ (and
                    TLS 1.3 where supported) with HSTS enforced.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Encryption at Rest (AES-256-GCM &amp; AES-256):</strong>{" "}
                    We use strong encryption to protect your sensitive information at rest. All Google
                    and third-party OAuth 2.0 access tokens and refresh tokens are encrypted at the
                    application layer using authenticated <strong className="text-[#F9F7F6]">AES-256-GCM</strong>{" "}
                    encryption with unique per-token initialization vectors before storage, in addition
                    to <strong className="text-[#F9F7F6]">AES-256</strong> full-disk database and object
                    storage encryption.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Strict Multi-Tenant Isolation &amp; Role-Based Access Control (RBAC):</strong>{" "}
                    Every organization&apos;s data is isolated in PostgreSQL using Row Level Security
                    (RLS) policies and server-side authentication verification. Only authenticated users
                    assigned to a specific organization and department role (e.g., Marketing Admin,
                    Publisher, Sales Agent) can access authorized features for that organization.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Cryptographic OAuth &amp; Session Protections:</strong>{" "}
                    Every OAuth 2.0 handshake uses short-lived, HMAC-SHA256 cryptographically signed{" "}
                    <code>state</code> parameters (and PKCE where applicable) to prevent CSRF and
                    cross-tenant token injection. Authenticated sessions rely on secure, HTTP-only
                    cookies.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Isolated Secret Management &amp; Least Privilege:</strong>{" "}
                    OAuth client secrets, encryption keys, and database service credentials are stored
                    exclusively in encrypted server-side environment vaults and are never exposed to
                    client-side code or public repositories. Internal administrative access follows the
                    principle of least privilege.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Ongoing Security Procedures &amp; Incident Response:</strong>{" "}
                    We maintain access audit trails, automated OAuth token expiry and secure refresh
                    handling, routine dependency patching, and incident response procedures to detect,
                    contain, and remediate unauthorized access. We never post, send emails, or modify
                    connected accounts without explicit action or configuration by an authorized user.
                  </li>
                </ul>
              </div>

              <div id="data-deletion" className="scroll-mt-32">
                <h2 className="font-heading font-normal text-[24px] text-[#F9F7F6] mb-4 border-b border-[#F4E7E7]/10 pb-2">
                  4. Data Retention, Revoking Access &amp; Deletion Instructions
                </h2>
                <p className="mb-4">
                  We retain Google user data and workspace records only for as long as necessary to
                  provide your active workspace services, or until you disconnect an account or request
                  deletion. You remain in full control of your data at all times:
                </p>
                <ul className="list-disc pl-6 space-y-2.5">
                  <li>
                    <strong className="text-[#F9F7F6]">Instant In-App Disconnect:</strong> Open{" "}
                    <em>Marketing &rarr; Connected Accounts</em> in your Cillah dashboard and click{" "}
                    <strong>Disconnect</strong> on any connected Google, YouTube, Gmail, Outlook,
                    Instagram, Facebook, LinkedIn, TikTok, or WhatsApp account. Your encrypted OAuth
                    access and refresh tokens are permanently deleted from our database immediately.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Provider-Side Revocation:</strong> You may revoke
                    Cillah&apos;s access to your Google account at any time via{" "}
                    <a
                      href="https://myaccount.google.com/permissions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#C9A66B] hover:underline"
                    >
                      Google Account Security Permissions
                    </a>
                    , or revoke Meta, Microsoft, LinkedIn, or TikTok permissions directly in those
                    platforms&apos; security settings.
                  </li>
                  <li>
                    <strong className="text-[#F9F7F6]">Full Organization &amp; Data Deletion:</strong>{" "}
                    Organization Administrators can permanently delete their entire organization and wipe
                    all associated data directly from <em>Organization Settings &rarr; Delete Organization</em>,
                    or email{" "}
                    <a href="mailto:atulah@cillah.dev" className="text-[#C9A66B] hover:underline">
                      atulah@cillah.dev
                    </a>{" "}
                    with the subject <em>&ldquo;Data Deletion Request&rdquo;</em> and your registered
                    account email. All associated account records, synced messages, media uploads, and
                    encrypted tokens are permanently erased within 48 hours.
                  </li>
                </ul>
              </div>

              <div>
                <h2 className="font-heading font-normal text-[24px] text-[#F9F7F6] mb-4 border-b border-[#F4E7E7]/10 pb-2">
                  5. Data Sharing &amp; Infrastructure Sub-Processors
                </h2>
                <p>
                  We do not sell, rent, or trade your personal information or Google user data. We share
                  data strictly with trusted, security-vetted infrastructure sub-processors solely as
                  necessary to operate and secure the Cillah platform: Supabase (encrypted PostgreSQL
                  database and authentication), Vercel (application hosting), Cloudflare R2 (encrypted
                  media storage), Safaricom Daraja and Paystack (payment processing), and Resend
                  (transactional email delivery). We may also disclose data only if strictly required by
                  applicable law.
                </p>
                <p className="mt-4">
                  We also use the following sub-processors: Hetzner Online GmbH (server hosting in
                  Germany for our workflow automation) and OpenAI, L.L.C. (AI model processing in the
                  United States, used to generate automated reply suggestions and chatbot responses for
                  messaging features your organization enables).
                </p>

                <h3 className="font-heading font-normal text-[19px] text-[#F9F7F6] mt-6 mb-3">
                  Where Your Data Is Processed
                </h3>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Supabase: Ireland (European Union)</li>
                  <li>Hetzner: Germany (European Union)</li>
                  <li>OpenAI: United States</li>
                  <li>Vercel: United States and Global Edge Network</li>
                  <li>Cloudflare R2: Global (Cloudflare network)</li>
                  <li>Resend: United States</li>
                </ul>
                <p className="mt-3">
                  Where data is transferred across borders, we rely on appropriate safeguards, including
                  contractual protections with our sub-processors.
                </p>

                <h3 className="font-heading font-normal text-[19px] text-[#F9F7F6] mt-6 mb-3">
                  AI Processing (OpenAI)
                </h3>
                <p>
                  Where your organization enables automated replies, the text of the relevant customer
                  message may be sent to OpenAI&apos;s API to generate a response. We do not use this
                  data to train AI models. Under OpenAI&apos;s API terms, API data is not used by OpenAI
                  to train its models by default. Google user data (including YouTube data) is not sent
                  to OpenAI for any purpose unrelated to a feature you explicitly enable.
                </p>
              </div>

              <div>
                <h2 className="font-heading font-normal text-[24px] text-[#F9F7F6] mb-4 border-b border-[#F4E7E7]/10 pb-2">
                  6. Policy Updates &amp; Contact Us
                </h2>
                <p className="mb-4">
                  We keep this Privacy Policy current. If we make material changes to how we access, use,
                  store, or protect Google user data or personal information, we will update the
                  &ldquo;Last Updated&rdquo; date above and notify active users via email or an in-app
                  notification prior to the changes taking effect.
                </p>
                <p>
                  <strong className="text-[#F9F7F6]">Cillah AI Automation</strong> (Registered in Kenya
                  &bull; BN-5559Q2JL)
                  <br />
                  Nairobi, Kenya
                  <br />
                  Website:{" "}
                  <a href="https://www.cillah.dev" className="text-[#C9A66B] hover:underline">
                    https://www.cillah.dev
                  </a>
                  <br />
                  Privacy &amp; Security Contact:{" "}
                  <a href="mailto:atulah@cillah.dev" className="text-[#C9A66B] hover:underline">
                    atulah@cillah.dev
                  </a>
                </p>
              </div>

              <div>
                <h2 className="font-heading font-normal text-[24px] text-[#F9F7F6] mb-4 border-b border-[#F4E7E7]/10 pb-2">
                  7. Our Role, Your Rights, and Children
                </h2>
                <p className="mb-4">
                  <strong className="text-[#F9F7F6]">Our role:</strong> For the account information of
                  our clients, Cillah acts as a data controller. For customer and lead data that our
                  clients process through the platform (including messages from Instagram, Facebook,
                  WhatsApp, email, and other channels), our clients are the data controllers and Cillah
                  acts as a data processor on their instructions.
                </p>
                <p className="mb-4">
                  <strong className="text-[#F9F7F6]">Your rights:</strong> Under the Kenya Data
                  Protection Act, 2019, you have the right to access, correct, delete, and object to the
                  processing of your personal data. To make a request, email{" "}
                  <a href="mailto:atulah@cillah.dev" className="text-[#C9A66B] hover:underline">
                    atulah@cillah.dev
                  </a>{" "}
                  with the subject &lsquo;Data Rights Request&rsquo;.
                </p>
                <p>
                  <strong className="text-[#F9F7F6]">Children:</strong> Our services are intended for
                  businesses and are not directed to anyone under 18. We do not knowingly collect data
                  from children.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  )
}
