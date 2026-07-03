import path from 'path'
import { readFile } from 'fs/promises'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { formatIban } from '@/lib/association'

const TEMPLATE_RELATIVE_PATH = path.join('public', 'forms', 'asociacion-el-brillante-template.pdf')

let cachedTemplateBytes = null

const PDF_FIELDS = {
    nombreCompleto: 'dhFormfield-6228020422',
    dniNif: 'dhFormfield-6228021005',
    domicilio: 'dhFormfield-6228021376',
    codigoPostalLocalidad: 'dhFormfield-6228021835',
    telefonos: 'dhFormfield-6228022207',
    correoElectronico: 'dhFormfield-6228022393',
    telefonoNotificaciones: 'dhFormfield-6228022818',
    ibanPrincipal: 'dhFormfield-6228022918',
    conviviente1: 'dhFormfield-6228037037',
    conviviente2: 'dhFormfield-6228037328',
    conviviente3: 'dhFormfield-6228037578',
    conviviente4: 'dhFormfield-6228037581',
    aceptaProteccionDatos: 'dhFormfield-6228024451',
    aceptaComunicaciones: 'dhFormfield-6228024506',
    aceptaImagenes: 'dhFormfield-6228024806',
    lugarFirma: 'dhFormfield-6228026461',
    diaFirma: 'dhFormfield-6228026513',
    mesFirma: 'dhFormfield-6228026792',
    anioFirma: 'dhFormfield-6228031706',
    nombreTitularBanco: 'dhFormfield-6228032602',
    dniTitularBanco: 'dhFormfield-6228032942',
    domicilioBanco: 'dhFormfield-6228033114',
    codigoPostalLocalidadBanco: 'dhFormfield-6228033316',
    telefonoBanco: 'dhFormfield-6228033334',
    correoBanco: 'dhFormfield-6228033377',
    entidadBancaria: 'dhFormfield-6228033700',
    ibanBanco: 'dhFormfield-6228034282',
    diaBanco: 'dhFormfield-6228034299',
    mesBanco: 'dhFormfield-6228034507',
    firmaBanco: 'dhFormfield-6228034914',
    nombreBancoPie: 'dhFormfield-6228035801'
}

function splitSignatureDate(value = new Date()) {
    const date = value instanceof Date ? value : new Date(value)
    return {
        day: String(date.getDate()).padStart(2, '0'),
        monthLabel: date.toLocaleDateString('es-ES', { month: 'long' }),
        year: String(date.getFullYear())
    }
}

function setMaybeTextField(form, fieldName, value) {
    try {
        const field = form.getTextField(fieldName)
        field.setText(String(value || ''))
    } catch {
        // ignore template mismatches, the route will still produce a document
    }
}

function setMaybeCheckbox(form, fieldName, checked) {
    try {
        const field = form.getCheckBox(fieldName)
        if (checked) {
            field.check()
        } else {
            field.uncheck()
        }
    } catch {
        // ignore template mismatches
    }
}

function getConvivienteLine(item = {}) {
    const name = String(item?.nombre_completo || '').trim()
    const documentId = String(item?.dni_nif || '').trim()
    const relation = String(item?.relacion || '').trim()

    if (!name) return ''
    const details = [documentId, relation].filter(Boolean).join(' - ')
    return details ? `${name} - ${details}` : name
}

async function loadTemplateFromPublicAsset(origin) {
    if (!origin) {
        throw new Error('No se pudo resolver el origen para cargar la plantilla PDF')
    }

    const response = await fetch(`${origin}/forms/asociacion-el-brillante-template.pdf`)

    if (!response.ok) {
        throw new Error('No se pudo descargar la plantilla PDF pública')
    }

    return new Uint8Array(await response.arrayBuffer())
}

export async function loadAssociationTemplatePdf(origin) {
    if (cachedTemplateBytes) {
        return cachedTemplateBytes
    }

    let bytes
    try {
        bytes = await readFile(path.join(process.cwd(), TEMPLATE_RELATIVE_PATH))
    } catch {
        bytes = await loadTemplateFromPublicAsset(origin)
    }

    cachedTemplateBytes = bytes
    return bytes
}

