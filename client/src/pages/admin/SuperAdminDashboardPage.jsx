import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import PortalShell from "../../components/common/PortalShell";
import PrivateDocumentModal from "../../components/common/PrivateDocumentModal";
import { api, getApiErrorMessage } from "../../services/api";

function ProvisionedBanner({ info }) {
  if (!info) return null;
  const isRejection = info.type === "REJECTED";
  return (
    <div
      className={`p-4 rounded-md border flex flex-col gap-1.5 ${
        isRejection
          ? "bg-error-container/40 border-error/30"
          : "bg-surface-variant border-primary/30"
      }`}
    >
      <p
        className={`font-headline text-title-md ${
          isRejection ? "text-on-error-container" : "text-primary"
        }`}
      >
        {isRejection ? "Hospital Application Rejected" : "Hospital & Admin Provisioned"}
      </p>
      {isRejection ? (
        <p className="text-body-md text-on-surface">
          Application <strong className="font-mono">{info.application_number}</strong> • Reason:{" "}
          <strong>{info.rejection_reason}</strong>
        </p>
      ) : (
        <p className="font-mono text-body-md">
          Hospital ID: <strong>{info.hospital_code}</strong> • Admin Login ID:{" "}
          <strong>{info.admin_login_id}</strong>
        </p>
      )}
      <p className="text-body-md text-on-surface">
        <strong>SMS ({info.masked_phone || "mobile"}):</strong>{" "}
        {info.sms_dispatched
          ? "Delivered via Twilio."
          : `Not delivered (${info.sms_error || "logged in backend terminal"}).`}
      </p>
      {info.official_email && (
        <p className="text-body-md text-on-surface">
          <strong>Email ({info.official_email}):</strong>{" "}
          {info.email_dispatched
            ? "Delivered via SMTP."
            : `Not sent (${info.email_error || "SMTP not configured in server/.env"}).`}
        </p>
      )}
      {info.activation_url && (
        <p className="text-label-md text-on-surface-variant break-all">
          Dev Activation Link:{" "}
          <a
            href={info.activation_url}
            className="text-primary underline font-mono"
            target="_blank"
            rel="noreferrer"
          >
            {info.activation_url}
          </a>
        </p>
      )}
    </div>
  );
}

