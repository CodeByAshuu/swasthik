import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Fingerprint,
  HeartPulse,
  Info,
  KeyRound,
  Languages,
  Lock,
  Mic,
  PhoneCall,
  ShieldCheck,
  ShieldOff,
  Signal,
  Smartphone,
  UserCheck,
  UserRound,
} from 'lucide-react'
import Navbar from '../../components/navbar/Navbar'
import './Landing.css'

const heroCollection = [
  {
    id: 'digitise',
    label: 'Prescriptions & Labs',
    title: 'Medical document digitisation',
    tone: 'blue',
    image: '/images/feature-doc-scan.jpg',
    alt: 'Neat medical folder, prescription pad, and pen on a soft clinical blue surface',
  },
  {
    id: 'bilingual',
    label: 'Bilingual intake',
    title: 'Hindi and English history',
    tone: 'beige',
    image: '/images/feature-history-notes.jpg',
    alt: 'Sculptural 3D Hindi letter अ and English letter A side by side on a warm sand background',
  },
  {
    id: 'voice',
    label: 'Guided voice',
    title: 'Voice-based case-taking',
    tone: 'sage',
    image: '/images/feature-voice-intake.jpg',
    alt: 'Hands holding a smartphone calmly against a soft sage green background',
  },
  {
    id: 'doctor',
    label: 'Clinician review',
    title: 'Doctor-verified summaries',
    tone: 'lavender',
    image: '/images/feature-doctor-review.jpg',
    alt: 'Minimal clinical clipboard, silver pen, and stethoscope on a soft lavender background',
  },
]

const waveformBars = [28, 52, 76, 44, 88, 64, 96, 56, 82, 40, 70, 90, 50, 68, 34, 60, 42]

const bilingualSample = {
  en: {
    pill: 'English active',
    prompt: 'Current medicines & allergies',
    note: 'Taking Metformin 500mg daily • Allergic to Sulfa drugs',
  },
  hi: {
    pill: 'हिन्दी सक्रिय',
    prompt: 'वर्तमान दवाइयाँ और एलर्जी',
    note: 'मेटफॉर्मिन 500mg रोज़ाना • सल्फा दवाओं से एलर्जी',
  },
}

const timelineEntries = [
  {
    date: '14 Oct',
    title: 'OPD Follow-up • Fever & Cough',
    meta: 'Dr. R. Verma • Notes added',
    tag: 'Visit',
  },
  {
    date: '02 Aug',
    title: 'Penicillin Sensitivity Recorded',
    meta: 'Flagged in allergy list',
    tag: 'Allergy',
  },
  {
    date: '19 May',
    title: 'Metformin 500mg & CBC Report',
    meta: 'Prescription + Lab value saved',
    tag: 'Medicine',
  },
]

const securityPrinciples = [
  {
    title: 'Patient consent',
    description: 'Approve every share with a one-time confirmation.',
  },
  {
    title: 'Doctor-specific access',
    description: 'Only your assigned doctor views the summary, for a limited time.',
  },
  {
    title: 'Private storage',
    description: 'Reports and voice notes stay encrypted without public links.',
  },
  {
    title: 'Access monitoring',
    description: 'Review who viewed your record and revoke access anytime.',
  },
]

const helpTopics = [
  {
    question: 'How do I prepare records before my hospital visit?',
    answer:
      'Keep your recent prescriptions, lab slips, allergy notes, and ongoing medicines ready in Hindi or English before you meet your OPD doctor.',
  },
  {
    question: 'Who can view my shared medical summary?',
    answer:
      'Only your assigned clinician for the active encounter can review the summary after your one-time confirmation, and you can revoke access anytime.',
  },
  {
    question: 'Does Swasthik work on basic smartphones and slow networks?',
    answer:
      'Yes. Pages are built for readable Hindi and English text on low-bandwidth 2G/3G mobile connections.',
  },
]

