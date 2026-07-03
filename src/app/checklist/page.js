'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Header, BottomNav } from '@/components/layout/Header'
import { Alert, Spinner } from '@/components/ui/Common'
import TutorialOverlay from '@/components/tutorial/TutorialOverlay'
import { getUltimoChecklist, guardarChecklist, markTutorialSeen } from '@/lib/supabase'
import { HOME_TUTORIAL_VERSION, calcularNivelExposicion, getCurrentAppPath, getLoginRedirectUrl, NIVEL_EXPOSICION_LABELS } from '@/lib/utils'

const preguntas = [
    { id: 'cerraduras_seguridad', texto: '¿Tienes cerraduras de seguridad en la puerta principal?', categoria: 'puertas' },
    { id: 'mirilla_puerta', texto: '¿Tu puerta tiene mirilla o videoportero?', categoria: 'puertas' },
    { id: 'refuerzos_puerta', texto: '¿La puerta tiene refuerzos antibumping o antipalanca?', categoria: 'puertas' },
    { id: 'rejas_ventanas', texto: '¿Tienes rejas o cierres de seguridad en ventanas accesibles?', categoria: 'ventanas' },
    { id: 'persianas_reforzadas', texto: '¿Las persianas tienen bloqueo antirrobo?', categoria: 'ventanas' },
    { id: 'alarma', texto: '¿Tienes sistema de alarma instalado?', categoria: 'tecnologia' },
    { id: 'camaras', texto: '¿Tienes cámaras de videovigilancia?', categoria: 'tecnologia' },
    { id: 'iluminacion_exterior', texto: '¿Hay buena iluminación en el acceso a tu vivienda?', categoria: 'entorno' },
    { id: 'habitos_llaves', texto: '¿Evitas dejar llaves bajo el felpudo o en macetas?', categoria: 'habitos' },
    { id: 'habitos_ausencia', texto: '¿Simulas presencia cuando te vas de viaje (luces, persianas)?', categoria: 'habitos' },
    { id: 'conoces_vecinos', texto: '¿Conoces y te comunicas con tus vecinos?', categoria: 'comunidad' },
    { id: 'grupo_comunicacion', texto: '¿Perteneces a algún grupo de comunicación del barrio?', categoria: 'comunidad' },
]

const recomendaciones = {
    bajo: [
        '¡Excelente! Tu hogar tiene un buen nivel de seguridad.',
        'Mantén tus buenos hábitos y revisa periódicamente.',
        'Comparte consejos con tus vecinos para mejorar la seguridad del barrio.'
    ],
    medio: [
        'Tu hogar tiene un nivel de seguridad aceptable, pero hay margen de mejora.',
        'Considera reforzar las cerraduras y añadir algún sistema de alarma básico.',
        'La comunicación con vecinos es clave para la seguridad comunitaria.'
    ],
    alto: [
        'Tu hogar tiene varios puntos vulnerables que conviene reforzar.',
        'Prioriza: cerraduras de seguridad, mirilla o videoportero, y comunicación vecinal.',
        'Considera una auditoría de seguridad profesional.',
        'Evita dejar llaves en lugares obvios y simula presencia en ausencias.'
    ]
}

