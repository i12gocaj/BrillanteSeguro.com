function formatDateTime(value) {
    if (!value) return ''

    return new Date(value).toLocaleString('es-ES', {
        dateStyle: 'medium',
        timeStyle: 'short'
    })
}

function autoFitSheetRows(rows) {
    return rows.reduce((columns, row) => {
        row.forEach((value, index) => {
            const width = String(value ?? '').length
            columns[index] = Math.max(columns[index] || 10, Math.min(width + 2, 48))
        })
        return columns
    }, [])
}

function escapeXml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;')
}

function getCellReference(rowIndex, columnIndex) {
    let current = columnIndex + 1
    let columnName = ''

    while (current > 0) {
        const remainder = (current - 1) % 26
        columnName = String.fromCharCode(65 + remainder) + columnName
        current = Math.floor((current - 1) / 26)
    }

    return `${columnName}${rowIndex + 1}`
}

function buildCellXml(value, rowIndex, columnIndex, styleId = 0) {
    const cellRef = getCellReference(rowIndex, columnIndex)
    const styleAttribute = styleId ? ` s="${styleId}"` : ''

    if (typeof value === 'number' && Number.isFinite(value)) {
        return `<c r="${cellRef}"${styleAttribute}><v>${value}</v></c>`
    }

    return `<c r="${cellRef}" t="inlineStr"${styleAttribute}><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
}

function buildWorksheetXml(rows) {
    const columnsXml = autoFitSheetRows(rows)
        .map((width, index) => {
            const excelWidth = Math.max(12, Math.min(48, width)) * 1.12
            return `<col min="${index + 1}" max="${index + 1}" width="${excelWidth.toFixed(2)}" customWidth="1"/>`
        })
        .join('')

    const rowsXml = rows
        .map((row, rowIndex) => {
            const styleId = rowIndex === 0 ? 1 : 0
            const cellsXml = row
                .map((value, columnIndex) => buildCellXml(value, rowIndex, columnIndex, styleId))
                .join('')

            return `<row r="${rowIndex + 1}">${cellsXml}</row>`
        })
        .join('')

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
    <sheetViews>
        <sheetView workbookViewId="0"/>
    </sheetViews>
    <sheetFormatPr defaultRowHeight="15"/>
    <cols>${columnsXml}</cols>
    <sheetData>${rowsXml}</sheetData>
</worksheet>`
}

