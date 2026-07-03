export const dynamic = 'force-dynamic'

export default async function AssociationPreviewViewerPage({ params }) {
    const { id } = await params
    const previewSrc = `/api/asociacion/solicitudes/${encodeURIComponent(id)}/pdf-preview#toolbar=1&navpanes=0&statusbar=0&view=FitH`
    const directSrc = `/api/asociacion/solicitudes/${encodeURIComponent(id)}/pdf-preview`

    return (
        <main className="min-h-screen bg-dark-950 text-dark-50">
            <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-4 sm:px-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/10 bg-dark-900/40 px-5 py-4">
                    <div>
                        <h1 className="text-lg font-semibold text-dark-50">Vista previa de la solicitud</h1>
                        <p className="mt-1 text-sm text-dark-400">
                            Si el visor integrado no carga en tu móvil, abre el PDF directamente desde el enlace.
                        </p>
                    </div>
                    <a
                        href={directSrc}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-secondary"
                    >
                        Abrir PDF directamente
                    </a>
                </div>

                <div className="flex-1 overflow-hidden rounded-3xl border border-white/10 bg-white">
                    <iframe
                        title="Vista previa de la solicitud de asociación"
                        src={previewSrc}
                        className="h-[calc(100vh-9.5rem)] w-full bg-white"
                    />
                </div>
            </div>
        </main>
    )
}
