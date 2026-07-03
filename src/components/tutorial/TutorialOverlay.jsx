'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'

export default function TutorialOverlay({
    badge = 'Tutorial',
    title,
    description,
    step,
    totalSteps,
    previousHref,
    nextHref,
    nextLabel = 'Siguiente',
    finishLabel = 'Finalizar',
    onFinish,
    onClose
}) {
    const isFinalStep = !nextHref

    return (
        <motion.aside
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="pointer-events-auto fixed inset-x-3 top-[4.5rem] z-[80] max-h-[38vh] overflow-y-auto rounded-[1.5rem] border border-white/10 bg-dark-950/96 p-4 shadow-2xl shadow-dark-950/80 backdrop-blur-xl sm:inset-x-4 sm:top-auto sm:bottom-24 sm:max-h-[70vh] sm:p-5 md:left-auto md:right-6 md:w-[26rem]"
        >
            <div className="flex items-start justify-between gap-4">
                <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-300">{badge}</p>
                    <h2 className="mt-2 text-lg font-semibold text-dark-50">{title}</h2>
                    <p className="mt-2 text-sm leading-6 text-dark-300">{description}</p>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl p-2 text-dark-400 transition-colors hover:bg-white/[0.05] hover:text-dark-100"
                >
                    ×
                </button>
            </div>

            {isFinalStep && (
                <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-300">Consejo</p>
                    <p className="mt-2 text-sm leading-6 text-dark-300">
                        Añade brillanteseguro.es a la pantalla de inicio del móvil para abrir la web como acceso directo cuando la necesites.
                    </p>
                </div>
            )}

            <div className="mt-4 flex items-center justify-between text-xs text-dark-500">
                <span>Paso {step} de {totalSteps}</span>
                <div className="flex items-center gap-1">
                    {Array.from({ length: totalSteps }).map((_, index) => (
                        <span
                            key={index}
                            className={`h-1.5 w-6 rounded-full ${index < step ? 'bg-primary-400' : 'bg-white/10'}`}
                        />
                    ))}
                </div>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex gap-3">
                    {previousHref && (
                        <Link href={previousHref} className="btn-secondary w-full text-center sm:w-auto">
                            Anterior
                        </Link>
                    )}
                </div>

                <div className="flex gap-3">
                    {nextHref ? (
                        <Link href={nextHref} className="btn-primary w-full text-center sm:w-auto">
                            {nextLabel}
                        </Link>
                    ) : (
                        <button type="button" onClick={onFinish} className="btn-primary w-full text-center sm:w-auto">
                            {finishLabel}
                        </button>
                    )}
                </div>
            </div>
        </motion.aside>
    )
}
