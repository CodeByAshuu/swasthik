import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  FileImage,
  FileText,
  FileUp,
  Fingerprint,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { ocrFetch, processDocuments } from '../../features/document-upload/processDocuments.js'
import { useAuthStore } from '../../store/authStore'
import './OCR.css'

const REQUIRED_FIELDS = new Set(['patient_name', 'age', 'sex', 'symptoms'])
const FIELD_GROUPS = [
  {
    title: 'Patient details',
    fields: [
      ['patient_name', 'Patient name', 'text'],
      ['age', 'Age', 'text'],
      ['sex', 'Sex / gender', 'text'],
      ['phone', 'Phone number', 'tel'],
      ['visit_date', 'Document / visit date', 'text'],
    ],
  },
  {
    title: 'Clinical history',
    fields: [
      ['symptoms', 'Symptoms / reason for visit', 'textarea'],
      ['medical_history', 'Relevant medical history', 'textarea'],
      ['allergies', 'Known allergies', 'textarea'],
      ['medications', 'Medications', 'textarea'],
      ['diagnosis', 'Diagnosis / impression', 'textarea'],
      ['tests', 'Tests / investigations', 'textarea'],
    ],
  },
]

const emptyField = () => ({
  value: '',
  original_value: '',
  status: 'missing',
  confidence: null,
  sources: [],
})

const emptyFields = () =>
  Object.fromEntries(FIELD_GROUPS.flatMap((group) => group.fields.map(([key]) => [key, emptyField()])))

function mergeFields(current, added) {
  const merged = { ...current }
  for (const [key, incoming] of Object.entries(added)) {
    if (!incoming.value) continue
    const previous = merged[key]
    const sources = [...previous.sources, ...incoming.sources]
    const distinctValues = [...new Set(sources.map((source) => source.value).filter(Boolean))]
    if (!previous.value) {
      merged[key] = { ...incoming, sources }
    } else {
      const corrected = previous.original_value && previous.value !== previous.original_value
      merged[key] = {
        ...previous,
        status: corrected
          ? 'corrected'
          : distinctValues.length > 1
            ? 'conflict'
            : previous.status === 'uncertain' || incoming.status === 'uncertain'
              ? 'uncertain'
              : 'review',
        sources,
      }
    }
  }
  return merged
}

function readSessionDraft() {
  const linkedDraftId = new URLSearchParams(window.location.search).get('draft')
  if (linkedDraftId) return { id: linkedDraftId }
  try {
    const stored = sessionStorage.getItem('swasthik-ocr-draft')
    return stored ? JSON.parse(stored) : null
  } catch {
    return null
  }
}

