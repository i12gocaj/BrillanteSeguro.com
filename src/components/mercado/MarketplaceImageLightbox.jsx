'use client'
/* eslint-disable @next/next/no-img-element */

import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

export default function MarketplaceImageLightbox({
    isOpen,
    photos = [],
    title,
    currentIndex = 0,
    onClose,
    onPrevious,
    onNext
}) {
    const safePhotos = Array.isArray(photos) ? photos.filter(Boolean) : []
    const totalPhotos = safePhotos.length
    const activeIndex = Math.min(Math.max(currentIndex, 0), Math.max(totalPhotos - 1, 0))
    const currentPhoto = safePhotos[activeIndex] || null
    const hasCarousel = totalPhotos > 1

    useEffect(() => {
        if (!isOpen) return undefined

        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                onClose?.()
                return
            }

            if (!hasCarousel) return

            if (event.key === 'ArrowLeft') {
                onPrevious?.()
            }

            if (event.key === 'ArrowRight') {
                onNext?.()
            }
        }

        window.addEventListener('keydown', handleKeyDown)

        return () => {
            document.body.style.overflow = previousOverflow
            window.removeEventListener('keydown', handleKeyDown)
        }
    }, [hasCarousel, isOpen, onClose, onNext, onPrevious])

    return (
        <AnimatePresence>
            {isOpen && currentPhoto && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[70] bg-dark-950/96 backdrop-blur-lg"
                    onClick={onClose}
                >
                    <div className="flex h-full flex-col" onClick={(event) => event.stopPropagation()}>
                        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-dark-100">{title || 'Fotos del anuncio'}</p>
                                <p className="mt-1 text-xs uppercase tracking-[0.18em] text-dark-500">
                                    Foto {activeIndex + 1} de {totalPhotos}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-xl border border-white/10 bg-white/[0.03] p-2 text-dark-300 transition-colors hover:border-white/20 hover:text-dark-100"
                                aria-label="Cerrar visor de imágenes"
                            >
                                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-4 sm:px-6 sm:py-6">
                            {hasCarousel && (
                                <button
                                    type="button"
                                    onClick={onPrevious}
                                    className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/10 bg-dark-950/80 p-3 text-dark-100 transition-colors hover:border-white/20 hover:bg-dark-900/90 sm:left-6"
                                    aria-label="Ver foto anterior"
                                >
                                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                                    </svg>
                                </button>
                            )}

                            <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-[1.75rem] border border-white/10 bg-dark-900/65 p-3 sm:p-4">
                                <img
                                    src={currentPhoto}
                                    alt={title || 'Imagen del anuncio'}
                                    className="max-h-full max-w-full object-contain"
                                />
                            </div>

                            {hasCarousel && (
                                <button
                                    type="button"
                                    onClick={onNext}
                                    className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/10 bg-dark-950/80 p-3 text-dark-100 transition-colors hover:border-white/20 hover:bg-dark-900/90 sm:right-6"
                                    aria-label="Ver foto siguiente"
                                >
                                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                    </svg>
                                </button>
                            )}
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    )
}