const portalOptions = [
  {
    id: 'patient',
    variant: 'patient',
    eyebrow: 'For Patients & Families',
    title: 'Patient Login',
    description:
      'Sign in easily with your Mobile Number & OTP or your Patient ID & OTP to record symptoms or share your summary.',
    cta: 'Continue as Patient',
    placeholderRoute: '/login?portal=patient',
    Icon: UserRound,
    visualTitle: 'Self-registration & sign-in',
    visualItems: [
      { label: 'Mobile number + OTP', icon: Smartphone },
      { label: 'Patient ID 789874927', icon: KeyRound, mono: true },
    ],
    boundaryNote: 'Manage your own history and grant or revoke encounter consent.',
  },
  {
    id: 'organization',
    variant: 'organization',
    eyebrow: 'For Hospitals & Clinics',
    title: 'Organization Login',
    description:
      'Provide a dedicated login option for hospitals and healthcare organizations to access their organization portal.',
    cta: 'Organization Sign In',
    placeholderRoute: '/login?portal=organization',
    Icon: Building2,
    visualTitle: 'Hospital admin workspace',
    visualItems: [
      { label: 'Hospital Admin ID', icon: Building2 },
      { label: 'OPD & doctor provisioning', icon: ClipboardCheck },
    ],
    boundaryNote: 'Provision doctors and OPD units; clinical records remain consent-gated.',
  },
]

function useSectionReveal() {
  const ref = useRef(null)
  const [isVisible, setIsVisible] = useState(() => {
    if (typeof window === 'undefined') return true
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    return prefersReduced || typeof IntersectionObserver === 'undefined'
  })

  useEffect(() => {
    if (isVisible) return undefined
    const node = ref.current
    if (!node) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true)
            observer.disconnect()
            break
          }
        }
      },
      { threshold: 0.01, rootMargin: '0px 0px 240px 0px' },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [isVisible])

  return [ref, isVisible]
}

