'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

export function Spinner({ size = 'md', className }) {
    const sizes = {
        sm: 'w-4 h-4 border-2',
        md: 'w-6 h-6 border-2',
        lg: 'w-10 h-10 border-3',
        xl: 'w-16 h-16 border-4',
    }

    return (
        <motion.div
            className={cn(
                'rounded-full border-dark-600 border-t-primary-500',
                sizes[size],
                className
            )}
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
        />
    )
}

export function LoadingScreen({ message = 'Cargando...' }) {
    return (
        <div className="fixed inset-0 z-50 bg-dark-950 flex flex-col items-center justify-center gap-4">
            <Spinner size="xl" />
            <p className="text-dark-400 animate-pulse">{message}</p>
        </div>
    )
}

export function LoadingOverlay({ message }) {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-20 bg-dark-950/80 backdrop-blur-sm flex flex-col items-center justify-center gap-3"
        >
            <Spinner size="lg" />
            {message && <p className="text-dark-300 text-sm">{message}</p>}
        </motion.div>
    )
}

export function CardSkeleton({ className }) {
    return (
        <div className={cn('card animate-shimmer', className)}>
            <div className="h-4 bg-dark-700 rounded w-3/4 mb-4" />
            <div className="h-3 bg-dark-700 rounded w-full mb-2" />
            <div className="h-3 bg-dark-700 rounded w-5/6 mb-2" />
            <div className="h-3 bg-dark-700 rounded w-2/3" />
        </div>
    )
}

export function IncidentCardSkeleton({ className }) {
    return (
        <div className={cn('card animate-shimmer flex gap-4', className)}>
            {/* Icon placeholder */}
            <div className="w-12 h-12 bg-dark-700 rounded-xl flex-shrink-0" />
            <div className="flex-1 min-w-0">
                {/* Badge and title */}
                <div className="flex items-center gap-2 mb-2">
                    <div className="h-5 w-16 bg-dark-700 rounded-full" />
                    <div className="h-5 w-20 bg-dark-700 rounded-full" />
                </div>
                {/* Description lines */}
                <div className="h-3 bg-dark-700 rounded w-full mb-2" />
                <div className="h-3 bg-dark-700 rounded w-4/5 mb-3" />
                {/* Footer */}
                <div className="flex items-center gap-3">
                    <div className="h-3 w-24 bg-dark-700 rounded" />
                    <div className="h-3 w-16 bg-dark-700 rounded" />
                </div>
            </div>
        </div>
    )
}

export function GridSkeleton({ count = 4, type = 'card' }) {
    const SkeletonComponent = type === 'incident' ? IncidentCardSkeleton : CardSkeleton
    return (
        <div className="space-y-3">
            {Array.from({ length: count }).map((_, i) => (
                <SkeletonComponent key={i} />
            ))}
        </div>
    )
}

export function EmptyState({
    icon: Icon,
    title,
    description,
    action,
    actionLabel,
    className
}) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn('empty-state', className)}
        >
            {Icon && (
                <div className="w-20 h-20 rounded-full bg-dark-800 flex items-center justify-center mb-4">
                    <Icon className="w-10 h-10 text-dark-500" />
                </div>
            )}
            <h3 className="empty-state-title">{title}</h3>
            {description && <p className="empty-state-text">{description}</p>}
            {action && (
                <button onClick={action} className="btn-primary mt-6">
                    {actionLabel || 'Empezar'}
                </button>
            )}
        </motion.div>
    )
}

export function Alert({ type = 'info', title, children, onClose, className }) {
    const styles = {
        info: 'bg-primary-500/10 border-primary-500/30 text-primary-300',
        success: 'bg-success-500/10 border-success-500/30 text-success-300',
        warning: 'bg-warning-500/10 border-warning-500/30 text-warning-300',
        error: 'bg-danger-500/10 border-danger-500/30 text-danger-300',
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={cn(
                'rounded-xl border p-4',
                styles[type],
                className
            )}
        >
            <div className="flex items-start justify-between gap-3">
                <div>
                    {title && <h4 className="font-semibold mb-1">{title}</h4>}
                    <div className="text-sm opacity-90">{children}</div>
                </div>
                {onClose && (
                    <button
                        onClick={onClose}
                        className="text-current opacity-60 hover:opacity-100 transition-opacity"
                    >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                )}
            </div>
        </motion.div>
    )
}

