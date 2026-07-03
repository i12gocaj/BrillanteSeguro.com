function toBuffer(bytes) {
    return Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
}

function toLatin1(buffer) {
    return buffer.toString('latin1')
}

export function readSignedPdfByteRange(bytes) {
    const buffer = toBuffer(bytes)
    const match = toLatin1(buffer).match(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/)

    if (!match) {
        throw new Error('La firma digital devuelta por AutoFirma no contiene un ByteRange válido')
    }

    return {
        startOffset: Number(match[1]),
        firstLength: Number(match[2]),
        secondOffset: Number(match[3]),
        secondLength: Number(match[4])
    }
}

function parseStartxref(bytes) {
    const buffer = toBuffer(bytes)
    const text = toLatin1(buffer)
    const index = text.lastIndexOf('startxref')

    if (index < 0) {
        return null
    }

    const match = text.slice(index).match(/^startxref\s*(\d+)/)
    return {
        index,
        target: match ? Number(match[1]) : null
    }
}

function findLastMatchIndex(text, regex) {
    let lastIndex = -1
    let match
    while ((match = regex.exec(text)) !== null) {
        lastIndex = match.index
    }
    return lastIndex
}

export function findSignedPdfXrefOffset(bytes) {
    const buffer = toBuffer(bytes)
    const text = toLatin1(buffer)

    const xrefStreamMarker = text.lastIndexOf('/Type/XRef')
    if (xrefStreamMarker >= 0) {
        const searchStart = Math.max(0, xrefStreamMarker - 4096)
        const prefix = text.slice(searchStart, xrefStreamMarker)
        const objectIndex = findLastMatchIndex(prefix, /(\d+)\s+(\d+)\s+obj/g)

        if (objectIndex >= 0) {
            return searchStart + objectIndex
        }
    }

    const xrefTableIndex = findLastMatchIndex(text, /(?:^|\r?\n)xref\r?\n/g)
    if (xrefTableIndex >= 0) {
        const leadingNewline = text[xrefTableIndex] === '\n' ? 1 : 0
        return xrefTableIndex + leadingNewline
    }

    return null
}

function buildStartxrefTail(xrefOffset) {
    return Buffer.from(`startxref\n${xrefOffset}\n%%EOF\n`, 'latin1')
}

export function repairSignedPdfStructure(bytes) {
    const buffer = toBuffer(bytes)
    if (buffer.length < 8 || buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
        return null
    }

    let expectedLength = null
    try {
        const byteRange = readSignedPdfByteRange(buffer)
        expectedLength = byteRange.secondOffset + byteRange.secondLength
    } catch {
        return null
    }

    const xrefOffset = findSignedPdfXrefOffset(buffer)
    const startxref = parseStartxref(buffer)

    if (xrefOffset === null || !startxref) {
        return null
    }

    const repaired = Buffer.concat([
        buffer.subarray(0, startxref.index),
        buildStartxrefTail(xrefOffset)
    ])

    if (expectedLength !== null && repaired.length !== expectedLength) {
        return null
    }

    const repairedStartxref = parseStartxref(repaired)
    if (!repairedStartxref || repairedStartxref.target !== xrefOffset) {
        return null
    }

    const repairedByteRange = readSignedPdfByteRange(repaired)
    if ((repairedByteRange.secondOffset + repairedByteRange.secondLength) !== repaired.length) {
        return null
    }

    if (!toLatin1(repaired).trimEnd().endsWith('%%EOF')) {
        return null
    }

    return new Uint8Array(repaired)
}

export function normalizeSignedPdfStructure(bytes) {
    const buffer = toBuffer(bytes)
    if (buffer.length < 8 || buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
        throw new Error('El archivo firmado no es un PDF válido')
    }

    if (!buffer.includes(Buffer.from('/ByteRange', 'latin1'))) {
        throw new Error('La firma digital devuelta por AutoFirma no es válida')
    }

    if (!buffer.includes(Buffer.from('startxref', 'latin1'))) {
        throw new Error('El PDF firmado no contiene una referencia xref válida')
    }

    const byteRange = readSignedPdfByteRange(buffer)
    const expectedLength = byteRange.secondOffset + byteRange.secondLength
    const startxref = parseStartxref(buffer)
    const xrefOffset = findSignedPdfXrefOffset(buffer)
    const hasEof = toLatin1(buffer).trimEnd().endsWith('%%EOF')
    const hasExpectedLength = expectedLength === buffer.length
    const hasCorrectXrefPointer = xrefOffset === null || startxref?.target === xrefOffset

    if (hasEof && hasExpectedLength && hasCorrectXrefPointer) {
        return {
            bytes: new Uint8Array(buffer),
            repaired: false
        }
    }

    const repaired = repairSignedPdfStructure(buffer)
    if (repaired) {
        return {
            bytes: repaired,
            repaired: true,
            expectedLength,
            xrefOffset
        }
    }

    if (!hasEof) {
        throw new Error('El PDF firmado llegó truncado al servidor: falta el cierre final del documento')
    }

    if (!hasExpectedLength) {
        throw new Error('El PDF firmado llegó truncado o alterado tras la firma: el ByteRange no coincide con el tamaño real del documento')
    }

    throw new Error('El PDF firmado contiene una referencia xref inválida y no se pudo normalizar')
}
