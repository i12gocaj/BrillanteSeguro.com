'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Script from 'next/script'
import { Header } from '@/components/layout/Header'
import { Alert, Spinner } from '@/components/ui/Common'
import { Checkbox, Input, Textarea } from '@/components/ui/FormFields'
import SignaturePadCanvas from '@/components/association/SignaturePadCanvas'
import TutorialOverlay from '@/components/tutorial/TutorialOverlay'
import { useAuth } from '@/context/AuthContext'
import {
    ASSOCIATION_DEFAULT_CONVIVIENTE,
    ASSOCIATION_REQUEST_STEPS,
    ASSOCIATION_REQUEST_STATE_LABELS,
    ASSOCIATION_STATUTES_PDF_URL,
    createEmptyAssociationRequest,
    getAssociationStatusTone,
    getAssociationUploadAccept,
    getAssociationUploadRuleLabel,
    normalizeAssociationDraft,
    validateAssociationDraft
} from '@/lib/association'
import {
    deleteAssociationDocument,
    fetchAssociationRequests,
    generateAssociationPreview,
    getAssociationDownloadUrl,
    saveAssociationDraft,
    sendAssociationOtp,
    submitAssociationAutoFirmaSignature,
    submitAssociationScreenSignature,
    uploadAssociationDocument
} from '@/lib/associationApi'
import { LEGAL_ASSOCIATION, LEGAL_OWNER } from '@/lib/legal'
import { getCurrentAppPath, getLoginRedirectUrl, HOME_TUTORIAL_VERSION } from '@/lib/utils'
import { markTutorialSeen } from '@/lib/supabase'

const SIGNATURE_METHOD_OPTIONS = [
    { value: 'certificado_local', label: 'AutoFirma' },
    { value: 'firma_pantalla_reforzada', label: 'Firma manuscrita digital' }
]
const OTP_RESEND_COOLDOWN_SECONDS = 60
const ADULT_DECLARATION_STORAGE_KEY_PREFIX = 'association:convivientes-adultos'

const STEP_FIELD_KEYS = {
    1: ['nombre_completo', 'dni_nif', 'domicilio', 'codigo_postal', 'localidad', 'telefono_principal', 'correo_electronico'],
    2: ['entidad_bancaria', 'iban', 'acepta_estatutos', 'acepta_proteccion_datos'],
    3: ['convivientes_count', 'acepta_convivientes_mayores_edad'],
    4: ['dni_anverso', 'dni_reverso', 'empadronamiento'],
    5: []
}

const STEP_INTRO_COPY = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [
        'Revisa el contenido que vas a firmar. El documento definitivo se genera automáticamente al completar la firma y quedará bloqueado tras el envío.',
        'Elige un único método de firma. Si cambias de idea, puedes volver atrás y seleccionar el otro antes de enviar.'
    ]
}

const STEP_CONTEXT_BLOCKS = {
    1: [
        {
            title: 'SOLICITUD',
            paragraphs: [
                'A la Junta Directiva:',
                'Por medio de la presente, y conforme a lo establecido en los estatutos vigentes de la Asociación, tengo a bien solicitar formalmente mi alta como socio/a de número en la Asociación de Vecinos de “El Brillante”, manifestando expresamente mi voluntad de integrarme en dicha entidad, participar en sus actividades y colaborar en cuantas iniciativas se impulsen para la mejora y promoción de nuestra comunidad vecinal.',
                'A tal efecto, y para la correcta tramitación de la inscripción, facilito los siguientes datos de contacto y domiciliación:',
                'Declaro igualmente conocer y aceptar los estatutos de la Asociación, comprometiéndome al cumplimiento de las obligaciones que de ellos se deriven y, en particular, al pago de la cuota establecida por la Junta Directiva.'
            ]
        },
        {
            title: 'CUOTA DE SOCIO',
            paragraphs: [
                'La cuota anual de socio es de 24 €, que se cobra mediante domiciliación bancaria en la cuenta que indiques en el paso siguiente.'
            ]
        }
    ],
    2: [
        {
            title: 'Protección de datos',
            paragraphs: [
                'De conformidad con el artículo 13 del Reglamento (UE) 2016/679 (RGPD) y la Ley Orgánica 3/2018, se informa de que los datos personales facilitados serán tratados por la Asociación de Vecinos del Brillante con la finalidad de gestionar el alta como socio/a, el cobro de cuotas, la comunicación de información asociativa, bien sea efectuada de manera electrónica o física, y el cumplimiento de obligaciones legales.',
                'La base legal del tratamiento es el consentimiento de la persona interesada y la relación asociativa.',
                'Los datos no se cederán a terceros salvo obligación legal y tendrán tratamiento limitado, ejercido por la junta directiva y gestor autorizado de la presente asociación.',
                'Antes de aceptar y firmar la solicitud, debes consultar también los estatutos completos de la Asociación.',
                'La persona socia podrá ejercer sus derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad mediante solicitud escrita dirigida a:',
                `Correo electrónico: ${LEGAL_ASSOCIATION.email}`,
                `Dirección postal: ${LEGAL_ASSOCIATION.address}`
            ]
        },
        {
            title: 'DOMICILIACIÓN BANCARIA',
            paragraphs: [
                'Por la presente, autorizo expresamente a la Asociación de Vecinos de “El Brillante” a realizar el cargo domiciliado en mi cuenta bancaria por el importe correspondiente a las cuotas periódicas de asociado/a, así como cualquier otra aportación aprobada conforme a los estatutos de dicha entidad.',
                'Los cargos deberán efectuarse en la cuenta cuya titularidad ostento.',
                'Dicha autorización se otorga para la gestión exclusiva de los pagos derivados de mi condición de socio/a, quedando mi entidad bancaria facultada para atender los recibos presentados por la Asociación de Vecinos de “El Brillante”, mientras no medie revocación expresa por mi parte.',
                'Asimismo, declaro conocer y aceptar la normativa vigente en materia de protección de datos, autorizando el tratamiento de la información necesaria para llevar a cabo esta domiciliación, tal como se indica en los textos informativos de la Asociación.'
            ]
        }
    ],
    3: [
        {
            title: 'CONVIVIENTES DECLARADOS',
            paragraphs: [
                'Igualmente, solicito la incorporación como simples asociados, sin abono de cuotas, de las personas integrantes del domicilio familiar.',
                'Relación de asociados, integrantes del domicilio familiar del solicitante:'
            ]
        }
    ],
    4: [
        {
            title: 'DOCUMENTACIÓN OBLIGATORIA',
            paragraphs: [
                'Adjunto la documentación requerida a estos efectos, concretamente copia de mi DNI y, en su caso, copia de la cédula de empadronamiento, si el domicilio acreditado no coincidiera con el que figura en dicho documento.'
            ]
        }
    ],
    5: [
        {
            title: 'FIRMA Y DECLARACIÓN',
            paragraphs: [
                'Agradeciendo de antemano la atención prestada a esta solicitud, quedo a disposición de esa Junta Directiva para cualquier información adicional que se estime necesaria, y a la espera de la confirmación de mi admisión como socio/a.',
                'Sin otro particular, les saludo atentamente.',
                'Al firmar esta solicitud, el solicitante principal firma en nombre de las personas convivientes declaradas en este formulario para solicitar su incorporación como asociados convivientes.',
                'Sin otro particular, firmo la presente autorización para que surta los efectos oportunos.'
            ]
        }
    ]
}

