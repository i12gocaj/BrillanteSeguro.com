const MIN_ADDRESS_QUERY_LENGTH = 2
const MAX_ADDRESS_QUERY_LENGTH = 120

function normalizeAddressQuery(value) {
    return String(value || '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, MAX_ADDRESS_QUERY_LENGTH)
}

export async function searchAddresses(query) {
    const normalizedQuery = normalizeAddressQuery(query)
    if (normalizedQuery.length < MIN_ADDRESS_QUERY_LENGTH) return []

    try {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams({ q: normalizedQuery })
            const response = await fetch(`/api/geocoding/search?${params}`, {
                method: 'GET',
                credentials: 'same-origin',
                headers: {
                    'Accept': 'application/json'
                }
            })

            if (!response.ok) return []

            const contentType = response.headers.get('content-type') || ''
            if (!contentType.includes('application/json')) {
                return []
            }

            const data = await response.json()
            return Array.isArray(data?.results) ? data.results : []
        }

        return await searchAddressesDirect(normalizedQuery)
    } catch (error) {
        console.error('Error searching addresses:', error)
        return []
    }
}

export async function searchAddressesDirect(query) {
    const normalizedQuery = normalizeAddressQuery(query)
    if (normalizedQuery.length < MIN_ADDRESS_QUERY_LENGTH) return []

    const candidates = buildSearchQueries(normalizedQuery)
    const matches = []
    const seenMatches = new Set()

    for (let index = 0; index < candidates.length; index += 1) {
        const candidate = candidates[index]
        const results = await executeSearch(candidate, '-5.0,37.8,-4.6,38.0', '1', normalizedQuery)

        for (const result of results) {
            const resultKey = normalizeComparableText(result.shortName)

            if (seenMatches.has(resultKey)) continue
            seenMatches.add(resultKey)
            matches.push(result)
        }

        if (matches.length > 0) {
            break
        }
    }

    return matches.slice(0, 10)
}