function buildWorkbookXml(sheetNames) {
    const sheetsXml = sheetNames
        .map((sheetName, index) => (
            `<sheet name="${escapeXml(sheetName).slice(0, 31)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
        ))
        .join('')

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
    <sheets>${sheetsXml}</sheets>
</workbook>`
}

function buildWorkbookRelationshipsXml(sheetNames) {
    const sheetRelationshipsXml = sheetNames
        .map((_, index) => (
            `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
        ))
        .join('')

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    ${sheetRelationshipsXml}
    <Relationship Id="rId${sheetNames.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
}

function buildStylesXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
    <fonts count="2">
        <font>
            <sz val="11"/>
            <name val="Calibri"/>
            <family val="2"/>
        </font>
        <font>
            <b/>
            <sz val="11"/>
            <name val="Calibri"/>
            <family val="2"/>
        </font>
    </fonts>
    <fills count="2">
        <fill><patternFill patternType="none"/></fill>
        <fill>
            <patternFill patternType="solid">
                <fgColor rgb="FFDDE7F2"/>
                <bgColor indexed="64"/>
            </patternFill>
        </fill>
    </fills>
    <borders count="1">
        <border>
            <left/><right/><top/><bottom/><diagonal/>
        </border>
    </borders>
    <cellStyleXfs count="1">
        <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
    </cellStyleXfs>
    <cellXfs count="2">
        <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1">
            <alignment vertical="center" wrapText="1"/>
        </xf>
        <xf numFmtId="0" fontId="1" fillId="1" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1">
            <alignment vertical="center" wrapText="1"/>
        </xf>
    </cellXfs>
    <cellStyles count="1">
        <cellStyle name="Normal" xfId="0" builtinId="0"/>
    </cellStyles>
</styleSheet>`
}

function buildContentTypesXml(sheetCount) {
    const worksheetOverrides = Array.from({ length: sheetCount }, (_, index) => (
        `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )).join('')

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
    <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
    <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
    <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
    ${worksheetOverrides}
</Types>`
}

function buildRootRelationshipsXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
    <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
    <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`
}

function buildCorePropertiesXml() {
    const createdAt = new Date().toISOString()

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
    <dc:creator>brillanteseguro.es</dc:creator>
    <cp:lastModifiedBy>brillanteseguro.es</cp:lastModifiedBy>
    <dcterms:created xsi:type="dcterms:W3CDTF">${createdAt}</dcterms:created>
    <dcterms:modified xsi:type="dcterms:W3CDTF">${createdAt}</dcterms:modified>
</cp:coreProperties>`
}

function buildExtendedPropertiesXml(sheetNames) {
    const titles = sheetNames.map((sheetName) => `<vt:lpstr>${escapeXml(sheetName).slice(0, 31)}</vt:lpstr>`).join('')

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
    <Application>brillanteseguro.es</Application>
    <DocSecurity>0</DocSecurity>
    <ScaleCrop>false</ScaleCrop>
    <HeadingPairs>
        <vt:vector size="2" baseType="variant">
            <vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant>
            <vt:variant><vt:i4>${sheetNames.length}</vt:i4></vt:variant>
        </vt:vector>
    </HeadingPairs>
    <TitlesOfParts>
        <vt:vector size="${sheetNames.length}" baseType="lpstr">${titles}</vt:vector>
    </TitlesOfParts>
    <Company></Company>
    <LinksUpToDate>false</LinksUpToDate>
    <SharedDoc>false</SharedDoc>
    <HyperlinksChanged>false</HyperlinksChanged>
    <AppVersion>1.0</AppVersion>
</Properties>`
}

function createCrcTable() {
    const table = new Uint32Array(256)

    for (let index = 0; index < 256; index += 1) {
        let current = index
        for (let bit = 0; bit < 8; bit += 1) {
            current = (current & 1) ? (0xEDB88320 ^ (current >>> 1)) : (current >>> 1)
        }
        table[index] = current >>> 0
    }

    return table
}

const CRC_TABLE = createCrcTable()

function crc32(bytes) {
    let current = 0xFFFFFFFF

    for (const value of bytes) {
        current = CRC_TABLE[(current ^ value) & 0xFF] ^ (current >>> 8)
    }

    return (current ^ 0xFFFFFFFF) >>> 0
}

function encodeUtf8(value) {
    return new TextEncoder().encode(value)
}

function toDosDate(date = new Date()) {
    return (
        ((date.getFullYear() - 1980) << 9)
        | ((date.getMonth() + 1) << 5)
        | date.getDate()
    ) & 0xFFFF
}

function toDosTime(date = new Date()) {
    return (
        (date.getHours() << 11)
        | (date.getMinutes() << 5)
        | Math.floor(date.getSeconds() / 2)
    ) & 0xFFFF
}

function concatUint8Arrays(parts) {
    const totalLength = parts.reduce((total, part) => total + part.length, 0)
    const result = new Uint8Array(totalLength)
    let offset = 0

    for (const part of parts) {
        result.set(part, offset)
        offset += part.length
    }

    return result
}

function writeUint16(view, offset, value) {
    view.setUint16(offset, value & 0xFFFF, true)
}

function writeUint32(view, offset, value) {
    view.setUint32(offset, value >>> 0, true)
}

function createLocalHeader({ nameBytes, dataBytes, crc, dosDate, dosTime }) {
    const buffer = new ArrayBuffer(30)
    const view = new DataView(buffer)

    writeUint32(view, 0, 0x04034B50)
    writeUint16(view, 4, 20)
    writeUint16(view, 6, 0)
    writeUint16(view, 8, 0)
    writeUint16(view, 10, dosTime)
    writeUint16(view, 12, dosDate)
    writeUint32(view, 14, crc)
    writeUint32(view, 18, dataBytes.length)
    writeUint32(view, 22, dataBytes.length)
    writeUint16(view, 26, nameBytes.length)
    writeUint16(view, 28, 0)

    return new Uint8Array(buffer)
}

function createCentralHeader({ nameBytes, dataBytes, crc, dosDate, dosTime, localHeaderOffset }) {
    const buffer = new ArrayBuffer(46)
    const view = new DataView(buffer)

    writeUint32(view, 0, 0x02014B50)
    writeUint16(view, 4, 20)
    writeUint16(view, 6, 20)
    writeUint16(view, 8, 0)
    writeUint16(view, 10, 0)
    writeUint16(view, 12, dosTime)
    writeUint16(view, 14, dosDate)
    writeUint32(view, 16, crc)
    writeUint32(view, 20, dataBytes.length)
    writeUint32(view, 24, dataBytes.length)
    writeUint16(view, 28, nameBytes.length)
    writeUint16(view, 30, 0)
    writeUint16(view, 32, 0)
    writeUint16(view, 34, 0)
    writeUint16(view, 36, 0)
    writeUint32(view, 38, 0)
    writeUint32(view, 42, localHeaderOffset)

    return new Uint8Array(buffer)
}

function createEndOfCentralDirectory(recordCount, centralDirectoryLength, centralDirectoryOffset) {
    const buffer = new ArrayBuffer(22)
    const view = new DataView(buffer)

    writeUint32(view, 0, 0x06054B50)
    writeUint16(view, 4, 0)
    writeUint16(view, 6, 0)
    writeUint16(view, 8, recordCount)
    writeUint16(view, 10, recordCount)
    writeUint32(view, 12, centralDirectoryLength)
    writeUint32(view, 16, centralDirectoryOffset)
    writeUint16(view, 20, 0)

    return new Uint8Array(buffer)
}

function zipEntries(entries) {
    const localParts = []
    const centralParts = []
    let localOffset = 0

    for (const entry of entries) {
        const nameBytes = encodeUtf8(entry.name)
        const dataBytes = typeof entry.data === 'string' ? encodeUtf8(entry.data) : entry.data
        const crc = crc32(dataBytes)
        const now = new Date()
        const dosDate = toDosDate(now)
        const dosTime = toDosTime(now)
        const localHeader = createLocalHeader({ nameBytes, dataBytes, crc, dosDate, dosTime })
        const centralHeader = createCentralHeader({
            nameBytes,
            dataBytes,
            crc,
            dosDate,
            dosTime,
            localHeaderOffset: localOffset
        })

        localParts.push(localHeader, nameBytes, dataBytes)
        centralParts.push(centralHeader, nameBytes)
        localOffset += localHeader.length + nameBytes.length + dataBytes.length
    }

    const centralDirectory = concatUint8Arrays(centralParts)
    const localFiles = concatUint8Arrays(localParts)
    const endRecord = createEndOfCentralDirectory(entries.length, centralDirectory.length, localFiles.length)

    return concatUint8Arrays([localFiles, centralDirectory, endRecord])
}

function buildWorkbookBuffer(sheetDefinitions) {
    const sheetNames = sheetDefinitions.map((sheet) => sheet.name)
    const files = [
        {
            name: '[Content_Types].xml',
            data: buildContentTypesXml(sheetDefinitions.length)
        },
        {
            name: '_rels/.rels',
            data: buildRootRelationshipsXml()
        },
        {
            name: 'docProps/core.xml',
            data: buildCorePropertiesXml()
        },
        {
            name: 'docProps/app.xml',
            data: buildExtendedPropertiesXml(sheetNames)
        },
        {
            name: 'xl/workbook.xml',
            data: buildWorkbookXml(sheetNames)
        },
        {
            name: 'xl/_rels/workbook.xml.rels',
            data: buildWorkbookRelationshipsXml(sheetNames)
        },
        {
            name: 'xl/styles.xml',
            data: buildStylesXml()
        },
        ...sheetDefinitions.map((sheet, index) => ({
            name: `xl/worksheets/sheet${index + 1}.xml`,
            data: buildWorksheetXml(sheet.rows)
        }))
    ]

    return Buffer.from(zipEntries(files))
}

function formatBoolean(value) {
    return value ? 'Sí' : 'No'
}

function normalizeExportValue(label, value) {
    if (value === null || value === undefined) {
        return '-'
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
        return value
    }

    const normalized = String(value).trim()
    if (normalized) {
        return normalized
    }

    if (label === 'Total convivientes') {
        return 0
    }

    return '-'
}

function flattenConvivientes(convivientes = [], convivienteNumbers = []) {
    return (Array.isArray(convivientes) ? convivientes : [])
        .map((item, index) => {
            const fullName = String(item?.nombre_completo || '').trim()
            const documentId = String(item?.dni_nif || '').trim()
            const relation = String(item?.relacion || '').trim()
            const memberNumber = normalizeMembershipNumber(convivienteNumbers[index])
            const detailParts = [documentId, relation].filter(Boolean)

            if (!fullName) return ''
            const label = memberNumber ? `#${memberNumber} ${fullName}` : fullName
            return detailParts.length > 0 ? `${label} (${detailParts.join(' · ')})` : label
        })
        .filter(Boolean)
        .join(' | ')
}

function flattenDocuments(documentos = [], formatter) {
    return (Array.isArray(documentos) ? documentos : [])
        .map((item) => formatter(item))
        .filter(Boolean)
        .join(' | ')
}

function getAssociationDocumentTypeLabel(type = '') {
    switch (String(type || '').trim()) {
        case 'dni_anverso':
            return 'DNI anverso'
        case 'dni_reverso':
            return 'DNI reverso'
        case 'empadronamiento':
            return 'Empadronamiento'
        default:
            return 'Documento'
    }
}

function sortRecordsForMembership(records = []) {
    return [...records].sort((left, right) => {
        const leftDate = new Date(left?.reviewed_at || left?.submitted_at || left?.created_at || 0).getTime()
        const rightDate = new Date(right?.reviewed_at || right?.submitted_at || right?.created_at || 0).getTime()

        if (leftDate !== rightDate) {
            return leftDate - rightDate
        }

        return Number(left?.numero_expediente || 0) - Number(right?.numero_expediente || 0)
    })
}

function hasAssignedMembershipNumbers(record) {
    if (normalizeMembershipNumber(record?.numero_socio_titular)) {
        return true
    }

    return Array.isArray(record?.convivientes)
        && record.convivientes.some((item) => normalizeMembershipNumber(item?.numero_socio))
}

export function isAssociationRecordIncludedInMasterWorkbook(record) {
    return Boolean(
        record?.estado === 'aceptada'
        || hasAssignedMembershipNumbers(record)
        || record?.submitted_at
        || record?.locked_at
        || record?.firma_hash_sha256
    )
}

function normalizeMembershipNumber(value) {
    const parsed = Number(value)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

function getDeclaredConvivientes(record) {
    return Array.isArray(record?.convivientes)
        ? record.convivientes.filter((item) => item?.nombre_completo)
        : []
}

function takeNextAvailableMembershipNumber(occupiedNumbers) {
    let currentNumber = 1

    while (occupiedNumbers.has(currentNumber)) {
        currentNumber += 1
    }

    occupiedNumbers.add(currentNumber)
    return currentNumber
}

export function buildAssociationMembershipNumbering(records = []) {
    const numberingByRequestId = new Map()
    const occupiedNumbers = new Set()
    const relevantRecords = sortRecordsForMembership(records.filter(isAssociationRecordIncludedInMasterWorkbook))

    for (const record of relevantRecords) {
        const holderNumber = record?.estado === 'aceptada'
            ? normalizeMembershipNumber(record?.numero_socio_titular)
            : null
        const convivienteNumbers = getDeclaredConvivientes(record)
            .map((item) => normalizeMembershipNumber(item?.numero_socio))
            .filter(Boolean)

        if (!holderNumber) {
            continue
        }

        numberingByRequestId.set(record.id, {
            holderNumber,
            convivienteNumbers
        })

        occupiedNumbers.add(holderNumber)
        convivienteNumbers.forEach((value) => occupiedNumbers.add(value))
    }

    for (const record of relevantRecords) {
        if (numberingByRequestId.has(record.id)) {
            continue
        }

        const convivientes = getDeclaredConvivientes(record)
        const holderNumber = takeNextAvailableMembershipNumber(occupiedNumbers)
        const convivienteNumbers = convivientes.map(() => takeNextAvailableMembershipNumber(occupiedNumbers))

        numberingByRequestId.set(record.id, {
            holderNumber,
            convivienteNumbers
        })
    }

    return numberingByRequestId
}

const ASSOCIATION_EXPORT_FIELDS = [
    ['Números de socio asignados', ({ membership }) => [membership?.holderNumber, ...(membership?.convivienteNumbers || [])].filter(Boolean).join(' | ')],
    ['Número socio titular', ({ membership }) => membership?.holderNumber || ''],
    ['Expediente', ({ request }) => request.numero_expediente || ''],
    ['Nombre completo', ({ request }) => request.nombre_completo || ''],
    ['DNI/NIF', ({ request }) => request.dni_nif || ''],
    ['Dirección completa', ({ request }) => request.domicilio || ''],
    ['Código postal', ({ request }) => request.codigo_postal || ''],
    ['Localidad', ({ request }) => request.localidad || ''],
    ['Teléfono', ({ request }) => request.telefono_principal || ''],
    ['Correo electrónico', ({ request }) => request.correo_electronico || ''],
    ['Entidad bancaria', ({ request }) => request.entidad_bancaria || ''],
    ['IBAN', ({ request }) => request.iban || (request.iban_ultimos4 ? `****${request.iban_ultimos4}` : '')],
    ['Empadronamiento requerido', ({ request }) => formatBoolean(request.empadronamiento_requerido)],
    ['Acepta estatutos', ({ request }) => formatBoolean(request.acepta_estatutos)],
    ['Acepta protección de datos', ({ request }) => formatBoolean(request.acepta_proteccion_datos)],
    ['Declara convivientes mayores de edad', ({ request }) => formatBoolean(request.acepta_convivientes_mayores_edad)],
    ['Acepta comunicaciones', ({ request }) => formatBoolean(request.acepta_comunicaciones)],
    ['Acepta imágenes', ({ request }) => formatBoolean(request.acepta_imagenes)],
    ['Números socios convivientes', ({ membership }) => (membership?.convivienteNumbers || []).join(' | ')],
    ['Convivientes', ({ convivientes, membership }) => flattenConvivientes(convivientes, membership?.convivienteNumbers || [])],
    ['Total convivientes', ({ request, convivientes }) => Array.isArray(convivientes) ? convivientes.length : Number(request.convivientes_count || 0)],
    ['Observaciones', ({ request }) => request.observaciones || ''],
    ['Hash firma SHA-256', ({ request, evidence }) => request.firma_hash_sha256 || evidence.document_hash_sha256 || evidence.documentHash || ''],
    ['Referencia sello de tiempo', ({ request, evidence }) => request.firma_sello_tiempo_referencia || evidence.timestamp_reference || evidence.timestampReference || ''],
    ['Fecha sello de tiempo', ({ evidence }) => evidence.timestamp_gen_time || evidence.timestampGeneratedAt || ''],
    ['Huella de sesión', ({ evidence }) => evidence.session_fingerprint || evidence.sessionFingerprint || ''],
    ['Nombres de documentos', ({ documentos }) => flattenDocuments(documentos, (item) => {
        const label = getAssociationDocumentTypeLabel(item?.tipo)
        const filename = String(item?.filename || '').trim()
        return filename ? `${label}: ${filename}` : label
    })],
    ['Tipos de documentos', ({ documentos }) => flattenDocuments(documentos, (item) => item?.tipo || '')],
    ['Hashes de documentos', ({ documentos }) => flattenDocuments(documentos, (item) => item?.sha256 || '')],
    ['Fecha revisión', ({ request }) => formatDateTime(request.reviewed_at)]
]

function buildAssociationRequestFlatEntries(request, convivientes = [], documentos = [], membership = null) {
    const evidence = request?.firma_evidencia_json || {}
    const context = {
        request,
        evidence,
        convivientes,
        documentos,
        membership
    }

    return ASSOCIATION_EXPORT_FIELDS.map(([label, getter]) => [label, normalizeExportValue(label, getter(context))])
}

const MASTER_WORKBOOK_HEADERS = ASSOCIATION_EXPORT_FIELDS.map(([label]) => label)

function buildAssociationMasterRow(item, membership) {
    return buildAssociationRequestFlatEntries(
        item,
        item?.convivientes || [],
        item?.documentos || [],
        membership
    ).map(([, value]) => value)
}

export function buildAssociationIndividualWorkbook({ request, convivientes = [], documentos = [], membership = null }) {
    const relevantRows = buildAssociationRequestFlatEntries(request, convivientes, documentos, membership)
        .filter(([, value]) => String(value ?? '').trim() !== '')

    return buildWorkbookBuffer([
        {
            name: 'Solicitud',
            rows: [
                ['Campo', 'Valor'],
                ...relevantRows
            ]
        }
    ])
}

export function buildAssociationMasterWorkbook(records = []) {
    const relevantRecords = records.filter(isAssociationRecordIncludedInMasterWorkbook)
    const membershipNumbering = buildAssociationMembershipNumbering(relevantRecords)
    const sortedRelevantRecords = [...relevantRecords].sort((left, right) => {
        const leftMembership = membershipNumbering.get(left.id) || null
        const rightMembership = membershipNumbering.get(right.id) || null
        const leftNumber = Number(leftMembership?.holderNumber || 0)
        const rightNumber = Number(rightMembership?.holderNumber || 0)

        if (leftNumber !== rightNumber) {
            return leftNumber - rightNumber
        }

        return Number(left?.numero_expediente || 0) - Number(right?.numero_expediente || 0)
    })

    const relevantRows = sortedRelevantRecords
        .map((item) => buildAssociationMasterRow(item, membershipNumbering.get(item.id) || null))
        .filter((row) => row.some((value) => String(value ?? '').trim() !== ''))

    return buildWorkbookBuffer([
        {
            name: 'Inscripciones',
            rows: [
                MASTER_WORKBOOK_HEADERS,
                ...relevantRows
            ]
        }
    ])
}
