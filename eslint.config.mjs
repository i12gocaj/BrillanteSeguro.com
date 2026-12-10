import nextVitals from 'eslint-config-next/core-web-vitals'

const config = [
    ...nextVitals,
    {
        files: ['src/components/map/**/*.{js,jsx}'],
        rules: { 'no-undef': 'error' }
    },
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
