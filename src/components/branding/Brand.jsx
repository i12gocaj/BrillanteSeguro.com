import Image from 'next/image'
import { cn } from '@/lib/utils'

export function BrandIsotype({ className }) {
    return (
        <Image
            src="/brand/isotipo.svg"
            alt=""
            aria-hidden="true"
            draggable="false"
            width={44}
            height={44}
            className={className}
        />
    )
}

export function BrandMark({ className }) {
    return (
        <span className={cn('inline-flex shrink-0 select-none', className)}>
            <BrandIsotype className="block h-full w-auto" />
        </span>
    )
}

export function BrandWordmark({ className, compact = false }) {
    return (
        <span className={cn('leading-none', className)}>
            <span className={cn('font-display lowercase tracking-[0.02em] text-dark-50', compact ? 'text-base min-[480px]:text-lg' : 'text-2xl')}>
                brillanteseguro
            </span>
            <span className={cn('font-display lowercase text-accent-400', compact ? 'text-base min-[480px]:text-lg' : 'text-2xl')}>
                .es
            </span>
        </span>
    )
}

export function BrandLockup({ className, textClassName, compact = false, tagline }) {
    return (
        <div className={cn('inline-flex items-center gap-3', className)}>
            <BrandMark className={compact ? 'h-10' : 'h-11'} />
            <div className="flex flex-col">
                <BrandWordmark compact={compact} className={textClassName} />
                {tagline ? (
                    <span className="mt-1 text-[0.68rem] uppercase tracking-[0.24em] text-dark-500">
                        {tagline}
                    </span>
                ) : null}
            </div>
        </div>
    )
}
