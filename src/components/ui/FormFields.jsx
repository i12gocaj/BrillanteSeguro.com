'use client'

import { useRef, forwardRef } from 'react'
import { cn } from '@/lib/utils'

export const Input = forwardRef(function Input(
    { label, error, hint, className, ...props },
    ref
) {
    return (
        <div className="w-full">
            {label && (
                <label className="input-label">{label}</label>
            )}
            <input
                ref={ref}
                className={cn('input', error && 'input-error', className)}
                {...props}
            />
            {hint && !error && <p className="input-hint">{hint}</p>}
            {error && <p className="input-error-message">{error}</p>}
        </div>
    )
})

export const Textarea = forwardRef(function Textarea(
    { label, error, hint, rows = 4, maxLength, className, ...props },
    ref
) {
    return (
        <div className="w-full">
            {label && (
                <label className="input-label">{label}</label>
            )}
            <textarea
                ref={ref}
                rows={rows}
                maxLength={maxLength}
                className={cn('input resize-none', error && 'input-error', className)}
                {...props}
            />
            <div className="flex justify-between">
                {hint && !error && <p className="input-hint">{hint}</p>}
                {error && <p className="input-error-message">{error}</p>}
                {maxLength && (
                    <p className="input-hint text-right">
                        {props.value?.length || 0}/{maxLength}
                    </p>
                )}
            </div>
        </div>
    )
})

export const Select = forwardRef(function Select(
    { label, error, hint, options, placeholder, className, fullWidth = true, ...props },
    ref
) {
    return (
        <div className={fullWidth ? 'w-full' : 'w-auto'}>
            {label && (
                <label className="input-label">{label}</label>
            )}
            <select
                ref={ref}
                className={cn('input appearance-none cursor-pointer', error && 'input-error', className)}
                {...props}
            >
                {placeholder && (
                    <option value="" disabled>
                        {placeholder}
                    </option>
                )}
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
            {hint && !error && <p className="input-hint">{hint}</p>}
            {error && <p className="input-error-message">{error}</p>}
        </div>
    )
})

export function Checkbox({ label, error, className, ...props }) {
    return (
        <label className={cn('flex items-center gap-3 cursor-pointer group', className)}>
            <div className="relative">
                <input
                    type="checkbox"
                    className="peer sr-only"
                    {...props}
                />
                <div className="w-5 h-5 rounded-md border-2 border-dark-600 bg-dark-800 
                        peer-checked:bg-primary-500 peer-checked:border-primary-500 
                        peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500/50
                        transition-all duration-200">
                    <svg
                        className="w-full h-full text-white opacity-0 peer-checked:opacity-100 transition-opacity"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={3}
                    >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                </div>
                {props.checked && (
                    <svg
                        className="absolute inset-0 w-5 h-5 text-white"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={3}
                    >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                )}
            </div>
            <span className="text-dark-200 group-hover:text-dark-100 transition-colors">
                {label}
            </span>
            {error && <p className="input-error-message ml-auto">{error}</p>}
        </label>
    )
}

export function Radio({ label, name, options, value, onChange, error, className }) {
    return (
        <div className={cn('space-y-2', className)}>
            {label && <label className="input-label">{label}</label>}
            <div className="space-y-2">
                {options.map((option) => (
                    <label
                        key={option.value}
                        className="flex items-center gap-3 cursor-pointer group"
                        onClick={() => onChange(option.value)}
                    >
                        <div className="relative">
                            <input
                                type="radio"
                                name={name}
                                value={option.value}
                                checked={value === option.value}
                                onChange={(e) => onChange(e.target.value)}
                                className="peer sr-only"
                            />
                            <div className="w-5 h-5 rounded-full border-2 border-dark-600 bg-dark-800 
                              peer-checked:border-primary-500 
                              peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500/50
                              transition-all duration-200">
                                <div className="absolute inset-1 rounded-full bg-primary-500 scale-0 peer-checked:scale-100 transition-transform" />
                            </div>
                            {value === option.value && (
                                <div className="absolute inset-1 rounded-full bg-primary-500" />
                            )}
                        </div>
                        <span className="text-dark-200 group-hover:text-dark-100 transition-colors">
                            {option.label}
                        </span>
                    </label>
                ))}
            </div>
            {error && <p className="input-error-message">{error}</p>}
        </div>
    )
}

export function Switch({ label, checked, onChange, disabled, className }) {
    return (
        <label className={cn('flex items-center gap-3 cursor-pointer', disabled && 'opacity-50 cursor-not-allowed', className)}>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                disabled={disabled}
                onClick={() => !disabled && onChange(!checked)}
                className={cn(
                    'relative w-11 h-6 rounded-full transition-colors duration-200',
                    checked ? 'bg-primary-500' : 'bg-dark-700'
                )}
            >
                <span
                    className={cn(
                        'absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-md transition-transform duration-200',
                        checked && 'translate-x-5'
                    )}
                />
            </button>
            {label && <span className="text-dark-200">{label}</span>}
        </label>
    )
}

export function DateInput({ label, error, value, onChange, onClick, className, placeholder, ...props }) {
    const inputRef = useRef(null)

    return (
        <div className="w-full min-w-0">
            {label && <label className="input-label">{label}</label>}
            <div className="relative">
                <input
                    ref={inputRef}
                    type="date"
                    className={cn(
                        'input min-w-0 max-w-full appearance-none text-sm [color-scheme:dark] w-full pr-12 sm:text-base',
                        error && 'input-error',
                        className
                    )}
                    placeholder={placeholder}
                    value={value}
                    onChange={onChange}
                    onClick={(event) => {
                        onClick?.(event)
                        event.currentTarget.showPicker?.()
                    }}
                    {...props}
                />
                <button
                    type="button"
                    onClick={() => inputRef.current?.showPicker?.()}
                    className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-2xl text-dark-500 transition-colors hover:text-dark-300"
                    aria-label="Abrir calendario"
                >
                    <span aria-hidden="true">
                        📅
                    </span>
                </button>
            </div>
            {error && <p className="input-error-message">{error}</p>}
        </div>
    )
}

export function PriceInput({ label, error, hint, className, ...props }) {
    return (
        <div className="w-full">
            {label && <label className="input-label">{label}</label>}
            <div className="relative">
                <input
                    type="number"
                    step="0.01"
                    min="0"
                    className={cn('input pr-10', error && 'input-error', className)}
                    {...props}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-dark-500">
                    €
                </span>
            </div>
            {hint && !error && <p className="input-hint">{hint}</p>}
            {error && <p className="input-error-message">{error}</p>}
        </div>
    )
}

export function FormSection({ title, description, children, className }) {
    return (
        <div className={cn('space-y-4', className)}>
            {(title || description) && (
                <div className="mb-4">
                    {title && <h3 className="text-lg font-semibold text-dark-100">{title}</h3>}
                    {description && <p className="text-sm text-dark-400 mt-1">{description}</p>}
                </div>
            )}
            {children}
        </div>
    )
}