function createDraftSnapshot(draft) {
    return JSON.stringify({
        id: draft?.id || null,
        estado: draft?.estado || 'borrador',
        current_step: draft?.current_step || 1,
        nombre_completo: draft?.nombre_completo || '',
        dni_nif: draft?.dni_nif || '',
        domicilio: draft?.domicilio || '',
        codigo_postal: draft?.codigo_postal || '',
        localidad: draft?.localidad || '',
        telefono_principal: draft?.telefono_principal || '',
        telefono_notificaciones: draft?.telefono_notificaciones || '',
        correo_electronico: draft?.correo_electronico || '',
        entidad_bancaria: draft?.entidad_bancaria || '',
        iban: draft?.iban || '',
        observaciones: draft?.observaciones || '',
        lugar_firma: draft?.lugar_firma || '',
        empadronamiento_requerido: Boolean(draft?.empadronamiento_requerido),
        acepta_estatutos: Boolean(draft?.acepta_estatutos),
        acepta_proteccion_datos: Boolean(draft?.acepta_proteccion_datos),
        acepta_comunicaciones: Boolean(draft?.acepta_comunicaciones),
        acepta_imagenes: Boolean(draft?.acepta_imagenes),
        acepta_convivientes_mayores_edad: Boolean(draft?.acepta_convivientes_mayores_edad),
        firma_metodo: draft?.firma_metodo || '',
        convivientes_count: draft?.convivientes_count || 0,
        convivientes: (draft?.convivientes || []).map((item) => ({
            nombre_completo: item?.nombre_completo || '',
            dni_nif: item?.dni_nif || '',
            relacion: item?.relacion || '',
            orden: item?.orden || null
        })),
        documentos: (draft?.documentos || []).map((item) => ({
            id: item.id,
            tipo: item.tipo,
            filename: item.filename
        }))
    })
}

function expandConvivientes(items = [], count = 0) {
    const safeCount = Math.max(Array.isArray(items) ? items.length : 0, Math.max(0, Number(count) || 0))
    return Array.from({ length: safeCount }, (_, index) => items[index] || { ...ASSOCIATION_DEFAULT_CONVIVIENTE })
}

function buildDraftFromServer(request, user, profile) {
    if (!request) {
        return createEmptyAssociationRequest(user, profile)
    }

    const normalized = normalizeAssociationDraft({
        ...request,
        id: request.id,
        current_step: request.current_step,
        iban: request.iban || '',
        convivientes: request.convivientes || [],
        documentos: request.documentos || []
    }, user, profile)

    return {
        ...normalized,
        convivientes_count: Math.max(normalized.convivientes_count || 0, (request.convivientes || []).length),
        convivientes: expandConvivientes(normalized.convivientes, normalized.convivientes_count)
    }
}

function getAdultDeclarationStorageKey(userId) {
    return `${ADULT_DECLARATION_STORAGE_KEY_PREFIX}:${String(userId || 'anonimo')}`
}

function readStoredAdultDeclaration(userId) {
    if (typeof window === 'undefined' || !userId) return false
    return window.localStorage.getItem(getAdultDeclarationStorageKey(userId)) === 'true'
}

function mergeStoredAdultDeclaration(nextDraft, userId) {
    if (!userId) return nextDraft

    return {
        ...nextDraft,
        acepta_convivientes_mayores_edad: Boolean(nextDraft?.acepta_convivientes_mayores_edad || readStoredAdultDeclaration(userId))
    }
}

function StepBadge({ step, active, completed }) {
    return (
        <div className={`rounded-2xl border px-3 py-2 text-sm ${completed ? 'border-success-500/30 bg-success-500/10 text-success-300' : active ? 'border-primary-500/40 bg-primary-500/15 text-primary-200' : 'border-white/10 bg-dark-900/40 text-dark-300'}`}>
            {step.id}. {step.label}
        </div>
    )
}

function DownloadLink({ href, label }) {
    return (
        <a href={href} className="btn-secondary text-sm" target="_blank" rel="noreferrer">
            {label}
        </a>
    )
}

function StepIntro({ step }) {
    const lines = STEP_INTRO_COPY[step] || []

    if (lines.length === 0) return null

    return (
        <div className="rounded-3xl border border-white/10 bg-dark-900/30 p-5">
            <div className="space-y-3 text-sm leading-7 text-dark-300">
                {lines.map((line) => (
                    <p key={line}>{line}</p>
                ))}
            </div>
        </div>
    )
}

