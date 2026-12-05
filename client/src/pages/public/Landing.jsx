import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  HeartHandshake,
  HeartPulse,
  Info,
  KeyRound,
  Languages,
  ListChecks,
  Lock,
  MessageCircle,
  Mic,
  PhoneCall,
  ScanText,
  Shield,
  ShieldCheck,
  ShieldOff,
  Signal,
  Smartphone,
  Sparkles,
  Stethoscope,
  UserCheck,
  UserRound,
} from 'lucide-react'
import Navbar from '../../components/navbar/Navbar'
import './Landing.css'

const workflowSteps = [
  {
    number: '01',
    title: 'Sign in securely',
    description: 'Verify your registered mobile number with a one-time code.',
    Icon: Smartphone,
  },
  {
    number: '02',
    title: 'Choose what to share',
    description: 'Review why your information is needed and give consent for this visit.',
    Icon: ClipboardCheck,
  },
  {
    number: '03',
    title: 'Tell your story',
    description:
      'Answer guided questions in Hindi or English and add relevant prescriptions or reports.',
    Icon: MessageCircle,
  },
  {
    number: '04',
    title: 'Prepare for your visit',
    description:
      'Your assigned doctor reviews the information you chose to share before your consultation.',
    Icon: Stethoscope,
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
    description: 'You approve every share with a one-time consent confirmation.',
    Icon: Fingerprint,
  },
  {
    title: 'Doctor-specific access',
    description: 'Only the doctor you choose can view your summary, for a limited time.',
    Icon: UserCheck,
  },
  {
    title: 'Secure medical records',
    description: 'Reports and voice notes are encrypted and stored safely.',
    Icon: Lock,
  },
  {
    title: 'Access monitoring',
    description: 'See a clear log of who viewed your record and revoke access anytime.',
    Icon: Activity,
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
    id: 'doctor',
    variant: 'doctor',
    eyebrow: 'For Clinicians & Staff',
    title: 'Doctor Login',
    description:
      'Verified doctors and clinic staff can sign in to review patient-approved summaries and digitised reports.',
    cta: 'Doctor Portal Sign In',
    placeholderRoute: '/login?portal=doctor',
    Icon: Stethoscope,
    visualTitle: 'Hospital-provisioned sign-in',
    visualItems: [
      { label: 'Doctor ID + Password', icon: KeyRound },
      { label: 'Linked Google sign-in', icon: ShieldCheck },
    ],
    boundaryNote: 'Access is limited to your hospital and patient-consented encounters.',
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
      { threshold: 0.01, rootMargin: '0px 0px 40px 0px' },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [isVisible])

  return [ref, isVisible]
}

