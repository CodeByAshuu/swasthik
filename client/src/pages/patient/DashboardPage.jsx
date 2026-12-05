import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import PortalShell from "../../components/common/PortalShell";
import PrivateDocumentModal from "../../components/common/PrivateDocumentModal";
import { api, getApiErrorMessage } from "../../services/api";
import { useAuthStore } from "../../store/authStore";

export default function PatientDashboardPage() {
  const { user, setUser } = useAuthStore();
  const [activeTab, setActiveTab] = useState("book");

  const [hospitals, setHospitals] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [searchQ, setSearchQ] = useState("");
  const [selectedHospitalId, setSelectedHospitalId] = useState("");
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [bookForm, setBookForm] = useState({
    scheduled_date: new Date().toISOString().slice(0, 10),
    scheduled_slot: "10:00",
    chief_complaint: "",
    grant_consent: true,
  });

  const [appointments, setAppointments] = useState([]);
  const [records, setRecords] = useState({ consultations: [], documents: [] });
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadCat, setUploadCat] = useState("LAB_REPORT");
  const [viewingDoc, setViewingDoc] = useState(null);

  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || "",
    email: user?.email || "",
    address: "",
    blood_group: "",
    emergency_contact: "",
  });

  const loadPatientData = useCallback(async () => {
    try {
      const [hRes, dRes, aRes, rRes] = await Promise.all([
        api.get("/hospitals/public/", { params: { q: searchQ || undefined } }),
        api.get("/doctors/public/", {
          params: { hospital_id: selectedHospitalId || undefined, q: searchQ || undefined },
        }),
        api.get("/appointments/my/"),
        api.get("/medical-history/my-records/"),
      ]);
      setHospitals(hRes.data.hospitals || []);
      setDoctors(dRes.data.doctors || []);
      setAppointments(aRes.data.appointments || []);
      setRecords(rRes.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to load patient dashboard."));
    }
  }, [searchQ, selectedHospitalId]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadPatientData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadPatientData]);

  const handleBookAppointment = async (e) => {
    e.preventDefault();
    if (!selectedDoctor) return;
    try {
      const { data } = await api.post("/appointments/my/", {
        doctor_id: selectedDoctor.id,
        ...bookForm,
      });
      toast.success(`Appointment ${data.appointment_number} booked!`);
      setSelectedDoctor(null);
      setBookForm({ ...bookForm, chief_complaint: "" });
      setActiveTab("appointments");
      await loadPatientData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to book OPD appointment."));
    }
  };

  const handleConsentToggle = async (encounterId, action) => {
    try {
      const { data } = await api.post(`/consent/${encounterId}/`, { action });
      toast.success(data.detail);
      await loadPatientData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to update consent."));
    }
  };

  const handleUploadDocument = async (e) => {
    e.preventDefault();
    if (!uploadFile) return;
    const fd = new FormData();
    fd.append("document", uploadFile);
    fd.append("doc_category", uploadCat);
    try {
      await api.post("/medical-history/my-documents/upload/", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Document encrypted & stored privately.");
      setUploadFile(null);
      await loadPatientData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Document upload failed."));
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.patch("/auth/me/", profileForm);
      setUser(data);
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to update profile."));
    }
  };

  const patientCode = user?.assignment?.patient_code || user?.login_id;
  const navItems = [
    { id: "book", label: "Book OPD Visit", icon: "add_circle" },
    { id: "appointments", label: "My Appointments", icon: "event_note", count: appointments.length },
    { id: "records", label: "Prescriptions & Records", icon: "folder_shared" },
    { id: "profile", label: "My Profile & ID", icon: "person" },
  ];

  return (
    <PortalShell
      title="Patient Care"
      subtitle={`Patient ID: ${patientCode}`}
      badge={patientCode}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === "book" && (
        <div className="flex flex-col gap-6">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col sm:flex-row gap-3">
            <input
              type="search"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search verified government hospitals, cities, or doctor specializations..."
              className="flex-1 px-4 py-2 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
            />
            <select
              value={selectedHospitalId}
              onChange={(e) => setSelectedHospitalId(e.target.value)}
              className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
            >
              <option value="">All Verified Hospitals</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.hospital_name} ({h.city})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 flex flex-col gap-2.5">
              <h2 className="font-headline text-title-lg">Verified Doctors</h2>
              {doctors.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 text-on-surface-variant">
                  No verified doctors found matching your filter.
                </div>
              ) : (
                doctors.map((d) => (
                  <div
                    key={d.id}
                    className={`p-4 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                      selectedDoctor?.id === d.id
                        ? "bg-surface-variant border-primary"
                        : "bg-surface-container-lowest border-outline-variant"
                    }`}
                  >
                    <div>
                      <span className="font-mono text-label-sm text-primary">{d.doctor_code}</span>
                      <h3 className="font-headline text-title-md">{d.full_name}</h3>
                      <p className="text-body-md text-on-surface-variant">
                        {d.specialization} • {d.hospital_name} ({d.department_name || "OPD"})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedDoctor(d)}
                      className="px-4 py-2 rounded-full bg-primary text-on-primary font-label text-label-md cursor-pointer"
                    >
                      Select Doctor
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="lg:col-span-5">
              {selectedDoctor ? (
                <form
                  onSubmit={handleBookAppointment}
                  className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3"
                >
                  <h2 className="font-headline text-title-lg">Book OPD Appointment</h2>
                  <div className="p-3 rounded-md bg-surface-container-low">
                    <p className="font-headline text-title-md">{selectedDoctor.full_name}</p>
                    <p className="text-label-md text-on-surface-variant">
                      {selectedDoctor.hospital_name} • {selectedDoctor.specialization}
                    </p>
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Appointment Date</span>
                    <input
                      required
                      type="date"
                      value={bookForm.scheduled_date}
                      onChange={(e) => setBookForm({ ...bookForm, scheduled_date: e.target.value })}
                      className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Preferred Slot</span>
                    <input
                      required
                      type="time"
                      value={bookForm.scheduled_slot}
                      onChange={(e) => setBookForm({ ...bookForm, scheduled_slot: e.target.value })}
                      className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Chief Complaint / Reason for Visit</span>
                    <textarea
                      rows={2}
                      value={bookForm.chief_complaint}
                      onChange={(e) => setBookForm({ ...bookForm, chief_complaint: e.target.value })}
                      placeholder="Fever, cough since 3 days..."
                      className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                    />
                  </label>
                  <label className="flex items-start gap-2 text-body-md">
                    <input
                      type="checkbox"
                      checked={bookForm.grant_consent}
                      onChange={(e) => setBookForm({ ...bookForm, grant_consent: e.target.checked })}
                      className="mt-1"
                    />
                    <span>Share my pre-consultation records with this assigned doctor (revocable anytime).</span>
                  </label>
                  <button
                    type="submit"
                    className="py-3 rounded-full bg-primary text-on-primary font-label text-label-lg cursor-pointer"
                  >
                    Confirm OPD Booking
                  </button>
                </form>
              ) : (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-8 text-center text-on-surface-variant">
                  Select a verified doctor on the left to choose an appointment slot.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "appointments" && (
        <div className="flex flex-col gap-3">
          {appointments.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 text-on-surface-variant">
              You have no OPD appointments yet.
            </div>
          ) : (
            appointments.map((a) => (
              <div
                key={a.id}
                className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <span className="font-mono text-label-md text-primary">{a.appointment_number}</span>
                  <h3 className="font-headline text-title-md">
                    {a.doctor.full_name} ({a.doctor.specialization})
                  </h3>
                  <p className="text-body-md text-on-surface-variant">
                    {a.hospital.hospital_name} • {a.scheduled_date} at {a.scheduled_slot} • Status: {a.status}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-label-sm ${
                      a.consent_state === "ACTIVE"
                        ? "bg-surface-variant text-primary"
                        : "bg-error-container text-on-error-container"
                    }`}
                  >
                    Consent: {a.consent_state}
                  </span>
                  {a.consent_state === "ACTIVE" ? (
                    <button
                      type="button"
                      onClick={() => handleConsentToggle(a.encounter_id, "REVOKE")}
                      className="px-3 py-1 rounded-full border border-error text-error text-label-md cursor-pointer"
                    >
                      Revoke Consent
                    </button>
                  ) : a.consent_state === "NOT_GIVEN" ? (
                    <button
                      type="button"
                      onClick={() => handleConsentToggle(a.encounter_id, "GRANT")}
                      className="px-3 py-1 rounded-full bg-primary text-on-primary text-label-md cursor-pointer"
                    >
                      Grant Consent
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "records" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 flex flex-col gap-3">
            <h2 className="font-headline text-title-lg">Consultations &amp; Prescriptions</h2>
            {records.consultations.length === 0 ? (
              <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 text-on-surface-variant">
                No completed consultations yet.
              </div>
            ) : (
              records.consultations.map((c) => (
                <div
                  key={c.id}
                  className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-2"
                >
                  <div className="flex justify-between">
                    <h3 className="font-headline text-title-md">{c.hospital_name}</h3>
                    <span className="font-mono text-label-sm text-on-surface-variant">
                      {new Date(c.updated_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-label-md text-primary">
                    {c.doctor_name} ({c.specialization})
                  </p>
                  <p className="text-body-md">
                    <strong>Diagnosis:</strong> {c.diagnosis || "Pending"}
                  </p>
                  {c.prescriptions?.length > 0 && (
                    <ul className="list-disc pl-5 text-body-md">
                      {c.prescriptions.map((p) => (
                        <li key={p.id}>
                          {p.medication_name} — {p.dosage} ({p.frequency} for {p.duration_days} days)
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col gap-3">
            <form
              onSubmit={handleUploadDocument}
              className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3"
            >
              <h2 className="font-headline text-title-lg">Upload Medical Document</h2>
              <select
                value={uploadCat}
                onChange={(e) => setUploadCat(e.target.value)}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              >
                <option value="LAB_REPORT">Lab Report</option>
                <option value="PRESCRIPTION">Previous Prescription</option>
                <option value="OTHER">Other Record</option>
              </select>
              <input
                required
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="text-body-md"
              />
              <button type="submit" className="py-2.5 rounded-full bg-primary text-on-primary font-label text-label-md cursor-pointer">
                Encrypt &amp; Upload
              </button>
              <Link
                to="/ocr"
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-full border border-outline-variant text-primary font-label text-label-md"
              >
                <span className="material-symbols-outlined text-title-md">document_scanner</span>
                Scan &amp; auto-fill with OCR
              </Link>
            </form>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-2">
              <h3 className="font-headline text-title-md">Private Document Vault</h3>
              {records.documents.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setViewingDoc(doc)}
                  className="flex items-center gap-1.5 p-2 rounded-md bg-surface-container-low border border-outline-variant text-left text-label-md cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md text-primary">lock</span>
                  <span className="truncate">{doc.original_filename}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "profile" && (
        <form
          onSubmit={handleProfileSave}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3 max-w-xl"
        >
          <div className="p-3 rounded-md bg-surface-variant">
            <span className="text-label-md text-on-surface-variant block">Your Unique Patient ID</span>
            <span className="font-mono text-headline-md text-primary">{patientCode}</span>
          </div>
          <input
            placeholder="Full Name"
            value={profileForm.full_name}
            onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
            className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
          />
          <input
            type="email"
            placeholder="Email"
            value={profileForm.email}
            onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
            className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
          />
          <input
            placeholder="Blood Group (e.g. O+)"
            value={profileForm.blood_group}
            onChange={(e) => setProfileForm({ ...profileForm, blood_group: e.target.value })}
            className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
          />
          <input
            placeholder="Address"
            value={profileForm.address}
            onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
            className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
          />
          <button type="submit" className="py-2 px-6 rounded-full bg-primary text-on-primary font-label text-label-md w-fit cursor-pointer">
            Save Profile
          </button>
        </form>
      )}

      <PrivateDocumentModal documentItem={viewingDoc} onClose={() => setViewingDoc(null)} />
    </PortalShell>
  );
}
