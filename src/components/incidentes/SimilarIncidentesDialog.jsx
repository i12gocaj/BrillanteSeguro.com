'use client'

import { useState } from 'react'
import { Modal } from '@/components/ui/Common'
import { FRANJA_HORARIA_LABELS, TIPO_INCIDENTE_LABELS, formatDate, formatTimeAgo } from '@/lib/utils'

export default function SimilarIncidentesDialog({
    isOpen,
    items = [],
    radiusMeters = 200,
    hoursWindow = 48,
    onClose,
    onConfirm
}) {
    const [showMatches, setShowMatches] = useState(false)
    const matchesCount = items.length

    if (!isOpen) return null

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => {
                setShowMatches(false)
                onClose?.()
            }}
            title="Posibles avisos duplicados"
            size="lg"
        >
            <div className="space-y-5">
                <div className="rounded-2xl border border-warning-500/20 bg-warning-500/10 p-4 text-sm text-warning-100">
                    Hemos encontrado {matchesCount} aviso{matchesCount !== 1 ? 's' : ''} parecido{matchesCount !== 1 ? 's' : ''}
                    {' '}a menos de {radiusMeters} m en las últimas {hoursWindow} h.
                </div>

                <p className="text-sm leading-6 text-dark-300">
                    Antes de publicar otro punto, revisa si alguno ya representa el mismo hecho.
                    Si aun así necesitas crear uno nuevo, puedes continuar igualmente.
                </p>

                {showMatches && (
                    <div className="space-y-3 rounded-2xl border border-white/10 bg-dark-950/45 p-4">
                        {items.map((item) => (
                            <div key={item.id} className="rounded-2xl border border-white/10 bg-dark-900/45 p-4">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="badge badge-danger">
                                        {TIPO_INCIDENTE_LABELS[item.tipo_incidente] || item.tipo_incidente}
                                    </span>
                                    <span className="badge badge-gray">
                                        {item.distancia_metros} m
                                    </span>
                                    <span className="badge badge-gray">
                                        {item.horas_diferencia} h de diferencia
                                    </span>
                                </div>
                                <p className="mt-3 text-sm text-dark-100">
                                    {item.descripcion_corta || 'Sin descripción adicional'}
                                </p>
                                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-dark-500">
                                    <span>{formatDate(item.fecha_incidente_aproximada)}</span>
                                    {item.franja_horaria && (
                                        <span>{FRANJA_HORARIA_LABELS[item.franja_horaria] || item.franja_horaria}</span>
                                    )}
                                    {item.zona_texto && <span>{item.zona_texto}</span>}
                                    <span>{formatTimeAgo(item.fecha_creacion)}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
                    <button type="button" onClick={() => setShowMatches((prev) => !prev)} className="btn-secondary">
                        {showMatches ? 'Ocultar similares' : 'Ver similares'}
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setShowMatches(false)
                            onClose?.()
                        }}
                        className="btn-secondary"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setShowMatches(false)
                            onConfirm?.()
                        }}
                        className="btn-primary"
                    >
                        Publicar igualmente
                    </button>
                </div>
            </div>
        </Modal>
    )
}
