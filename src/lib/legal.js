export const LEGAL_UPDATED_LABEL = '9 de septiembre de 2026'

export const LEGAL_ASSOCIATION = {
    name: process.env.NEXT_PUBLIC_ASSOCIATION_NAME || 'Asociación de Vecinos de El Brillante',
    taxId: process.env.NEXT_PUBLIC_ASSOCIATION_TAX_ID || 'Configurable en entorno privado',
    address: process.env.NEXT_PUBLIC_ASSOCIATION_ADDRESS || 'Córdoba',
    email: process.env.NEXT_PUBLIC_ASSOCIATION_EMAIL || 'asociacion@example.com'
}

export const LEGAL_OWNER = {
    name: process.env.NEXT_PUBLIC_LEGAL_OWNER_NAME || 'Responsable de BrillanteSeguro',
    taxId: process.env.NEXT_PUBLIC_LEGAL_OWNER_TAX_ID || 'Configurable en entorno privado',
    address: process.env.NEXT_PUBLIC_LEGAL_OWNER_ADDRESS || 'Córdoba',
    email: process.env.NEXT_PUBLIC_LEGAL_OWNER_EMAIL || 'contacto@example.com',
    role: 'Desarrollo, propiedad tecnológica y administración de brillanteseguro.es',
    linkedin: process.env.NEXT_PUBLIC_LEGAL_OWNER_LINKEDIN || 'https://example.com'
}

export const LEGAL_LINKS = [
    { href: '/aviso-legal', label: 'Aviso legal' },
    { href: '/privacidad', label: 'Privacidad' },
    { href: '/cookies', label: 'Cookies' },
    { href: '/terminos', label: 'Términos' }
]