async function executeSearch(q, viewbox, bounded, rawQuery = q) {
    const params = new URLSearchParams({
        q,
        format: 'json',
        addressdetails: '1',
        limit: '10',
        countrycodes: 'es',
        viewbox,
        bounded
    })

    const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params}`,
        {
            headers: {
                'Accept-Language': 'es',
                'User-Agent': 'brillanteseguro.es/1.0'
            }
        }
    )

    if (!response.ok) return []

    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
        return []
    }

    const data = await response.json()
    return data.map(item => ({
        id: item.place_id,
        name: item.display_name,
        shortName: formatShortAddress(item, rawQuery),
        lat: parseFloat(item.lat),
        lng: parseFloat(item.lon),
        type: item.type
    }))
}

function compactQuery(value) {
    return String(value || '')
        .replace(/[.,]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

function buildSearchQueries(rawQuery) {
    const candidates = []
    const seen = new Set()
    const compactRawQuery = compactQuery(rawQuery)
    const words = compactRawQuery.split(' ').filter(Boolean)
    const hasCordoba = /\bc[oó]rdoba\b/i.test(compactRawQuery)
    const hasStreetPrefix = /^(calle|c\/|avenida|avda|paseo|plaza|camino|carretera|ronda|glorieta|pasaje)\b/i.test(compactRawQuery)

    const addCandidate = (value) => {
        const nextValue = compactQuery(value)
        if (!nextValue) return

        const normalizedKey = normalizeComparableText(nextValue)
        if (!normalizedKey || seen.has(normalizedKey)) return

        seen.add(normalizedKey)
        candidates.push(nextValue)
    }

    addCandidate(compactRawQuery)

    const normalizedStreetQuery = hasStreetPrefix
        ? compactRawQuery
        : `Calle ${compactRawQuery}`
    addCandidate(hasCordoba ? normalizedStreetQuery : `${normalizedStreetQuery}, Córdoba`)

    const trailingNumber = words.at(-1)?.match(/^\d+[a-z]?$/i) ? words.at(-1) : ''
    const baseWords = trailingNumber ? words.slice(0, -1) : words
    if (baseWords.length >= 2) {
        const fallbackTail = baseWords.slice(-2).join(' ')
        const fallbackStreetQuery = `Calle ${fallbackTail}${trailingNumber ? ` ${trailingNumber}` : ''}`
        addCandidate(hasCordoba ? fallbackStreetQuery : `${fallbackStreetQuery}, Córdoba`)

        const fallbackDistrictQuery = `${fallbackTail}${hasCordoba ? '' : ', Córdoba'}`
        addCandidate(fallbackDistrictQuery)

        const fallbackStreetWithoutNumber = `Calle ${fallbackTail}`
        addCandidate(hasCordoba ? fallbackStreetWithoutNumber : `${fallbackStreetWithoutNumber}, Córdoba`)
    }

    if (baseWords.length >= 3) {
        const fallbackTail = baseWords.slice(-3).join(' ')
        const fallbackStreetQuery = `Calle ${fallbackTail}${trailingNumber ? ` ${trailingNumber}` : ''}`
        addCandidate(hasCordoba ? fallbackStreetQuery : `${fallbackStreetQuery}, Córdoba`)

        const fallbackDistrictQuery = `${fallbackTail}${hasCordoba ? '' : ', Córdoba'}`
        addCandidate(fallbackDistrictQuery)
    }

    return candidates
}

const STREET_QUALIFIER_TOKENS = new Set([
    'calle',
    'c',
    'avenida',
    'avda',
    'paseo',
    'plaza',
    'camino',
    'carretera',
    'ronda',
    'glorieta',
    'pasaje',
    'cordoba'
])

function normalizeComparableText(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[.,]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

function getComparableTokens(value) {
    return normalizeComparableText(value)
        .split(' ')
        .filter((token) => token && !STREET_QUALIFIER_TOKENS.has(token) && !/^\d+[a-z]?$/i.test(token))
}

function getTrailingHouseNumber(value) {
    const normalizedValue = normalizeComparableText(value)
    const match = normalizedValue.match(/\b(\d+[a-z]?)\b(?!.*\b\d+[a-z]?\b)/i)
    return match ? match[1].toUpperCase() : null
}

function inferHouseNumberFromQuery(query, roadName) {
    const normalizedQuery = normalizeComparableText(query)
    const normalizedRoad = normalizeComparableText(roadName)
    const trailingHouseNumber = getTrailingHouseNumber(query)

    if (!normalizedQuery || !normalizedRoad || !trailingHouseNumber) return null

    const roadIndex = normalizedQuery.indexOf(normalizedRoad)
    if (roadIndex >= 0) {
        const afterRoad = normalizedQuery.slice(roadIndex + normalizedRoad.length)
        const matchAfterRoad = afterRoad.match(/\b(\d+[a-z]?)\b/i)
        if (matchAfterRoad) return matchAfterRoad[1].toUpperCase()

        const beforeRoad = normalizedQuery.slice(0, roadIndex)
        const matchBeforeRoad = beforeRoad.match(/(\d+[a-z]?)\s*$/i)
        if (matchBeforeRoad) return matchBeforeRoad[1].toUpperCase()
    }

    const roadTokens = getComparableTokens(roadName)
    const queryTokens = getComparableTokens(query)
    const sharedTokens = roadTokens.filter((token) => queryTokens.includes(token))
    const minimumSharedTokens = Math.min(2, roadTokens.length)

    if (minimumSharedTokens > 0 && sharedTokens.length >= minimumSharedTokens) {
        return trailingHouseNumber
    }

    return null
}

function formatShortAddress(item, rawQuery = '') {
    const parts = []
    const roadName = item.address?.road
    const houseNumber = item.address?.house_number || inferHouseNumberFromQuery(rawQuery, roadName)

    if (roadName) parts.push(roadName)
    if (parts[0] && houseNumber) parts[0] += ` ${houseNumber}`
    if (item.address?.suburb) parts.push(item.address.suburb)
    if (item.address?.city || item.address?.town || item.address?.village) {
        parts.push(item.address.city || item.address.town || item.address.village)
    }
    return parts.join(', ') || item.display_name.split(',').slice(0, 2).join(',')
}

function isFiniteCoordinate(value) {
    return typeof value === 'number' && Number.isFinite(value)
}

export async function resolveAddressSelection(address) {
    const trimmedAddress = address?.trim()
    if (!trimmedAddress || trimmedAddress.length < 2) return null

    const addresses = await searchAddresses(trimmedAddress)
    if (addresses.length === 0) return null

    const firstResult = addresses[0]
    return {
        address: firstResult.shortName,
        fullAddress: firstResult.name,
        lat: firstResult.lat,
        lng: firstResult.lng
    }
}

export async function ensureResolvedLocation({ address, lat, lng, source, allowSearchFallback = false }) {
    if (isFiniteCoordinate(lat) && isFiniteCoordinate(lng)) {
        return {
            address: address?.trim() || '',
            lat,
            lng,
            resolved: source === 'gps'
        }
    }

    if (!allowSearchFallback) {
        return {
            address: address?.trim() || '',
            lat: null,
            lng: null,
            resolved: false
        }
    }

    const resolvedLocation = await resolveAddressSelection(address)
    if (!resolvedLocation) {
        return {
            address: address?.trim() || '',
            lat: null,
            lng: null,
            resolved: false
        }
    }

    return {
        ...resolvedLocation,
        resolved: true
    }
}
