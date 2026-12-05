import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import PortalShell from "../../components/common/PortalShell";
import PrivateDocumentModal from "../../components/common/PrivateDocumentModal";
import { api, getApiErrorMessage } from "../../services/api";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function HospitalAdminDashboardPage() {
  const [activeTab, setActiveTab] = useState("overview");
  const [hospital, setHospital] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [doctorApps, setDoctorApps] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [viewingDoc, setViewingDoc] = useState(null);

  const [deptForm, setDeptForm] = useState({ name: "", code: "", opd_room: "" });
  const [docAppForm, setDocAppForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    medical_registration_number: "",
    registration_authority: "National Medical Commission (NMC)",
    specialization: "",
    qualification: "MBBS, MD",
    department_id: "",
  });
  const [idProof, setIdProof] = useState(null);
  const [medCert, setMedCert] = useState(null);
  const [qualDoc, setQualDoc] = useState(null);
  const [provisionedDoctor, setProvisionedDoctor] = useState(null);

  const [schedForm, setSchedForm] = useState({
    doctor_id: "",
    day_of_week: 0,
    start_time: "09:00",
    end_time: "13:00",
    slot_duration_minutes: 10,
    max_patients: 30,
  });

  const loadAll = useCallback(async () => {
    try {
      const [hRes, dRes, appRes, docRes, apptRes, audRes] = await Promise.all([
        api.get("/hospitals/my-hospital/"),
        api.get("/hospitals/my-hospital/departments/"),
        api.get("/doctors/applications/"),
        api.get("/doctors/hospital-doctors/"),
        api.get("/appointments/hospital/"),
        api.get("/audit/"),
      ]);
      setHospital(hRes.data);
      setDepartments(dRes.data.departments || []);
      setDoctorApps(appRes.data.applications || []);
      setDoctors(docRes.data.doctors || []);
      setAppointments(apptRes.data.appointments || []);
      setAuditLogs(audRes.data.logs || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load hospital workspace."));
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    try {
      await api.post("/hospitals/my-hospital/departments/", deptForm);
      setDeptForm({ name: "", code: "", opd_room: "" });
      toast.success("Department added.");
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to create department."));
    }
  };

  const handleSubmitDoctorApplication = async (e) => {
    e.preventDefault();
    if (!idProof || !medCert) {
      toast.error("Identity proof and medical registration certificate are required.");
      return;
    }
    const fd = new FormData();
    Object.entries(docAppForm).forEach(([k, v]) => {
      if (v) fd.append(k, v);
    });
    fd.append("identity_proof", idProof);
    fd.append("medical_registration_certificate", medCert);
    if (qualDoc) fd.append("qualification_document", qualDoc);

    try {
      await api.post("/doctors/applications/", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Doctor application submitted for credential verification.");
      setDocAppForm({
        full_name: "",
        phone: "",
        email: "",
        medical_registration_number: "",
        registration_authority: "National Medical Commission (NMC)",
        specialization: "",
        qualification: "MBBS, MD",
        department_id: "",
      });
      setIdProof(null);
      setMedCert(null);
      setQualDoc(null);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to register doctor."));
    }
  };

  const handleReviewDoctorApp = async (appId, action) => {
    let rejection_reason = "";
    if (action === "REJECT") {
      rejection_reason = window.prompt("Enter rejection reason:") || "";
      if (!rejection_reason.trim()) return;
    }
    try {
      const { data } = await api.post(`/doctors/applications/${appId}/review/`, {
        action,
        registry_verified: true,
        rejection_reason,
      });
      toast.success(data.detail);
      if (data.dev_activation_url) {
        setProvisionedDoctor({
          doctor_code: data.doctor?.doctor_code,
          activation_url: data.dev_activation_url,
        });
      }
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Doctor review action failed."));
    }
  };

  const handleManageDoctor = async (doctorId, action, department_id = null) => {
    try {
      await api.post(`/doctors/hospital-doctors/${doctorId}/manage/`, { action, department_id });
      toast.success("Doctor updated.");
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to update doctor."));
    }
  };

  const handleAddSchedule = async (e) => {
    e.preventDefault();
    if (!schedForm.doctor_id) return;
    try {
      await api.post(`/doctors/hospital-doctors/${schedForm.doctor_id}/schedules/`, {
        day_of_week: Number(schedForm.day_of_week),
        start_time: schedForm.start_time,
        end_time: schedForm.end_time,
        slot_duration_minutes: Number(schedForm.slot_duration_minutes),
        max_patients: Number(schedForm.max_patients),
      });
      toast.success("OPD schedule slot added.");
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to add schedule."));
    }
  };

  const stats = hospital?.stats || {};
  const navItems = [
    { id: "overview", label: "Hospital Overview", icon: "domain" },
    { id: "departments", label: "Departments & OPDs", icon: "meeting_room" },
    {
      id: "onboarding",
      label: "Doctor Onboarding",
      icon: "person_add",
      count: stats.pending_doctor_applications || 0,
    },
    { id: "doctors", label: "Doctors & Schedules", icon: "stethoscope" },
    { id: "appointments", label: "OPD Appointments", icon: "calendar_month" },
    { id: "audit", label: "Hospital Audit Log", icon: "policy" },
  ];

  return (
    <PortalShell
      title="Hospital Admin"
      subtitle={hospital ? `${hospital.hospital_name} (${hospital.hospital_code})` : "Hospital Workspace"}
      badge={hospital?.hospital_code || "HOSPITAL_ADMIN"}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === "overview" && hospital && (
        <div className="flex flex-col gap-6">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: "Verification Status", val: hospital.verification_status, icon: "verified" },
              { label: "Total Doctors", val: stats.total_doctors ?? 0, icon: "stethoscope" },
              { label: "Active Doctors", val: stats.active_doctors ?? 0, icon: "check_circle" },
              { label: "Pending Doctor Apps", val: stats.pending_doctor_applications ?? 0, icon: "pending" },
              { label: "OPD Appointments", val: stats.total_appointments ?? 0, icon: "event" },
            ].map((c) => (
              <div key={c.label} className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4">
                <div className="flex justify-between text-on-surface-variant text-label-md">
                  <span>{c.label}</span>
                  <span className="material-symbols-outlined text-title-md text-primary">{c.icon}</span>
                </div>
                <p className="font-headline text-title-lg font-mono mt-1">{c.val}</p>
              </div>
            ))}
          </section>

          <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3">
            <h2 className="font-headline text-title-lg">Assigned Hospital Profile</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-body-md">
              <div>
                <span className="text-label-md text-on-surface-variant block">Hospital ID</span>
                <span className="font-mono text-primary font-semibold">{hospital.hospital_code}</span>
              </div>
              <div>
                <span className="text-label-md text-on-surface-variant block">Registration Number</span>
                <span className="font-mono">{hospital.registration_number}</span>
              </div>
              <div>
                <span className="text-label-md text-on-surface-variant block">Address</span>
                <span>
                  {hospital.address}, {hospital.city}, {hospital.district}, {hospital.state}
                </span>
              </div>
              <div>
                <span className="text-label-md text-on-surface-variant block">Official Contact</span>
                <span>
                  {hospital.official_email} • {hospital.official_phone}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {activeTab === "departments" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateDepartment}
            className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3 h-fit"
          >
            <h2 className="font-headline text-title-lg">Add Department / OPD</h2>
            <input
              required
              placeholder="Department Name (e.g., Cardiology OPD)"
              value={deptForm.name}
              onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
              className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
            />
            <input
              required
              placeholder="Code (e.g., CARD)"
              value={deptForm.code}
              onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
              className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant font-mono"
            />
            <input
              placeholder="OPD Room (e.g., Room 204)"
              value={deptForm.opd_room}
              onChange={(e) => setDeptForm({ ...deptForm, opd_room: e.target.value })}
              className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
            />
            <button type="submit" className="py-2.5 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg cursor-pointer">
              Create Department
            </button>
          </form>

          <div className="lg:col-span-7 flex flex-col gap-2.5">
            {departments.map((d) => (
              <div
                key={d.id}
                className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex items-center justify-between"
              >
                <div>
                  <span className="font-mono text-label-md text-primary">{d.code}</span>
                  <h3 className="font-headline text-title-md">{d.name}</h3>
                  <p className="text-label-md text-on-surface-variant">{d.opd_room || "Main OPD Wing"}</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-surface-variant text-primary text-label-sm">
                  {d.is_active ? "ACTIVE" : "INACTIVE"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "onboarding" && (
        <div className="flex flex-col gap-6">
          {provisionedDoctor && (
            <div className="p-4 rounded-lg bg-surface-variant border border-primary/30">
              <p className="font-headline text-title-md text-primary">
                Doctor Approved ({provisionedDoctor.doctor_code})
              </p>
              <p className="text-body-md mt-1 break-all">
                Dev Activation URL:{" "}
                <a
                  href={provisionedDoctor.activation_url}
                  className="text-primary underline font-mono"
                  target="_blank"
                  rel="noreferrer"
                >
                  {provisionedDoctor.activation_url}
                </a>
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSubmitDoctorApplication}
              className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3 h-fit"
            >
              <h2 className="font-headline text-title-lg">Register &amp; Onboard Doctor</h2>
              <input
                required
                placeholder="Doctor Full Name"
                value={docAppForm.full_name}
                onChange={(e) => setDocAppForm({ ...docAppForm, full_name: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              />
              <input
                required
                placeholder="Phone (+91...)"
                value={docAppForm.phone}
                onChange={(e) => setDocAppForm({ ...docAppForm, phone: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant font-mono"
              />
              <input
                required
                type="email"
                placeholder="Official Email"
                value={docAppForm.email}
                onChange={(e) => setDocAppForm({ ...docAppForm, email: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              />
              <input
                required
                placeholder="Medical Registration Number"
                value={docAppForm.medical_registration_number}
                onChange={(e) =>
                  setDocAppForm({ ...docAppForm, medical_registration_number: e.target.value })
                }
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant font-mono"
              />
              <input
                required
                placeholder="Medical Council / Authority"
                value={docAppForm.registration_authority}
                onChange={(e) => setDocAppForm({ ...docAppForm, registration_authority: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Specialization"
                  value={docAppForm.specialization}
                  onChange={(e) => setDocAppForm({ ...docAppForm, specialization: e.target.value })}
                  className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                />
                <input
                  required
                  placeholder="Qualification"
                  value={docAppForm.qualification}
                  onChange={(e) => setDocAppForm({ ...docAppForm, qualification: e.target.value })}
                  className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                />
              </div>
              <select
                value={docAppForm.department_id}
                onChange={(e) => setDocAppForm({ ...docAppForm, department_id: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              >
                <option value="">Select Department / OPD</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <label className="text-label-md">
                Identity Proof * (PDF/JPG/PNG)
                <input
                  required
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setIdProof(e.target.files?.[0] || null)}
                  className="block mt-1 text-body-md"
                />
              </label>
              <label className="text-label-md">
                Medical Registration Certificate * (PDF/JPG/PNG)
                <input
                  required
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setMedCert(e.target.files?.[0] || null)}
                  className="block mt-1 text-body-md"
                />
              </label>
              <label className="text-label-md">
                Qualification Document (Optional)
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setQualDoc(e.target.files?.[0] || null)}
                  className="block mt-1 text-body-md"
                />
              </label>

              <button type="submit" className="py-3 rounded-full bg-primary text-on-primary font-label text-label-lg cursor-pointer">
                Submit Doctor Application
              </button>
            </form>

            <div className="lg:col-span-7 flex flex-col gap-3">
              <h2 className="font-headline text-title-lg">Doctor Verification Queue</h2>
              {doctorApps.map((app) => (
                <div
                  key={app.id}
                  className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-3"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="font-mono text-label-md text-primary">{app.application_number}</span>
                      <h3 className="font-headline text-title-md">{app.full_name}</h3>
                      <p className="text-body-md text-on-surface-variant">
                        {app.specialization} • {app.qualification} • Reg: {app.medical_registration_number}
                      </p>
                    </div>
                    <span className="px-3 py-1 h-fit rounded-full bg-surface-variant text-primary text-label-sm">
                      {app.verification_status}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(app.documents || []).map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setViewingDoc(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-container-low border border-outline-variant text-label-sm cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-title-md text-primary">lock</span>
                        {doc.original_filename}
                      </button>
                    ))}
                  </div>

                  {["PENDING_VERIFICATION", "UNDER_REVIEW"].includes(app.verification_status) && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-outline-variant">
                      {app.verification_status === "PENDING_VERIFICATION" && (
                        <button
                          type="button"
                          onClick={() => handleReviewDoctorApp(app.id, "START_REVIEW")}
                          className="px-3 py-1 rounded-full border border-outline-variant font-label text-label-md cursor-pointer"
                        >
                          Mark Under Review
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleReviewDoctorApp(app.id, "APPROVE")}
                        className="px-4 py-1 rounded-full bg-primary text-on-primary font-label text-label-md cursor-pointer"
                      >
                        Approve &amp; Generate Doctor ID
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewDoctorApp(app.id, "REJECT")}
                        className="px-3 py-1 rounded-full bg-error text-on-error font-label text-label-md cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "doctors" && (
        <div className="flex flex-col gap-6">
          <form
            onSubmit={handleAddSchedule}
            className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
          >
            <label className="flex flex-col gap-1 lg:col-span-2">
              <span className="text-label-md">Doctor</span>
              <select
                required
                value={schedForm.doctor_id}
                onChange={(e) => setSchedForm({ ...schedForm, doctor_id: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              >
                <option value="">Select Doctor</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} ({d.doctor_code})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-label-md">Day</span>
              <select
                value={schedForm.day_of_week}
                onChange={(e) => setSchedForm({ ...schedForm, day_of_week: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              >
                {DAYS.map((day, idx) => (
                  <option key={day} value={idx}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-label-md">Start</span>
              <input
                type="time"
                value={schedForm.start_time}
                onChange={(e) => setSchedForm({ ...schedForm, start_time: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-label-md">End</span>
              <input
                type="time"
                value={schedForm.end_time}
                onChange={(e) => setSchedForm({ ...schedForm, end_time: e.target.value })}
                className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
              />
            </label>
            <button type="submit" className="py-2 px-4 rounded-full bg-primary text-on-primary font-label text-label-md cursor-pointer">
              Add OPD Slot
            </button>
          </form>

          <div className="flex flex-col gap-3">
            {doctors.map((d) => (
              <div
                key={d.id}
                className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-label-md text-primary">{d.doctor_code}</span>
                    <h3 className="font-headline text-title-md">{d.full_name}</h3>
                    <p className="text-body-md text-on-surface-variant">
                      {d.specialization} • Dept: {d.department_name || "Unassigned"} • Status: {d.verification_status}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 items-center">
                    <select
                      value={d.department_id || ""}
                      onChange={(e) => handleManageDoctor(d.id, "ASSIGN_DEPARTMENT", e.target.value)}
                      className="px-2.5 py-1 rounded-md bg-surface-container-low border border-outline-variant text-label-md"
                    >
                      <option value="">Assign Dept</option>
                      {departments.map((dept) => (
                        <option key={dept.id} value={dept.id}>
                          {dept.name}
                        </option>
                      ))}
                    </select>
                    {d.verification_status === "APPROVED" ? (
                      <button
                        type="button"
                        onClick={() => handleManageDoctor(d.id, "SUSPEND")}
                        className="px-3 py-1 rounded-full border border-error text-error text-label-md cursor-pointer"
                      >
                        Suspend
                      </button>
                    ) : d.verification_status === "SUSPENDED" ? (
                      <button
                        type="button"
                        onClick={() => handleManageDoctor(d.id, "REACTIVATE")}
                        className="px-3 py-1 rounded-full bg-primary text-on-primary text-label-md cursor-pointer"
                      >
                        Reactivate
                      </button>
                    ) : null}
                  </div>
                </div>
                {d.schedules?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {d.schedules.map((s) => (
                      <span
                        key={s.id}
                        className="px-2.5 py-0.5 rounded-full bg-surface-container-low border border-outline-variant font-mono text-label-sm"
                      >
                        {DAYS[s.day_of_week]} {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "appointments" && (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3">
          <h2 className="font-headline text-title-lg">Hospital OPD Appointments</h2>
          {appointments.length === 0 ? (
            <p className="text-on-surface-variant">No appointments booked at this hospital yet.</p>
          ) : (
            appointments.map((a) => (
              <div
                key={a.id}
                className="p-3 rounded-md bg-surface-container-low border border-outline-variant flex flex-wrap justify-between gap-2"
              >
                <div>
                  <span className="font-mono text-label-md text-primary">{a.appointment_number}</span> •{" "}
                  <strong>{a.patient.full_name}</strong> ({a.patient.patient_code}) &rarr;{" "}
                  <span>{a.doctor.full_name}</span>
                </div>
                <div className="font-mono text-label-md">
                  {a.scheduled_date} {a.scheduled_slot} • {a.status}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "audit" && (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3">
          <h2 className="font-headline text-title-lg">Hospital-Scoped Audit Events</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-body-md">
              <thead>
                <tr className="border-b border-outline-variant text-label-md text-on-surface-variant">
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Outcome</th>
                  <th className="py-2 pr-3">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((l) => (
                  <tr key={l.id} className="border-b border-outline-variant/60">
                    <td className="py-2 pr-3 font-label text-label-md">{l.action}</td>
                    <td className="py-2 pr-3 font-mono text-label-md">{l.actor}</td>
                    <td className="py-2 pr-3">{l.outcome}</td>
                    <td className="py-2 pr-3 font-mono text-label-sm">
                      {new Date(l.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PrivateDocumentModal documentItem={viewingDoc} onClose={() => setViewingDoc(null)} />
    </PortalShell>
  );
}