function drawExtraConvivientesPages(pdfDoc, items, font, boldFont, insertIndex = pdfDoc.getPageCount()) {
    const overflow = items.slice(4)
    if (overflow.length === 0) return 0

    let index = 0
    let insertedPages = 0

    while (index < overflow.length) {
        const page = pdfDoc.insertPage(insertIndex + insertedPages, [595.28, 841.89])
        page.drawText('ANEXO DE CONVIVIENTES', {
            x: 50,
            y: 790,
            size: 18,
            font: boldFont,
            color: rgb(0.1, 0.1, 0.1)
        })
        page.drawText('Solicitud de ingreso en la Asociación de Vecinos de “El Brillante”', {
            x: 50,
            y: 766,
            size: 10,
            font,
            color: rgb(0.2, 0.2, 0.2)
        })

        page.drawText('Nº', { x: 50, y: 730, size: 11, font: boldFont })
        page.drawText('Nombre completo', { x: 90, y: 730, size: 11, font: boldFont })
        page.drawText('DNI/NIF', { x: 320, y: 730, size: 11, font: boldFont })
        page.drawText('Relación', { x: 430, y: 730, size: 11, font: boldFont })

        let y = 705

        while (index < overflow.length && y >= 90) {
            const item = overflow[index]
            page.drawText(String(index + 5), {
                x: 50,
                y,
                size: 10,
                font
            })
            page.drawText(String(item.nombre_completo || ''), {
                x: 90,
                y,
                size: 10,
                font,
                maxWidth: 210
            })
            page.drawText(String(item.dni_nif || ''), {
                x: 320,
                y,
                size: 10,
                font,
                maxWidth: 95
            })
            page.drawText(String(item.relacion || ''), {
                x: 430,
                y,
                size: 10,
                font,
                maxWidth: 115
            })
            page.drawLine({
                start: { x: 50, y: y - 8 },
                end: { x: 545, y: y - 8 },
                color: rgb(0.75, 0.75, 0.75),
                thickness: 0.8
            })
            y -= 30
            index += 1
        }

        insertedPages += 1
    }

    return insertedPages
}

function drawSignatureImage(page, rect, image) {
    const [left, bottom, right, top] = rect
    const width = Math.max(0, right - left)
    const height = Math.max(0, top - bottom)
    const aspectRatio = image.width / image.height || 1
    const maxWidth = Math.min(320, Math.max(width * 1.75, 248))
    const maxHeight = Math.max(height * 8.2, 112)
    let renderedWidth = maxWidth
    let renderedHeight = renderedWidth / aspectRatio

    if (renderedHeight > maxHeight) {
        renderedHeight = maxHeight
        renderedWidth = renderedHeight * aspectRatio
    }

    const x = Math.max(16, left - Math.max(0, (renderedWidth - width) / 2) - 2)
    const y = Math.max(24, bottom - Math.max(10, (renderedHeight - height) / 2) + 4)

    page.drawImage(image, {
        x,
        y,
        width: renderedWidth,
        height: renderedHeight,
        opacity: 0.98
    })
}

function getFieldRect(form, fieldName) {
    try {
        const field = form.getField(fieldName)
        const widget = field?.acroField?.getWidgets?.()?.[0]
        if (!widget) return null
        const rect = widget.getRectangle()
        return [rect.x, rect.y, rect.x + rect.width, rect.y + rect.height]
    } catch {
        return null
    }
}

function getFieldPageIndex(pdfDoc, form, fieldName) {
    try {
        const field = form.getField(fieldName)
        const widget = field?.acroField?.getWidgets?.()?.[0]
        const widgetPageRef = widget?.P?.()
        const pages = pdfDoc.getPages()

        if (!widgetPageRef) return null

        return pages.findIndex((page) => (
            page?.ref?.objectNumber === widgetPageRef?.objectNumber
            && page?.ref?.generationNumber === widgetPageRef?.generationNumber
        ))
    } catch {
        return null
    }
}

