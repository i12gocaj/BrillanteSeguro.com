'use client'
/* eslint-disable @next/next/no-img-element */

import { useState } from 'react'

export default function ProfessionalCover({ src, name, onOpen, className = '' }) {
    const [failedSource, setFailedSource] = useState(null)

    if (!src) return null

    const coverClass = `flex w-full items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-dark-950/65 p-2 ${className}`
    if (failedSource === src) {
        return (
            <div className={`${coverClass} text-center text-sm text-dark-400`}>
                Foto no disponible
            </div>
        )
    }

    const image = (
        <img
            src={src}
            alt={`Foto de ${name}`}
            loading={onOpen ? 'lazy' : undefined}
            decoding="async"
            className="h-full w-full object-contain"
            onError={() => setFailedSource(src)}
        />
    )

    return onOpen ? (
        <button type="button" className={coverClass} onClick={onOpen} aria-label={`Ampliar foto de ${name}`}>
            {image}
        </button>
    ) : (
        <div className={coverClass}>{image}</div>
    )
}