function OCR() {
  const inputRef = useRef(null)
  const documentsRef = useRef([])
  const [restoredDraft] = useState(readSessionDraft)
  const [documents, setDocuments] = useState([])
  const [activeDocumentId, setActiveDocumentId] = useState(null)
  const [fields, setFields] = useState(() => emptyFields())
  const [language, setLanguage] = useState('eng')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [draftId, setDraftId] = useState(() => restoredDraft?.id || '')
  const [draftSaved, setDraftSaved] = useState(false)
  const [verifyOpen, setVerifyOpen] = useState(false)
  const user = useAuthStore((state) => state.user)
  const isDoctor = user?.role === 'DOCTOR'
  const [verified, setVerified] = useState(() => restoredDraft?.verified === true)

  useEffect(() => {
    documentsRef.current = documents
  }, [documents])

  useEffect(() => {
    if (!restoredDraft?.id) return undefined
    let cancelled = false
    const restoreDraft = async () => {
      const restoredDocuments = []
      try {
        const draftResponse = await ocrFetch(`/drafts/${restoredDraft.id}`)
        if (!draftResponse.ok) {
          throw new Error(`Saved draft could not be restored (${draftResponse.status}).`)
        }
        const draft = await draftResponse.json()
        for (const source of draft.documents || []) {
          const fileResponse = await ocrFetch(`/documents/${source.id}/file`)
          if (!fileResponse.ok) {
            throw new Error(`Source document ${source.filename} could not be restored (${fileResponse.status}).`)
          }
          const file = new File([await fileResponse.blob()], source.filename, { type: source.media_type })
          const confidence = Object.values(draft.fields)
            .flatMap((field) => field.sources || [])
            .find(
              (reference) =>
                reference.document_id === source.id &&
                reference.confidence !== null &&
                reference.confidence !== undefined,
            )
            ?.confidence ?? null
          restoredDocuments.push({
            id: source.id,
            filename: source.filename,
            documentType: source.document_type,
            documentDate: source.document_date || '',
            text: source.ocr_text || '',
            confidence,
            file,
            previewUrl: URL.createObjectURL(file),
          })
        }
        if (cancelled) {
          restoredDocuments.forEach((source) => URL.revokeObjectURL(source.previewUrl))
          return
        }
        setFields(draft.fields)
        setDocuments(restoredDocuments)
        setActiveDocumentId(restoredDocuments[0]?.id || null)
        setVerified(draft.status === 'verified')
        setDraftSaved(true)
        setNotice('Saved draft and source documents restored. Review the details before sharing.')
      } catch (restoreError) {
        restoredDocuments.forEach((source) => URL.revokeObjectURL(source.previewUrl))
        if (!cancelled) setError(restoreError.message || 'The saved draft could not be restored.')
      }
    }
    restoreDraft()
    return () => {
      cancelled = true
    }
  }, [restoredDraft?.id])

  useEffect(
    () => () => documentsRef.current.forEach((document) => URL.revokeObjectURL(document.previewUrl)),
    [],
  )

  const activeDocument = documents.find((document) => document.id === activeDocumentId)
  const missingRequired = [...REQUIRED_FIELDS].filter((key) => !fields[key]?.value.trim())

  const processFiles = async (fileList) => {
    const selectedFiles = [...fileList]
    if (!selectedFiles.length) return
    setBusy(true)
    setError('')
    setNotice('')
    setProgress(0)
    try {
      const { documents: parsedDocuments, apiUnavailable } = await processDocuments(
        selectedFiles,
        language,
        (index, fraction, total) => setProgress(Math.round(((index + fraction) / total) * 100)),
      )
      const processed = parsedDocuments.map((document) => ({
        ...document,
        previewUrl: URL.createObjectURL(document.file),
      }))
      setDocuments((current) => [...current, ...processed])
      setActiveDocumentId(processed[0]?.id || null)
      setFields((current) =>
        processed.reduce((combined, document) => mergeFields(combined, document.fields), current),
      )
      if (apiUnavailable) {
        setNotice('OCR completed on this device. The draft can be saved for this browser session; start the local API to keep source documents on the server.')
      } else {
        setNotice(`${processed.length} document${processed.length === 1 ? '' : 's'} processed. Confirm each value against its source.`)
      }
    } catch (processingError) {
      setError(processingError.message || 'The documents could not be processed.')
    } finally {
      setBusy(false)
      setProgress(0)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const updateField = (key, value) => {
    setFields((current) => {
      const field = current[key]
      const status = field.original_value && value !== field.original_value ? 'corrected' : value ? 'review' : 'missing'
      return { ...current, [key]: { ...field, value, status } }
    })
    setDraftSaved(false)
  }

  const removeDocument = (documentId) => {
    setDocuments((current) => {
      const removed = current.find((document) => document.id === documentId)
      if (removed) URL.revokeObjectURL(removed.previewUrl)
      return current.filter((document) => document.id !== documentId)
    })
    if (activeDocumentId === documentId) {
      setActiveDocumentId(documents.find((document) => document.id !== documentId)?.id || null)
    }
    setFields((current) => {
      const next = { ...current }
      for (const [key, field] of Object.entries(next)) {
        const removedSource = field.sources.find((source) => source.document_id === documentId)
        const sources = field.sources.filter((source) => source.document_id !== documentId)
        const remainingValues = [...new Set(sources.map((source) => source.value).filter(Boolean))]
        const corrected = field.original_value && field.value !== field.original_value
        let value = field.value
        let originalValue = field.original_value
        if (!corrected && removedSource && value === removedSource.value && sources.length) {
          value = sources[0].value
          originalValue = sources[0].value
        } else if (!corrected && removedSource && !sources.length && value === removedSource.value) {
          value = ''
          originalValue = ''
        }
        next[key] = {
          ...field,
          value,
          sources,
          status: !value
            ? 'missing'
            : corrected
              ? 'corrected'
              : remainingValues.length > 1
                ? 'conflict'
                : 'review',
          original_value: originalValue,
        }
      }
      return next
    })
    setDraftSaved(false)
  }

  const saveDraft = async () => {
    setBusy(true)
    setError('')
    let saved = false
    const payload = {
      fields,
      document_ids: documents
        .map((document) => document.id)
        .filter((documentId) => !documentId.startsWith('local-')),
    }
    try {
      let response
      try {
        response = await ocrFetch(
          draftId ? `/drafts/${draftId}` : '/drafts',
          {
            method: draftId ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          },
        )
      } catch (requestError) {
        throw Object.assign(new Error('The local API is unavailable.'), { status: 0, cause: requestError })
      }
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw Object.assign(new Error(body.detail || `Draft service returned ${response.status}.`), {
          status: response.status,
        })
      }
      const draft = await response.json()
      setDraftId(draft.id)
      setVerified(draft.status === 'verified')
      sessionStorage.setItem(
        'swasthik-ocr-draft',
        JSON.stringify({ id: draft.id, fields: draft.fields, verified: draft.status === 'verified' }),
      )
      setNotice('Draft saved securely on the local service. It remains unverified until a doctor reviews it.')
      saved = true
    } catch (saveError) {
      if (saveError.status === 0) {
        sessionStorage.setItem('swasthik-ocr-draft', JSON.stringify({ fields }))
        setNotice('Draft saved for this browser session only. Start the local API for persistent private storage.')
        saved = true
      } else {
        setError(saveError.message || 'The draft could not be saved.')
      }
    } finally {
      setDraftSaved(saved)
      setBusy(false)
    }
  }

  const verifyDraft = async (event) => {
    event.preventDefault()
    setError('')
    try {
      const response = await ocrFetch(`/drafts/${draftId}/verify`, { method: 'POST' })
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw new Error(body.detail || `Verification failed (${response.status}).`)
      }
      setVerified(true)
      setVerifyOpen(false)
      setNotice('Doctor verification recorded for this draft.')
    } catch (verificationError) {
      setError(verificationError.message || 'The record could not be verified.')
    }
  }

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
          <span>Private document workspace</span>
        </div>
      </header>

      <div className="ocr-shell">
        <section className="ocr-heading">
          <div>
            <h1>Turn medical papers into a clearer history.</h1>
            <p className="ocr-intro">
              Add one or more reports. Review every extracted detail, correct it against the source, then save an unverified draft.
            </p>
          </div>
          <div className={`ocr-record-state ${verified ? 'is-verified' : ''}`}>
            {verified ? <ShieldCheck size={17} /> : <Clock3 size={17} />}
            <span>{verified ? 'Doctor verified' : 'Draft · needs doctor review'}</span>
          </div>
        </section>

        <section className="ocr-upload-panel" aria-label="Add medical documents">
          <div className="ocr-upload-panel__copy">
            <span className="ocr-upload-icon"><FileUp size={21} /></span>
            <div>
              <h2>Add prescriptions or reports</h2>
              <p>PDF, PNG, JPG, WEBP or TIFF · up to 12 MB each · local CPU OCR with browser fallback</p>
            </div>
          </div>
          <div className="ocr-upload-panel__actions">
            <label className="ocr-language">
              <span>Document language</span>
              <select value={language} onChange={(event) => setLanguage(event.target.value)} disabled={busy || verified}>
                <option value="eng">English</option>
                <option value="hin">Hindi</option>
                <option value="eng+hin">Hindi + English</option>
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            <button className="ocr-button ocr-button--primary" type="button" onClick={() => inputRef.current?.click()} disabled={busy || verified}>
              {busy ? <LoaderCircle className="ocr-spin" size={17} /> : <Plus size={17} />}
              {busy ? `Reading ${progress}%` : 'Choose documents'}
            </button>
            <input
              ref={inputRef}
              className="ocr-visually-hidden"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,image/*,application/pdf"
              multiple
              onChange={(event) => processFiles(event.target.files)}
            />
          </div>
          {busy ? (
            <div className="ocr-progress" role="status" aria-live="polite">
              <span style={{ width: `${progress}%` }} />
            </div>
          ) : null}
        </section>

        {notice ? <p className="ocr-notice" role="status"><CheckCircle2 size={16} />{notice}</p> : null}
        {error ? <p className="ocr-error" role="alert"><AlertCircle size={16} />{error}</p> : null}

        {!documents.length ? (
          <div className="ocr-empty-source ocr-start-state">
            <Upload size={23} />
            <strong>Upload a document to review patient details</strong>
            <p>Choose a prescription or medical report above to extract and review patient details.</p>
          </div>
        ) : null}

        {documents.length ? (
          <section className="ocr-workspace" aria-label="Document source and editable medical form">
            <aside className="ocr-source-column">
              <div className="ocr-section-title">
                <div><span className="ocr-step">01</span><h2>Source documents</h2></div>
                <span className="ocr-count">{documents.length}</span>
              </div>
              <div className="ocr-document-list">
                {documents.map((document) => (
                  <div className={`ocr-document ${document.id === activeDocumentId ? 'is-active' : ''}`} key={document.id}>
                    <button type="button" className="ocr-document__select" onClick={() => setActiveDocumentId(document.id)}>
                      <span className="ocr-document__icon">
                        {document.file.type === 'application/pdf' || document.filename.toLowerCase().endsWith('.pdf')
                          ? <FileText size={17} />
                          : <FileImage size={17} />}
                      </span>
                      <span className="ocr-document__copy">
                        <strong>{document.filename}</strong>
                        <small>{document.documentType} · {document.documentDate || 'date not detected'}</small>
                      </span>
                    </button>
                    <button type="button" className="ocr-icon-button" aria-label={`Remove ${document.filename}`} onClick={() => removeDocument(document.id)} disabled={verified}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
              {activeDocument ? (
                <div className="ocr-preview">
                  <div className="ocr-preview__header">
                    <strong>Original document</strong>
                    <span>
                      {activeDocument.filename}
                      {activeDocument.documentDate ? ` · document date ${activeDocument.documentDate}` : ' · date not detected'}
                      {activeDocument.uploadedAt
                        ? ` · uploaded ${new Date(activeDocument.uploadedAt).toLocaleDateString()}`
                        : ''}
                    </span>
                    {activeDocument.confidence !== null ? (
                      <small>Document-level OCR confidence: {Math.round(activeDocument.confidence)}% · verify against the source</small>
                    ) : null}
                  </div>
                  <div className="ocr-preview__frame">
                    {activeDocument.file.type.startsWith('image/')
                      ? <img src={activeDocument.previewUrl} alt={`Original scan: ${activeDocument.filename}`} />
                      : <iframe title={`Original document: ${activeDocument.filename}`} src={activeDocument.previewUrl} />}
                  </div>
                  <details className="ocr-source-text">
                    <summary>View recognised text</summary>
                    <pre>{activeDocument.text}</pre>
                  </details>
                </div>
              ) : null}
              <div className="ocr-source-note">
                <Fingerprint size={16} />
                <p>The local API is preferred for OCR and private source storage. Browser OCR keeps working when the API engine is unavailable.</p>
              </div>
            </aside>

            <section className="ocr-form-column">
              <div className="ocr-form-heading">
                <div className="ocr-section-title">
                  <div><span className="ocr-step">02</span><h2>Review patient details</h2></div>
                </div>
                <p>Extracted values stay editable. Missing required details are marked below.</p>
              </div>
              {missingRequired.length ? (
                <div className="ocr-missing-banner" role="status">
                  <CircleHelp size={17} />
                  <span>{missingRequired.length} required {missingRequired.length === 1 ? 'detail is' : 'details are'} missing. Add them before the visit.</span>
                </div>
              ) : (
                <div className="ocr-complete-banner"><Check size={17} /><span>Required details are filled. Please verify them against the source.</span></div>
              )}
              {FIELD_GROUPS.map((group) => (
                <fieldset className="ocr-fieldset" key={group.title}>
                  <legend>{group.title}</legend>
                  <div className={group.title === 'Patient details' ? 'ocr-field-grid' : 'ocr-field-grid ocr-field-grid--single'}>
                    {group.fields.map(([key, label, type]) => {
                      const field = fields[key]
                      const missing = REQUIRED_FIELDS.has(key) && !field.value.trim()
                      const conflict = field.sources.length > 1 && new Set(field.sources.map((source) => source.value)).size > 1
                      return (
                        <label className={`ocr-field ${missing ? 'is-missing' : ''}`} key={key}>
                          <span className="ocr-field__label">
                            {label}{REQUIRED_FIELDS.has(key) ? <b>{missing ? 'Missing / unreadable' : 'Required'}</b> : null}
                            {field.status === 'review' && field.value ? <em>Review</em> : null}
                            {field.status === 'uncertain' ? <em className="is-conflict">Uncertain OCR · check source</em> : null}
                            {field.status === 'corrected' ? <em className="is-corrected">Corrected</em> : null}
                            {conflict ? <em className="is-conflict">Conflicting sources</em> : null}
                          </span>
                          {type === 'textarea' ? (
                            <textarea
                              value={field.value}
                              onChange={(event) => updateField(key, event.target.value)}
                              rows={key === 'symptoms' || key === 'medical_history' ? 3 : 2}
                              placeholder={`Enter ${label.toLowerCase()} if known`}
                              aria-invalid={missing}
                              disabled={verified}
                            />
                          ) : (
                            <input
                              type={type}
                              value={field.value}
                              onChange={(event) => updateField(key, event.target.value)}
                              placeholder={`Enter ${label.toLowerCase()} if known`}
                              aria-invalid={missing}
                              disabled={verified}
                            />
                          )}
                          {field.original_value && field.original_value !== field.value ? (
                            <small className="ocr-original">Original OCR: “{field.original_value}”</small>
                          ) : null}
                          {field.sources.length ? (
                            <details className="ocr-field-source">
                              <summary>{field.sources.length} source {field.sources.length === 1 ? 'reference' : 'references'}</summary>
                              <ul>
                                {field.sources.map((source, index) => (
                                  <li key={`${source.document_id}-${index}`}>
                                    <span>{source.value}</span>
                                    <small>
                                      {source.source_name}
                                      {source.confidence !== null && source.confidence !== undefined
                                        ? ` · OCR ${Math.round(source.confidence)}%`
                                        : ''}
                                    </small>
                                  </li>
                                ))}
                              </ul>
                            </details>
                          ) : null}
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              ))}

              <div className="ocr-actions">
                <p><ShieldCheck size={16} />Saving creates an editable draft, not a verified clinical record.</p>
                <button className="ocr-button ocr-button--primary" type="button" onClick={saveDraft} disabled={busy || verified || isDoctor}>
                  {draftSaved ? <CheckCircle2 size={17} /> : <Save size={17} />}
                  {draftSaved ? 'Draft saved' : 'Save as draft'}
                </button>
              </div>
              {isDoctor && draftSaved && !verified ? (
                <div className="ocr-verify-box">
                  {!verifyOpen ? (
                    <button type="button" className="ocr-verify-link" onClick={() => setVerifyOpen(true)}>
                      <ShieldCheck size={16} /> Authorised doctor? Verify this draft
                    </button>
                  ) : (
                    <form className="ocr-verify-form" onSubmit={verifyDraft}>
                      <div className="ocr-verify-form__title">
                        <div><ShieldCheck size={18} /><strong>Doctor verification</strong></div>
                        <button type="button" className="ocr-icon-button" aria-label="Close verification form" onClick={() => setVerifyOpen(false)}><X size={16} /></button>
                      </div>
                      <p>Verifying as {user?.full_name || user?.login_id}. Requires your assignment to this patient with active consent.</p>
                      <button className="ocr-button ocr-button--verify" type="submit">Verify record</button>
                    </form>
                  )}
                </div>
              ) : null}
            </section>
          </section>
        ) : null}

        <footer className="ocr-disclaimer">
          <AlertCircle size={16} />
          <p>Prototype for case-taking support only. OCR may be wrong; it does not diagnose or replace a clinician. Review every field before sharing. Missing information is never guessed.</p>
        </footer>
      </div>
    </main>
  )
}

export default OCR