function drawCertificateSignatureBadge(page, rect, font, boldFont) {
    const [left, bottom, right, top] = rect
    const width = Math.max(0, right - left)
    const height = Math.max(0, top - bottom)
    const badgeHeight = Math.max(height * 2.8, 34)
    const badgeY = Math.max(14, bottom - Math.max(4, (badgeHeight - height) / 2))

    page.drawRectangle({
        x: left,
        y: badgeY,
        width,
        height: badgeHeight,
        color: rgb(0.92, 0.97, 0.94),
        borderColor: rgb(0.2, 0.55, 0.33),
        borderWidth: 1
    })

    page.drawText('FIRMADO DIGITALMENTE', {
        x: left + 8,
        y: badgeY + badgeHeight - 14,
        size: 9,
        font: boldFont,
        color: rgb(0.12, 0.35, 0.2)
    })

    page.drawText('Documento firmado con certificado', {
        x: left + 8,
        y: badgeY + 9,
        size: 8,
        font,
        color: rgb(0.16, 0.3, 0.2)
    })
}

function pickEvidenceValue(evidence, ...keys) {
    for (const key of keys) {
        const value = evidence?.[key]
        if (value !== undefined && value !== null && String(value).trim() !== '') {
            return value
        }
    }

    return ''
}

function chunkEvidenceHash(value = '') {
    const normalized = String(value || '').trim()
    if (!normalized) return ''
    if (!/^[A-Fa-f0-9]{16,}$/.test(normalized)) return normalized
    return normalized.match(/.{1,32}/g)?.join('\n') || normalized
}

function formatEvidenceDateTime(value) {
    if (!value) return ''

    const date = new Date(value)
    if (Number.isNaN(date.getTime())) {
        return String(value)
    }

    return new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone: 'Europe/Madrid'
    }).format(date)
}

function normalizeEvidenceDisplayValue(label, value) {
    const normalized = String(value || '').trim()
    if (!normalized) return ''

    if (label.includes('Hash') || label.includes('Huella')) {
        return chunkEvidenceHash(normalized)
    }

    if (label.includes('Fecha') || label === 'Código validado' || label === 'Firma capturada') {
        return formatEvidenceDateTime(normalized)
    }

    return normalized
}

function appendEvidencePage(pdfDoc, evidence, font, boldFont) {
    if (!evidence) return

    const methodLabel = pickEvidenceValue(evidence, 'methodLabel', 'method_label')
        || (pickEvidenceValue(evidence, 'method', 'signature_method') === 'certificado_local'
            ? 'Certificado / AutoFirma'
            : 'Firma manuscrita digital')
    const documentHash = pickEvidenceValue(evidence, 'documentHash', 'document_hash', 'document_hash_sha256', 'tsa_message_digest')
    const timestampReference = pickEvidenceValue(
        evidence,
        'timestampReference',
        'timestamp_reference',
        'tsa_serial_number',
        'firma_sello_tiempo_referencia'
    )
    const otpValidatedAt = pickEvidenceValue(evidence, 'otpValidatedAt', 'otp_validated_at')
    const requestNumber = pickEvidenceValue(evidence, 'requestNumber', 'request_number')
    const accountEmail = pickEvidenceValue(evidence, 'accountEmail', 'account_email')
    const sessionFingerprint = pickEvidenceValue(evidence, 'sessionFingerprint', 'session_fingerprint')
    const signatureCapturedAt = pickEvidenceValue(evidence, 'signatureCapturedAt', 'signature_captured_at', 'signed_at')
    const tsaGenTime = pickEvidenceValue(evidence, 'timestampGeneratedAt', 'timestamp_gen_time', 'tsa_gen_time')
    const source = pickEvidenceValue(evidence, 'source')
        || (pickEvidenceValue(evidence, 'method', 'signature_method') === 'certificado_local'
            ? 'AutoFirma o certificado digital'
            : 'Firma en pantalla con código')
    const certificateHash = pickEvidenceValue(evidence, 'certificate_sha256', 'certificateHash')
    const extraInfo = pickEvidenceValue(evidence, 'extra_info', 'extraInfo', 'uploaded_filename')

    const page = pdfDoc.addPage([595.28, 841.89])
    const lines = [
        ['Método de firma', methodLabel],
        ['Origen de firma', source],
        ['Hash SHA-256', documentHash],
        ['Hash certificado SHA-256', certificateHash],
        ['Sello de tiempo', timestampReference],
        ['Fecha sello de tiempo', tsaGenTime],
        ['Código validado', otpValidatedAt],
        ['Firma capturada', signatureCapturedAt],
        ['Expediente', requestNumber],
        ['Usuario autenticado', accountEmail],
        ['Huella de sesión', sessionFingerprint],
        ['Información adicional', extraInfo]
    ].filter(([, value]) => String(value || '').trim() !== '')

    page.drawText('EVIDENCIA DE FIRMA', {
        x: 50,
        y: 790,
        size: 18,
        font: boldFont,
        color: rgb(0.1, 0.1, 0.1)
    })

    page.drawText('Documento generado por brillanteseguro.es como soporte probatorio del expediente.', {
        x: 50,
        y: 766,
        size: 10,
        font,
        color: rgb(0.25, 0.25, 0.25)
    })

    let y = 720
    for (const [label, value] of lines) {
        const displayValue = normalizeEvidenceDisplayValue(label, value)
        const valueLineCount = Math.max(1, displayValue.split(/\r?\n/).length)

        page.drawText(`${label}:`, {
            x: 50,
            y,
            size: 11,
            font: boldFont
        })
        page.drawText(displayValue, {
            x: 185,
            y,
            size: 10,
            font,
            maxWidth: 350
        })
        y -= Math.max(28, 14 + valueLineCount * 12)
    }

    const notes = pickEvidenceValue(evidence, 'notes', 'nota', 'note')
    const notesToRender = notes === 'La solicitud firmada se conserva como PDF independiente y la evidencia de firma se descarga por separado.'
        ? ''
        : notes

    if (notesToRender) {
        const notesTop = Math.max(110, y - 18)
        page.drawText('Notas:', {
            x: 50,
            y: notesTop,
            size: 11,
            font: boldFont
        })
        page.drawText(String(notesToRender), {
            x: 50,
            y: notesTop - 20,
            size: 10,
            font,
            maxWidth: 500,
            lineHeight: 14
        })
    }
}