function Landing() {
  const [featuresRef, featuresVisible] = useSectionReveal()
  const [privacyRef, privacyVisible] = useSectionReveal()
  const [loginRef, loginVisible] = useSectionReveal()
  const [aboutRef, aboutVisible] = useSectionReveal()

  const [previewLang, setPreviewLang] = useState('en')
  const [voiceLang, setVoiceLang] = useState('hi')
  const [consentGranted, setConsentGranted] = useState(true)
  const [selectedPlaceholder, setSelectedPlaceholder] = useState(null)
  const [termsNoticeOpen, setTermsNoticeOpen] = useState(false)

  const activeSample = bilingualSample[previewLang]

  return (
    <div className="landing-page">
      <Navbar />

      <main>
        {/* 1. Existing Hero Section */}
        <section className="landing-hero" aria-labelledby="landing-heading">
          <div className="landing-hero__panel">
            <p className="landing-hero__eyebrow">YOUR HEALTH. YOUR HISTORY. YOUR CONTROL.</p>
            <h1 id="landing-heading">Better care starts with knowing your story.</h1>
            <p className="landing-hero__description">
              Keep your medical history and reports in one place. Share them with your doctor,
              with your consent.
            </p>

            <div className="landing-hero__actions">
              <a className="landing-hero__primary-action" href="/login">
                Get Started
                <ArrowRight aria-hidden="true" size={18} />
              </a>
              <a className="landing-hero__secondary-action" href="/for-hospitals">
                For Hospitals
                <ArrowRight aria-hidden="true" size={18} />
              </a>
            </div>

            <p className="landing-hero__tagline">
              Your health history, organised and in your control.
            </p>
          </div>
        </section>

        {/* Existing How It Works Section */}
        <section
          className="how-it-works"
          id="how-it-works"
          aria-labelledby="how-it-works-heading"
        >
          <div className="how-it-works__inner">
            <header className="how-it-works__header">
              <h2 id="how-it-works-heading">How It Works</h2>
              <p>Four simple steps to share your health details before you meet the doctor.</p>
            </header>

            <ol className="how-it-works__steps">
              {workflowSteps.map(({ number, title, description, Icon }) => (
                <li className="how-step" key={number}>
                  <div className="how-step__top">
                    <span className="how-step__icon">
                      <Icon aria-hidden="true" size={21} strokeWidth={1.8} />
                    </span>
                    <span className="how-step__number">{number}</span>
                  </div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 2. Key Features Section */}
        <section
          ref={featuresRef}
          className="swk-section swk-section--ivory swk-features"
          id="features"
          aria-labelledby="features-heading"
        >
          <div className={`swk-container swk-reveal ${featuresVisible ? 'is-visible' : ''}`}>
            <header className="swk-section-header">
              <p className="swk-eyebrow">
                <Sparkles size={14} aria-hidden="true" />
                Core Capabilities
              </p>
              <h2 className="swk-heading" id="features-heading">
                Everything you need for a clearer health history.
              </h2>
              <p className="swk-lead">
                Designed to be simple for patients and families, even on basic smartphones and slow
                networks.
              </p>
            </header>

            <div className="swk-bento">
              {/* Dominant Feature: Voice-based case-taking */}
              <article className="swk-bento-card swk-bento-card--voice">
                <div className="swk-bento-card__head">
                  <span className="swk-feature-icon swk-feature-icon--teal" aria-hidden="true">
                    <Mic size={22} strokeWidth={1.9} />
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

                <div className="swk-bento-card__copy">
                  <h3>Voice-based case-taking</h3>
                  <p>Speak naturally instead of typing long medical forms.</p>
                </div>

                <div className="swk-voice-stage" aria-hidden="true">
                  <div className="swk-voice-stage__top">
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
                    <span className="swk-voice-badge">
                      {voiceLang === 'hi' ? 'हिन्दी • Voice' : 'EN • Voice'}
                    </span>
                  </div>

                  <div className="swk-voice-transcript">
                    <p className="swk-voice-transcript__quote">
                      {voiceLang === 'hi'
                        ? '“पिछले तीन दिन से हल्का बुखार है और रात में खांसी बढ़ जाती है।”'
                        : '“I have had a mild fever for three days, and the cough worsens at night.”'}
                    </p>
                    <div className="swk-voice-tags">
                      <span>
                        {voiceLang === 'hi' ? 'लक्षण: बुखार, खांसी' : 'Symptoms: Fever, Cough'}
                      </span>
                      <span>{voiceLang === 'hi' ? 'अवधि: 3 दिन' : 'Duration: 3 days'}</span>
                      <span>
                        {voiceLang === 'hi' ? 'OPD परामर्श से पहले सहेजा गया' : 'Saved before OPD visit'}
                      </span>
                    </div>
                  </div>
                </div>
              </article>

              {/* Hindi and English support */}
              <article className="swk-bento-card swk-bento-card--language">
                <div className="swk-bento-card__head">
                  <span className="swk-feature-icon swk-feature-icon--mint" aria-hidden="true">
                    <Languages size={20} strokeWidth={1.9} />
                  </span>
                  <span className="swk-bilingual-indicator">{activeSample.pill}</span>
                </div>

                <div className="swk-bento-card__copy">
                  <h3>Hindi and English support</h3>
                  <p>Switch languages anytime while reading or speaking.</p>
                </div>

                <div className="swk-bilingual-box">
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
                  <div className="swk-bilingual-box__preview">
                    <span className="swk-bilingual-box__label">{activeSample.prompt}</span>
                    <p>{activeSample.note}</p>
                  </div>
                </div>
              </article>

              {/* Medical document digitisation */}
              <article className="swk-bento-card swk-bento-card--digitise">
                <div className="swk-bento-card__head">
                  <span className="swk-feature-icon swk-feature-icon--ivory" aria-hidden="true">
                    <ScanText size={20} strokeWidth={1.9} />
                  </span>
                  <span className="swk-mini-pill">Prescriptions &amp; Labs</span>
                </div>

                <div className="swk-bento-card__copy">
                  <h3>Medical document digitisation</h3>
                  <p>Convert paper prescriptions and lab reports into readable text.</p>
                </div>

                <div className="swk-doc-transform" aria-hidden="true">
                  <div className="swk-doc-paper">
                    <div className="swk-doc-paper__top">
                      <FileText size={13} />
                      <span>Paper Rx</span>
                    </div>
                    <span className="swk-doc-line swk-doc-line--long" />
                    <span className="swk-doc-line swk-doc-line--mid" />
                    <span className="swk-doc-line swk-doc-line--short" />
                  </div>

                  <div className="swk-doc-scan-arrow" />

                  <div className="swk-doc-digital">
                    <span className="swk-doc-digital__tag">Draft • Needs doctor review</span>
                    <p>Paracetamol 500mg • Twice daily</p>
                    <p className="swk-doc-digital__sub">Haemoglobin: 12.4 g/dL</p>
                  </div>
                </div>
              </article>

              {/* Medical history timeline */}
              <article className="swk-bento-card swk-bento-card--timeline">
                <div className="swk-card-split">
                  <div className="swk-card-split__text">
                    <span className="swk-feature-icon swk-feature-icon--mint" aria-hidden="true">
                      <CalendarClock size={20} strokeWidth={1.9} />
                    </span>
                    <h3>Medical history timeline</h3>
                    <p>Keep past visits, allergies, and medicines in date order.</p>
                  </div>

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
              </article>

              {/* Doctor-verified summaries */}
              <article className="swk-bento-card swk-bento-card--verified">
                <div className="swk-card-split">
                  <div className="swk-card-split__text">
                    <span className="swk-feature-icon swk-feature-icon--navy" aria-hidden="true">
                      <BadgeCheck size={20} strokeWidth={1.9} />
                    </span>
                    <h3>Doctor-verified summaries</h3>
                    <p>Doctors can review and confirm key notes during your visit.</p>
                  </div>

                  <div className="swk-verified-preview" aria-hidden="true">
                    <div className="swk-verified-preview__header">
                      <span className="swk-verified-badge">
                        <Check size={13} strokeWidth={2.5} />
                        Confirmed in consultation
                      </span>
                      <span className="swk-verified-time">OPD Visit</span>
                    </div>
                    <div className="swk-verified-preview__rows">
                      <div className="swk-verified-row">
                        <span className="swk-verified-dot" />
                        <span>Patient notes &amp; draft summary kept distinct</span>
                      </div>
                      <div className="swk-verified-row">
                        <span className="swk-verified-dot" />
                        <span>Doctor edits &amp; confirms final visit record</span>
                      </div>
                    </div>
                    <div className="swk-verified-preview__footer">
                      <span>Supports care • Never replaces doctors</span>
                      <BadgeCheck size={16} className="swk-verified-seal" />
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 3. Privacy and Security Section */}
        <section
          ref={privacyRef}
          className="swk-section swk-section--navy swk-privacy"
          id="privacy"
          aria-labelledby="privacy-heading"
        >
          <div className="swk-privacy__glow" aria-hidden="true" />

          <div className={`swk-container swk-reveal ${privacyVisible ? 'is-visible' : ''}`}>
            <div className="swk-privacy__grid">
              <div className="swk-privacy__copy">
                <p className="swk-eyebrow">
                  <Shield size={14} aria-hidden="true" />
                  Consent &amp; Privacy
                </p>
                <h2 className="swk-heading" id="privacy-heading">
                  Your health records. Your control.
                </h2>
                <p className="swk-lead">
                  Your health records belong to you. Nothing is shared with any clinic without your
                  permission.
                </p>

                <div className="swk-privacy__control-note">
                  <span className="swk-privacy__note-icon" aria-hidden="true">
                    <ShieldCheck size={20} />
                  </span>
                  <div>
                    <strong>Consent, assignment &amp; hospital boundaries</strong>
                    <p>
                      Records are isolated by hospital and encounter. Even with a Patient ID, only
                      the doctor assigned to your visit—with your active consent—can view shared
                      files through time-limited private downloads.
                    </p>
                  </div>
                </div>

                <div className="swk-consent-gate" aria-label="Consent workflow illustration">
                  <div className="swk-consent-gate__step">
                    <Lock size={14} aria-hidden="true" />
                    <span>Private Storage</span>
                  </div>
                  <span className="swk-consent-gate__arrow" aria-hidden="true" />
                  <div className="swk-consent-gate__step swk-consent-gate__step--active">
                    <Fingerprint size={14} aria-hidden="true" />
                    <span>Your One-Time Consent</span>
                  </div>
                  <span className="swk-consent-gate__arrow" aria-hidden="true" />
                  <div className="swk-consent-gate__step">
                    <UserCheck size={14} aria-hidden="true" />
                    <span>Assigned OPD Doctor</span>
                  </div>
                </div>
              </div>

              {/* Security Dashboard Illustration */}
              <div
                className="swk-security-panel"
                aria-label="Interactive illustration of Swasthik patient consent and access control"
              >
                <div className="swk-security-panel__topbar">
                  <div className="swk-security-panel__record">
                    <span className="swk-security-panel__record-badge">
                      <Lock size={13} aria-hidden="true" />
                      Private Storage
                    </span>
                    <span className="swk-security-panel__record-id">
                      Patient ID <span className="swk-mono">789874927</span>
                    </span>
                  </div>
                  <span className="swk-security-panel__preview-label">Consent Preview</span>
                </div>

                <div className="swk-security-card">
                  <div className="swk-security-card__row">
                    <div>
                      <span className="swk-security-label">Encounter Scope • General OPD</span>
                      <p className="swk-security-value">
                        Symptom Summary, Allergies &amp; 2 Private Lab Files (no public URLs)
                      </p>
                    </div>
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
                </div>

                <div className="swk-security-card swk-security-card--consent">
                  <div className="swk-consent-doctor">
                    <span className="swk-consent-doctor__avatar" aria-hidden="true">
                      <UserCheck size={18} />
                    </span>
                    <div>
                      <span className="swk-security-label">Designated Doctor Access</span>
                      <strong>Dr. A. Sharma • General Medicine OPD</strong>
                      <span className="swk-consent-timer">
                        <Clock size={12} aria-hidden="true" />
                        {consentGranted
                          ? 'Time-limited access • Active for this visit (24h)'
                          : 'Awaiting your one-time consent confirmation'}
                      </span>
                    </div>
                  </div>

                  <div className="swk-consent-actions">
                    {consentGranted ? (
                      <button
                        type="button"
                        className="swk-revoke-btn"
                        onClick={() => setConsentGranted(false)}
                      >
                        <ShieldOff size={14} aria-hidden="true" />
                        Revoke access
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="swk-approve-btn"
                        onClick={() => setConsentGranted(true)}
                      >
                        <Fingerprint size={14} aria-hidden="true" />
                        Approve consent
                      </button>
                    )}
                  </div>
                </div>

                <div className="swk-access-log">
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
            </div>

            <div className="swk-principles" role="list" aria-label="Privacy and security principles">
              {securityPrinciples.map(({ title, description, Icon }) => (
                <article className="swk-principle-card" role="listitem" key={title}>
                  <span className="swk-principle-card__icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={1.85} />
                  </span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Login Options Section */}
        <section
          ref={loginRef}
          className="swk-section swk-section--white swk-login"
          id="login-options"
          aria-labelledby="login-options-heading"
        >
          <div className={`swk-container swk-reveal ${loginVisible ? 'is-visible' : ''}`}>
            <header className="swk-section-header swk-section-header--center">
              <p className="swk-eyebrow">Portal Access</p>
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
                        <span className="swk-portal-card__icon" aria-hidden="true">
                          <PortalIcon size={22} strokeWidth={1.85} />
                        </span>
                        <span className="swk-portal-card__eyebrow">{portal.eyebrow}</span>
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
                Every sign-in verifies account status and hospital role on the server—numeric IDs
                identify accounts and never grant record access on their own.
              </span>
            </p>
          </div>
        </section>

        {/* 5. About Swasthik Section */}
        <section
          ref={aboutRef}
          className="swk-section swk-section--ivory swk-about"
          id="about"
          aria-labelledby="about-heading"
        >
          <div className={`swk-container swk-reveal ${aboutVisible ? 'is-visible' : ''}`}>
            <div className="swk-about__grid">
              <div className="swk-about__narrative">
                <p className="swk-eyebrow">
                  <HeartHandshake size={14} aria-hidden="true" />
                  About Swasthik
                </p>
                <h2 className="swk-heading" id="about-heading">
                  Healthcare should begin with understanding the patient.
                </h2>

                <div className="swk-about__blocks">
                  <article className="swk-about__block swk-about__block--problem">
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
                      clear, accurate summary with patient consent—saving time and supporting better
                      care.
                    </p>
                  </article>
                </div>
              </div>

              <div
                className="swk-story-canvas"
                aria-label="Visual story showing scattered medical papers organised into a consent-shared patient summary"
              >
                <div className="swk-story-step">
                  <div className="swk-story-step__label-row">
                    <span className="swk-story-tag">Before the clinic</span>
                    <span className="swk-story-caption">Scattered records</span>
                  </div>
                  <div className="swk-paper-cluster" aria-hidden="true">
                    <div className="swk-paper-slip swk-paper-slip--back">
                      <FileSpreadsheet size={14} />
                      <span>Old Lab Slip</span>
                    </div>
                    <div className="swk-paper-slip swk-paper-slip--front">
                      <FileText size={14} />
                      <span>Handwritten Rx</span>
                    </div>
                  </div>
                </div>

                <div className="swk-story-step swk-story-step--organised">
                  <div className="swk-story-pills">
                    <span className="swk-story-pill">
                      <Languages size={13} aria-hidden="true" />
                      Your language
                    </span>
                    <span className="swk-story-pill">
                      <ListChecks size={13} aria-hidden="true" />
                      Your history
                    </span>
                  </div>

                  <div className="swk-story-timeline" aria-hidden="true">
                    <div className="swk-story-timeline__row">
                      <span className="swk-story-dot" />
                      <div>
                        <strong>Prepared at home in Hindi or English</strong>
                        <span>Voice note, symptom answers &amp; report photos</span>
                      </div>
                    </div>
                    <div className="swk-story-timeline__row">
                      <span className="swk-story-dot" />
                      <div>
                        <strong>Organised chronologically</strong>
                        <span>Visits, allergies, and current medicines together</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="swk-story-step swk-story-step--doctor">
                  <div className="swk-story-step__label-row">
                    <span className="swk-story-pill swk-story-pill--consent">
                      <CheckCircle2 size={13} aria-hidden="true" />
                      Your consent
                    </span>
                    <span className="swk-story-caption">During consultation</span>
                  </div>

                  <div className="swk-doctor-summary-card" aria-hidden="true">
                    <span className="swk-doctor-summary-card__icon">
                      <Stethoscope size={18} />
                    </span>
                    <div>
                      <strong>Doctor receives a clear summary</strong>
                      <p>
                        Patient-approved history and key notes ready before the consultation
                        begins.
                      </p>
                    </div>
                  </div>
                </div>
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
                  Designed for Indian hospital OPDs to support clinical conversations—Swasthik does
                  not diagnose patients or replace doctors.
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 6. Footer Section */}
      <footer className="swk-footer" aria-label="Site footer">
        <div className="swk-container">
          <div className="swk-footer__grid">
            <div className="swk-footer__brand-col">
              <a className="swk-footer__brand" href="/" aria-label="Swasthik home">
                <img src="/images/logo.png" alt="" className="swk-footer__logo" loading="lazy" />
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
                    1800-000-SWK (Toll-free, Hindi &amp; English)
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
