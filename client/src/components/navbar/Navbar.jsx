import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Menu, X } from 'lucide-react'
import './Navbar.css'

const publicLinks = [
  { label: 'Home', href: '/#home' },
  { label: 'About', href: '/#about' },
  { label: 'How it works', href: '/#how-it-works' },
  { label: 'Help', href: '/#help' },
]

const roleLinks = {
  patient: [
    { label: 'Overview', href: '/patient' },
    { label: 'Health history', href: '/patient/history' },
    { label: 'Appointments', href: '/patient/appointments' },
    { label: 'My profile', href: '/patient/profile' },
  ],
  doctor: [
    { label: 'Dashboard', href: '/doctor' },
    { label: 'Encounters', href: '/doctor/encounters' },
    { label: 'My profile', href: '/doctor/profile' },
  ],
  hospital_admin: [
    { label: 'Dashboard', href: '/hospital-admin' },
    { label: 'Doctors', href: '/hospital-admin/doctors' },
    { label: 'Hospital settings', href: '/hospital-admin/settings' },
  ],
  admin: [
    { label: 'Dashboard', href: '/admin' },
    { label: 'Hospitals', href: '/admin/hospitals' },
    { label: 'Accounts', href: '/admin/accounts' },
  ],
  platform_admin: [
    { label: 'Dashboard', href: '/admin' },
    { label: 'Hospitals', href: '/admin/hospitals' },
    { label: 'Accounts', href: '/admin/accounts' },
  ],
}

const roleLabels = {
  patient: 'Patient',
  doctor: 'Doctor',
  hospital_admin: 'Hospital admin',
  admin: 'Platform admin',
  platform_admin: 'Platform admin',
}

function Navbar({ role, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuToggleRef = useRef(null)
  const mobilePanelRef = useRef(null)
  const roleKey = typeof role === 'string' ? role.toLowerCase().replace(/[\s-]+/g, '_') : ''
  const authenticatedLinks = roleKey ? roleLinks[roleKey] : null
  const links = authenticatedLinks || publicLinks
  const displayRole = roleLabels[roleKey] || 'Account'

  useEffect(() => {
    if (!menuOpen) return undefined

    const menuToggle = menuToggleRef.current
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        return
      }

      if (event.key === 'Tab') {
        const focusableElements = mobilePanelRef.current?.querySelectorAll(
          'a[href], button:not([disabled])',
        )
        if (!focusableElements?.length) return

        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]
        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault()
          lastElement.focus()
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault()
          firstElement.focus()
        }
      }
    }
    const closeOnDesktop = () => {
      if (window.innerWidth > 760) setMenuOpen(false)
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    mobilePanelRef.current?.querySelector('button')?.focus()
    window.addEventListener('keydown', closeOnEscape)
    window.addEventListener('resize', closeOnDesktop)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('resize', closeOnDesktop)
      if (window.innerWidth <= 760) menuToggle?.focus()
    }
  }, [menuOpen])

  const closeMenu = () => setMenuOpen(false)

  const handleLinkClick = (event, href) => {
    closeMenu()
    if (!href.startsWith('/#')) return

    const targetId = href.slice(2)
    const targetElement = document.getElementById(targetId)
    if (!targetElement) return

    event.preventDefault()
    window.history.replaceState(null, '', href)
    window.requestAnimationFrame(() => {
      targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  return (
    <header className="site-header">
      <div className="navbar">
        <a className="navbar__brand" href="/" aria-label="Swasthik home" onClick={closeMenu}>
          <span className="navbar__logo-frame" aria-hidden="true">
            <img src="/images/logo.png" alt="" className="navbar__logo" />
          </span>
          <span className="navbar__brand-name">Swasthik</span>
        </a>

        <nav className="navbar__links" aria-label="Main navigation">
          {links.map((link) => (
            <a
              className="navbar__link"
              href={link.href}
              key={link.href}
              onClick={(event) => handleLinkClick(event, link.href)}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="navbar__actions">
          {role ? (
            <>
              <span className="navbar__role">{roleLabels[role] || 'Account'}</span>
              {onLogout ? (
                <button className="navbar__action navbar__action--quiet" type="button" onClick={onLogout}>
                  Sign out
                </button>
              ) : null}
            </>
          ) : (
            <a className="navbar__action" href="/login">
              Log in
              <ArrowRight aria-hidden="true" size={16} />
            </a>
          )}
        </div>

        <button
          ref={menuToggleRef}
          className="navbar__toggle"
          type="button"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMenuOpen((isOpen) => !isOpen)}
        >
          {menuOpen ? <X aria-hidden="true" size={24} /> : <Menu aria-hidden="true" size={24} />}
        </button>
      </div>

      {menuOpen ? (
        <div className="navbar__mobile-layer">
          <button
            className="navbar__backdrop"
            type="button"
            aria-label="Close navigation menu"
            onClick={closeMenu}
          />
          <nav
            ref={mobilePanelRef}
            className="navbar__mobile-panel"
            id="mobile-navigation"
            aria-label="Mobile navigation"
            aria-modal="true"
            role="dialog"
          >
            <div className="navbar__mobile-header">
              <a className="navbar__brand" href="/" aria-label="Swasthik home" onClick={closeMenu}>
                <span className="navbar__logo-frame" aria-hidden="true">
                  <img src="/images/logo.png" alt="" className="navbar__logo" />
                </span>
                <span className="navbar__brand-name">Swasthik</span>
              </a>
              <button
                className="navbar__close"
                type="button"
                aria-label="Close navigation menu"
                onClick={closeMenu}
              >
                <X aria-hidden="true" size={24} />
              </button>
            </div>

            <div className="navbar__mobile-content">
              <span className="navbar__section-label">{roleKey ? displayRole : 'Personal'}</span>
              {links.map((link, index) => (
                <a
                  className="navbar__mobile-link"
                  href={link.href}
                  key={link.href}
                  onClick={(event) => handleLinkClick(event, link.href)}
                >
                  {link.label}
                  {roleKey && index === 0 ? <ArrowRight aria-hidden="true" size={18} /> : null}
                </a>
              ))}

              {!roleKey ? (
                <div className="navbar__mobile-group">
                  <span className="navbar__section-label">More</span>
                  <a className="navbar__mobile-link" href="/login" onClick={closeMenu}>
                    Log in
                    <ArrowRight aria-hidden="true" size={18} />
                  </a>
                </div>
              ) : onLogout ? (
                <button
                  className="navbar__mobile-link navbar__mobile-link--button"
                  type="button"
                  onClick={() => {
                    closeMenu()
                    onLogout()
                  }}
                >
                  Sign out
                </button>
              ) : null}
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  )
}

export default Navbar
