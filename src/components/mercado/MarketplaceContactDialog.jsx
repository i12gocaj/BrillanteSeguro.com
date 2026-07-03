'use client'

import { Modal, Spinner, Alert } from '@/components/ui/Common'

export default function MarketplaceContactDialog({
    isOpen,
    loading = false,
    error = null,
    contact = null,
    onClose
}) {
    if (!isOpen) return null

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Contacto del anuncio" size="sm">
            {loading ? (
                <div className="flex items-center justify-center py-10">
                    <Spinner size="lg" />
                </div>
            ) : (
                <div className="space-y-4">
                    {error && <Alert type="error">{error}</Alert>}

                    <div className="rounded-2xl border border-white/10 bg-dark-950/50 p-4">
                        <p className="text-xs uppercase tracking-[0.18em] text-dark-500">Anuncio</p>
                        <p className="mt-2 text-sm font-medium text-dark-100">{contact?.title || 'Contacto vecinal'}</p>
                    </div>

                    <div className="space-y-3 rounded-2xl border border-white/10 bg-dark-900/45 p-4">
                        {contact?.telefono && (
                            <div>
                                <p className="text-xs uppercase tracking-[0.18em] text-dark-500">Teléfono</p>
                                <p className="mt-2 font-mono text-sm text-dark-100">{contact.telefono}</p>
                            </div>
                        )}

                        {contact?.email && (
                            <div>
                                <p className="text-xs uppercase tracking-[0.18em] text-dark-500">Email</p>
                                <p className="mt-2 break-all text-sm text-dark-100">{contact.email}</p>
                            </div>
                        )}

                        {!contact?.telefono && !contact?.email && !error && (
                            <p className="text-sm text-dark-400">
                                Este anuncio no tiene ningún canal de contacto visible ahora mismo.
                            </p>
                        )}
                    </div>

                    <div className="flex justify-end">
                        <button type="button" onClick={onClose} className="btn-primary">
                            Cerrar
                        </button>
                    </div>
                </div>
            )}
        </Modal>
    )
}