export default function SuperAdminDashboardPage() {
  const [activeTab, setActiveTab] = useState("overview");
  const [overview, setOverview] = useState(null);
  const [applications, setApplications] = useState([]);
  const [appSearch, setAppSearch] = useState("");
  const [appStatusFilter, setAppStatusFilter] = useState("");
  const [selectedApp, setSelectedApp] = useState(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [lastProvisionedInfo, setLastProvisionedInfo] = useState(null);

  const [hospitals, setHospitals] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [chainStatus, setChainStatus] = useState(null);
  const [viewingDoc, setViewingDoc] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [ovRes, appsRes, hspRes, audRes] = await Promise.all([
        api.get("/hospitals/superadmin/overview/"),
        api.get("/hospitals/applications/", {
          params: { q: appSearch || undefined, status: appStatusFilter || undefined },
        }),
        api.get("/hospitals/"),
        api.get("/audit/"),
      ]);
      setOverview(ovRes.data);
      setApplications(appsRes.data.applications || []);
      setHospitals(hspRes.data.hospitals || []);
      setAuditLogs(audRes.data.logs || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load Super Admin data."));
    }
  }, [appSearch, appStatusFilter]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  const openApplicationDetail = async (appId) => {
    setLastProvisionedInfo(null);
    setRejectReason("");
    setReviewNotes("");
    try {
      const { data } = await api.get(`/hospitals/applications/${appId}/`);
      setSelectedApp(data);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to load application details."));
    }
  };

  const handleReviewApplication = async (action) => {
    if (!selectedApp) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/hospitals/applications/${selectedApp.id}/review/`, {
        action,
        notes: reviewNotes,
        rejection_reason: rejectReason,
      });
      toast.success(data.detail);
      setSelectedApp(data.application);
      if (data.hospital?.hospital_code) {
        setLastProvisionedInfo({
          type: "APPROVED",
          hospital_code: data.hospital.hospital_code,
          admin_login_id: data.hospital_admin?.login_id,
          masked_phone: data.hospital_admin?.masked_phone,
          official_email: data.hospital_admin?.official_email,
          sms_dispatched: data.hospital_admin?.sms_dispatched,
          sms_error: data.hospital_admin?.sms_error,
          email_dispatched: data.hospital_admin?.email_dispatched,
          email_error: data.hospital_admin?.email_error,
          activation_url: data.dev_activation_url,
          token: data.dev_invitation_token,
        });
      } else if (action === "REJECT" && data.notification) {
        setLastProvisionedInfo({
          type: "REJECTED",
          application_number: data.application?.application_number,
          rejection_reason: data.application?.rejection_reason || rejectReason,
          masked_phone: data.notification.masked_phone,
          official_email: data.notification.official_email,
          sms_dispatched: data.notification.sms_dispatched,
          sms_error: data.notification.sms_error,
          email_dispatched: data.notification.email_dispatched,
          email_error: data.notification.email_error,
        });
      }
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Verification action failed."));
    } finally {
      setBusy(false);
    }
  };

  const handleHospitalStatus = async (hospitalId, action) => {
    try {
      const { data } = await api.post(`/hospitals/${hospitalId}/status/`, { action });
      toast.success(data.detail);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to update hospital status."));
    }
  };

  const handleAdminStatus = async (adminId, action) => {
    try {
      const { data } = await api.post(`/hospitals/admins/${adminId}/status/`, { action });
      toast.success(data.detail);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to update admin status."));
    }
  };

  const handleResendInvite = async (adminId) => {
    try {
      const { data } = await api.post(`/hospitals/admins/${adminId}/resend-invite/`);
      const adm = data.hospital_admin || {};
      if (adm.sms_dispatched || adm.email_dispatched) {
        toast.success(`Credentials sent for ${adm.login_id}.`);
      } else {
        toast.error(adm.sms_error || adm.email_error || "Logged on server; SMS/SMTP delivery failed.");
      }
      setLastProvisionedInfo({
        hospital_code: adm.hospital_code,
        admin_login_id: adm.login_id,
        masked_phone: adm.masked_phone,
        official_email: adm.official_email,
        sms_dispatched: adm.sms_dispatched,
        sms_error: adm.sms_error,
        email_dispatched: adm.email_dispatched,
        email_error: adm.email_error,
        activation_url: data.dev_activation_url,
        token: data.dev_invitation_token,
      });
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to resend credentials."));
    }
  };

  const handleVerifyAuditChain = async () => {
    try {
      const { data } = await api.get("/audit/verify-chain/");
      setChainStatus(data);
      toast.success(`Audit chain verified (${data.verified_entries} entries intact).`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Audit chain verification failed!"));
    }
  };

  const m = overview?.metrics || {};
  const navItems = [
    { id: "overview", label: "Platform Overview", icon: "monitoring" },
    {
      id: "applications",
      label: "Hospital Applications",
      icon: "fact_check",
      count: m.pending_hospital_applications || 0,
    },
    { id: "hospitals", label: "Hospitals & Admins", icon: "local_hospital" },
    { id: "audit", label: "Audit & Security", icon: "shield_lock" },
  ];

  return (
    <PortalShell
      title="Super Admin"
      subtitle="Platform Identity, Hospital Verification & Security Governance"
      badge="SUPER_ADMIN"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {/* OVERVIEW */}
      {activeTab === "overview" && (
        <div className="flex flex-col gap-6">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: "Total Hospitals", val: m.total_hospitals ?? 0, icon: "local_hospital" },
              { label: "Verified Hospitals", val: m.verified_hospitals ?? 0, icon: "verified" },
              { label: "Pending Apps", val: m.pending_hospital_applications ?? 0, icon: "pending_actions" },
              { label: "Active Hosp Admins", val: m.active_hospital_admins ?? 0, icon: "admin_panel_settings" },
              { label: "Rejected Apps", val: m.rejected_hospital_applications ?? 0, icon: "cancel" },
              { label: "Total Doctors", val: m.total_doctors ?? 0, icon: "stethoscope" },
              { label: "Pending Doctors", val: m.pending_doctor_verifications ?? 0, icon: "hourglass_top" },
              { label: "Active Doctors", val: m.active_doctors ?? 0, icon: "medical_services" },
              { label: "Total Patients", val: m.total_patients ?? 0, icon: "groups" },
              { label: "Suspended Hospitals", val: m.suspended_hospitals ?? 0, icon: "block" },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between text-on-surface-variant">
                  <span className="font-label text-label-md">{card.label}</span>
                  <span className="material-symbols-outlined text-title-md text-primary">{card.icon}</span>
                </div>
                <span className="font-headline text-headline-md text-on-surface font-mono">{card.val}</span>
              </div>
            ))}
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3">
              <h2 className="font-headline text-title-lg">Recent Verification Activity</h2>
              <div className="flex flex-col gap-2">
                {(overview?.recent_verifications || []).length === 0 ? (
                  <p className="text-body-md text-on-surface-variant">No verification activity yet.</p>
                ) : (
                  overview.recent_verifications.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 rounded-md bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-label text-label-md text-on-surface truncate">{ev.action}</p>
                        <p className="font-mono text-label-sm text-on-surface-variant">
                          Actor: {ev.actor} • {new Date(ev.timestamp).toLocaleString()}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-variant text-primary font-label text-label-sm shrink-0">
                        {ev.outcome}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3">
              <h2 className="font-headline text-title-lg">Recent Security Denials &amp; Alerts</h2>
              <div className="flex flex-col gap-2">
                {(overview?.recent_security_events || []).length === 0 ? (
                  <p className="text-body-md text-on-surface-variant">No denied security events recorded.</p>
                ) : (
                  overview.recent_security_events.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 rounded-md bg-error-container/40 border border-error/20 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-label text-label-md text-on-error-container truncate">{ev.action}</p>
                        <p className="font-mono text-label-sm text-on-surface-variant">
                          {ev.actor} • IP {ev.ip_address} • {new Date(ev.timestamp).toLocaleString()}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-error text-on-error font-label text-label-sm shrink-0">
                        DENY
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* APPLICATIONS */}
      {activeTab === "applications" && (
        <div className="flex flex-col gap-6">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col sm:flex-row gap-3">
            <input
              type="search"
              value={appSearch}
              onChange={(e) => setAppSearch(e.target.value)}
              placeholder="Search hospital name, registration #, city, or state..."
              className="flex-1 px-4 py-2 rounded-md bg-surface-container-low border border-outline-variant focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
            />
            <select
              value={appStatusFilter}
              onChange={(e) => setAppStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
            >
              <option value="">All Statuses</option>
              <option value="PENDING_VERIFICATION">Pending Verification</option>
              <option value="ADDITIONAL_DOCS_REQUESTED">Additional Docs Requested</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 flex flex-col gap-2.5">
              {applications.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 text-on-surface-variant">
                  No hospital applications match your filters.
                </div>
              ) : (
                applications.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => openApplicationDetail(app.id)}
                    className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                      selectedApp?.id === app.id
                        ? "bg-surface-variant border-primary"
                        : "bg-surface-container-lowest border-outline-variant hover:bg-surface-container-low"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-label-md text-primary">{app.application_number}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface font-label text-label-sm">
                        {app.verification_status}
                      </span>
                    </div>
                    <h3 className="font-headline text-title-md text-on-surface mt-1">{app.hospital_name}</h3>
                    <p className="font-body text-body-md text-on-surface-variant">
                      {app.city}, {app.state} • Reg: {app.registration_number}
                    </p>
                  </button>
                ))
              )}
            </div>

            <div className="lg:col-span-7">
              {selectedApp ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-3">
                    <div>
                      <span className="font-mono text-label-md text-primary">{selectedApp.application_number}</span>
                      <h2 className="font-headline text-headline-md">{selectedApp.hospital_name}</h2>
                      <p className="text-body-md text-on-surface-variant">
                        {selectedApp.hospital_type} • Reg #{selectedApp.registration_number}
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-surface-variant text-primary font-label text-label-md">
                      {selectedApp.verification_status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-body-md">
                    <div>
                      <span className="text-label-md text-on-surface-variant block">Location</span>
                      <span>
                        {selectedApp.address}, {selectedApp.city}, {selectedApp.district}, {selectedApp.state}
                      </span>
                    </div>
                    <div>
                      <span className="text-label-md text-on-surface-variant block">Representative</span>
                      <span>
                        {selectedApp.representative_name} ({selectedApp.representative_designation})
                      </span>
                    </div>
                    <div>
                      <span className="text-label-md text-on-surface-variant block">Official Email</span>
                      <span>{selectedApp.official_email}</span>
                    </div>
                    <div>
                      <span className="text-label-md text-on-surface-variant block">Official Phone (SMS)</span>
                      <span className="font-mono">{selectedApp.official_phone}</span>
                    </div>
                  </div>

                  {(selectedApp.hospital_details || selectedApp.applicant_details) && (
                    <div className="p-3.5 rounded-md bg-surface-container-low border border-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-body-md">
                      {selectedApp.hospital_details?.issuing_authority && (
                        <div>
                          <span className="text-label-sm text-on-surface-variant block">Issuing Authority</span>
                          <span>{selectedApp.hospital_details.issuing_authority}</span>
                        </div>
                      )}
                      {selectedApp.hospital_details?.registration_date && (
                        <div>
                          <span className="text-label-sm text-on-surface-variant block">Registration Date</span>
                          <span className="font-mono">{selectedApp.hospital_details.registration_date}</span>
                        </div>
                      )}
                      {selectedApp.hospital_details?.pin_code && (
                        <div>
                          <span className="text-label-sm text-on-surface-variant block">PIN Code</span>
                          <span className="font-mono">{selectedApp.hospital_details.pin_code}</span>
                        </div>
                      )}
                      {selectedApp.hospital_details?.bed_capacity && (
                        <div>
                          <span className="text-label-sm text-on-surface-variant block">OPD / Bed Capacity</span>
                          <span>{selectedApp.hospital_details.bed_capacity}</span>
                        </div>
                      )}
                      {selectedApp.hospital_details?.opd_specialties && (
                        <div className="sm:col-span-2">
                          <span className="text-label-sm text-on-surface-variant block">OPD Specialties</span>
                          <span>{selectedApp.hospital_details.opd_specialties}</span>
                        </div>
                      )}
                      {selectedApp.applicant_details?.representative_govt_id && (
                        <div>
                          <span className="text-label-sm text-on-surface-variant block">Representative Govt ID</span>
                          <span className="font-mono">{selectedApp.applicant_details.representative_govt_id}</span>
                        </div>
                      )}
                      {selectedApp.hospital_details?.document_notes && (
                        <div className="sm:col-span-2">
                          <span className="text-label-sm text-on-surface-variant block">Applicant Document Notes</span>
                          <span>{selectedApp.hospital_details.document_notes}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Private Encrypted Documents */}
                  <div className="flex flex-col gap-2">
                    <h3 className="font-label text-label-lg">Encrypted Verification Documents</h3>
                    <div className="flex flex-wrap gap-2">
                      {(selectedApp.documents || []).map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setViewingDoc(doc)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant hover:border-primary font-label text-label-md cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-md text-primary">lock</span>
                          <span>{doc.original_filename}</span>
                          <span className="text-label-sm text-on-surface-variant font-mono">
                            ({doc.doc_category})
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <ProvisionedBanner info={lastProvisionedInfo} />

                  {selectedApp.verification_status !== "VERIFIED" && (
                    <div className="flex flex-col gap-3 border-t border-outline-variant pt-3">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Verification notes</span>
                        <textarea
                          rows={2}
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder="Document verification checks / officer notes"
                          className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Rejection reason (required if rejecting)</span>
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Reason for rejection"
                          className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant"
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReviewApplication("APPROVE")}
                          className="px-5 py-2 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container cursor-pointer"
                        >
                          Approve &amp; Generate Hospital ID
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReviewApplication("REQUEST_DOCS")}
                          className="px-4 py-2 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-md cursor-pointer"
                        >
                          Request More Docs
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReviewApplication("REJECT")}
                          className="px-4 py-2 rounded-full bg-error text-on-error font-label text-label-md cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  )}

                  {(selectedApp.verification_history || []).length > 0 && (
                    <div className="border-t border-outline-variant pt-3">
                      <h3 className="font-label text-label-lg mb-2">Verification History</h3>
                      <div className="flex flex-col gap-1">
                        {selectedApp.verification_history.map((h) => (
                          <div key={h.id} className="text-label-md text-on-surface-variant flex justify-between">
                            <span>
                              {h.action} ({h.actor})
                            </span>
                            <span className="font-mono">{new Date(h.timestamp).toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-8 text-center text-on-surface-variant">
                  Select a hospital application to inspect encrypted documents and verify credentials.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HOSPITALS & ADMINS */}
      {activeTab === "hospitals" && (
        <div className="flex flex-col gap-3">
          <ProvisionedBanner info={lastProvisionedInfo} />
          {hospitals.map((h) => (
            <div
              key={h.id}
              className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-label-md text-primary">{h.hospital_code}</span>
                  <h3 className="font-headline text-title-lg">{h.hospital_name}</h3>
                  <p className="text-body-md text-on-surface-variant">
                    {h.city}, {h.district}, {h.state} • Doctors: {h.active_doctors}/{h.total_doctors}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full font-label text-label-md ${
                      h.verification_status === "VERIFIED"
                        ? "bg-surface-variant text-primary"
                        : "bg-error-container text-on-error-container"
                    }`}
                  >
                    {h.verification_status}
                  </span>
                  {h.verification_status === "VERIFIED" ? (
                    <button
                      type="button"
                      onClick={() => handleHospitalStatus(h.id, "SUSPEND")}
                      className="px-3 py-1 rounded-full border border-error text-error font-label text-label-md cursor-pointer"
                    >
                      Suspend Hospital
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleHospitalStatus(h.id, "REACTIVATE")}
                      className="px-3 py-1 rounded-full bg-primary text-on-primary font-label text-label-md cursor-pointer"
                    >
                      Reactivate Hospital
                    </button>
                  )}
                </div>
              </div>

              <div className="border-t border-outline-variant pt-3 flex flex-col gap-2">
                <span className="font-label text-label-md text-on-surface-variant">Provisioned Hospital Admins</span>
                {h.admins.map((adm) => (
                  <div
                    key={adm.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-md bg-surface-container-low"
                  >
                    <div>
                      <span className="font-mono text-label-md text-primary">{adm.login_id}</span> •{" "}
                      <span className="font-label text-label-lg">{adm.full_name}</span> ({adm.email})
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-label text-label-sm">{adm.status}</span>
                      {adm.status === "PENDING_ACTIVATION" && (
                        <button
                          type="button"
                          onClick={() => handleResendInvite(adm.id)}
                          className="px-3 py-1 rounded-full bg-surface-variant text-primary font-label text-label-sm hover:opacity-90 cursor-pointer"
                        >
                          Resend Credentials
                        </button>
                      )}
                      {adm.status === "ACTIVE" ? (
                        <button
                          type="button"
                          onClick={() => handleAdminStatus(adm.id, "SUSPEND")}
                          className="px-3 py-1 rounded-full border border-outline-variant font-label text-label-sm text-error cursor-pointer"
                        >
                          Suspend Admin
                        </button>
                      ) : adm.status === "SUSPENDED" ? (
                        <button
                          type="button"
                          onClick={() => handleAdminStatus(adm.id, "REACTIVATE")}
                          className="px-3 py-1 rounded-full bg-primary text-on-primary font-label text-label-sm cursor-pointer"
                        >
                          Reactivate Admin
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AUDIT */}
      {activeTab === "audit" && (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-title-lg">Tamper-Evident Platform Audit Log</h2>
              <p className="text-body-md text-on-surface-variant">
                Hash-chained SHA-256 trail of all identity, verification, and clinical gate decisions.
              </p>
            </div>
            <button
              type="button"
              onClick={handleVerifyAuditChain}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary text-on-primary font-label text-label-md cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md">verified_user</span>
              Verify Hash Chain
            </button>
          </div>

          {chainStatus && (
            <div className="p-3 rounded-md bg-surface-variant text-primary font-mono text-body-md">
              Chain Status: {chainStatus.valid ? "INTACT" : "TAMPERED"} • Entries Verified:{" "}
              {chainStatus.verified_entries}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-body-md">
              <thead>
                <tr className="border-b border-outline-variant text-label-md text-on-surface-variant">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Hospital</th>
                  <th className="py-2 pr-3">Outcome</th>
                  <th className="py-2 pr-3">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id} className="border-b border-outline-variant/60">
                    <td className="py-2 pr-3 font-mono text-label-md">{log.sequence_number}</td>
                    <td className="py-2 pr-3 font-label text-label-md">{log.action}</td>
                    <td className="py-2 pr-3 font-mono text-label-md">{log.actor}</td>
                    <td className="py-2 pr-3 font-mono text-label-md">{log.hospital_code || "—"}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-label-sm ${
                          log.outcome === "DENY"
                            ? "bg-error-container text-on-error-container"
                            : "bg-surface-variant text-primary"
                        }`}
                      >
                        {log.outcome}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-label-sm">
                      {new Date(log.timestamp).toLocaleString()}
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
