import { KNOWN_TSA_URLS, timestampPdf } from 'pdf-rfc3161'

function getTsaConfig() {
    const url = process.env.TSA_URL || (process.env.NODE_ENV !== 'production' ? KNOWN_TSA_URLS.FREETSA : '')

    if (!url) {
        throw new Error('Configura TSA_URL para el sello de tiempo RFC3161')
    }

    return {
        url,
        timeout: 15000,
        retry: 1,
        headers: process.env.TSA_USERNAME && process.env.TSA_PASSWORD
            ? {
                Authorization: `Basic ${Buffer.from(`${process.env.TSA_USERNAME}:${process.env.TSA_PASSWORD}`).toString('base64')}`
            }
            : undefined
    }
}

export async function timestampAssociationPdf(pdfBytes, { reason, location, contactInfo } = {}) {
    const result = await timestampPdf({
        pdf: pdfBytes instanceof Uint8Array ? pdfBytes : new Uint8Array(pdfBytes),
        tsa: getTsaConfig(),
        reason: reason || 'Firma manuscrita reforzada de solicitud de asociación',
        location: location || 'Córdoba',
        contactInfo: contactInfo || 'brillanteseguro.es',
        optimizePlaceholder: true,
        signatureSize: 0
    })

    return {
        pdfBytes: result.pdf,
        timestamp: result.timestamp
    }
}
