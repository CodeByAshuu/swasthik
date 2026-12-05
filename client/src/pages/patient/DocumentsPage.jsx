import { ArrowLeft, LockKeyhole } from 'lucide-react'
import OCR from '../../components/patient/OCR.jsx'
import '../../components/patient/OCR.css'
import { useAuthStore } from '../../store/authStore'

function hasAuthorisedSession() {
  const { access, user } = useAuthStore.getState()
  return Boolean(access && user)
}

function DocumentsPage() {
  if (!hasAuthorisedSession()) {
    return (
      <main className="ocr-page">
        <header className="ocr-topbar">
          <a className="ocr-back-link" href="/" aria-label="Back to Swasthik home">
            <ArrowLeft size={17} aria-hidden="true" />
            <span className="ocr-back-link__logo-frame" aria-hidden="true">
              <img src="/images/logo.png" alt="" className="ocr-back-link__logo" />
            </span>
            <span>Swasthik</span>
          </a>
          <div className="ocr-topbar__secure">
            <LockKeyhole size={15} aria-hidden="true" />
            <span>Authorised access only</span>
          </div>
        </header>

        <div className="ocr-shell">
          <section className="ocr-empty-source ocr-start-state" aria-labelledby="ocr-auth-heading">
            <LockKeyhole size={26} aria-hidden="true" />
            <h1 id="ocr-auth-heading" className="ocr-gate-title">
              Sign in required to access Document OCR
            </h1>
            <p className="ocr-gate-copy">
              Document upload, OCR extraction, and draft medical records are available only to
              authorised Swasthik users.
            </p>
            <div className="ocr-gate-actions">
              <a className="ocr-button ocr-button--primary" href="/#login-options">
                Go to sign in options
              </a>
              <a className="ocr-button ocr-button--quiet" href="/">
                Back to home
              </a>
            </div>
          </section>
        </div>
      </main>
    )
  }

  return <OCR />
}

export default DocumentsPage
