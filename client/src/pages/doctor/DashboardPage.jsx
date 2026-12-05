import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import PortalShell from "../../components/common/PortalShell";
import PrivateDocumentModal from "../../components/common/PrivateDocumentModal";
import { api, getApiErrorMessage } from "../../services/api";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function DoctorDashboardPage() {
  const [activeTab, setActiveTab] = useState("queue");
  const [doctor, setDoctor] = useState(null);
  const [queue, setQueue] = useState([]);
  const [selectedEncounter, setSelectedEncounter] = useState(null);
  const [encounterDetail, setEncounterDetail] = useState(null);
  const [encounterError, setEncounterError] = useState("");
  const [viewingDoc, setViewingDoc] = useState(null);

  const [consultForm, setConsultForm] = useState({
    symptoms_summary: "",
    clinical_notes: "",
    diagnosis: "",
    bp: "",
    temp: "",
    follow_up_date: "",
    is_finalized: true,
    prescriptions: [{ medication_name: "", dosage: "", frequency: "1-0-1", duration_days: 5, instructions: "After meals" }],
  });

  const [schedForm, setSchedForm] = useState({
    day_of_week: 0,
    start_time: "09:00",
    end_time: "13:00",
    slot_duration_minutes: 10,
    max_patients: 30,
  });

  const loadData = useCallback(async () => {
    try {
      const [meRes, qRes] = await Promise.all([
        api.get("/doctors/me/"),
        api.get("/appointments/doctor-queue/"),
      ]);
      setDoctor(meRes.data);
      setQueue(qRes.data.appointments || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to load doctor workspace."));
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadData]);

  const openEncounter = async (encounterId) => {
    setSelectedEncounter(encounterId);
    setEncounterDetail(null);
    setEncounterError("");
    try {
      const { data } = await api.get(`/medical-history/encounters/${encounterId}/`);
      setEncounterDetail(data);
      const cur = data.current_consultation;
      if (cur) {
        setConsultForm({
          symptoms_summary: cur.symptoms_summary || "",
          clinical_notes: cur.clinical_notes || "",
          diagnosis: cur.diagnosis || "",
          bp: cur.vitals?.bp || "",
          temp: cur.vitals?.temp || "",
          follow_up_date: cur.follow_up_date || "",
          is_finalized: cur.is_finalized,
          prescriptions:
            cur.prescriptions?.length > 0
              ? cur.prescriptions
              : [{ medication_name: "", dosage: "", frequency: "1-0-1", duration_days: 5, instructions: "" }],
        });
      } else {
        setConsultForm({
          symptoms_summary: data.encounter?.chief_complaint || "",
          clinical_notes: "",
          diagnosis: "",
          bp: "",
          temp: "",
          follow_up_date: "",
          is_finalized: true,
          prescriptions: [{ medication_name: "", dosage: "", frequency: "1-0-1", duration_days: 5, instructions: "After meals" }],
        });
      }
      setActiveTab("consultation");
    } catch (err) {
      setEncounterError(getApiErrorMessage(err, "Access denied for this encounter."));
      setActiveTab("consultation");
    }
  };

  const handleSaveConsultation = async (e) => {
    e.preventDefault();
    if (!selectedEncounter) return;
    const validPrescriptions = consultForm.prescriptions.filter((p) => p.medication_name.trim() && p.dosage.trim());
    try {
      await api.post(`/medical-history/encounters/${selectedEncounter}/`, {
        symptoms_summary: consultForm.symptoms_summary,
        clinical_notes: consultForm.clinical_notes,
        diagnosis: consultForm.diagnosis,
        vitals: { bp: consultForm.bp, temp: consultForm.temp },
        follow_up_date: consultForm.follow_up_date || null,
        is_finalized: consultForm.is_finalized,
        prescriptions: validPrescriptions,
      });
      toast.success("Consultation & prescription saved.");
      await openEncounter(selectedEncounter);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to save consultation."));
    }
  };

  const handleToggleAvailability = async () => {
    if (!doctor) return;
    try {
      const { data } = await api.patch("/doctors/me/", { is_available: !doctor.is_available });
      setDoctor(data);
      toast.success(`Availability set to ${data.is_available ? "Available" : "Unavailable"}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update availability."));
    }
  };

  const handleAddMySchedule = async (e) => {
    e.preventDefault();
    try {
      await api.post("/doctors/me/schedules/", {
        ...schedForm,
        day_of_week: Number(schedForm.day_of_week),
        slot_duration_minutes: Number(schedForm.slot_duration_minutes),
        max_patients: Number(schedForm.max_patients),
      });
      toast.success("Schedule added.");
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to add schedule."));
    }
  };

  const navItems = [
    { id: "queue", label: "OPD Patient Queue", icon: "groups", count: queue.length },
    { id: "consultation", label: "Consultation Workspace", icon: "clinical_notes" },
    { id: "profile", label: "Profile & Schedule", icon: "badge" },
  ];

  return (
    <PortalShell
      title="Doctor Portal"
      subtitle={doctor ? `${doctor.hospital_name} • ${doctor.department_name || doctor.specialization}` : "Clinical OPD"}
      badge={doctor?.doctor_code || "DOCTOR"}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === "queue" && (
        <div className="flex flex-col gap-6">
          {doctor && (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-mono text-label-md text-primary">{doctor.doctor_code}</span>
                <h1 className="font-headline text-headline-md">{doctor.full_name}</h1>
                <p className="text-body-md text-on-surface-variant">
                  {doctor.specialization} • {doctor.hospital_name} ({doctor.hospital_code})
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleAvailability}
                className={`px-4 py-2 rounded-full font-label text-label-md cursor-pointer ${
                  doctor.is_available
                    ? "bg-surface-variant text-primary border border-primary/30"
                    : "bg-surface-container text-on-surface-variant border border-outline-variant"
                }`}
              >
                {doctor.is_available ? "OPD Status: Available" : "OPD Status: Unavailable"}
              </button>
            </div>
          )}

          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3">
            <h2 className="font-headline text-title-lg">Assigned OPD Appointments</h2>
            {queue.length === 0 ? (
              <p className="text-on-surface-variant">No patients assigned to your OPD queue yet.</p>
            ) : (
              queue.map((a) => (
                <div
                  key={a.id}
                  className="p-4 rounded-md bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-label-md text-primary">{a.appointment_number}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-variant text-primary text-label-sm">
                        Consent: {a.consent_state}
                      </span>
                    </div>
                    <h3 className="font-headline text-title-md mt-1">
                      {a.patient.full_name} <span className="font-mono text-label-md">({a.patient.patient_code})</span>
                    </h3>
                    <p className="text-body-md text-on-surface-variant">
                      {a.scheduled_date} {a.scheduled_slot} • Complaint: {a.chief_complaint || "Not specified"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEncounter(a.encounter_id)}
                    className="px-4 py-2 rounded-full bg-primary text-on-primary font-label text-label-md hover:bg-primary-container cursor-pointer"
                  >
                    Open Consultation
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === "consultation" && (
        <div className="flex flex-col gap-6">
          {encounterError ? (
            <div className="p-6 rounded-lg bg-error-container text-on-error-container font-body text-body-lg">
              {encounterError}
            </div>
          ) : !encounterDetail ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-8 text-center text-on-surface-variant">
              Select a patient encounter from the OPD Patient Queue to begin consultation.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 flex flex-col gap-3">
                <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-1">
                  <span className="font-mono text-label-md text-primary">{encounterDetail.patient.patient_code}</span>
                  <h2 className="font-headline text-title-lg">{encounterDetail.patient.full_name}</h2>
                  <p className="text-body-md text-on-surface-variant">
                    Gender: {encounterDetail.patient.gender} • Blood: {encounterDetail.patient.blood_group || "N/A"}
                  </p>
                  <p className="text-label-md text-primary">
                    Consent Gate: {encounterDetail.encounter.consent_state}
                  </p>
                </div>

                <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-2">
                  <h3 className="font-headline text-title-md">Patient Medical Documents</h3>
                  {(encounterDetail.documents || []).length === 0 ? (
                    <p className="text-label-md text-on-surface-variant">No uploaded patient documents.</p>
                  ) : (
                    encounterDetail.documents.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setViewingDoc(doc)}
                        className="flex items-center gap-1.5 p-2 rounded-md bg-surface-container-low border border-outline-variant text-left text-label-md cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-title-md text-primary">lock</span>
                        <span className="truncate">{doc.original_filename}</span>
                      </button>
                    ))
                  )}
                </div>

                <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-2">
                  <h3 className="font-headline text-title-md">Patient OCR Drafts</h3>
                  {(encounterDetail.ocr_drafts || []).length === 0 ? (
                    <p className="text-label-md text-on-surface-variant">No OCR drafts from this patient.</p>
                  ) : (
                    encounterDetail.ocr_drafts.map((draft) => (
                      <Link
                        key={draft.id}
                        to={`/ocr?draft=${draft.id}`}
                        className="flex items-center gap-1.5 p-2 rounded-md bg-surface-container-low border border-outline-variant text-left text-label-md"
                      >
                        <span className="material-symbols-outlined text-title-md text-primary">document_scanner</span>
                        <span className="truncate">
                          {draft.status === "verified" ? "Verified" : "Needs review"} • {new Date(draft.updated_at).toLocaleDateString()}
                        </span>
                      </Link>
                    ))
                  )}
                </div>

                <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-2">
                  <h3 className="font-headline text-title-md">Prior Finalized Consultations</h3>
                  {(encounterDetail.medical_history || []).length === 0 ? (
                    <p className="text-label-md text-on-surface-variant">No prior consultation history.</p>
                  ) : (
                    encounterDetail.medical_history.map((h) => (
                      <div key={h.id} className="p-2.5 rounded-md bg-surface-container-low text-body-md">
                        <p className="font-label text-label-md text-primary">
                          {h.hospital_name} • {h.doctor_name}
                        </p>
                        <p>{h.diagnosis}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={handleSaveConsultation}
                className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3"
              >
                <h2 className="font-headline text-title-lg">OPD Clinical Record &amp; Prescription</h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    placeholder="BP (e.g. 120/80)"
                    value={consultForm.bp}
                    onChange={(e) => setConsultForm({ ...consultForm, bp: e.target.value })}
                    className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                  />
                  <input
                    placeholder="Temp (e.g. 98.6 F)"
                    value={consultForm.temp}
                    onChange={(e) => setConsultForm({ ...consultForm, temp: e.target.value })}
                    className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                  />
                </div>
                <textarea
                  rows={2}
                  placeholder="Symptoms summary"
                  value={consultForm.symptoms_summary}
                  onChange={(e) => setConsultForm({ ...consultForm, symptoms_summary: e.target.value })}
                  className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                />
                <textarea
                  rows={2}
                  placeholder="Clinical examination notes"
                  value={consultForm.clinical_notes}
                  onChange={(e) => setConsultForm({ ...consultForm, clinical_notes: e.target.value })}
                  className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                />
                <input
                  placeholder="Diagnosis"
                  value={consultForm.diagnosis}
                  onChange={(e) => setConsultForm({ ...consultForm, diagnosis: e.target.value })}
                  className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                />

                <div className="flex items-center justify-between pt-2">
                  <span className="font-label text-label-lg">Prescriptions</span>
                  <button
                    type="button"
                    onClick={() =>
                      setConsultForm((f) => ({
                        ...f,
                        prescriptions: [
                          ...f.prescriptions,
                          { medication_name: "", dosage: "", frequency: "1-0-1", duration_days: 5, instructions: "" },
                        ],
                      }))
                    }
                    className="font-label text-label-md text-primary hover:underline cursor-pointer"
                  >
                    + Add Medicine
                  </button>
                </div>

                {consultForm.prescriptions.map((p, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      placeholder="Medicine"
                      value={p.medication_name}
                      onChange={(e) => {
                        const list = [...consultForm.prescriptions];
                        list[idx] = { ...list[idx], medication_name: e.target.value };
                        setConsultForm({ ...consultForm, prescriptions: list });
                      }}
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-md bg-surface-container-low border border-outline-variant"
                    />
                    <input
                      placeholder="Dosage (500mg)"
                      value={p.dosage}
                      onChange={(e) => {
                        const list = [...consultForm.prescriptions];
                        list[idx] = { ...list[idx], dosage: e.target.value };
                        setConsultForm({ ...consultForm, prescriptions: list });
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-surface-container-low border border-outline-variant"
                    />
                    <input
                      placeholder="Freq (1-0-1)"
                      value={p.frequency}
                      onChange={(e) => {
                        const list = [...consultForm.prescriptions];
                        list[idx] = { ...list[idx], frequency: e.target.value };
                        setConsultForm({ ...consultForm, prescriptions: list });
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-surface-container-low border border-outline-variant"
                    />
                  </div>
                ))}

                <button
                  type="submit"
                  className="py-3 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container cursor-pointer"
                >
                  Save &amp; Finalize Consultation
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {activeTab === "profile" && doctor && (
        <div className="flex flex-col gap-6">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="text-label-md text-on-surface-variant block">Doctor ID</span>
              <span className="font-mono text-primary font-semibold">{doctor.doctor_code}</span>
            </div>
            <div>
              <span className="text-label-md text-on-surface-variant block">Verification Status</span>
              <span>{doctor.verification_status}</span>
            </div>
            <div>
              <span className="text-label-md text-on-surface-variant block">Medical Registration #</span>
              <span className="font-mono">{doctor.medical_registration_number}</span>
            </div>
            <div>
              <span className="text-label-md text-on-surface-variant block">Hospital &amp; Department</span>
              <span>
                {doctor.hospital_name} • {doctor.department_name || "General"}
              </span>
            </div>
          </div>

          <form
            onSubmit={handleAddMySchedule}
            className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3"
          >
            <h3 className="font-headline text-title-lg">OPD Schedule</h3>
            <div className="flex flex-wrap gap-1.5">
              {(doctor.schedules || []).map((s) => (
                <span
                  key={s.id}
                  className="px-3 py-1 rounded-full bg-surface-variant text-primary font-mono text-label-md"
                >
                  {DAYS[s.day_of_week]} {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
              <select
                value={schedForm.day_of_week}
                onChange={(e) => setSchedForm({ ...schedForm, day_of_week: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              >
                {DAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={schedForm.start_time}
                onChange={(e) => setSchedForm({ ...schedForm, start_time: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              />
              <input
                type="time"
                value={schedForm.end_time}
                onChange={(e) => setSchedForm({ ...schedForm, end_time: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              />
              <button type="submit" className="py-2 px-4 rounded-full bg-primary text-on-primary font-label text-label-md cursor-pointer">
                Add Slot
              </button>
            </div>
          </form>
        </div>
      )}

      <PrivateDocumentModal documentItem={viewingDoc} onClose={() => setViewingDoc(null)} />
    </PortalShell>
  );
}