function StepContextText({ step }) {
    const blocks = STEP_CONTEXT_BLOCKS[step] || []

    if (blocks.length === 0) return null

    return (
        <div className={blocks.length === 1 ? 'grid gap-4' : 'grid gap-4 lg:grid-cols-2'}>
            {blocks.map((block) => (
                <div key={block.title} className="rounded-3xl border border-white/10 bg-dark-950/45 p-5">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-primary-200">{block.title}</h3>
                    <div className="mt-3 space-y-3 text-sm leading-7 text-dark-300">
                        {block.paragraphs.map((paragraph) => (
                            <p key={paragraph}>{paragraph}</p>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    )
}

function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer)
    let binary = ''
    const chunkSize = 0x8000

    for (let index = 0; index < bytes.length; index += chunkSize) {
        const chunk = bytes.subarray(index, Math.min(index + chunkSize, bytes.length))
        binary += String.fromCharCode(...chunk)
    }

    return btoa(binary)
}

function normalizeBase64Binary(value) {
    let normalized = String(value || '').trim()
    if (!normalized) return ''

    if (normalized.startsWith('data:')) {
        normalized = normalized.split(',', 2)[1] || ''
    }

    try {
        normalized = decodeURIComponent(normalized)
    } catch {
        // already decoded
    }

    normalized = normalized
        .replace(/ /g, '+')
        .replace(/[\t\r\n]+/g, '')
        .replace(/-/g, '+')
        .replace(/_/g, '/')

    const padding = normalized.length % 4
    return padding === 0 ? normalized : `${normalized}${'='.repeat(4 - padding)}`
}

function resolveBrowserUrl(url) {
    if (!url || typeof window === 'undefined') return ''
    if (/^https?:\/\//i.test(url)) return url
    return new URL(url, window.location.origin).toString()
}

function getOtpResendRemainingSeconds(sentAt) {
    if (!sentAt) return 0
    const sentTimestamp = new Date(sentAt).getTime()
    if (!Number.isFinite(sentTimestamp) || sentTimestamp <= 0) return 0
    return Math.max(0, Math.ceil(((sentTimestamp + (OTP_RESEND_COOLDOWN_SECONDS * 1000)) - Date.now()) / 1000))
}

function decodeHtmlEntities(value = '') {
    const raw = String(value || '')
    if (!raw) return ''

    if (typeof document === 'undefined') {
        return raw
            .replace(/&oacute;/gi, 'ó')
            .replace(/&iacute;/gi, 'í')
            .replace(/&aacute;/gi, 'á')
            .replace(/&eacute;/gi, 'é')
            .replace(/&uacute;/gi, 'ú')
            .replace(/&ntilde;/gi, 'ñ')
            .replace(/&amp;/gi, '&')
    }

    const textarea = document.createElement('textarea')
    textarea.innerHTML = raw
    return textarea.value
}

function normalizeAutoFirmaErrorMessage(errorType, errorMessage) {
    const rawMessage = decodeHtmlEntities(errorMessage || errorType || '').replace(/\s+/g, ' ').trim()
    const normalized = rawMessage.toLowerCase()

    if (!rawMessage) {
        return 'No se pudo completar la firma con AutoFirma.'
    }

    if (normalized.includes('no es posible conectar con autofirma') || normalized.includes('problema de comunicación')) {
        return 'El navegador no llegó a abrir AutoFirma correctamente. Pulsa de nuevo, acepta inmediatamente la apertura del cliente y vuelve a intentarlo.'
    }

    if (normalized.includes('internal error') || normalized.includes('reference =')) {
        return 'AutoFirma devolvió un error interno al procesar el certificado. Revisa que el certificado sea personal, vigente y corresponda al titular de la solicitud.'
    }

    if (normalized.includes('cancel')) {
        return 'La firma con AutoFirma se canceló antes de completarse.'
    }

    return rawMessage
}

function cleanupAutoFirmaOverlay() {
    if (typeof document === 'undefined') return

    if (typeof window !== 'undefined' && window.Dialog?.disposeSupportDialog) {
        try {
            window.Dialog.disposeSupportDialog()
        } catch {
            // ignore third-party cleanup failures
        }
    }

    const overlay = document.getElementById('afirmaSupportDialog')
    if (overlay?.parentNode) {
        overlay.parentNode.removeChild(overlay)
    }

    document.body.style.overflow = ''
    document.documentElement.style.overflow = ''
}

function disableAutoFirmaDialogs() {
    if (typeof window === 'undefined') return

    try {
        window.SupportDialog?.enableSupportDialog?.(false)
        window.SupportDialog?.enableLoadingDialog?.(false)
        window.SupportDialog?.enableErrorDialog?.(false)
    } catch {
        // ignore third-party dialog setup failures
    }
}

function getDocumentRequirements(draft) {
    return [
        { tipo: 'dni_anverso', label: 'DNI anverso', required: true },
        { tipo: 'dni_reverso', label: 'DNI reverso', required: true },
        ...(draft.empadronamiento_requerido ? [{ tipo: 'empadronamiento', label: 'Empadronamiento', required: true }] : [])
    ]
}

function getDocumentsByType(documents = []) {
    return (documents || []).reduce((accumulator, item) => {
        if (item?.tipo) {
            accumulator[item.tipo] = item
        }
        return accumulator
    }, {})
}

function getStepValidationErrors(step, draft, validationErrors) {
    const allowedKeys = STEP_FIELD_KEYS[step] || []

    const selectedErrors = allowedKeys.reduce((accumulator, key) => {
        if (key === 'empadronamiento' && !draft.empadronamiento_requerido) {
            return accumulator
        }

        if (validationErrors[key]) {
            accumulator[key] = validationErrors[key]
        }
        return accumulator
    }, {})

    if (step === 3) {
        Object.entries(validationErrors).forEach(([key, value]) => {
            if (key.startsWith('conviviente_')) {
                selectedErrors[key] = value
            }
        })
    }

    return selectedErrors
}

function getStepBlockingMessage(step, draft, stepErrors) {
    if (step === 1) return 'Completa correctamente los datos personales antes de continuar.'
    if (step === 2) return 'Revisa los datos bancarios, consulta los estatutos y acepta los textos obligatorios antes de continuar.'
    if (step === 3) return 'Completa todos los convivientes indicados y confirma la declaración obligatoria antes de continuar.'
    if (step === 4) {
        if (stepErrors.empadronamiento && draft.empadronamiento_requerido) {
            return 'Debes subir el DNI y el empadronamiento requerido antes de pasar a la firma.'
        }
        return 'Debes subir ambos lados del DNI antes de pasar a la firma.'
    }
    return 'Revisa los datos del paso actual antes de continuar.'
}

export default function AssociationEnrollmentPage({ nonce, tutorialMode = false }) {
    const router = useRouter()
    const signaturePadRef = useRef(null)
    const autosaveTimerRef = useRef(null)
    const autoFirmaInFlightRef = useRef(false)
    const autoPreviewRequestKeyRef = useRef('')
    const lastSavedSnapshotRef = useRef('')
    const draftRef = useRef(createEmptyAssociationRequest())
    const currentSnapshotRef = useRef('')
    const { user, profile, loading: authLoading } = useAuth()

    const [draft, setDraft] = useState(createEmptyAssociationRequest())
    const [requests, setRequests] = useState([])
    const [loadingPage, setLoadingPage] = useState(true)
    const [saving, setSaving] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(null)
    const [inlineNotice, setInlineNotice] = useState(null)
    const [previewNotice, setPreviewNotice] = useState(null)
    const [screenSignatureNotice, setScreenSignatureNotice] = useState(null)
    const [autoFirmaNotice, setAutoFirmaNotice] = useState(null)
    const [previewUrl, setPreviewUrl] = useState('')
    const [previewLoading, setPreviewLoading] = useState(false)
    const [otpCode, setOtpCode] = useState('')
    const [debugOtp, setDebugOtp] = useState('')
    const [otpCooldownRemaining, setOtpCooldownRemaining] = useState(0)
    const [signatureFieldErrors, setSignatureFieldErrors] = useState({})
    const [autoFirmaScriptReady, setAutoFirmaScriptReady] = useState(false)
    const [mobilePreviewOpening, setMobilePreviewOpening] = useState(false)

    useEffect(() => {
        if (authLoading) return

        if (!user) {
            router.replace(getLoginRedirectUrl(getCurrentAppPath()))
            return
        }

        let cancelled = false

        async function loadRequests() {
            try {
                setLoadingPage(true)
                const response = await fetchAssociationRequests()
                if (cancelled) return
                const nextDraft = mergeStoredAdultDeclaration(buildDraftFromServer(response.activeRequest, user, profile), user.id)
                setDraft(nextDraft)
                setRequests(response.requests || [])
                lastSavedSnapshotRef.current = createDraftSnapshot(nextDraft)
                if (response.activeRequest?.pdf_preview_path) {
                    setPreviewUrl(getAssociationDownloadUrl(response.activeRequest.id, 'preview'))
                }
            } catch (loadError) {
                if (!cancelled) {
                    setError(loadError.message || 'No se pudo cargar tu inscripción')
                }
            } finally {
                if (!cancelled) {
                    setLoadingPage(false)
                }
            }
        }

        loadRequests()

        return () => {
            cancelled = true
        }
    }, [authLoading, user, profile, router])

    useEffect(() => {
        if (loadingPage || typeof window === 'undefined' || !user?.id) return

        window.localStorage.setItem(
            getAdultDeclarationStorageKey(user.id),
            draft.acepta_convivientes_mayores_edad ? 'true' : 'false'
        )
    }, [draft.acepta_convivientes_mayores_edad, loadingPage, user?.id])

    const isLocked = Boolean(draft.locked_at || draft.submitted_at)
    const snapshot = useMemo(() => createDraftSnapshot(draft), [draft])
    const currentStep = draft.current_step || 1
    const validationErrors = useMemo(() => validateAssociationDraft(draft, {
        requireDocuments: true
    }), [draft])
    const currentStepErrors = useMemo(() => getStepValidationErrors(currentStep, draft, validationErrors), [currentStep, draft, validationErrors])
    const documentsByType = useMemo(() => getDocumentsByType(draft.documentos), [draft.documentos])

    useEffect(() => {
        draftRef.current = draft
        currentSnapshotRef.current = snapshot
    }, [draft, snapshot])

    useEffect(() => {
        setOtpCooldownRemaining(getOtpResendRemainingSeconds(draft?.firma_otp_sent_at))
    }, [draft?.firma_otp_sent_at])

    useEffect(() => {
        if (otpCooldownRemaining <= 0) return undefined

        const timer = window.setInterval(() => {
            setOtpCooldownRemaining((current) => Math.max(0, current - 1))
        }, 1000)

        return () => window.clearInterval(timer)
    }, [otpCooldownRemaining])

    useEffect(() => {
        if (!autoFirmaScriptReady) return
        disableAutoFirmaDialogs()
    }, [autoFirmaScriptReady])

    useEffect(() => {
        if (currentStep !== 5 || isLocked || !user || previewUrl || previewLoading) {
            return undefined
        }

        if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
            return undefined
        }

        if (Object.keys(validationErrors).length > 0) {
            return undefined
        }

        const previewRequestKey = `${draft.id || 'new'}:${snapshot}`
        if (autoPreviewRequestKeyRef.current === previewRequestKey) {
            return undefined
        }

        autoPreviewRequestKeyRef.current = previewRequestKey

        let cancelled = false

        async function preparePreview() {
            try {
                setPreviewLoading(true)
                await ensurePreviewReady()
            } catch (previewError) {
                if (!cancelled) {
                    setPreviewNotice({
                        type: 'error',
                        message: previewError.message || 'No se pudo generar la vista previa de la solicitud.'
                    })
                }
            } finally {
                setPreviewLoading(false)
            }
        }

        preparePreview()

        return () => {
            cancelled = true
        }
        // La generación automática de preview se dispara una sola vez por snapshot de borrador.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentStep, isLocked, user, previewUrl, previewLoading, validationErrors])

    function showInlineNotice(type, message, step = currentStep) {
        setInlineNotice({ type, message, step })
    }

    function clearInlineNotice() {
        setInlineNotice(null)
    }

    function clearSignatureNotices() {
        setPreviewNotice(null)
        setScreenSignatureNotice(null)
        setAutoFirmaNotice(null)
    }

    useEffect(() => {
        if (!user || loadingPage || isLocked) return
        if (snapshot === lastSavedSnapshotRef.current) return

        clearTimeout(autosaveTimerRef.current)
        const outgoingSnapshot = snapshot
        const outgoingDraft = draft
        autosaveTimerRef.current = setTimeout(async () => {
            try {
                setSaving(true)
                const response = await saveAssociationDraft(outgoingDraft)
                const nextDraft = mergeStoredAdultDeclaration(buildDraftFromServer(response.request, user, profile), user.id)
                if (currentSnapshotRef.current !== outgoingSnapshot) {
                    return
                }
                lastSavedSnapshotRef.current = createDraftSnapshot(nextDraft)
                setDraft(nextDraft)
            } catch (saveError) {
                setError(saveError.message || 'No se pudo guardar el borrador')
            } finally {
                setSaving(false)
            }
        }, 900)

        return () => clearTimeout(autosaveTimerRef.current)
    }, [draft, snapshot, user, profile, loadingPage, isLocked])

    async function persistCurrentDraft(overrides = null) {
        clearTimeout(autosaveTimerRef.current)
        const outgoingDraft = overrides
            ? { ...draftRef.current, ...overrides }
            : draftRef.current
        const outgoingSnapshot = createDraftSnapshot(outgoingDraft)
        try {
            setSaving(true)
            const response = await saveAssociationDraft(outgoingDraft)
            const nextDraft = mergeStoredAdultDeclaration(buildDraftFromServer(response.request, user, profile), user.id)
            lastSavedSnapshotRef.current = createDraftSnapshot(nextDraft)
            if (currentSnapshotRef.current === outgoingSnapshot) {
                setDraft(nextDraft)
            }
            return nextDraft
        } finally {
            setSaving(false)
        }
    }

    async function ensureDraftPersisted() {
        const currentDraft = draftRef.current
        const currentSnapshot = createDraftSnapshot(currentDraft)

        if (currentDraft.id && currentSnapshot === lastSavedSnapshotRef.current) {
            return currentDraft.id
        }

        const nextDraft = await persistCurrentDraft()
        return nextDraft.id
    }

    function updateField(field, value, options = {}) {
        const { refreshPreview = true } = options

        if (refreshPreview) {
            setPreviewUrl('')
            autoPreviewRequestKeyRef.current = ''
        }

        setDraft((prev) => ({
            ...prev,
            [field]: value
        }))
    }

    function setConvivienteCount(nextCount) {
        const safeCount = Math.max(0, Number(nextCount) || 0)
        setPreviewUrl('')
        autoPreviewRequestKeyRef.current = ''
        setDraft((prev) => {
            const current = Array.isArray(prev.convivientes) ? [...prev.convivientes] : []
            const next = Array.from({ length: safeCount }, (_, index) => current[index] || { ...ASSOCIATION_DEFAULT_CONVIVIENTE })

            return {
                ...prev,
                convivientes_count: safeCount,
                convivientes: next
            }
        })
    }

    function updateConviviente(index, field, value) {
        setPreviewUrl('')
        autoPreviewRequestKeyRef.current = ''
        setDraft((prev) => ({
            ...prev,
            convivientes: prev.convivientes.map((item, itemIndex) => (
                itemIndex === index
                    ? { ...item, [field]: value }
                    : item
            ))
        }))
    }

    async function navigateToStep(nextStep) {
        const safeStep = Math.min(5, Math.max(1, Number(nextStep) || 1))

        if (isLocked) return

        if (safeStep <= currentStep) {
            clearInlineNotice()
            setDraft((prev) => ({
                ...prev,
                current_step: safeStep
            }))
            return
        }

        // Revalidamos TODOS los pasos anteriores al destino, no sólo los
        // posteriores al actual. Si un borrador antiguo se rellenó bajo
        // reglas anteriores (p. ej. antes de añadirse un campo obligatorio
        // como acepta_convivientes_mayores_edad), tener current_step elevado
        // no garantiza que los pasos previos sigan siendo válidos hoy.
        for (let step = 1; step < safeStep; step += 1) {
            const stepErrors = getStepValidationErrors(step, draft, validationErrors)
            if (Object.keys(stepErrors).length > 0) {
                showInlineNotice('error', getStepBlockingMessage(step, draft, stepErrors), step)
                setDraft((prev) => ({
                    ...prev,
                    current_step: step
                }))
                return
            }
        }

        if (safeStep === 5) {
            try {
                await persistCurrentDraft({ current_step: safeStep })
            } catch (persistError) {
                showInlineNotice('error', persistError.message || 'No se pudo preparar el paso de firma.', 4)
                return
            }
        }

        setError(null)
        clearInlineNotice()
        setDraft((prev) => ({
            ...prev,
            current_step: safeStep
        }))
    }

    async function handleUploadDocument(tipo, event) {
        const file = event.target.files?.[0]
        if (!file) return

        try {
            setError(null)
            setSuccess(null)
            clearInlineNotice()
            clearSignatureNotices()
            const requestId = await ensureDraftPersisted()
            const response = await uploadAssociationDocument(requestId, tipo, file)
            const nextDraft = mergeStoredAdultDeclaration(buildDraftFromServer(response.request, user, profile), user.id)
            setPreviewUrl('')
            autoPreviewRequestKeyRef.current = ''
            setDraft(nextDraft)
            setRequests((prev) => [response.request, ...prev.filter((item) => item.id !== response.request.id)])
            lastSavedSnapshotRef.current = createDraftSnapshot(nextDraft)
            showInlineNotice('success', 'Documento subido correctamente.', 4)
        } catch (uploadError) {
            showInlineNotice('error', uploadError.message || 'No se pudo subir el documento', 4)
        } finally {
            event.target.value = ''
        }
    }

    async function handleDeleteDocument(documentId) {
        try {
            setError(null)
            setSuccess(null)
            clearInlineNotice()
            clearSignatureNotices()
            const requestId = await ensureDraftPersisted()
            const response = await deleteAssociationDocument(requestId, documentId)
            const nextDraft = mergeStoredAdultDeclaration(buildDraftFromServer(response.request, user, profile), user.id)
            setPreviewUrl('')
            autoPreviewRequestKeyRef.current = ''
            setDraft(nextDraft)
            setRequests((prev) => [response.request, ...prev.filter((item) => item.id !== response.request.id)])
            lastSavedSnapshotRef.current = createDraftSnapshot(nextDraft)
            showInlineNotice('success', 'Documento eliminado correctamente.', 4)
        } catch (deleteError) {
            showInlineNotice('error', deleteError.message || 'No se pudo eliminar el documento', 4)
        }
    }

    async function ensurePreviewReady(forceRegenerate = false) {
        const requestId = await ensureDraftPersisted()

        if (previewUrl && !forceRegenerate) {
            return {
                requestId,
                previewHref: resolveBrowserUrl(previewUrl)
            }
        }

        const response = await generateAssociationPreview(requestId, {
            aceptaConvivientesMayoresEdad: draftRef.current?.acepta_convivientes_mayores_edad
        })
        const nextPreviewUrl = resolveBrowserUrl(response.previewUrl)
        setPreviewUrl(nextPreviewUrl)
        setDraft((prev) => ({
            ...prev,
            id: requestId,
            current_step: 5,
            estado: 'firma_pendiente'
        }))

        return {
            requestId,
            previewHref: nextPreviewUrl
        }
    }

    async function handleRefreshPreview() {
        try {
            setError(null)
            setSuccess(null)
            clearInlineNotice()
            clearSignatureNotices()
            setPreviewLoading(true)
            await ensurePreviewReady(true)
            autoPreviewRequestKeyRef.current = `${draftRef.current?.id || 'new'}:${createDraftSnapshot(draftRef.current)}`
            setPreviewNotice({ type: 'success', message: 'Vista previa actualizada.' })
        } catch (previewError) {
            if (handleSubmissionReadinessError(previewError, setPreviewNotice, 'No se pudo actualizar la vista previa.')) {
                return
            }
            setPreviewNotice({ type: 'error', message: previewError.message || 'No se pudo actualizar la vista previa.' })
        } finally {
            setPreviewLoading(false)
        }
    }

    async function handleOpenMobilePreview() {
        try {
            setError(null)
            setSuccess(null)
            clearInlineNotice()
            setScreenSignatureNotice(null)
            setAutoFirmaNotice(null)
            setPreviewNotice(null)
            setMobilePreviewOpening(true)
            const { previewHref } = await ensurePreviewReady()
            const previewWindow = window.open(previewHref, '_blank')
            if (!previewWindow) {
                throw new Error('El navegador ha bloqueado la nueva pestaña. Permite ventanas emergentes para abrir la vista previa.')
            }
        } catch (previewError) {
            if (handleSubmissionReadinessError(previewError, setPreviewNotice, 'No se pudo abrir la vista previa del documento.')) {
                return
            }
            setPreviewNotice({
                type: 'error',
                message: previewError.message || 'No se pudo abrir la vista previa del documento.'
            })
        } finally {
            setMobilePreviewOpening(false)
        }
    }

    function handleSubmissionReadinessError(error, fallbackNoticeSetter, fallbackMessage) {
        const failingStep = Number(error?.firstFailingStep) || null
        if (error?.code === 'ASSOCIATION_NOT_READY_FOR_SUBMISSION' && failingStep) {
            // Volvemos al paso problemático y mostramos el aviso allí para que
            // el usuario pueda corregirlo sin tener que adivinar dónde está
            // el campo pendiente.
            setDraft((prev) => ({
                ...prev,
                current_step: failingStep
            }))
            showInlineNotice('error', error.message || fallbackMessage, failingStep)
            // Limpiamos el aviso del paso de firma para evitar duplicidad
            // visual cuando ya hemos avisado en el paso correcto.
            fallbackNoticeSetter(null)
            return true
        }
        return false
    }

    async function handleSendOtp() {
        try {
            setError(null)
            setSuccess(null)
            clearInlineNotice()
            setPreviewNotice(null)
            setAutoFirmaNotice(null)
            setScreenSignatureNotice(null)
            setSignatureFieldErrors((prev) => ({ ...prev, otpCode: '' }))
            const requestId = await ensureDraftPersisted()
            await ensurePreviewReady()
            const response = await sendAssociationOtp(requestId, {
                aceptaConvivientesMayoresEdad: draftRef.current?.acepta_convivientes_mayores_edad
            })
            setDebugOtp(response.debugOtp || '')
            const sentAt = response.sentAt || new Date().toISOString()
            setOtpCooldownRemaining(getOtpResendRemainingSeconds(sentAt))
            setDraft((prev) => ({
                ...prev,
                firma_otp_sent_at: sentAt
            }))
            setScreenSignatureNotice({ type: 'success', message: 'Código enviado. Revisa tu correo.' })
        } catch (otpError) {
            if (handleSubmissionReadinessError(otpError, setScreenSignatureNotice, 'No se pudo enviar el código')) {
                return
            }
            setScreenSignatureNotice({ type: 'error', message: otpError.message || 'No se pudo enviar el código' })
        }
    }

    async function handleSubmitScreenSignature() {
        try {
            setError(null)
            setSuccess(null)
            clearInlineNotice()
            setPreviewNotice(null)
            setAutoFirmaNotice(null)
            setScreenSignatureNotice(null)
            setSignatureFieldErrors({})

            if (!signaturePadRef.current || signaturePadRef.current.isEmpty()) {
                throw new Error('Dibuja tu firma antes de continuar')
            }

            if (!String(otpCode || '').trim()) {
                setSignatureFieldErrors({ otpCode: 'Indica el código antes de firmar' })
                return
            }

            const requestId = await ensureDraftPersisted()
            setSubmitting(true)
            const response = await submitAssociationScreenSignature(requestId, {
                otpCode,
                signatureDataUrl: signaturePadRef.current.toDataURL(),
                aceptaConvivientesMayoresEdad: draftRef.current?.acepta_convivientes_mayores_edad
            })
            const nextDraft = mergeStoredAdultDeclaration(buildDraftFromServer(response.request, user, profile), user.id)
            setDraft(nextDraft)
            lastSavedSnapshotRef.current = createDraftSnapshot(nextDraft)
            setScreenSignatureNotice({ type: 'success', message: 'Solicitud enviada correctamente.' })
            setRequests((prev) => [response.request, ...prev.filter((item) => item.id !== response.request.id)])
        } catch (submitError) {
            if (handleSubmissionReadinessError(submitError, setScreenSignatureNotice, 'No se pudo completar la firma')) {
                return
            }
            if (/(otp|c[oó]digo)/i.test(submitError.message || '')) {
                setSignatureFieldErrors({ otpCode: submitError.message || 'El código no es correcto' })
            } else {
                setScreenSignatureNotice({ type: 'error', message: submitError.message || 'No se pudo completar la firma' })
            }
        } finally {
            setSubmitting(false)
        }
    }

    async function handleSubmitAutoFirma() {
        async function signWithClient(autoScript, previewPdfBase64, extraParams, requestId) {
            const isMobile = (
                (typeof autoScript.isAndroid === 'function' && autoScript.isAndroid())
                || (typeof autoScript.isIOS === 'function' && autoScript.isIOS())
            )
            const timeoutMs = isMobile ? 25000 : 45000

            return new Promise((resolve, reject) => {
                let settled = false
                let timer = 0
                const finish = (handler) => {
                    if (settled) return
                    settled = true
                    window.clearTimeout(timer)
                    cleanupAutoFirmaOverlay()
                    handler()
                }

                timer = window.setTimeout(() => {
                    finish(() => reject(new Error('AutoFirma no ha respondido a tiempo. Acepta la apertura del cliente en el navegador nada más aparezca el aviso y vuelve a intentarlo.')))
                }, timeoutMs)

                autoScript.sign(
                    previewPdfBase64,
                    'SHA256withRSA',
                    'PAdES',
                    extraParams,
                    async (signedPdfBase64, certificateBase64, extraInfo) => {
                        if (settled) return
                        try {
                            const signedResponse = await submitAssociationAutoFirmaSignature(requestId, {
                                signatureSource: 'autofirma_web',
                                signedPdfBase64: normalizeBase64Binary(signedPdfBase64),
                                certificateBase64: normalizeBase64Binary(certificateBase64),
                                extraInfo,
                                aceptaConvivientesMayoresEdad: draftRef.current?.acepta_convivientes_mayores_edad
                            })
                            finish(() => resolve(signedResponse))
                        } catch (submitError) {
                            finish(() => reject(submitError))
                        }
                    },
                    (errorType, errorMessage) => {
                        finish(() => reject(new Error(normalizeAutoFirmaErrorMessage(errorType, errorMessage))))
                    }
                )
            })
        }

        try {
            if (autoFirmaInFlightRef.current) {
                return
            }

            autoFirmaInFlightRef.current = true
            setSubmitting(true)
            setError(null)
            setSuccess(null)
            clearInlineNotice()
            setPreviewNotice(null)
            setScreenSignatureNotice(null)
            setAutoFirmaNotice(null)
            disableAutoFirmaDialogs()
            cleanupAutoFirmaOverlay()

            if (typeof window === 'undefined' || !window.AutoScript || !autoFirmaScriptReady) {
                throw new Error('No se ha cargado AutoFirma en la página. Recarga e inténtalo de nuevo.')
            }

            const autoScript = window.AutoScript
            if (typeof autoScript.sign !== 'function') {
                throw new Error('El cliente AutoFirma no está disponible en esta página.')
            }

            if (typeof autoScript.setForceWSMode === 'function') {
                autoScript.setForceWSMode(true)
            }

            if (typeof autoScript.setAppName === 'function') {
                autoScript.setAppName('brillanteseguro.es')
            }

            if (typeof autoScript.setServlets === 'function') {
                autoScript.setServlets(
                    `${window.location.origin}/afirma-signature-storage/StorageService/`,
                    `${window.location.origin}/afirma-signature-retriever/RetrieveService/`
                )
            }

            if (typeof autoScript.cargarAppAfirma === 'function') {
                autoScript.cargarAppAfirma(window.location.origin, null)
            }

            const { requestId, previewHref } = await ensurePreviewReady(true)
            const previewResponse = await fetch(previewHref, {
                credentials: 'same-origin',
                cache: 'no-store'
            })

            if (!previewResponse.ok) {
                throw new Error('No se pudo preparar la solicitud para firmarla con AutoFirma')
            }

            const previewPdfBase64 = arrayBufferToBase64(await previewResponse.arrayBuffer())
            const extraParams = [
                'signatureProductionCity=Córdoba',
                'signReason=Solicitud de ingreso en la Asociación de Vecinos El Brillante',
                `signerContact=${draft.correo_electronico || LEGAL_OWNER.email}`
            ].join('\n')

            const response = await signWithClient(autoScript, previewPdfBase64, extraParams, requestId)

            const nextDraft = mergeStoredAdultDeclaration(buildDraftFromServer(response.request, user, profile), user.id)
            setDraft(nextDraft)
            lastSavedSnapshotRef.current = createDraftSnapshot(nextDraft)
            setRequests((prev) => [response.request, ...prev.filter((item) => item.id !== response.request.id)])
            setAutoFirmaNotice({ type: 'success', message: 'Solicitud firmada y enviada correctamente.' })
        } catch (submitError) {
            cleanupAutoFirmaOverlay()
            if (handleSubmissionReadinessError(submitError, setAutoFirmaNotice, 'No se pudo completar la firma con AutoFirma')) {
                return
            }
            setAutoFirmaNotice({
                type: 'error',
                message: normalizeAutoFirmaErrorMessage('', submitError.message || 'No se pudo completar la firma con AutoFirma')
            })
        } finally {
            cleanupAutoFirmaOverlay()
            setSubmitting(false)
            autoFirmaInFlightRef.current = false
        }
    }

    if (authLoading || loadingPage) {
        return <div className="min-h-screen flex items-center justify-center bg-dark-950"><Spinner size="xl" /></div>
    }

    return (
        <div className="page-container">
            <Script
                src="/vendor/autoscript.js"
                strategy="afterInteractive"
                nonce={nonce}
                onReady={() => setAutoFirmaScriptReady(true)}
            />

            <Header />

            <main className="page-content space-y-6">
                <section className="card">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div>
                            <h1 className="text-3xl font-bold text-dark-100">Inscripción en la asociación</h1>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <div className={`rounded-full px-4 py-2 text-sm ${getAssociationStatusTone(draft.estado || 'borrador') === 'success' ? 'bg-success-500/15 text-success-300' : getAssociationStatusTone(draft.estado || 'borrador') === 'warning' ? 'bg-warning-500/15 text-warning-300' : 'bg-primary-500/15 text-primary-200'}`}>
                                {ASSOCIATION_REQUEST_STATE_LABELS[draft.estado || 'borrador']}
                            </div>
                            {saving && <span className="text-sm text-dark-400">Guardando…</span>}
                        </div>
                    </div>
                </section>

                {error && <Alert type="error" onClose={() => setError(null)}>{error}</Alert>}
                {success && <Alert type="success" onClose={() => setSuccess(null)}>{success}</Alert>}

                <section className="grid gap-3 md:grid-cols-5">
                    {ASSOCIATION_REQUEST_STEPS.map((step) => (
                        <button key={step.id} type="button" onClick={() => navigateToStep(step.id)} className="text-left">
                            <StepBadge step={step} active={currentStep === step.id && !isLocked} completed={currentStep > step.id || isLocked} />
                        </button>
                    ))}
                </section>

                <section className="card space-y-6">
                    <StepIntro step={currentStep} />
                    <StepContextText step={currentStep} />
                    {inlineNotice?.step === currentStep && (
                        <Alert type={inlineNotice.type} onClose={() => setInlineNotice(null)}>
                            {inlineNotice.message}
                        </Alert>
                    )}

                    {currentStep === 1 && (
                        <div className="grid gap-4 md:grid-cols-2">
                            <Input
                                label="Nombre y apellidos"
                                value={draft.nombre_completo}
                                onChange={(event) => updateField('nombre_completo', event.target.value)}
                                disabled={isLocked}
                                error={currentStepErrors.nombre_completo}
                                hint="Debe incluir al menos tres palabras para identificar el nombre completo."
                            />
                            <Input label="DNI/NIF" value={draft.dni_nif} onChange={(event) => updateField('dni_nif', event.target.value)} disabled={isLocked} error={currentStepErrors.dni_nif} />
                            <Input label="Dirección completa" value={draft.domicilio} onChange={(event) => updateField('domicilio', event.target.value)} disabled={isLocked} error={currentStepErrors.domicilio} />
                            <Input label="Código postal" value={draft.codigo_postal} onChange={(event) => updateField('codigo_postal', event.target.value)} disabled={isLocked} error={currentStepErrors.codigo_postal} />
                            <Input label="Localidad" value={draft.localidad} onChange={(event) => updateField('localidad', event.target.value)} disabled={isLocked} error={currentStepErrors.localidad} />
                            <Input label="Teléfono" value={draft.telefono_principal} onChange={(event) => updateField('telefono_principal', event.target.value)} disabled={isLocked} error={currentStepErrors.telefono_principal} />
                            <Input label="Email de la cuenta" value={draft.correo_electronico} disabled hint="Se usa el email autenticado y confirmado de tu cuenta." error={currentStepErrors.correo_electronico} />
                        </div>
                    )}

                    {currentStep === 2 && (
                        <div className="space-y-4">
                            <div className="grid gap-4 md:grid-cols-2">
                                <Input label="Entidad bancaria" value={draft.entidad_bancaria} onChange={(event) => updateField('entidad_bancaria', event.target.value)} disabled={isLocked} error={currentStepErrors.entidad_bancaria} />
                                <Input label="IBAN" value={draft.iban} onChange={(event) => updateField('iban', event.target.value)} disabled={isLocked} error={currentStepErrors.iban} />
                            </div>

                            <Textarea label="Observaciones adicionales" value={draft.observaciones} onChange={(event) => updateField('observaciones', event.target.value)} disabled={isLocked} rows={4} />

                            <div className="rounded-2xl border border-white/10 bg-dark-950/45 p-4">
                                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                    <div>
                                        <h3 className="text-base font-semibold text-dark-100">Estatutos de la asociación</h3>
                                        <p className="mt-2 text-sm leading-6 text-dark-300">
                                            Debes leer los estatutos antes de continuar con la firma de la solicitud.
                                        </p>
                                    </div>
                                    <a
                                        href={ASSOCIATION_STATUTES_PDF_URL}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="btn-secondary text-sm"
                                    >
                                        Abrir estatutos
                                    </a>
                                </div>
                                <div className="mt-4 hidden overflow-hidden rounded-2xl border border-white/10 bg-white lg:block">
                                    <iframe
                                        src={`${ASSOCIATION_STATUTES_PDF_URL}#toolbar=1&navpanes=0`}
                                        title="Estatutos de la Asociación de Vecinos El Brillante"
                                        className="h-[520px] w-full"
                                    />
                                </div>
                                <p className="mt-3 text-xs leading-5 text-dark-500">
                                    Puedes abrir los estatutos en una pestaña aparte y volver al formulario en cualquier momento.
                                </p>
                            </div>

                            <div className="space-y-3 rounded-2xl border border-white/10 bg-dark-900/30 p-4">
                                <Checkbox
                                    label="He leído y acepto los estatutos de la asociación"
                                    checked={draft.acepta_estatutos}
                                    onChange={(event) => updateField('acepta_estatutos', event.target.checked)}
                                    error={currentStepErrors.acepta_estatutos}
                                />
                                <Checkbox
                                    label="He leído y acepto la política de protección de datos"
                                    checked={draft.acepta_proteccion_datos}
                                    onChange={(event) => updateField('acepta_proteccion_datos', event.target.checked)}
                                    error={currentStepErrors.acepta_proteccion_datos}
                                />
                                <Checkbox label="Autorizo el envío de comunicaciones por correo electrónico o mensajería instantánea" checked={draft.acepta_comunicaciones} onChange={(event) => updateField('acepta_comunicaciones', event.target.checked)} />
                                <Checkbox label="Autorizo el uso de imágenes tomadas en actividades de la asociación con fines informativos y divulgativos (web, redes sociales, cartelería)" checked={draft.acepta_imagenes} onChange={(event) => updateField('acepta_imagenes', event.target.checked)} />
                            </div>
                        </div>
                    )}

                    {currentStep === 3 && (
                        <div className="space-y-4">
                            <Input
                                label="Número de convivientes a incluir"
                                type="number"
                                min="0"
                                max="50"
                                inputMode="numeric"
                                value={String(draft.convivientes_count || 0)}
                                onChange={(event) => setConvivienteCount(event.target.value)}
                                disabled={isLocked}
                                error={currentStepErrors.convivientes_count}
                                hint="Indica solo personas adicionales al titular. Si quieres añadir únicamente a tu pareja, escribe 1."
                            />

                            <div className="space-y-4">
                                {draft.convivientes.map((item, index) => (
                                    <div key={index} className="rounded-2xl border border-white/10 bg-dark-900/35 p-4">
                                        <p className="mb-3 text-sm font-semibold text-dark-200">Conviviente {index + 1}</p>
                                        <div className="grid gap-4 md:grid-cols-2">
                                            <Input
                                                label="Nombre completo"
                                                value={item.nombre_completo}
                                                onChange={(event) => updateConviviente(index, 'nombre_completo', event.target.value)}
                                                disabled={isLocked}
                                                error={currentStepErrors[`conviviente_${index}_nombre_completo`]}
                                            />
                                            <Input
                                                label="DNI/NIE/NIF"
                                                value={item.dni_nif || ''}
                                                onChange={(event) => updateConviviente(index, 'dni_nif', event.target.value)}
                                                disabled={isLocked}
                                                error={currentStepErrors[`conviviente_${index}_dni_nif`]}
                                            />
                                            <Input
                                                label="Relación"
                                                value={item.relacion}
                                                onChange={(event) => updateConviviente(index, 'relacion', event.target.value)}
                                                disabled={isLocked}
                                                placeholder="Ej.: cónyuge, hijo, madre..."
                                                error={currentStepErrors[`conviviente_${index}_relacion`]}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="rounded-2xl border border-white/10 bg-dark-900/30 p-4">
                                <Checkbox
                                    className="items-start"
                                    label={(
                                        <span className="text-base font-bold leading-6 text-dark-50 md:text-lg">
                                            Declaro que, en caso de incluir convivientes en esta solicitud, todas las personas convivientes declaradas son mayores de edad.
                                        </span>
                                    )}
                                    checked={draft.acepta_convivientes_mayores_edad}
                                    onChange={(event) => updateField('acepta_convivientes_mayores_edad', event.target.checked)}
                                    disabled={isLocked}
                                    error={currentStepErrors.acepta_convivientes_mayores_edad}
                                />
                                <p className="mt-2 text-xs leading-5 text-dark-500">
                                    Esta declaración es obligatoria para continuar con la inscripción.
                                </p>
                            </div>
                        </div>
                    )}

                    {currentStep === 4 && (
                        <div className="space-y-4">
                            <div className="rounded-2xl border border-white/10 bg-dark-900/30 p-4">
                                <Checkbox
                                    label="Debo aportar empadronamiento porque el domicilio acreditado no coincide"
                                    checked={draft.empadronamiento_requerido}
                                    onChange={(event) => updateField('empadronamiento_requerido', event.target.checked)}
                                    disabled={isLocked}
                                />
                                <p className="mt-2 text-xs leading-5 text-dark-500">
                                    Si lo marcas, se habilitará la subida del documento de empadronamiento en este mismo paso.
                                </p>
                            </div>

                            <div className="grid gap-4 md:grid-cols-3">
                                {[
                                    { tipo: 'dni_anverso', label: 'DNI anverso', required: true },
                                    { tipo: 'dni_reverso', label: 'DNI reverso', required: true },
                                    { tipo: 'empadronamiento', label: 'Empadronamiento', required: draft.empadronamiento_requerido, enabled: draft.empadronamiento_requerido }
                                ].map((item) => {
                                    const currentDocument = documentsByType[item.tipo]
                                    const isEmpadronamientoCard = item.tipo === 'empadronamiento'
                                    const isUploadEnabled = !isEmpadronamientoCard || draft.empadronamiento_requerido

                                    return (
                                        <div key={item.tipo} className="rounded-2xl border border-dashed border-white/10 bg-dark-900/30 p-4">
                                            <p className="font-medium text-dark-100">{item.label}</p>
                                            <p className="mt-2 text-xs leading-5 text-dark-500">{getAssociationUploadRuleLabel(item.tipo)}</p>
                                            {currentDocument ? (
                                                <div className="mt-4 rounded-2xl border border-white/10 bg-dark-950/45 p-3">
                                                    <p className="text-sm font-medium text-dark-100">{currentDocument.filename}</p>
                                                    {!isLocked && (
                                                        <p className="mt-2 text-xs leading-5 text-dark-400">
                                                            Para subir otro archivo de esta parte del documento, primero debes eliminar el actual.
                                                        </p>
                                                    )}
                                                    <div className="mt-3 flex flex-wrap gap-2">
                                                        {draft.id && (
                                                            <DownloadLink
                                                                href={getAssociationDownloadUrl(draft.id, 'document', { documentId: currentDocument.id })}
                                                                label="Ver documento"
                                                            />
                                                        )}
                                                        {!isLocked && (
                                                            <button type="button" className="btn-secondary text-sm" onClick={() => handleDeleteDocument(currentDocument.id)}>
                                                                Eliminar
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            ) : isUploadEnabled ? (
                                                <input
                                                    type="file"
                                                    accept={getAssociationUploadAccept(item.tipo)}
                                                    className="mt-4 block w-full text-sm text-dark-300"
                                                    onChange={(event) => handleUploadDocument(item.tipo, event)}
                                                    disabled={isLocked}
                                                />
                                            ) : (
                                                <p className="mt-4 text-sm text-dark-500">
                                                    Marca la casilla superior para habilitar este documento.
                                                </p>
                                            )}

                                            {currentStepErrors[item.tipo] && (
                                                <p className="mt-3 text-sm text-danger-300">{currentStepErrors[item.tipo]}</p>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    )}

                    {currentStep === 5 && (
                        <div className="space-y-6">
                            {!isLocked && (
                                <div className="rounded-3xl border border-white/10 bg-dark-900/30 p-5">
                                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                        <div>
                                            <h2 className="text-xl font-semibold text-dark-100">Vista previa de la solicitud</h2>
                                            <p className="mt-2 text-sm text-dark-400">
                                                Revisa en la propia web los datos que se incorporarán al PDF antes de firmar y enviar.
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap gap-3">
                                            <button
                                                type="button"
                                                className="btn-secondary hidden md:inline-flex"
                                                onClick={handleRefreshPreview}
                                                disabled={previewLoading || submitting}
                                            >
                                                {previewLoading ? 'Actualizando…' : 'Actualizar vista previa'}
                                            </button>
                                            <button
                                                type="button"
                                                className="btn-secondary md:hidden"
                                                onClick={handleOpenMobilePreview}
                                                disabled={submitting || mobilePreviewOpening || !draft.id}
                                            >
                                                {!draft.id ? 'Guardando solicitud…' : mobilePreviewOpening ? 'Abriendo vista previa…' : 'Visualizar vista previa'}
                                            </button>
                                        </div>
                                    </div>

                                        {previewNotice && (
                                            <Alert type={previewNotice.type} className="mt-4" onClose={() => setPreviewNotice(null)}>
                                                {previewNotice.message}
                                            </Alert>
                                        )}

                                    <div className="mt-5 hidden overflow-hidden rounded-2xl border border-white/10 bg-white md:block">
                                            {previewLoading ? (
                                                <div className="flex min-h-[26rem] items-center justify-center bg-dark-950/95">
                                                    <div className="flex items-center gap-3 text-dark-200">
                                                        <Spinner size="md" />
                                                        <span>Generando vista previa…</span>
                                                    </div>
                                                </div>
                                            ) : previewUrl ? (
                                                <iframe
                                                    key={previewUrl}
                                                    title="Vista previa de la solicitud"
                                                    src={`${previewUrl}#toolbar=0&navpanes=0&statusbar=0&view=FitH`}
                                                    className="h-[42rem] w-full bg-white"
                                                />
                                            ) : (
                                                <div className="flex min-h-[26rem] items-center justify-center bg-dark-950/95 px-6 text-center text-dark-300">
                                                    La vista previa se generará automáticamente al preparar la firma.
                                                </div>
                                            )}
                                    </div>
                                </div>
                            )}

                            {!isLocked && (
                                <>
                                    <div className="rounded-3xl border border-white/10 bg-dark-900/30 p-5">
                                        <p className="input-label">Método de firma</p>
                                        <div className="grid gap-3 md:grid-cols-2">
                                            {SIGNATURE_METHOD_OPTIONS.map((option) => {
                                                const isSelected = draft.firma_metodo === option.value

                                                return (
                                                    <button
                                                        key={option.value}
                                                        type="button"
                                                        onClick={() => {
                                                            clearSignatureNotices()
                                                            updateField('firma_metodo', option.value, { refreshPreview: false })
                                                        }}
                                                        className={`rounded-2xl border px-4 py-4 text-left transition-colors ${
                                                            isSelected
                                                                ? 'border-primary-500/40 bg-primary-500/15 text-primary-100'
                                                                : 'border-white/10 bg-dark-950/40 text-dark-300 hover:border-white/20 hover:text-dark-100'
                                                        }`}
                                                    >
                                                        <span className="block text-sm font-semibold">{option.label}</span>
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>

                                    {draft.firma_metodo === 'firma_pantalla_reforzada' && (
                                        <div className="rounded-3xl border border-white/10 bg-dark-900/35 p-5 [touch-action:pan-y]">
                                            <h2 className="text-xl font-semibold text-dark-100">Firma manuscrita digital</h2>
                                            <p className="mt-2 text-sm text-dark-400">
                                                Dibuja tu firma y confirma el envío con el código que recibirás en tu correo.
                                            </p>
                                            <p className="mt-2 text-xs text-dark-500">
                                                La firma se insertará en la solicitud PDF y la evidencia de firma quedará disponible como documento separado.
                                            </p>
                                            <p className="mt-2 text-xs text-warning-200">
                                                La firma manuscrita digital sirve para tramitar la solicitud, pero no tiene la misma validez jurídica que una firma realizada con AutoFirma, DNIe o certificado digital reconocido.
                                            </p>
                                            {screenSignatureNotice && (
                                                <Alert type={screenSignatureNotice.type} className="mt-4" onClose={() => setScreenSignatureNotice(null)}>
                                                    {screenSignatureNotice.message}
                                                </Alert>
                                            )}
                                            <div className="mt-4">
                                                <SignaturePadCanvas ref={signaturePadRef} />
                                            </div>
                                            <div className="mt-4 flex flex-wrap gap-3">
                                                <button type="button" className="btn-secondary" onClick={() => signaturePadRef.current?.clear()}>
                                                    Limpiar firma
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-secondary"
                                                    onClick={handleSendOtp}
                                                    disabled={otpCooldownRemaining > 0 || submitting}
                                                >
                                                    {otpCooldownRemaining > 0
                                                        ? `Reenviar código en ${otpCooldownRemaining}s`
                                                        : 'Enviar código'}
                                                </button>
                                            </div>
                                            {otpCooldownRemaining > 0 && (
                                                <p className="mt-3 text-xs text-dark-500">
                                                    Ya se ha enviado un código. Debes esperar un minuto antes de solicitar otro.
                                                </p>
                                            )}
                                            <Input
                                                label="Código recibido"
                                                value={otpCode}
                                                onChange={(event) => {
                                                    setOtpCode(event.target.value)
                                                    if (signatureFieldErrors.otpCode) {
                                                        setSignatureFieldErrors((prev) => ({ ...prev, otpCode: '' }))
                                                    }
                                                }}
                                                className="mt-4"
                                                placeholder="123456"
                                                error={signatureFieldErrors.otpCode}
                                            />
                                            {debugOtp && (
                                                <Alert type="info" className="mt-4">
                                                    Código de desarrollo: <strong>{debugOtp}</strong>
                                                </Alert>
                                            )}
                                            <button type="button" className="btn-primary mt-4 w-full" disabled={submitting} onClick={handleSubmitScreenSignature}>
                                                {submitting ? 'Enviando…' : 'Firmar y enviar solicitud'}
                                            </button>
                                        </div>
                                    )}

                                    {draft.firma_metodo === 'certificado_local' && (
                                        <div className="rounded-3xl border border-white/10 bg-dark-900/35 p-5">
                                            <h2 className="text-xl font-semibold text-dark-100">AutoFirma</h2>
                                            <p className="mt-2 text-sm text-dark-400">
                                                Pulsa el botón para abrir AutoFirma en este equipo y firmar la solicitud sin salir de la web.
                                            </p>
                                            {autoFirmaNotice && (
                                                <Alert type={autoFirmaNotice.type} className="mt-4" onClose={() => setAutoFirmaNotice(null)}>
                                                    {autoFirmaNotice.message}
                                                </Alert>
                                            )}
                                            <button type="button" className="btn-primary mt-4 w-full" disabled={submitting || !autoFirmaScriptReady} onClick={handleSubmitAutoFirma}>
                                                {submitting ? 'Abriendo AutoFirma…' : 'Firmar con AutoFirma'}
                                            </button>
                                            <p className="mt-4 text-xs text-dark-500">
                                                AutoFirma debe estar instalada y asociada al protocolo oficial en este equipo.
                                            </p>
                                        </div>
                                    )}
                                </>
                            )}

                            {isLocked && draft.id && (
                                <div className="rounded-3xl border border-success-500/20 bg-success-500/10 p-5">
                                    <h2 className="text-xl font-semibold text-success-300">
                                        {draft.estado === 'aceptada' ? 'Solicitud aceptada' : 'Solicitud enviada'}
                                    </h2>
                                    <p className="mt-2 text-dark-300">
                                        {draft.estado === 'aceptada'
                                            ? 'Tu solicitud ya ha sido aceptada por la junta directiva. No necesitas volver a inscribirte.'
                                            : 'Ya no puedes reenviar ni modificar esta solicitud.'}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex flex-wrap justify-between gap-3 border-t border-white/10 pt-4">
                        <button type="button" className="btn-secondary" disabled={currentStep <= 1 || isLocked} onClick={() => navigateToStep(Math.max(1, currentStep - 1))}>
                            Paso anterior
                        </button>
                        <button type="button" className="btn-primary" disabled={currentStep >= 5 || isLocked} onClick={() => navigateToStep(Math.min(5, currentStep + 1))}>
                            Siguiente paso
                        </button>
                    </div>
                </section>

                {requests.length > 0 && (
                    <section className="card space-y-4">
                        <h2 className="text-xl font-semibold text-dark-100">Mis solicitudes</h2>
                        {requests.map((item) => (
                            <div key={item.id} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-dark-900/35 p-4 lg:flex-row lg:items-center lg:justify-between">
                                <div>
                                    <p className="font-medium text-dark-100">Expediente #{item.numero_expediente}</p>
                                    <p className="text-sm text-dark-400">{ASSOCIATION_REQUEST_STATE_LABELS[item.estado] || item.estado}</p>
                                </div>
                                <div className="flex flex-wrap gap-3">
                                    {item.pdf_final_path && <DownloadLink href={getAssociationDownloadUrl(item.id, 'pdf')} label="Descargar solicitud" />}
                                    {item.pdf_final_path && <DownloadLink href={getAssociationDownloadUrl(item.id, 'evidence')} label="Descargar evidencia de firma" />}
                                </div>
                            </div>
                        ))}
                    </section>
                )}
            </main>

            {tutorialMode && (
                <TutorialOverlay
                    badge="Tutorial rápido"
                    title="Inscripción en la asociación"
                    description="Desde aquí puedes darte de alta como socio. El formulario se guarda automáticamente y puedes retomarlo en cualquier momento. La cuota anual es de 24 €."
                    step={7}
                    totalSteps={8}
                    previousHref="/checklist?tutorial=checklist"
                    nextHref="/?tutorial=buzon"
                    onClose={async () => {
                        try {
                            if (user?.id) {
                                await markTutorialSeen(user.id, HOME_TUTORIAL_VERSION)
                            }
                        } catch (tutorialError) {
                            console.error('Error finishing inscription tutorial:', tutorialError)
                        } finally {
                            router.replace('/')
                        }
                    }}
                />
            )}
        </div>
    )
}
