import nextVitals from 'eslint-config-next/core-web-vitals'

const config = [
    ...nextVitals,
    {
        ignores: [
            '.next/**',
            '.next_broken_*/**',
            '.open-next/**',
            'node_modules/**',
            'out/**',
            'output/**',
            'public/vendor/**'
        ]
    }
]

export default config
