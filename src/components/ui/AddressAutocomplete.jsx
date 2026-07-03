'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { searchAddresses } from '@/lib/geocoding'
import { cn, debounce } from '@/lib/utils'

export default function AddressAutocomplete({
    label,
    value,
    onChange,
    onSelect,
    placeholder = 'Escribe una calle y número o una zona...',
    hint,
    error,
    className,
    disabled = false,
    requireSelection = false,
    selectionConfirmed = false,
    pendingSelectionHint = 'Escribe y elige una sugerencia para confirmar la ubicación.'
}) {
    const [query, setQuery] = useState(value || '')
    const [results, setResults] = useState([])
    const [isLoading, setIsLoading] = useState(false)
    const [isOpen, setIsOpen] = useState(false)
    const [selectedIndex, setSelectedIndex] = useState(-1)
    const [hasSelectedAddress, setHasSelectedAddress] = useState(selectionConfirmed)
    const [isInputFocused, setIsInputFocused] = useState(false)
    const wrapperRef = useRef(null)
    const isSelectingRef = useRef(false)
    const skipNextSearchRef = useRef(false)

    const debouncedSearch = useMemo(() => {
        let searchRequestId = 0

        const runSearch = debounce(async (searchQuery, shouldOpenDropdown) => {
            const normalizedQuery = searchQuery.trim()
            const requestId = ++searchRequestId

            if (normalizedQuery.length < 2) {
                setResults([])
                setIsLoading(false)
                setIsOpen(false)
                return
            }

            setIsLoading(true)
            const addresses = await searchAddresses(normalizedQuery)

            if (requestId !== searchRequestId) {
                return
            }

            setResults(addresses)
            setIsLoading(false)
            setIsOpen(shouldOpenDropdown && addresses.length > 0)
        }, 300)

        runSearch.invalidate = () => {
            searchRequestId += 1
        }

        return runSearch
    }, [])

    useEffect(() => {
        if (value === undefined) return

        setQuery((currentQuery) => (value !== currentQuery ? value : currentQuery))
        if (!value) {
            debouncedSearch.invalidate?.()
            setHasSelectedAddress(false)
            setResults([])
            setIsOpen(false)
        }
    }, [value, debouncedSearch])

    useEffect(() => {
        setHasSelectedAddress(selectionConfirmed)
    }, [selectionConfirmed])

    useEffect(() => {
        if (disabled) {
            debouncedSearch.invalidate?.()
            setIsLoading(false)
            setResults([])
            setIsOpen(false)
            return
        }

        if (skipNextSearchRef.current) {
            skipNextSearchRef.current = false
            setIsLoading(false)
            return
        }

        debouncedSearch(query, isInputFocused)
        if (!query) {
            debouncedSearch.invalidate?.()
            setIsLoading(false)
            setResults([])
            setIsOpen(false)
        }
    }, [query, isInputFocused, debouncedSearch, disabled])

    useEffect(() => {
        if (!isInputFocused) {
            setIsOpen(false)
            return
        }

        if (results.length > 0) {
            setIsOpen(true)
        }
    }, [isInputFocused, results])

    // Close dropdown on outside click
    useEffect(() => {
        function handleClickOutside(event) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
                setIsOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    const handleInputChange = (e) => {
        if (disabled) return

        const newValue = e.target.value
        skipNextSearchRef.current = false
        setQuery(newValue)
        onChange?.(newValue)
        setSelectedIndex(-1)
        setResults([])
        setIsOpen(false)
        if (newValue.trim().length < 2) {
            setIsLoading(false)
        }
        if (requireSelection) {
            setHasSelectedAddress(false)
        }
    }

    const handleSelect = (result) => {
        if (disabled) return

        debouncedSearch.invalidate?.()
        skipNextSearchRef.current = true
        setQuery(result.shortName)
        onChange?.(result.shortName)
        onSelect?.({
            address: result.shortName,
            fullAddress: result.name,
            lat: result.lat,
            lng: result.lng
        })
        setIsOpen(false)
        setResults([])
        setSelectedIndex(-1)
        setHasSelectedAddress(true)
        setTimeout(() => {
            isSelectingRef.current = false
        }, 0)
    }

    const handleBlur = async () => {
        if (disabled) return

        if (isSelectingRef.current) return

        setIsInputFocused(false)
        // Small delay to allow click on suggestion to fire first
        setTimeout(() => {
            if (isSelectingRef.current) return
            setIsOpen(false)
        }, 200)
    }

    const handleKeyDown = (e) => {
        if (disabled) return

        if (!isOpen || results.length === 0) return

        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault()
                setSelectedIndex(prev =>
                    prev < results.length - 1 ? prev + 1 : 0
                )
                break
            case 'ArrowUp':
                e.preventDefault()
                setSelectedIndex(prev =>
                    prev > 0 ? prev - 1 : results.length - 1
                )
                break
            case 'Enter':
                e.preventDefault()
                if (selectedIndex >= 0 && results[selectedIndex]) {
                    handleSelect(results[selectedIndex])
                }
                break
            case 'Escape':
                setIsOpen(false)
                break
        }
    }

    return (
        <div ref={wrapperRef} className={cn('relative w-full', className)}>
            {label && (
                <label className="input-label">{label}</label>
            )}

            <div className="relative">
                <input
                    type="text"
                    value={query}
                    disabled={disabled}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDown}
                    onFocus={() => {
                        if (disabled) return
                        setIsInputFocused(true)
                        if (results.length > 0) setIsOpen(true)
                    }}
                    onBlur={handleBlur}
                    placeholder={placeholder}
                    className={cn('input pr-10', error && 'input-error', disabled && 'cursor-not-allowed opacity-70')}
                    autoComplete="off"
                />

                {/* Loading/Search icon */}
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    {isLoading ? (
                        <svg className="w-5 h-5 text-dark-500 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                    ) : (
                        <svg className="w-5 h-5 text-dark-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                    )}
                </div>
            </div>

            {/* Dropdown results */}
            {isOpen && results.length > 0 && (
                <div className="absolute z-50 w-full mt-1 bg-dark-800 border border-dark-700 rounded-xl shadow-xl overflow-hidden">
                    <ul className="max-h-60 overflow-y-auto">
                        {results.map((result, index) => (
                            <li key={result.id}>
                                <button
                                    type="button"
                                    onPointerDown={(event) => {
                                        event.preventDefault()
                                        isSelectingRef.current = true
                                        handleSelect(result)
                                    }}
                                    className={cn(
                                        'w-full px-4 py-3 text-left transition-colors flex items-start gap-3',
                                        index === selectedIndex
                                            ? 'bg-primary-500/20 text-primary-300'
                                            : 'hover:bg-dark-700 text-dark-200'
                                    )}
                                >
                                    <svg className="w-5 h-5 text-dark-500 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                    </svg>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-medium truncate">{result.shortName}</p>
                                        <p className="text-xs text-dark-500 truncate">{result.name}</p>
                                    </div>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {/* No results message */}
            {isOpen && query.length >= 3 && results.length === 0 && !isLoading && (
                <div className="absolute z-50 w-full mt-1 bg-dark-800 border border-dark-700 rounded-xl shadow-xl p-4 text-center text-sm">
                    <p className="text-dark-300 font-medium">No se encontraron resultados</p>
                    <p className="mt-1 text-dark-500">
                        Prueba con calle y número. Si hay una errata, corrige una palabra o usa tu GPS.
                    </p>
                </div>
            )}

            {hint && !error && <p className="input-hint">{hint}</p>}
            {requireSelection && !disabled && query.length >= 2 && !hasSelectedAddress && !error && (
                <p className="input-hint text-warning-400">{pendingSelectionHint}</p>
            )}
            {error && <p className="input-error-message">{error}</p>}
        </div>
    )
}
