import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { api, getApiErrorMessage } from "../../services/api";
import BrandLogo from "../../components/common/BrandLogo";

export default function HospitalApplyPage() {
  const [form, setForm] = useState({
    hospital_name: "",
    hospital_type: "DISTRICT_HOSPITAL",
    registration_number: "",
    address: "",
    state: "",
    district: "",
    city: "",
    official_phone: "",
    official_email: "",
    representative_name: "",
    representative_designation: "",
  });
  const [regDoc, setRegDoc] = useState(null);
  const [supportingDoc, setSupportingDoc] = useState(null);
  const [busy, setBusy] = useState(false);
  const [submittedApp, setSubmittedApp] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    if (!regDoc) {
      setErrorMsg("Please attach the official hospital registration/authorization document (PDF, JPEG, or PNG).");
      return;
    }
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    fd.append("registration_document", regDoc);
    if (supportingDoc) fd.append("supporting_document", supportingDoc);

    setBusy(true);
    try {
      const { data } = await api.post("/hospitals/apply/", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setSubmittedApp(data.application);
      toast.success("Hospital verification application submitted!");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Unable to submit hospital application."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface px-4 py-6 sm:px-8 sm:py-8 flex flex-col gap-6">
      <header className="w-full max-w-4xl mx-auto flex items-center justify-between gap-3">
        <Link to="/login" className="inline-flex items-center text-on-surface">
          <BrandLogo />
        </Link>
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-md text-primary hover:bg-surface-container-low"
        >
          <span className="material-symbols-outlined text-title-md">arrow_back</span>
          Back to login
        </Link>
      </header>

      <main className="w-full max-w-3xl mx-auto">
        <article className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 sm:p-8 swasthik-card-shadow flex flex-col gap-6">
          <header className="flex flex-col gap-1.5">
            <span className="inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full bg-surface-variant text-primary font-label text-label-md">
              <span className="material-symbols-outlined text-title-md">local_hospital</span>
              Government Hospital Onboarding
            </span>
            <h1 className="font-headline text-headline-md sm:text-headline-lg text-on-surface">
              Apply for Hospital Access
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Submit official hospital credentials and supporting registration documents. A Super Admin will verify your application before generating your Hospital ID and Hospital Admin activation link.
            </p>
          </header>

          {errorMsg && (
            <div className="p-3 rounded-md bg-error-container text-on-error-container font-body text-body-md">
              {errorMsg}
            </div>
          )}

          {submittedApp ? (
            <div className="p-6 rounded-lg bg-surface-variant border border-primary/30 flex flex-col gap-4">
              <div className="flex items-center gap-2 text-primary">
                <span className="material-symbols-outlined text-headline-md">check_circle</span>
                <h2 className="font-headline text-title-lg">Application Submitted</h2>
              </div>
              <p className="font-body text-body-md text-on-surface">
                Your application is now queued with status{" "}
                <strong className="font-mono">{submittedApp.verification_status}</strong>.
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
              </div>
              <Link
                to="/login"
                className="w-fit inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-label-lg"
              >
                Return to Portal Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">Hospital name</span>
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
                  <span className="font-label text-label-lg">Hospital type</span>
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

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg">
                  Government hospital ID / Establishment registration number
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
                <span className="font-label text-label-lg">Complete address</span>
                <textarea
                  required
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Street, Campus, PIN Code"
                  className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">State</span>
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
                  <span className="font-label text-label-lg">District</span>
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
                  <span className="font-label text-label-lg">City</span>
                  <input
                    required
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="Phagwara"
                    className="px-3 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">Official contact number</span>
                  <input
                    required
                    type="tel"
                    value={form.official_phone}
                    onChange={(e) => setForm({ ...form, official_phone: e.target.value })}
                    placeholder="+91 98123 45678"
                    className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">Official email address</span>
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">Authorized representative name</span>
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
                  <span className="font-label text-label-lg">Representative designation</span>
                  <input
                    required
                    type="text"
                    value={form.representative_designation}
                    onChange={(e) => setForm({ ...form, representative_designation: e.target.value })}
                    placeholder="Medical Superintendent"
                    className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1 p-4 rounded-md bg-surface-container-low border border-outline-variant">
                  <span className="font-label text-label-lg">Registration / Authorization Document *</span>
                  <span className="font-label text-label-sm text-on-surface-variant">PDF, JPEG, or PNG (max 5 MB)</span>
                  <input
                    required
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setRegDoc(e.target.files?.[0] || null)}
                    className="mt-1.5 text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-1 p-4 rounded-md bg-surface-container-low border border-outline-variant">
                  <span className="font-label text-label-lg">Supporting Document (Optional)</span>
                  <span className="font-label text-label-sm text-on-surface-variant">Authorization letter / Seal proof</span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setSupportingDoc(e.target.files?.[0] || null)}
                    className="mt-1.5 text-body-md"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60 cursor-pointer"
              >
                {busy ? "Encrypting & Submitting..." : "Submit Hospital Verification Application"}
              </button>
            </form>
          )}
        </article>
      </main>
    </div>
  );
}