function Landing() {
  const [workflowRef, workflowVisible] = useSectionReveal()
  const [privacyRef, privacyVisible] = useSectionReveal()
  const [aboutRef, aboutVisible] = useSectionReveal()
  const [loginRef, loginVisible] = useSectionReveal()
  const [helpRef, helpVisible] = useSectionReveal()

  const [previewLang, setPreviewLang] = useState('en')
  const [voiceLang, setVoiceLang] = useState('hi')
  const [consentGranted, setConsentGranted] = useState(true)
  const [selectedPlaceholder, setSelectedPlaceholder] = useState(null)
  const [termsNoticeOpen, setTermsNoticeOpen] = useState(false)

  useEffect(() => {
    const pathToSection = {
      '/about': 'about',
      '/how-it-works': 'how-it-works',
      '/help': 'help',
    }
    const hashId = window.location.hash ? window.location.hash.slice(1) : ''
    const targetId = hashId || pathToSection[window.location.pathname]
    if (!targetId) return

    const target = document.getElementById(targetId)
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  const activeSample = bilingualSample[previewLang]

  return (
    <div className="landing-page" id="home">
      <Navbar />

      <main>
        {/* 1 & 2. Centered Editorial Hero + 4-Card Pastel Collection (Ref 1 & Ref 4) */}
        <section className="landing-hero" aria-labelledby="landing-heading">
          <div className="landing-hero__intro">
            <h1 id="landing-heading">
              Better care starts with{' '}
              <span className="landing-hero__emphasis">knowing your story.</span>
            </h1>
            <p className="landing-hero__description">
              Keep your medical history and reports in one place. Share them with your doctor, with
              your consent.
            </p>
            <div className="landing-hero__actions">
              <a className="landing-hero__primary-action" href="/login">
                Get Started
                <ArrowRight aria-hidden="true" size={18} />
              </a>
              <a className="landing-hero__secondary-action" href="/for-hospitals">
                For Hospitals
                <ArrowRight aria-hidden="true" size={17} />
              </a>
            </div>
          </div>

          <div className="swk-showcase" id="features" aria-label="Swasthik core capabilities">
            <div className="swk-showcase__bar">
              <h2 className="swk-showcase__label">Core capabilities</h2>
              <p className="swk-showcase__note">
                Your health. Your history. Your control, built for Indian OPD visits.
              </p>
            </div>

            <div className="swk-showcase__grid">
              {heroCollection.map((card, index) => (
                <article
                  className={`swk-visual-card swk-visual-card--${card.tone} ${
                    index % 2 === 1 ? 'swk-visual-card--offset' : ''
                  }`}
                  key={card.id}
                >
                  <div className="swk-visual-card__head">
                    <span className="swk-visual-card__tag">{card.label}</span>
                    <h3>{card.title}</h3>
                  </div>

                  <div className="swk-visual-card__media">
                    <img src={card.image} alt={card.alt} loading="eager" />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Spacious 2x2 Editorial Feature & Workflow Grid (Ref 2) */}
        <section
          ref={workflowRef}
          className="swk-section swk-section--ivory swk-editorial"
          id="how-it-works"
          aria-labelledby="how-it-works-heading"
        >
          <div className={`swk-container swk-reveal ${workflowVisible ? 'is-visible' : ''}`}>
            <header className="swk-section-header">
              <h2 className="swk-heading" id="how-it-works-heading">
                How Swasthik works before every visit.
              </h2>
              <p className="swk-lead">
                Four clear steps to prepare your history in Hindi or English on basic smartphones and
                low-bandwidth networks.
              </p>
            </header>

            <div className="swk-editorial-grid">
              {/* Panel 01: Sign in securely */}
              <article className="swk-editorial-panel">
                <div className="swk-editorial-panel__visual">
                  <div className="swk-otp-demo" aria-hidden="true">
                    <div className="swk-otp-demo__row">
                      <Smartphone size={16} />
                      <span>Registered mobile + OTP</span>
                    </div>
                    <div className="swk-otp-demo__digits swk-mono">
                      <span>4</span>
                      <span>8</span>
                      <span>2</span>
                      <span>9</span>
                      <span>1</span>
                      <span>6</span>
                    </div>
                    <span className="swk-otp-demo__status">Verified session • Patient ID linked</span>
                  </div>
                </div>
                <div className="swk-editorial-panel__copy">
                  <h3>
                    <span className="swk-editorial-step">01</span> Sign in securely
                  </h3>
                  <p>Verify your registered mobile number with a one-time code.</p>
                </div>
              </article>

              {/* Panel 02: Choose what to share + Bilingual preview */}
              <article className="swk-editorial-panel">
                <div className="swk-editorial-panel__visual">
                  <div className="swk-bilingual-stage">
                    <div className="swk-bilingual-stage__head">
                      <span className="swk-bilingual-indicator">{activeSample.pill}</span>
                      <div
                        className="swk-bilingual-box__toggle"
                        role="group"
                        aria-label="Switch preview language"
                      >
                        <button
                          type="button"
                          className={previewLang === 'en' ? 'is-selected' : ''}
                          onClick={() => setPreviewLang('en')}
                          aria-pressed={previewLang === 'en'}
                        >
                          English
                        </button>
                        <button
                          type="button"
                          className={previewLang === 'hi' ? 'is-selected' : ''}
                          onClick={() => setPreviewLang('hi')}
                          aria-pressed={previewLang === 'hi'}
                        >
                          हिन्दी
                        </button>
                      </div>
                    </div>
                    <span className="swk-bilingual-box__label">{activeSample.prompt}</span>
                    <p className="swk-bilingual-box__text">{activeSample.note}</p>
                  </div>
                </div>
                <div className="swk-editorial-panel__copy">
                  <h3>
                    <span className="swk-editorial-step">02</span> Choose what to share
                  </h3>
                  <p>Review why your information is needed in Hindi or English and give consent.</p>
                </div>
              </article>

              {/* Panel 03: Tell your story + Voice preview */}
              <article className="swk-editorial-panel">
                <div className="swk-editorial-panel__visual">
                  <div className="swk-voice-panel">
                    <div className="swk-voice-panel__head">
                      <span className="swk-voice-badge">
                        {voiceLang === 'hi' ? 'हिन्दी • Voice' : 'EN • Voice'}
                      </span>
                      <div className="swk-lang-switch" role="group" aria-label="Voice language preview">
                        <button
                          type="button"
                          className={`swk-lang-chip ${voiceLang === 'hi' ? 'is-active' : ''}`}
                          onClick={() => setVoiceLang('hi')}
                          aria-pressed={voiceLang === 'hi'}
                        >
                          हिन्दी
                        </button>
                        <button
                          type="button"
                          className={`swk-lang-chip ${voiceLang === 'en' ? 'is-active' : ''}`}
                          onClick={() => setVoiceLang('en')}
                          aria-pressed={voiceLang === 'en'}
                        >
                          English
                        </button>
                      </div>
                    </div>

                    <div className="swk-voice-stage__top" aria-hidden="true">
                      <span className="swk-voice-mic-pulse">
                        <Mic size={16} />
                      </span>
                      <div className="swk-waveform">
                        {waveformBars.map((height, index) => (
                          <span
                            key={index}
                            className="swk-waveform__bar"
                            style={{
                              '--bar-height': `${height}%`,
                              '--bar-delay': `${(index % 6) * 140}ms`,
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    <p className="swk-voice-transcript__quote">
                      {voiceLang === 'hi'
                        ? '“पिछले तीन दिन से हल्का बुखार है और रात में खांसी बढ़ जाती है।”'
                        : '“I have had a mild fever for three days, and the cough worsens at night.”'}
                    </p>
                  </div>
                </div>
                <div className="swk-editorial-panel__copy">
                  <h3>
                    <span className="swk-editorial-step">03</span> Tell your story
                  </h3>
                  <p>Speak naturally or answer guided questions, and add past prescriptions.</p>
                </div>
              </article>

              {/* Panel 04: Prepare for your visit + Chronological Timeline */}
              <article className="swk-editorial-panel">
                <div className="swk-editorial-panel__visual">
                  <ol className="swk-mini-timeline" aria-label="Sample chronological history preview">
                    {timelineEntries.map((item) => (
                      <li className="swk-mini-timeline__item" key={item.date}>
                        <span className="swk-mini-timeline__dot" aria-hidden="true" />
                        <div className="swk-mini-timeline__body">
                          <div className="swk-mini-timeline__meta">
                            <span className="swk-mini-timeline__date">{item.date}</span>
                            <span className="swk-mini-timeline__tag">{item.tag}</span>
                          </div>
                          <strong>{item.title}</strong>
                          <span>{item.meta}</span>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="swk-editorial-panel__copy">
                  <h3>
                    <span className="swk-editorial-step">04</span> Prepare for your visit
                  </h3>
                  <p>
                    Your assigned doctor reviews the organised summary you chose to share before
                    consultation.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 4. Immersive Asymmetric Split Section (Ref 5) - Consent & Privacy */}
        <section
          ref={privacyRef}
          className="swk-section swk-section--blue-panel swk-privacy"
          id="privacy"
          aria-labelledby="privacy-heading"
        >
          <div className={`swk-container swk-reveal ${privacyVisible ? 'is-visible' : ''}`}>
            <div className="swk-split-banner">
              <div className="swk-split-banner__copy">
                <h2 className="swk-heading" id="privacy-heading">
                  Your health records. Your control.
                </h2>
                <p className="swk-lead">
                  Nothing is shared with any clinic without your active permission. Records stay
                  isolated by hospital and encounter, accessible only through time-limited private
                  downloads.
                </p>

                <ul className="swk-check-list" aria-label="Privacy and security principles">
                  {securityPrinciples.map((item) => (
                    <li key={item.title}>
                      <CheckCircle2 size={18} aria-hidden="true" />
                      <div>
                        <strong>{item.title}:</strong> <span>{item.description}</span>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="swk-split-banner__actions">
                  {consentGranted ? (
                    <button
                      type="button"
                      className="swk-split-btn swk-split-btn--revoke"
                      onClick={() => setConsentGranted(false)}
                    >
                      <ShieldOff size={16} aria-hidden="true" />
                      Revoke access preview
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="swk-split-btn swk-split-btn--approve"
                      onClick={() => setConsentGranted(true)}
                    >
                      <Fingerprint size={16} aria-hidden="true" />
                      Approve consent preview
                    </button>
                  )}
                </div>
              </div>

              <div
                className="swk-mosaic"
                aria-label="Interactive illustration of Swasthik patient consent and access control"
              >
                <div className="swk-mosaic__col">
                  <div className="swk-mosaic-tile swk-mosaic-tile--tall">
                    <div className="swk-mosaic-tile__top">
                      <span className="swk-security-panel__record-badge">
                        <Lock size={13} aria-hidden="true" />
                        Private Storage
                      </span>
                      <span className="swk-mosaic-id">
                        Patient ID <span className="swk-mono">789874927</span>
                      </span>
                    </div>
                    <span className="swk-security-label">Encounter Scope • General OPD</span>
                    <p className="swk-security-value">
                      Symptom Summary, Allergies &amp; 2 Private Lab Files (no public URLs)
                    </p>
                    <span
                      className={`swk-access-pill ${
                        consentGranted ? 'swk-access-pill--granted' : 'swk-access-pill--locked'
                      }`}
                    >
                      {consentGranted ? (
                        <>
                          <CheckCircle2 size={13} aria-hidden="true" />
                          Access granted after consent
                        </>
                      ) : (
                        <>
                          <Lock size={13} aria-hidden="true" />
                          Access paused by patient
                        </>
                      )}
                    </span>
                  </div>

                  <div className="swk-mosaic-tile">
                    <div className="swk-access-log__head">
                      <span>
                        <Activity size={13} aria-hidden="true" />
                        Recent Access Log
                      </span>
                      <span>Updated live</span>
                    </div>
                    <ul className="swk-access-log__list">
                      <li>
                        <div>
                          <strong>Dr. A. Sharma (General OPD)</strong>
                          <span>
                            {consentGranted ? 'Approved via OTP consent' : 'Access revoked by you'}
                          </span>
                        </div>
                        <span
                          className={`swk-log-status ${
                            consentGranted ? 'is-active' : 'is-revoked'
                          }`}
                        >
                          {consentGranted ? 'Active' : 'Revoked'}
                        </span>
                      </li>
                      <li>
                        <div>
                          <strong>District Diagnostic Centre</strong>
                          <span>Lab upload • Time-limited view</span>
                        </div>
                        <span className="swk-log-status is-expired">Expired</span>
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="swk-mosaic__col swk-mosaic__col--stagger">
                  <div className="swk-mosaic-tile swk-mosaic-tile--compact">
                    <span className="swk-security-label">Consent Gate</span>
                    <div className="swk-gate-pills">
                      <span>Private Storage</span>
                      <span className="is-current">One-Time Consent</span>
                      <span>Assigned Doctor</span>
                    </div>
                  </div>

                  <div className="swk-mosaic-tile swk-mosaic-tile--doctor">
                    <div className="swk-consent-doctor">
                      <span className="swk-consent-doctor__avatar" aria-hidden="true">
                        <UserCheck size={18} />
                      </span>
                      <div>
                        <span className="swk-security-label">Designated Doctor Access</span>
                        <strong>Dr. A. Sharma • General Medicine OPD</strong>
                        <span className="swk-consent-timer">
                          <Clock size={13} aria-hidden="true" />
                          {consentGranted
                            ? 'Time-limited access • Active for this visit (24h)'
                            : 'Awaiting your one-time consent confirmation'}
                        </span>
                      </div>
                    </div>
                    <p className="swk-mosaic-caption">
                      Illustrative consent state. Real record sharing requires server-verified
                      patient approval.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Human-Centred Care & About Swasthik (Ref 3 & Ref 6) */}
        <section
          ref={aboutRef}
          className="swk-section swk-section--white swk-about"
          id="about"
          aria-labelledby="about-heading"
        >
          <div className={`swk-container swk-reveal ${aboutVisible ? 'is-visible' : ''}`}>
            <div className="swk-about__grid">
              {/* Reference 3 Human-Centred Portrait Panel */}
              <div className="swk-care-card">
                <div className="swk-care-card__head">
                  <h2 id="about-heading">
                    Healthcare should begin with{' '}
                    <span>understanding the patient.</span>
                  </h2>
                </div>
                <div className="swk-care-card__media">
                  <img
                    src="/images/feature-doctor-care.jpg"
                    alt="Illustrative portrait of a physician prepared for outpatient consultation"
                    loading="lazy"
                  />
                </div>
                <div className="swk-care-card__bar">
                  <div>
                    <strong>Prepare before your OPD consultation</strong>
                    <span>Organise notes and documents in Hindi or English.</span>
                  </div>
                  <a className="swk-care-card__cta" href="/login">
                    Get Started
                    <ArrowRight size={16} aria-hidden="true" />
                  </a>
                </div>
              </div>

              {/* Reference 6 Mobile-Friendly Editorial Story Steps */}
              <div className="swk-about__narrative">
                <div className="swk-about__blocks">
                  <article className="swk-about__block">
                    <h3>The problem we address</h3>
                    <p>
                      Across India, patients often wait in crowded clinics and struggle to remember
                      past medicines, dates, or test results in a few minutes with the doctor. Paper
                      prescriptions get misplaced, and language barriers make it hard to explain
                      symptoms clearly.
                    </p>
                  </article>

                  <article className="swk-about__block swk-about__block--purpose">
                    <h3>Purpose and benefits</h3>
                    <p>
                      Swasthik gives every citizen an easy way to prepare their health history at
                      home in Hindi or English using voice, text, or photos. Doctors receive a
                      clear, accurate summary with patient consent, saving time and supporting
                      better care.
                    </p>
                  </article>
                </div>

                <ol
                  className="swk-journey-steps"
                  aria-label="How scattered papers become a consent-shared patient summary"
                >
                  <li className="swk-journey-step">
                    <span className="swk-journey-step__num">1</span>
                    <div>
                      <strong>Before the clinic</strong>
                      <p>Gather old lab slips and handwritten prescriptions into one place.</p>
                    </div>
                  </li>
                  <li className="swk-journey-step">
                    <span className="swk-journey-step__num">2</span>
                    <div>
                      <strong>Prepared in your language</strong>
                      <p>
                        Record symptoms in Hindi or English and keep visits, allergies, and
                        medicines chronological.
                      </p>
                    </div>
                  </li>
                  <li className="swk-journey-step">
                    <span className="swk-journey-step__num">3</span>
                    <div>
                      <strong>Shared with your consent</strong>
                      <p>
                        Your doctor reviews patient-approved history and key notes ready before the
                        consultation begins.
                      </p>
                    </div>
                  </li>
                </ol>
              </div>
            </div>

            <div className="swk-brand-banner">
              <div className="swk-brand-banner__mark" aria-hidden="true">
                <img src="/images/logo.png" alt="" loading="lazy" />
              </div>
              <div className="swk-brand-banner__text">
                <strong>Swasthik India</strong>
                <p>Accessible, consent-first healthcare for every citizen.</p>
                <span className="swk-brand-banner__disclaimer">
                  Designed for Indian hospital OPDs to support clinical conversations. Swasthik
                  does not diagnose patients or replace doctors.
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Portal Access Section */}
        <section
          ref={loginRef}
          className="swk-section swk-section--ivory swk-login"
          id="login-options"
          aria-labelledby="login-options-heading"
        >
          <div className={`swk-container swk-reveal ${loginVisible ? 'is-visible' : ''}`}>
            <header className="swk-section-header swk-section-header--center">
              <h2 className="swk-heading" id="login-options-heading">
                A simpler way to access Swasthik.
              </h2>
              <p className="swk-lead">Choose how you want to sign in to Swasthik.</p>
            </header>

            <div className="swk-portals">
              {portalOptions.map((portal) => {
                const PortalIcon = portal.Icon
                const isNoticeOpen = selectedPlaceholder === portal.id

                return (
                  <article
                    className={`swk-portal-card swk-portal-card--${portal.variant}`}
                    key={portal.id}
                  >
                    <div className="swk-portal-card__top">
                      <div className="swk-portal-card__header-row">
                        <span className="swk-portal-card__eyebrow">{portal.eyebrow}</span>
                        <PortalIcon size={20} strokeWidth={1.85} aria-hidden="true" />
                      </div>

                      <h3>{portal.title}</h3>
                      <p className="swk-portal-card__desc">{portal.description}</p>
                    </div>

                    <div className="swk-portal-visual" aria-hidden="true">
                      <span className="swk-portal-visual__label">{portal.visualTitle}</span>
                      <div className="swk-portal-visual__chips">
                        {portal.visualItems.map((item) => {
                          const ItemIcon = item.icon
                          return (
                            <span
                              className={`swk-portal-visual__chip ${item.mono ? 'swk-mono' : ''}`}
                              key={item.label}
                            >
                              <ItemIcon size={13} />
                              {item.label}
                            </span>
                          )
                        })}
                      </div>
                      <p className="swk-portal-visual__note">{portal.boundaryNote}</p>
                    </div>

                    <div className="swk-portal-card__footer">
                      <button
                        type="button"
                        className={`swk-portal-cta swk-portal-cta--${portal.variant}`}
                        data-placeholder-route={portal.placeholderRoute}
                        onClick={() =>
                          setSelectedPlaceholder((prev) => (prev === portal.id ? null : portal.id))
                        }
                      >
                        <span>{portal.cta}</span>
                        <ArrowRight size={17} aria-hidden="true" />
                      </button>

                      {isNoticeOpen ? (
                        <p className="swk-portal-placeholder" role="status">
                          <Info size={14} aria-hidden="true" />
                          <span>
                            Portal placeholder: sign-in route is not yet connected in this preview.
                          </span>
                        </p>
                      ) : null}
                    </div>
                  </article>
                )
              })}
            </div>

            <p className="swk-login-footnote">
              <ShieldCheck size={15} aria-hidden="true" />
              <span>
                Every sign-in verifies account status and hospital role on the server. Numeric IDs
                identify accounts and never grant record access on their own.
              </span>
            </p>
          </div>
        </section>

        {/* 7. Help & OPD Support Section */}
        <section
          ref={helpRef}
          className="swk-section swk-section--white swk-help"
          id="help"
          aria-labelledby="help-heading"
        >
          <div className={`swk-container swk-reveal ${helpVisible ? 'is-visible' : ''}`}>
            <div className="swk-help__grid">
              <div className="swk-help__faq-col">
                <header className="swk-section-header swk-help__header">
                  <span className="swk-eyebrow">Help and Support</span>
                  <h2 className="swk-heading" id="help-heading">
                    Clear answers before your OPD visit.
                  </h2>
                  <p className="swk-lead">
                    Guidance for patients, family caregivers, and hospital OPD coordinators in Hindi
                    and English.
                  </p>
                </header>

                <div className="swk-help__list">
                  {helpTopics.map((topic) => (
                    <article className="swk-help__item" key={topic.question}>
                      <h3>{topic.question}</h3>
                      <p>{topic.answer}</p>
                    </article>
                  ))}
                </div>
              </div>

              <aside className="swk-help__card" aria-label="Helpline and navigation assistance">
                <div className="swk-help__card-top">
                  <span className="swk-help__badge">
                    <PhoneCall size={15} aria-hidden="true" />
                    Toll-free support
                  </span>
                  <h3>National Support Helpline</h3>
                  <p className="swk-help__number">1800-000-SWK</p>
                  <p className="swk-help__note">
                    Available in Hindi and English for patient sign-in guidance, caregiver setup,
                    and OPD onboarding help.
                  </p>
                </div>

                <div className="swk-help__meta">
                  <div className="swk-help__meta-row">
                    <Languages size={16} aria-hidden="true" />
                    <span>Bilingual patient &amp; caregiver guidance (Hindi &amp; English)</span>
                  </div>
                  <div className="swk-help__meta-row">
                    <Signal size={16} aria-hidden="true" />
                    <span>Lightweight access tuned for low-bandwidth 2G/3G networks</span>
                  </div>
                </div>

                <div className="swk-help__actions">
                  <a className="swk-help__primary-btn" href="#how-it-works">
                    Review How It Works
                    <ArrowRight size={16} aria-hidden="true" />
                  </a>
                  <a className="swk-help__secondary-btn" href="#login-options">
                    Go to Sign In Options
                  </a>
                </div>
              </aside>
            </div>
          </div>
        </section>
      </main>

      {/* 7. Footer Section */}
      <footer className="swk-footer" aria-label="Site footer">
        <div className="swk-container">
          <div className="swk-footer__grid">
            <div className="swk-footer__brand-col">
              <a className="swk-footer__brand" href="/" aria-label="Swasthik home">
                <span className="swk-footer__logo-frame" aria-hidden="true">
                  <img src="/images/logo.png" alt="" className="swk-footer__logo" loading="lazy" />
                </span>
                <span className="swk-footer__name">Swasthik</span>
              </a>
              <p className="swk-footer__tagline">
                Accessible, consent-first healthcare for every citizen.
              </p>
              <div className="swk-footer__emblem" aria-hidden="true">
                <HeartPulse size={16} />
                <span>Patient-centred care records</span>
              </div>
            </div>

            <nav className="swk-footer__nav" aria-label="Footer navigation">
              <h2>Helpful Links</h2>
              <ul>
                <li>
                  <a href="#footer-helpline">Contact and Help</a>
                </li>
                <li>
                  <a href="#privacy">Privacy Policy</a>
                </li>
                <li>
                  <button
                    type="button"
                    className="swk-footer__link-btn"
                    onClick={() => setTermsNoticeOpen((open) => !open)}
                    aria-expanded={termsNoticeOpen}
                  >
                    Terms and Conditions
                  </button>
                </li>
                <li>
                  <a href="#accessibility-info">Accessibility Information</a>
                </li>
              </ul>
              {termsNoticeOpen ? (
                <p className="swk-footer__placeholder" role="status">
                  Terms and Conditions document route is not yet published in this preview.
                </p>
              ) : null}
            </nav>

            <div className="swk-footer__help" id="footer-helpline">
              <h2>Contact and Help</h2>
              <div className="swk-footer__helpline-card">
                <span className="swk-footer__helpline-icon" aria-hidden="true">
                  <PhoneCall size={18} />
                </span>
                <div>
                  <span className="swk-footer__helpline-label">National Support Helpline</span>
                  <p className="swk-footer__helpline-number">
                    1800-000-SWK (Toll-free, Hindi &amp;&nbsp;English)
                  </p>
                </div>
              </div>

              <div className="swk-footer__badges">
                <span className="swk-footer__pill">
                  <Languages size={14} aria-hidden="true" />
                  हिन्दी &amp; English support
                </span>
                <span className="swk-footer__pill" id="accessibility-info">
                  <Signal size={14} aria-hidden="true" />
                  Works on low-bandwidth 2G/3G networks
                </span>
              </div>
            </div>
          </div>

          <div className="swk-footer__bottom">
            <p className="swk-footer__copyright">© 2026 Swasthik. All rights reserved.</p>
            <p className="swk-footer__accessibility">
              Built for screen-reader clarity and basic smartphones on low-bandwidth 2G/3G networks.
            </p>
            <p className="swk-footer__made-in">Made for accessible healthcare in India</p>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default Landing
