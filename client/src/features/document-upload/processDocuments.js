import { api, API_BASE_URL } from '../../services/api'
import { useAuthStore } from '../../store/authStore'

const API_BASE = import.meta.env.VITE_OCR_API_URL || `${API_BASE_URL}/ocr`
const MAX_FILE_BYTES = 12 * 1024 * 1024
const UNCERTAIN_OCR_THRESHOLD = 50
const labels = {
  patient_name: ['patient name', 'name of patient', 'name'],
  age: ['age'],
  sex: ['sex', 'gender'],
  phone: ['phone', 'mobile', 'contact'],
  visit_date: ['date', 'visit date', 'report date'],
  symptoms: ['chief complaint', 'symptoms', 'presenting complaint', 'complaint'],
  medical_history: ['medical history', 'past history', 'history'],
  allergies: ['allergies', 'allergy'],
  medications: ['medications', 'medicines', 'medicine', 'prescription', 'rx'],
  diagnosis: ['diagnosis', 'impression', 'assessment'],
  tests: ['investigations', 'tests', 'lab test', 'test'],
}

const labelKeys = Object.fromEntries(
  Object.entries(labels).flatMap(([key, candidates]) => candidates.map((candidate) => [candidate, key])),
)
const labelPattern = new RegExp(
  `(?:^|[^A-Za-z])(${Object.keys(labelKeys)
    .sort((left, right) => right.length - left.length)
    .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})\\s*[:：-]\\s*`,
  'gi',
)

function emptyFields() {
  return Object.fromEntries(
    Object.keys(labels).map((key) => [
      key,
      { value: '', original_value: '', status: 'missing', confidence: null, sources: [] },
    ]),
  )
}

function classifyDocument(text, filename) {
  const sample = `${filename} ${text}`.toLowerCase()
  if (/\b(prescription|prescribed|dosage)\b|\brx\b/.test(sample)) return 'Prescription'
  if (/\b(laboratory|lab report|reference range|specimen)\b/.test(sample)) return 'Lab report'
  return 'Medical document'
}

function structureText(text, documentId, filename, confidence = null) {
  const result = emptyFields()
  for (const line of text.split(/\r?\n/)) {
    const matches = [...line.matchAll(labelPattern)]
    for (let index = 0; index < matches.length; index += 1) {
      const match = matches[index]
      const key = labelKeys[match[1].toLowerCase()]
      const valueStart = match.index + match[0].length
      const valueEnd = matches[index + 1]?.index ?? line.length
      const value = line.slice(valueStart, valueEnd).trim().replace(/^[|;,\s]+|[|;,\s]+$/g, '')
      if (!value) continue
      const source = { document_id: documentId, source_name: filename, value, confidence }
      if (result[key].value && result[key].value !== value) {
        result[key].sources.push(source)
        result[key].status = 'conflict'
        continue
      }
      result[key] = {
        value,
        original_value: value,
        status: confidence !== null && confidence < UNCERTAIN_OCR_THRESHOLD ? 'uncertain' : 'review',
        confidence,
        sources: [source],
      }
    }
  }
  return result
}

async function getDocumentText(file, language, onProgress) {
  const { createWorker } = await import('tesseract.js')
  const confidences = []
  if (file.type.startsWith('image/')) {
    const bitmap = await createImageBitmap(file)
    const tooLarge = bitmap.width * bitmap.height > 40_000_000
    bitmap.close()
    if (tooLarge) throw new Error(`${file.name} exceeds the 40-megapixel image limit.`)
  }
  let worker
  const recognize = async (input) => {
    if (!worker) {
      worker = await createWorker(language, undefined, {
        logger: (event) => {
          if (event.status === 'recognizing text') onProgress(event.progress)
        },
      })
    }
    const { data } = await worker.recognize(input)
    if (Number.isFinite(data.confidence)) confidences.push(data.confidence)
    return data.text || ''
  }

  try {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      const text = await recognize(file)
      return { text, confidence: averageConfidence(confidences) }
    }

    const pdfjs = await import('pdfjs-dist')
    const workerUrl = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.default
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
    const pages = []
    const pageCount = Math.min(pdf.numPages, 8)
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber)
      const textContent = await page.getTextContent()
      const textLayer = textContent.items.map((item) => item.str || '').join(' ').trim()
      if (textLayer.length > 20) {
        pages.push(textLayer)
        continue
      }
      const viewport = page.getViewport({ scale: 1.5 })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise
      pages.push(await recognize(canvas))
    }
    if (pdf.numPages > pageCount) {
      pages.push(`[Only the first ${pageCount} pages were processed.]`)
    }
    return { text: pages.join('\n'), confidence: averageConfidence(confidences) }
  } finally {
    if (worker) await worker.terminate()
  }
}

