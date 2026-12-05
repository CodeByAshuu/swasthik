import "../navbar/Navbar.css";

// Same logo markup and classes as the landing page navbar, so size and type match exactly.
export default function BrandLogo() {
  return (
    <span className="navbar__brand">
      <span className="navbar__logo-frame" aria-hidden="true">
        <img src="/images/logo.png" alt="" className="navbar__logo" />
      </span>
      <span className="navbar__brand-name">Swasthik</span>
    </span>
  );
}
