import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { api, getApiErrorMessage } from "../../services/api";
import BrandLogo from "../../components/common/BrandLogo";

const MAX_DOC_BYTES = 5 * 1024 * 1024;
const ALLOWED_DOC_TYPES = ["application/pdf", "image/jpeg", "image/png"];

const WIZARD_STEPS = [
  { id: 1, title: "Hospital Identity", icon: "local_hospital", subtitle: "Registration & OPD details" },
  { id: 2, title: "Location & Address", icon: "location_on", subtitle: "Campus & jurisdiction" },
  { id: 3, title: "Contact & Officer", icon: "contact_phone", subtitle: "Registered SMS & nodal officer" },
  { id: 4, title: "Documents & Submit", icon: "upload_file", subtitle: "Certificates & verification" },
];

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
  const [step, setStep] = useState(1);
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
    if (!file) return;
    const err = validateUpload(file, label);
    if (err) {
      setErrorMsg(err);
      toast.error(err);
      e.target.value = "";
      return;
    }
    setErrorMsg("");
    setter(file);
  };

  const validateStep = (targetStep) => {
    if (targetStep === 1) {
      if (!form.hospital_name.trim()) {
        return "Please enter the hospital name.";
      }
      if (!form.registration_number.trim()) {
        return "Please enter the Government Hospital Registration / Clinical Establishment number.";
      }
    }
    if (targetStep === 2) {
      if (!form.address.trim()) {
        return "Please enter the complete hospital campus address.";
      }
      if (!form.city.trim() || !form.district.trim() || !form.state.trim()) {
        return "City, District, and State are all required.";
      }
    }
    if (targetStep === 3) {
      const digits = form.official_phone.replace(/\D/g, "");
      if (digits.length < 10) {
        return "Enter a valid registered official mobile number (at least 10 digits) for SMS credential delivery.";
      }
      if (!form.official_email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.official_email.trim())) {
        return "Enter a valid official email address.";
      }
      if (!form.representative_name.trim() || !form.representative_designation.trim()) {
        return "Authorized representative name and designation are required.";
      }
    }
    if (targetStep === 4) {
      if (!regDoc) {
        return "Please attach the official Hospital Registration / Clinical Establishment certificate (PDF, JPEG, or PNG).";
      }
      for (const [file, label] of [
        [regDoc, "Hospital Registration Certificate"],
        [supportingDoc, "Nodal Officer Authorization Letter"],
        [additionalDoc, "Additional Accreditation / Seal Document"],
      ]) {
        const err = validateUpload(file, label);
        if (err) return err;
      }
      if (!declarationAccepted) {
        return "Please confirm the institutional declaration before submitting.";
      }
    }
    return null;
  };

  const handleNext = () => {
    const err = validateStep(step);
    if (err) {
      setErrorMsg(err);
      toast.error(err);
      return;
    }
    setErrorMsg("");
    setStep((s) => Math.min(4, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBack = () => {
    setErrorMsg("");
    setStep((s) => Math.max(1, s - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStepJump = (targetId) => {
    if (targetId === step) return;
    if (targetId < step) {
      setErrorMsg("");
      setStep(targetId);
      return;
    }
    for (let s = step; s < targetId; s += 1) {
      const err = validateStep(s);
      if (err) {
        setErrorMsg(err);
        toast.error(err);
        setStep(s);
        return;
      }
    }
    setErrorMsg("");
    setStep(targetId);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (step < 4) {
      handleNext();
      return;
    }

    for (let s = 1; s <= 4; s += 1) {
      const err = validateStep(s);
      if (err) {
        setErrorMsg(err);
        toast.error(err);
        if (s !== 4) setStep(s);
        return;
      }
    }

    setErrorMsg("");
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full bg-surface-variant text-primary font-label text-label-md">
                <span className="material-symbols-outlined text-title-md">local_hospital</span>
                Government &amp; Accredited Hospital Onboarding
              </span>
              {!submittedApp && (
                <span className="font-mono text-label-md text-primary bg-surface-variant px-3 py-1 rounded-full">
                  Page {step} of 4
                </span>
              )}
            </div>
            <h1 className="font-headline text-headline-md sm:text-headline-lg text-on-surface">
              Hospital Registration &amp; Verification Application
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Complete all 4 steps to submit your hospital application to the <strong>Super Admin Portal</strong>.
              Once approved, your permanent <strong>Hospital ID (HSP-XXXXXX)</strong>,{" "}
              <strong>Hospital Admin Login ID</strong>, and activation link are sent to your registered mobile number
              and official email.
            </p>
          </header>

          {/* 4-Step Progress Bar */}
          {!submittedApp && (
            <nav aria-label="Application steps" className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              {WIZARD_STEPS.map((item) => {
                const isActive = item.id === step;
                const isDone = item.id < step;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleStepJump(item.id)}
                    aria-current={isActive ? "step" : undefined}
                    className={`text-left p-3 rounded-lg border transition-colors cursor-pointer flex items-start gap-2.5 ${
                      isActive
                        ? "bg-surface-variant border-primary text-on-surface"
                        : isDone
                          ? "bg-surface-container-low border-primary/40 text-on-surface"
                          : "bg-surface-container-low border-outline-variant text-on-surface-variant"
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 font-mono text-label-md ${
                        isActive
                          ? "bg-primary text-on-primary"
                          : isDone
                            ? "bg-primary/15 text-primary"
                            : "bg-surface-container text-on-surface-variant"
                      }`}
                    >
                      {isDone ? "✓" : item.id}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-label text-label-md font-semibold truncate">{item.title}</span>
                      <span className="block font-body text-label-sm text-on-surface-variant truncate">
                        {item.subtitle}
                      </span>
                    </span>
                  </button>
                );
              })}
            </nav>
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
                <strong className="font-mono">{submittedApp.verification_status}</strong>. Once reviewed, your{" "}
                <strong>Hospital ID</strong>, <strong>Hospital Admin Login ID</strong>, and activation link (or
                rejection details) will be sent to <strong className="font-mono">{submittedApp.official_phone}</strong>{" "}
                and <strong>{submittedApp.official_email}</strong>.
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
                  <span className="text-on-surface-variant block text-label-md">Credential Delivery Contact</span>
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
            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
              {/* PAGE 1: Hospital Identity & Registration Details */}
              {step === 1 && (
                <fieldset className="flex flex-col gap-4 border-t border-outline-variant pt-4">
                  <legend className="font-headline text-title-md text-on-surface pr-2">
                    1. Hospital Identity &amp; Registration Details
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-lg">Hospital name *</span>
                      <input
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
              )}

              {/* PAGE 2: Hospital Address & Jurisdiction */}
              {step === 2 && (
                <fieldset className="flex flex-col gap-4 border-t border-outline-variant pt-4">
                  <legend className="font-headline text-title-md text-on-surface pr-2">
                    2. Hospital Address &amp; Jurisdiction
                  </legend>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Complete campus address *</span>
                    <textarea
                      rows={3}
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      placeholder="Street, Campus, Landmark"
                      className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-lg">City *</span>
                      <input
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
              )}

              {/* PAGE 3: Registered Mobile & Nodal Officer */}
              {step === 3 && (
                <fieldset className="flex flex-col gap-4 border-t border-outline-variant pt-4">
                  <legend className="font-headline text-title-md text-on-surface pr-2">
                    3. Registered Mobile &amp; Nodal Officer Details
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-lg">Registered official mobile number (SMS) *</span>
                      <input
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
                        type="email"
                        value={form.official_email}
                        onChange={(e) => setForm({ ...form, official_email: e.target.value })}
                        placeholder="ms.civilphagwara@punjab.gov.in"
                        className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                      />
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Approval credentials or rejection updates are also emailed to this address.
                      </span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-lg">Authorized representative name *</span>
                      <input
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
              )}

              {/* PAGE 4: Verification Documents, Checklist & Submit */}
              {step === 4 && (
                <fieldset className="flex flex-col gap-4 border-t border-outline-variant pt-4">
                  <legend className="font-headline text-title-md text-on-surface pr-2">
                    4. Verification Documents &amp; Final Submission
                  </legend>

                  {/* Summary of prior steps */}
                  <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant grid grid-cols-1 sm:grid-cols-3 gap-3 text-body-md">
                    <div>
                      <span className="block text-label-sm text-on-surface-variant">Hospital &amp; Reg #</span>
                      <span className="font-semibold text-on-surface block truncate">{form.hospital_name}</span>
                      <span className="font-mono text-label-md text-primary">{form.registration_number}</span>
                    </div>
                    <div>
                      <span className="block text-label-sm text-on-surface-variant">Location</span>
                      <span className="block truncate">
                        {form.city}, {form.district}, {form.state}
                      </span>
                    </div>
                    <div>
                      <span className="block text-label-sm text-on-surface-variant">SMS &amp; Email Contact</span>
                      <span className="font-mono block">{form.official_phone}</span>
                      <span className="text-label-md text-on-surface-variant block truncate">
                        {form.official_email}
                      </span>
                    </div>
                  </div>

                  {/* Documentation Checklist */}
                  <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-1.5">
                    <h2 className="font-headline text-title-md text-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-title-lg text-primary">description</span>
                      Required Documentation Details
                    </h2>
                    <ul className="flex flex-col gap-1 font-body text-body-md text-on-surface-variant list-disc pl-5">
                      <li>
                        <strong className="text-on-surface">1. Hospital Registration Certificate (Required):</strong>{" "}
                        Clinical Establishments Act license or govt hospital order (PDF, JPG, PNG • max 5 MB).
                      </li>
                      <li>
                        <strong className="text-on-surface">2. Nodal Officer Authorization Letter (Recommended):</strong>{" "}
                        Signed appointment letter on hospital letterhead + Govt ID proof.
                      </li>
                      <li>
                        <strong className="text-on-surface">3. Accreditation / Seal Proof (Optional):</strong> NABH/NQAS
                        certificate or official hospital seal proof.
                      </li>
                    </ul>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <label className="flex flex-col gap-1 p-4 rounded-md bg-surface-container-low border border-outline-variant">
                      <span className="font-label text-label-lg">1. Hospital Registration Certificate *</span>
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Clinical Establishment / Govt Order (PDF, JPG, PNG • max 5 MB)
                      </span>
                      <input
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
                    <span className="font-label text-label-lg">
                      Document reference notes for Super Admin (optional)
                    </span>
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
                      I certify that the above hospital information and attached registration documents are authentic,
                      and authorize Swasthik Super Admin verification and SMS/email delivery of Hospital ID and Hospital
                      Admin credentials to the registered contact details.
                    </span>
                  </label>
                </fieldset>
              )}

              {/* Navigation Footer: Previous + Next (steps 1-3) / Submit (step 4) */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-4">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={handleBack}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-5 py-3 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg hover:bg-surface-container-low cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-md">arrow_back</span>
                    Previous
                  </button>
                ) : (
                  <span className="font-label text-label-md text-on-surface-variant">
                    Step 1 of 4 • Fill hospital identity to continue
                  </span>
                )}

                {step < 4 ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center gap-1.5 px-7 py-3 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container cursor-pointer ml-auto"
                  >
                    Next
                    <span className="material-symbols-outlined text-title-md">arrow_forward</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60 cursor-pointer ml-auto"
                  >
                    {busy ? "Encrypting & Submitting..." : "Submit Hospital Verification Application"}
                  </button>
                )}
              </div>
            </form>
          )}
        </article>
      </main>
    </div>
  );
}
