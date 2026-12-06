import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { api, getApiErrorMessage } from "../../services/api";
import BrandLogo from "../../components/common/BrandLogo";

const MAX_DOC_BYTES = 5 * 1024 * 1024;
const ALLOWED_DOC_TYPES = ["application/pdf", "image/jpeg", "image/png"];

function formatFileSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateUpload(file, label) {
  if (!file) return null;
  if (file.size > MAX_DOC_BYTES) {
    return `${label} exceeds the 5 MB limit (${formatFileSize(file.size)}).`;
  }
  const lower = file.name.toLowerCase();
  const extOk = [".pdf", ".jpg", ".jpeg", ".png"].some((ext) => lower.endsWith(ext));
  if (!ALLOWED_DOC_TYPES.includes(file.type) && !extOk) {
    return `${label} must be a PDF, JPEG, or PNG file.`;
  }
  return null;
}

export default function HospitalApplyPage() {
  const [form, setForm] = useState({
    hospital_name: "",
    hospital_type: "DISTRICT_HOSPITAL",
    registration_number: "",
    issuing_authority: "",
    registration_date: "",
    bed_capacity: "",
    opd_specialties: "",
    address: "",
    pin_code: "",
    state: "",
    district: "",
    city: "",
    official_phone: "",
    official_email: "",
    representative_name: "",
    representative_designation: "",
    representative_govt_id: "",
    document_notes: "",
  });
  const [regDoc, setRegDoc] = useState(null);
  const [supportingDoc, setSupportingDoc] = useState(null);
  const [additionalDoc, setAdditionalDoc] = useState(null);
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submittedApp, setSubmittedApp] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const handleFileSelect = (setter, label) => (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setter(null);
      return;
    }
    const err = validateUpload(file, label);
    if (err) {
      setErrorMsg(err);
      toast.error(err);
      e.target.value = "";
      setter(null);
      return;
    }
    setErrorMsg("");
    setter(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    if (!regDoc) {
      setErrorMsg(
        "Please attach the official Hospital Registration / Clinical Establishment certificate (PDF, JPEG, or PNG)."
      );
      return;
    }
    for (const [file, label] of [
      [regDoc, "Hospital Registration Certificate"],
      [supportingDoc, "Nodal Officer Authorization Letter"],
      [additionalDoc, "Additional Accreditation / Seal Document"],
    ]) {
      const err = validateUpload(file, label);
      if (err) {
        setErrorMsg(err);
        return;
      }
    }
    if (!declarationAccepted) {
      setErrorMsg("Please confirm the institutional declaration before submitting.");
      return;
    }

    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    fd.append("registration_document", regDoc);
    if (supportingDoc) fd.append("supporting_document", supportingDoc);
    if (additionalDoc) fd.append("additional_document", additionalDoc);

    setBusy(true);
    try {
      const { data } = await api.post("/hospitals/apply/", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setSubmittedApp(data.application);
      toast.success("Hospital verification application submitted to Super Admin!");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Unable to submit hospital application."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface px-4 py-6 sm:px-8 sm:py-8 flex flex-col gap-6">
      <header className="w-full max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="inline-flex items-center text-on-surface">
          <BrandLogo />
        </Link>
        <div className="flex items-center gap-2.5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface-variant hover:text-on-surface"
          >
            Home
          </Link>
          <Link
            to="/login?portal=organization"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-md text-primary hover:bg-surface-container-low"
          >
            <span className="material-symbols-outlined text-title-md">login</span>
            Organization Login
          </Link>
        </div>
      </header>

      <main className="w-full max-w-4xl mx-auto flex flex-col gap-6">
        <article className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 sm:p-8 swasthik-card-shadow flex flex-col gap-6">
          <header className="flex flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full bg-surface-variant text-primary font-label text-label-md">
              <span className="material-symbols-outlined text-title-md">local_hospital</span>
              Government &amp; Accredited Hospital Onboarding
            </span>
            <h1 className="font-headline text-headline-md sm:text-headline-lg text-on-surface">
              Hospital Registration &amp; Verification Application
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Submit your hospital&apos;s legal registration details and verification documents. Applications go
              directly to the <strong>Super Admin Portal</strong>. Once approved, your permanent{" "}
              <strong>Hospital ID (HSP-XXXXXX)</strong>, <strong>Hospital Admin Login ID</strong>, and account
              activation link are sent via SMS to your registered official mobile number.
            </p>
          </header>

          {/* Documentation Checklist & Verification Process */}
          {!submittedApp && (
            <section
              aria-label="Required Documentation & Approval Flow"
              className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 sm:p-5 rounded-lg bg-surface-container-low border border-outline-variant"
            >
              <div className="flex flex-col gap-2">
                <h2 className="font-headline text-title-md text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-title-lg text-primary">description</span>
                  Required Documentation Checklist
                </h2>
                <ul className="flex flex-col gap-1.5 font-body text-body-md text-on-surface-variant list-disc pl-5">
                  <li>
                    <strong className="text-on-surface">Hospital Registration Certificate (Required):</strong>{" "}
                    Clinical Establishments Act license, State Health Directorate order, or govt hospital registration
                    (PDF/JPG/PNG, max 5 MB).
                  </li>
                  <li>
                    <strong className="text-on-surface">Nodal Officer Authorization Letter (Recommended):</strong>{" "}
                    Signed authorization on hospital letterhead with official seal nominating the Hospital Admin.
                  </li>
                  <li>
                    <strong className="text-on-surface">Accreditation / Seal Proof (Optional):</strong> NABH/NQAS
                    certificate or campus stamp proof to speed up Super Admin review.
                  </li>
                </ul>
              </div>

              <div className="flex flex-col gap-2">
                <h2 className="font-headline text-title-md text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-title-lg text-primary">sms</span>
                  Approval &amp; Credential Delivery
                </h2>
                <ol className="flex flex-col gap-1.5 font-body text-body-md text-on-surface-variant list-decimal pl-5">
                  <li>Documents are AES-encrypted before storage and queued in the Super Admin Portal.</li>
                  <li>Super Admin verifies hospital registration, location, and uploaded certificates.</li>
                  <li>
                    Upon approval, your <strong className="text-on-surface">Hospital ID</strong>,{" "}
                    <strong className="text-on-surface">Admin Login ID</strong>, and{" "}
                    <strong className="text-on-surface">activation link</strong> are sent to the{" "}
                    <strong className="text-on-surface">registered official mobile number</strong>.
                  </li>
                  <li>Activate your account via OTP, set your password, and onboard OPD doctors.</li>
                </ol>
              </div>
            </section>
          )}

          {errorMsg && (
            <div role="alert" className="p-3.5 rounded-md bg-error-container text-on-error-container font-body text-body-md">
              {errorMsg}
            </div>
          )}

          {submittedApp ? (
            <div className="p-6 rounded-lg bg-surface-variant border border-primary/30 flex flex-col gap-4">
              <div className="flex items-center gap-2 text-primary">
                <span className="material-symbols-outlined text-headline-md">check_circle</span>
                <h2 className="font-headline text-title-lg">Application Queued for Super Admin Review</h2>
              </div>
              <p className="font-body text-body-md text-on-surface">
                Your hospital verification application has been encrypted and sent to the{" "}
                <strong>Super Admin Portal</strong> with status{" "}
                <strong className="font-mono">{submittedApp.verification_status}</strong>. Once approved, your{" "}
                <strong>Hospital ID</strong>, <strong>Hospital Admin Login ID</strong>, and activation link will be
                sent via SMS to <strong className="font-mono">{submittedApp.official_phone}</strong>.
              </p>
              <div className="p-4 rounded-md bg-surface-container-lowest border border-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-3 font-body text-body-md">
                <div>
                  <span className="text-on-surface-variant block text-label-md">Application Number</span>
                  <span className="font-mono text-primary font-semibold">{submittedApp.application_number}</span>
                </div>
                <div>
                  <span className="text-on-surface-variant block text-label-md">Hospital Name</span>
                  <span>{submittedApp.hospital_name}</span>
                </div>
                <div>
                  <span className="text-on-surface-variant block text-label-md">Registration Number</span>
                  <span className="font-mono">{submittedApp.registration_number}</span>
                </div>
                <div>
                  <span className="text-on-surface-variant block text-label-md">SMS Credential Delivery Number</span>
                  <span className="font-mono">{submittedApp.official_phone}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  to="/login?portal=organization"
                  className="w-fit inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-label-lg"
                >
                  Go to Organization Login
                </Link>
                <Link
                  to="/activate"
                  className="w-fit inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg"
                >
                  Activate Account (Once Approved)
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-6">
              {/* Section 1: Hospital Identity */}
              <fieldset className="flex flex-col gap-4 border-t border-outline-variant pt-4">
                <legend className="font-headline text-title-md text-on-surface pr-2">
                  1. Hospital Identity &amp; Registration Details
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Hospital name *</span>
                    <input
                      required
                      type="text"
                      value={form.hospital_name}
                      onChange={(e) => setForm({ ...form, hospital_name: e.target.value })}
                      placeholder="District Civil Hospital, Phagwara"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Hospital type *</span>
                    <select
                      value={form.hospital_type}
                      onChange={(e) => setForm({ ...form, hospital_type: e.target.value })}
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    >
                      <option value="DISTRICT_HOSPITAL">District Hospital</option>
                      <option value="MEDICAL_COLLEGE">Government Medical College</option>
                      <option value="CHC">Community Health Centre (CHC)</option>
                      <option value="PHC">Primary Health Centre (PHC)</option>
                      <option value="AIIMS_TERTIARY">Tertiary / AIIMS</option>
                      <option value="SPECIALTY">Government Specialty Hospital</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="flex flex-col gap-1.5 sm:col-span-2">
                    <span className="font-label text-label-lg">
                      Government Hospital Registration / Clinical Establishment No. *
                    </span>
                    <input
                      required
                      type="text"
                      value={form.registration_number}
                      onChange={(e) => setForm({ ...form, registration_number: e.target.value })}
                      placeholder="GOV-PB-HSP-2026-0419"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Registration date</span>
                    <input
                      type="date"
                      value={form.registration_date}
                      onChange={(e) => setForm({ ...form, registration_date: e.target.value })}
                      className="px-3 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Issuing Health Authority</span>
                    <input
                      type="text"
                      value={form.issuing_authority}
                      onChange={(e) => setForm({ ...form, issuing_authority: e.target.value })}
                      placeholder="State Directorate of Health"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">OPD / Bed capacity</span>
                    <input
                      type="text"
                      value={form.bed_capacity}
                      onChange={(e) => setForm({ ...form, bed_capacity: e.target.value })}
                      placeholder="e.g. 250 beds / 400 daily OPD"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Primary OPD departments</span>
                    <input
                      type="text"
                      value={form.opd_specialties}
                      onChange={(e) => setForm({ ...form, opd_specialties: e.target.value })}
                      placeholder="General Medicine, Pediatrics, Ortho"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                </div>
              </fieldset>

              {/* Section 2: Location */}
              <fieldset className="flex flex-col gap-4 border-t border-outline-variant pt-4">
                <legend className="font-headline text-title-md text-on-surface pr-2">
                  2. Hospital Address &amp; Jurisdiction
                </legend>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">Complete campus address *</span>
                  <textarea
                    required
                    rows={2}
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Street, Campus, Landmark"
                    className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">City *</span>
                    <input
                      required
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      placeholder="Phagwara"
                      className="px-3 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">District *</span>
                    <input
                      required
                      type="text"
                      value={form.district}
                      onChange={(e) => setForm({ ...form, district: e.target.value })}
                      placeholder="Kapurthala"
                      className="px-3 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">State *</span>
                    <input
                      required
                      type="text"
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      placeholder="Punjab"
                      className="px-3 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">PIN code</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      value={form.pin_code}
                      onChange={(e) => setForm({ ...form, pin_code: e.target.value })}
                      placeholder="144401"
                      className="px-3 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                </div>
              </fieldset>

              {/* Section 3: Contact & Nodal Officer */}
              <fieldset className="flex flex-col gap-4 border-t border-outline-variant pt-4">
                <legend className="font-headline text-title-md text-on-surface pr-2">
                  3. Registered Mobile &amp; Nodal Officer Details
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Registered official mobile number (SMS) *</span>
                    <input
                      required
                      type="tel"
                      value={form.official_phone}
                      onChange={(e) => setForm({ ...form, official_phone: e.target.value })}
                      placeholder="+91 98123 45678"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                    <span className="font-label text-label-sm text-primary">
                      Approved Hospital ID (HSP-...) and Admin Login ID are sent here via SMS.
                    </span>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Official email address *</span>
                    <input
                      required
                      type="email"
                      value={form.official_email}
                      onChange={(e) => setForm({ ...form, official_email: e.target.value })}
                      placeholder="ms.civilphagwara@punjab.gov.in"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Authorized representative name *</span>
                    <input
                      required
                      type="text"
                      value={form.representative_name}
                      onChange={(e) => setForm({ ...form, representative_name: e.target.value })}
                      placeholder="Dr. Arvind Verma"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Designation *</span>
                    <input
                      required
                      type="text"
                      value={form.representative_designation}
                      onChange={(e) => setForm({ ...form, representative_designation: e.target.value })}
                      placeholder="Medical Superintendent"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Official Employee / Govt ID</span>
                    <input
                      type="text"
                      value={form.representative_govt_id}
                      onChange={(e) => setForm({ ...form, representative_govt_id: e.target.value })}
                      placeholder="EMP-PB-2026-109"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>
                </div>
              </fieldset>

              {/* Section 4: Required Documentation */}
              <fieldset className="flex flex-col gap-4 border-t border-outline-variant pt-4">
                <legend className="font-headline text-title-md text-on-surface pr-2">
                  4. Verification Documents (Encrypted Storage)
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <label className="flex flex-col gap-1 p-4 rounded-md bg-surface-container-low border border-outline-variant">
                    <span className="font-label text-label-lg">1. Hospital Registration Certificate *</span>
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Clinical Establishment / Govt Order (PDF, JPG, PNG • max 5 MB)
                    </span>
                    <input
                      required
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={handleFileSelect(setRegDoc, "Hospital Registration Certificate")}
                      className="mt-2 text-body-sm"
                    />
                    {regDoc && (
                      <span className="font-mono text-label-sm text-primary mt-1">
                        ✓ {regDoc.name} ({formatFileSize(regDoc.size)})
                      </span>
                    )}
                  </label>

                  <label className="flex flex-col gap-1 p-4 rounded-md bg-surface-container-low border border-outline-variant">
                    <span className="font-label text-label-lg">2. Nodal Officer Authorization Letter</span>
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Signed letterhead + Admin ID proof (PDF, JPG, PNG • max 5 MB)
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={handleFileSelect(setSupportingDoc, "Nodal Officer Authorization Letter")}
                      className="mt-2 text-body-sm"
                    />
                    {supportingDoc && (
                      <span className="font-mono text-label-sm text-primary mt-1">
                        ✓ {supportingDoc.name} ({formatFileSize(supportingDoc.size)})
                      </span>
                    )}
                  </label>

                  <label className="flex flex-col gap-1 p-4 rounded-md bg-surface-container-low border border-outline-variant">
                    <span className="font-label text-label-lg">3. Accreditation / Seal Proof (Optional)</span>
                    <span className="font-label text-label-sm text-on-surface-variant">
                      NABH / NQAS / Official Stamp proof (PDF, JPG, PNG • max 5 MB)
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={handleFileSelect(setAdditionalDoc, "Additional Accreditation Document")}
                      className="mt-2 text-body-sm"
                    />
                    {additionalDoc && (
                      <span className="font-mono text-label-sm text-primary mt-1">
                        ✓ {additionalDoc.name} ({formatFileSize(additionalDoc.size)})
                      </span>
                    )}
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">Document reference notes for Super Admin (optional)</span>
                  <textarea
                    rows={2}
                    value={form.document_notes}
                    onChange={(e) => setForm({ ...form, document_notes: e.target.value })}
                    placeholder="Mention certificate numbers, issuing office, or renewal remarks..."
                    className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex items-start gap-2.5 p-3.5 rounded-md bg-surface-container-low border border-outline-variant cursor-pointer">
                  <input
                    type="checkbox"
                    checked={declarationAccepted}
                    onChange={(e) => setDeclarationAccepted(e.target.checked)}
                    className="mt-1 w-4 h-4 rounded-sm border-outline-variant text-primary focus:ring-primary"
                  />
                  <span className="font-body text-body-md text-on-surface-variant">
                    I certify that the above hospital information and attached registration documents are authentic, and
                    authorize Swasthik Super Admin verification and SMS delivery of Hospital ID and Hospital Admin
                    credentials to the registered official mobile number.
                  </span>
                </label>
              </fieldset>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3.5 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60 cursor-pointer"
              >
                {busy ? "Encrypting & Submitting to Super Admin..." : "Submit Hospital Verification Application"}
              </button>
            </form>
          )}
        </article>
      </main>
    </div>
  );
}