export function PaginationControls({
    currentPage,
    totalCount,
    pageSize,
    onPageChange,
    className
}) {
    const totalPages = Math.max(1, Math.ceil((totalCount || 0) / pageSize))

    if (totalPages <= 1) {
        return null
    }

    const startPage = Math.max(1, currentPage - 2)
    const endPage = Math.min(totalPages, startPage + 4)
    const visiblePages = []

    for (let page = Math.max(1, endPage - 4); page <= endPage; page += 1) {
        visiblePages.push(page)
    }

    return (
        <div className={cn('mt-6 flex flex-col gap-3 rounded-2xl border border-white/10 bg-dark-900/40 p-4 sm:flex-row sm:items-center sm:justify-between', className)}>
            <p className="text-sm text-dark-400">
                Página {currentPage} de {totalPages}
            </p>

            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => onPageChange(1)}
                    disabled={currentPage <= 1}
                    className="rounded-full border border-white/10 px-3 py-1.5 text-sm font-medium text-dark-300 transition-colors hover:border-white/20 hover:text-dark-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    Primera
                </button>

                {visiblePages.map((page) => (
                    <button
                        key={page}
                        type="button"
                        onClick={() => onPageChange(page)}
                        className={cn(
                            'min-w-[2.5rem] rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                            page === currentPage
                                ? 'border-primary-500/40 bg-primary-500/15 text-primary-200'
                                : 'border-white/10 text-dark-300 hover:border-white/20 hover:text-dark-100'
                        )}
                    >
                        {page}
                    </button>
                ))}

                <button
                    type="button"
                    onClick={() => onPageChange(totalPages)}
                    disabled={currentPage >= totalPages}
                    className="rounded-full border border-white/10 px-3 py-1.5 text-sm font-medium text-dark-300 transition-colors hover:border-white/20 hover:text-dark-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    Ultima
                </button>
            </div>
        </div>
    )
}

export function Modal({ isOpen, onClose, title, children, size = 'md' }) {
    if (!isOpen) return null

    const sizes = {
        sm: 'max-w-sm',
        md: 'max-w-lg',
        lg: 'max-w-2xl',
        xl: 'max-w-4xl',
        full: 'max-w-[95vw]',
    }

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="modal-overlay"
            onClick={onClose}
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                transition={{ type: 'spring', damping: 25 }}
                className={cn('modal-content', sizes[size])}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-dark-800">
                    <h2 className="text-lg font-semibold text-dark-100">{title}</h2>
                    <button
                        onClick={onClose}
                        className="p-2 text-dark-400 hover:text-dark-100 hover:bg-dark-800 rounded-lg transition-all"
                    >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Content */}
                <div className="p-6 overflow-y-auto max-h-[70vh]">
                    {children}
                </div>
            </motion.div>
        </motion.div>
    )
}

export function Tabs({ tabs, activeTab, onChange, className, scrollOnMobile = false }) {
    return (
        <div
            className={cn(
                'rounded-xl bg-dark-800/50 p-1',
                scrollOnMobile ? 'overflow-x-auto overflow-y-hidden' : '',
                className
            )}
        >
            <div className={cn('flex gap-1', scrollOnMobile ? 'min-w-max' : '')}>
            {tabs.map((tab) => (
                <button
                    key={tab.id}
                    onClick={() => onChange(tab.id)}
                    className={cn(
                        'rounded-lg px-4 py-2 text-sm font-medium transition-all duration-200',
                        scrollOnMobile ? 'flex-none whitespace-nowrap' : 'flex-1',
                        activeTab === tab.id
                            ? 'bg-primary-500 text-white shadow-lg shadow-primary-500/20'
                            : 'text-dark-400 hover:text-dark-200 hover:bg-dark-700'
                    )}
                >
                    {tab.label}
                </button>
            ))}
            </div>
        </div>
    )
}

export function ConfirmDialog({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    confirmLabel = 'Confirmar',
    cancelLabel = 'Cancelar',
    variant = 'danger'
}) {
    const [isSubmitting, setIsSubmitting] = useState(false)

    useEffect(() => {
        if (!isOpen) {
            setIsSubmitting(false)
        }
    }, [isOpen])

    if (!isOpen) return null

    const handleConfirm = async () => {
        if (isSubmitting) return

        try {
            setIsSubmitting(true)
            const result = await onConfirm?.()

            if (result !== false) {
                onClose?.()
            }
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <Modal isOpen={isOpen} onClose={isSubmitting ? undefined : onClose} title={title} size="sm">
            <div className="text-dark-300 mb-6">{message}</div>
            <div className="flex gap-3 justify-end">
                <button
                    onClick={onClose}
                    disabled={isSubmitting}
                    className="btn-secondary disabled:opacity-60 disabled:cursor-not-allowed"
                >
                    {cancelLabel}
                </button>
                <button
                    onClick={handleConfirm}
                    disabled={isSubmitting}
                    className={cn(
                        variant === 'danger' ? 'btn-danger' : 'btn-primary',
                        isSubmitting && 'opacity-80 cursor-not-allowed'
                    )}
                >
                    {isSubmitting ? (
                        <span className="inline-flex items-center gap-2">
                            <Spinner size="sm" className="border-white/30 border-t-white" />
                            Procesando...
                        </span>
                    ) : (
                        confirmLabel
                    )}
                </button>
            </div>
        </Modal>
    )
}