function averageConfidence(confidences) {
  return confidences.length
    ? confidences.reduce((total, confidence) => total + confidence, 0) / confidences.length
    : null
}

// Sends an OCR request to the Django API with the signed-in user's token, refreshing it once on expiry.
export async function ocrFetch(path, options = {}) {
  const send = () =>
    fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { ...options.headers, Authorization: `Bearer ${useAuthStore.getState().access}` },
    })
  const response = await send()
  if (response.status !== 401) return response
  try {
    await api.get('/auth/me/')
  } catch {
    return response
  }
  return send()
}

async function parseWithApi(file, recognizedText = '', language = 'eng') {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('ocr_language', language)
  if (recognizedText) formData.append('recognized_text', recognizedText)
  let response
  try {
    response = await ocrFetch('/parse', { method: 'POST', body: formData })
  } catch (error) {
    throw Object.assign(new Error('The local API is unavailable. OCR results are kept in this browser session.'), {
      status: 0,
      cause: error,
    })
  }
  if (!response.ok) {
    let detail = `Document service returned ${response.status}.`
    try {
      const body = await response.json()
      if (body.detail) detail = body.detail
    } catch {
      // Keep the HTTP status when the service response is not JSON.
    }
    throw Object.assign(new Error(detail), { status: response.status })
  }
  return response.json()
}

export async function processDocuments(files, language, onProgress) {
  const selectedFiles = [...files]
  const documents = []
  let apiUnavailable = false

  for (let index = 0; index < selectedFiles.length; index += 1) {
    const file = selectedFiles[index]
    if (file.size > MAX_FILE_BYTES) {
      throw new Error(`${file.name} is larger than the 12 MB limit.`)
    }
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    const isImage = file.type.startsWith('image/')
    if (!isPdf && !isImage) {
      throw new Error(`${file.name} is not a supported image or PDF.`)
    }
    let parsed
    let text
    let confidence = null
    try {
      parsed = await parseWithApi(file, '', language)
      text = parsed.ocr_text
    } catch (apiError) {
      if (![0, 422, 503].includes(apiError.status)) throw apiError
      const browserResult = await getDocumentText(file, language, (fraction) => {
        onProgress(index, fraction, selectedFiles.length)
      })
      text = browserResult.text
      confidence = browserResult.confidence
      if (!text.trim()) {
        throw new Error(
          `No readable text was found in ${file.name}. Add a clearer scan or enter the details manually.`,
          { cause: apiError },
        )
      }
      try {
        parsed = await parseWithApi(file, text, language)
      } catch (storageError) {
        if (![0, 503].includes(storageError.status)) throw storageError
        apiUnavailable = true
        const localId = `local-${crypto.randomUUID()}`
        parsed = {
          document_id: localId,
          filename: file.name,
          document_type: classifyDocument(text, file.name),
          document_date: '',
          ocr_text: text,
          fields: structureText(text, localId, file.name, confidence),
        }
      }
    }
    if (confidence !== null) {
      for (const field of Object.values(parsed.fields)) {
        if (!field.value) continue
        field.confidence = confidence
        field.status = confidence < UNCERTAIN_OCR_THRESHOLD ? 'uncertain' : field.status
        field.sources = field.sources.map((source) => ({ ...source, confidence }))
      }
    }
    documents.push({
      id: parsed.document_id,
      filename: file.name,
      documentType: parsed.document_type,
      documentDate: parsed.document_date || parsed.fields.visit_date?.value || '',
      text: parsed.ocr_text,
      fields: parsed.fields,
      confidence,
      uploadedAt: parsed.uploaded_at,
      file,
    })
  }

  return { documents, apiUnavailable }
}