export default function ChecklistPage() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const { user, loading: authLoading } = useAuth()
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState(null)
    const [ultimoResultado, setUltimoResultado] = useState(null)
    const [respuestas, setRespuestas] = useState({})
    const [mostrarResultado, setMostrarResultado] = useState(false)
    const [nuevoResultado, setNuevoResultado] = useState(null)
    const tutorialMode = searchParams.get('tutorial') === 'checklist'

    useEffect(() => {
        if (!authLoading && !user) {
            router.replace(getLoginRedirectUrl(getCurrentAppPath()))
            return
        }

        async function loadData() {
            if (!user) return
            try {
                const ultimo = await getUltimoChecklist(user.id)
                setUltimoResultado(ultimo)
                if (ultimo?.datos_json) {
                    setRespuestas(ultimo.datos_json)
                }
            } catch (err) {
                console.error('Error loading checklist:', err)
            } finally {
                setLoading(false)
            }
        }

        if (!authLoading) loadData()
    }, [user, authLoading, router])

    const handleRespuesta = (id, valor) => {
        if (tutorialMode) return
        setRespuestas(prev => ({ ...prev, [id]: valor }))
    }

    const handleSubmit = async () => {
        if (tutorialMode) return
        const nivel = calcularNivelExposicion(respuestas)

        setSaving(true)
        try {
            await guardarChecklist({
                usuario_id: user.id,
                nivel_exposicion_calculado: nivel,
                datos_json: respuestas
            })
            setNuevoResultado(nivel)
            setMostrarResultado(true)
        } catch (err) {
            setError('Error al guardar las respuestas')
        } finally {
            setSaving(false)
        }
    }

    const respondidas = Object.keys(respuestas).length
    const progreso = (respondidas / preguntas.length) * 100
    const puedeEnviar = respondidas === preguntas.length

    const handleCloseTutorial = async () => {
        try {
            if (user?.id) {
                await markTutorialSeen(user.id, HOME_TUTORIAL_VERSION)
            }
        } catch (tutorialError) {
            console.error('Error finishing checklist tutorial:', tutorialError)
        } finally {
            router.replace('/')
        }
    }

    if (loading || authLoading || !user) {
        return <div className="min-h-screen bg-dark-950 flex items-center justify-center"><Spinner size="xl" /></div>
    }

    return (
        <div className="page-container">
            <Header />

            <main className="page-content max-w-2xl mx-auto">
                <div className="mb-6">
                    <h1 className="text-2xl font-bold text-dark-100">Checklist de Seguridad</h1>
                    <p className="text-dark-400">Evalúa el nivel de seguridad de tu hogar</p>
                </div>

                {error && <Alert type="error" onClose={() => setError(null)} className="mb-4">{error}</Alert>}
                {/* Último resultado */}
                {ultimoResultado && !mostrarResultado && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="card mb-6"
                    >
                        <div className="flex items-center gap-4">
                            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-3xl ${ultimoResultado.nivel_exposicion_calculado === 'bajo' ? 'bg-success-500/20' :
                                    ultimoResultado.nivel_exposicion_calculado === 'medio' ? 'bg-warning-500/20' : 'bg-danger-500/20'
                                }`}>
                                {ultimoResultado.nivel_exposicion_calculado === 'bajo' ? '🛡️' :
                                    ultimoResultado.nivel_exposicion_calculado === 'medio' ? '⚠️' : '🚨'}
                            </div>
                            <div>
                                <p className="text-sm text-dark-400">Tu último resultado</p>
                                <p className={`text-xl font-bold ${ultimoResultado.nivel_exposicion_calculado === 'bajo' ? 'text-success-400' :
                                        ultimoResultado.nivel_exposicion_calculado === 'medio' ? 'text-warning-400' : 'text-danger-400'
                                    }`}>
                                    Exposición {NIVEL_EXPOSICION_LABELS[ultimoResultado.nivel_exposicion_calculado]}
                                </p>
                            </div>
                        </div>
                    </motion.div>
                )}

                {/* Resultado nuevo */}
                {mostrarResultado && nuevoResultado && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="card text-center py-8 mb-6"
                    >
                        <div className={`w-20 h-20 rounded-2xl mx-auto mb-4 flex items-center justify-center text-4xl ${nuevoResultado === 'bajo' ? 'bg-success-500/20' :
                                nuevoResultado === 'medio' ? 'bg-warning-500/20' : 'bg-danger-500/20'
                            }`}>
                            {nuevoResultado === 'bajo' ? '🛡️' : nuevoResultado === 'medio' ? '⚠️' : '🚨'}
                        </div>
                        <h2 className={`text-2xl font-bold mb-2 ${nuevoResultado === 'bajo' ? 'text-success-400' :
                                nuevoResultado === 'medio' ? 'text-warning-400' : 'text-danger-400'
                            }`}>
                            Exposición {NIVEL_EXPOSICION_LABELS[nuevoResultado]}
                        </h2>
                        <div className="text-dark-400 space-y-2 mt-4 text-left max-w-md mx-auto">
                            {recomendaciones[nuevoResultado].map((rec, i) => (
                                <p key={i} className="flex items-start gap-2">
                                    <span className="text-primary-400">•</span>
                                    {rec}
                                </p>
                            ))}
                        </div>
                        <button onClick={() => setMostrarResultado(false)} className="btn-secondary mt-6">
                            Ver respuestas
                        </button>
                    </motion.div>
                )}

                {/* Progress bar */}
                {!mostrarResultado && (
                    <>
                        <div className="mb-6">
                            <div className="flex justify-between text-sm text-dark-400 mb-2">
                                <span>{respondidas} de {preguntas.length} preguntas</span>
                                <span>{Math.round(progreso)}%</span>
                            </div>
                            <div className="h-2 bg-dark-800 rounded-full overflow-hidden">
                                <motion.div
                                    className="h-full bg-gradient-to-r from-primary-500 to-accent-500"
                                    initial={{ width: 0 }}
                                    animate={{ width: `${progreso}%` }}
                                />
                            </div>
                        </div>

                        {/* Preguntas */}
                        <motion.div
                            initial="hidden"
                            animate="visible"
                            variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
                            className="space-y-3"
                        >
                            {preguntas.map((pregunta) => (
                                <motion.div
                                    key={pregunta.id}
                                    variants={{ hidden: { opacity: 0, x: -20 }, visible: { opacity: 1, x: 0 } }}
                                    className="card flex items-center justify-between gap-4"
                                >
                                    <p className="text-dark-200 flex-1">{pregunta.texto}</p>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => handleRespuesta(pregunta.id, true)}
                                            disabled={tutorialMode}
                                            className={`px-4 py-2 rounded-xl font-medium transition-all ${respuestas[pregunta.id] === true
                                                    ? 'bg-success-500 text-white'
                                                    : 'bg-dark-800 text-dark-400 hover:bg-dark-700'
                                                }`}
                                        >
                                            Sí
                                        </button>
                                        <button
                                            onClick={() => handleRespuesta(pregunta.id, false)}
                                            disabled={tutorialMode}
                                            className={`px-4 py-2 rounded-xl font-medium transition-all ${respuestas[pregunta.id] === false
                                                    ? 'bg-danger-500 text-white'
                                                    : 'bg-dark-800 text-dark-400 hover:bg-dark-700'
                                                }`}
                                        >
                                            No
                                        </button>
                                    </div>
                                </motion.div>
                            ))}
                        </motion.div>

                        {/* Submit */}
                        <div className="mt-6">
                            <button
                                onClick={handleSubmit}
                                disabled={tutorialMode || !puedeEnviar || saving}
                                className="btn-primary w-full btn-lg"
                            >
                                {saving ? <Spinner size="sm" /> : 'Ver mi resultado'}
                            </button>
                            {!puedeEnviar && (
                                <p className="text-center text-dark-500 text-sm mt-2">
                                    Responde todas las preguntas para ver tu resultado
                                </p>
                            )}
                        </div>
                    </>
                )}
            </main>

            <BottomNav />

            {tutorialMode && (
                <TutorialOverlay
                    badge="Tutorial rápido"
                    title="Checklist de seguridad"
                    description="Esta pantalla te deja revisar hábitos, vivienda y entorno para obtener un resultado útil. Después puedes repetirlo cuando quieras y comparar tu evolución."
                    step={6}
                    totalSteps={8}
                    previousHref="/estadisticas?tutorial=estadisticas"
                    nextHref="/asociacion/alta?tutorial=inscripcion"
                    onClose={handleCloseTutorial}
                />
            )}
        </div>
    )
}