export async function buildAssociationPdf({
    templateBytes,
    request,
    convivientes = [],
    signatureImageBytes = null,
    useCertificateLabel = false,
    evidence = null,
    includeEvidencePage = false
}) {
    const pdfDoc = await PDFDocument.load(templateBytes)
    const form = pdfDoc.getForm()
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
    const signatureRect = getFieldRect(form, PDF_FIELDS.firmaBanco) || [104.7, 131.3, 252.7, 147.3]
    const initialPages = pdfDoc.getPages()
    const protectionPageIndex = (() => {
        const resolvedIndex = getFieldPageIndex(pdfDoc, form, PDF_FIELDS.aceptaProteccionDatos)
        if (resolvedIndex >= 0) return resolvedIndex
        return Math.max(0, Math.min(2, initialPages.length - 1))
    })()
    const fallbackSignaturePageIndex = Math.max(0, Math.min(3, initialPages.length - 1))
    const signaturePageIndex = (() => {
        const resolvedIndex = getFieldPageIndex(pdfDoc, form, PDF_FIELDS.firmaBanco)
        return resolvedIndex >= 0 ? resolvedIndex : fallbackSignaturePageIndex
    })()

    const { day, monthLabel, year } = splitSignatureDate(request?.submitted_at || new Date())
    const codigoPostalLocalidad = [request?.codigo_postal, request?.localidad].filter(Boolean).join(' - ')
    const telefonos = request?.telefono_principal || request?.telefono_notificaciones || ''
    const normalizedConvivientes = (Array.isArray(convivientes) ? convivientes : []).filter((item) => item?.nombre_completo)

    setMaybeTextField(form, PDF_FIELDS.nombreCompleto, request?.nombre_completo)
    setMaybeTextField(form, PDF_FIELDS.dniNif, request?.dni_nif)
    setMaybeTextField(form, PDF_FIELDS.domicilio, request?.domicilio)
    setMaybeTextField(form, PDF_FIELDS.codigoPostalLocalidad, codigoPostalLocalidad)
    setMaybeTextField(form, PDF_FIELDS.telefonos, telefonos)
    setMaybeTextField(form, PDF_FIELDS.correoElectronico, request?.correo_electronico)
    setMaybeTextField(form, PDF_FIELDS.telefonoNotificaciones, request?.telefono_notificaciones)
    setMaybeTextField(form, PDF_FIELDS.ibanPrincipal, formatIban(request?.iban || ''))

    setMaybeTextField(form, PDF_FIELDS.conviviente1, getConvivienteLine(normalizedConvivientes[0]))
    setMaybeTextField(form, PDF_FIELDS.conviviente2, getConvivienteLine(normalizedConvivientes[1]))
    setMaybeTextField(form, PDF_FIELDS.conviviente3, getConvivienteLine(normalizedConvivientes[2]))
    setMaybeTextField(form, PDF_FIELDS.conviviente4, getConvivienteLine(normalizedConvivientes[3]))

    setMaybeCheckbox(form, PDF_FIELDS.aceptaProteccionDatos, request?.acepta_proteccion_datos)
    setMaybeCheckbox(form, PDF_FIELDS.aceptaComunicaciones, request?.acepta_comunicaciones)
    setMaybeCheckbox(form, PDF_FIELDS.aceptaImagenes, request?.acepta_imagenes)

    setMaybeTextField(form, PDF_FIELDS.lugarFirma, request?.lugar_firma || 'Córdoba')
    setMaybeTextField(form, PDF_FIELDS.diaFirma, day)
    setMaybeTextField(form, PDF_FIELDS.mesFirma, monthLabel)
    setMaybeTextField(form, PDF_FIELDS.anioFirma, year)

    setMaybeTextField(form, PDF_FIELDS.nombreTitularBanco, request?.nombre_completo)
    setMaybeTextField(form, PDF_FIELDS.dniTitularBanco, request?.dni_nif)
    setMaybeTextField(form, PDF_FIELDS.domicilioBanco, request?.domicilio)
    setMaybeTextField(form, PDF_FIELDS.codigoPostalLocalidadBanco, codigoPostalLocalidad)
    setMaybeTextField(form, PDF_FIELDS.telefonoBanco, request?.telefono_principal)
    setMaybeTextField(form, PDF_FIELDS.correoBanco, request?.correo_electronico)
    setMaybeTextField(form, PDF_FIELDS.entidadBancaria, request?.entidad_bancaria)
    setMaybeTextField(form, PDF_FIELDS.ibanBanco, formatIban(request?.iban || ''))
    setMaybeTextField(form, PDF_FIELDS.diaBanco, day)
    setMaybeTextField(form, PDF_FIELDS.mesBanco, monthLabel)
    setMaybeTextField(form, PDF_FIELDS.nombreBancoPie, request?.nombre_completo)

    form.updateFieldAppearances(font)
    form.flatten()

    const insertedAnnexPages = drawExtraConvivientesPages(
        pdfDoc,
        normalizedConvivientes,
        font,
        boldFont,
        protectionPageIndex
    )

    const pages = pdfDoc.getPages()
    const effectiveSignaturePageIndex = Math.max(
        0,
        Math.min(pages.length - 1, signaturePageIndex + insertedAnnexPages)
    )
    const signaturePage = pages[effectiveSignaturePageIndex]

    if (useCertificateLabel && signaturePage) {
        drawCertificateSignatureBadge(signaturePage, signatureRect, font, boldFont)
    }

    if (signatureImageBytes && signaturePage) {
        const signatureImage = await pdfDoc.embedPng(signatureImageBytes)
        drawSignatureImage(signaturePage, signatureRect, signatureImage)
    }

    if (includeEvidencePage) {
        appendEvidencePage(pdfDoc, evidence, font, boldFont)
    }

    pdfDoc.setTitle(`Solicitud asociación El Brillante - ${request?.numero_expediente || ''}`)
    pdfDoc.setAuthor('brillanteseguro.es')
    pdfDoc.setSubject('Solicitud de ingreso asociación de vecinos')
    pdfDoc.setProducer('brillanteseguro.es')
    pdfDoc.setCreator('brillanteseguro.es')

    return pdfDoc.save({ useObjectStreams: false })
}

export async function buildAssociationEvidencePdf({ request, evidence }) {
    const pdfDoc = await PDFDocument.create()
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

    appendEvidencePage(pdfDoc, {
        requestNumber: request?.numero_expediente || '',
        accountEmail: request?.correo_electronico || '',
        ...evidence
    }, font, boldFont)

    pdfDoc.setTitle(`Evidencia de firma - solicitud ${request?.numero_expediente || ''}`)
    pdfDoc.setAuthor('brillanteseguro.es')
    pdfDoc.setSubject('Evidencia de firma de solicitud de asociación')
    pdfDoc.setProducer('brillanteseguro.es')
    pdfDoc.setCreator('brillanteseguro.es')

    return pdfDoc.save({ useObjectStreams: false })
}
