import Link from 'next/link'
import { Header } from '@/components/layout/Header'
import { BrandLockup, BrandMark } from '@/components/branding/Brand'
import { LEGAL_LINKS, LEGAL_UPDATED_LABEL } from '@/lib/legal'

export function LegalLayout({ eyebrow = 'Información legal', title, intro, children }) {
    return (
        <div className="min-h-screen bg-dark-950">
            <Header />

            <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
                <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.03] px-6 py-8 shadow-[0_36px_90px_-60px_rgba(0,0,0,0.9)] sm:px-8">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(201,158,96,0.14),transparent_38%)]" />
                    <div className="relative max-w-3xl">
                        <p className="section-kicker mb-5">{eyebrow}</p>
                        <h1 className="font-display text-4xl leading-tight text-dark-50 sm:text-5xl">
                            {title}
                        </h1>
                        <p className="mt-5 max-w-2xl text-base leading-7 text-dark-300 sm:text-lg">
                            {intro}
                        </p>
                        <p className="mt-6 text-sm text-dark-500">
                            Última actualización: {LEGAL_UPDATED_LABEL}
                        </p>
                    </div>
                </section>

                <section className="mt-8 rounded-[2rem] border border-white/10 bg-dark-900/55 p-6 sm:p-8">
                    <div className="space-y-8 text-sm leading-7 text-dark-300 sm:text-base">
                        {children}
                    </div>
                </section>
            </main>

            <footer className="border-t border-white/10 bg-dark-950/70 py-10">
                <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
                    <>
                        <BrandLockup compact className="md:hidden" />
                        <BrandMark className="hidden h-8 md:inline-flex" />
                    </>

                    <div className="flex flex-wrap items-center gap-5 text-sm text-dark-400">
                        {LEGAL_LINKS.map((link) => (
                            <Link key={link.href} href={link.href} className="transition-colors hover:text-dark-200">
                                {link.label}
                            </Link>
                        ))}
                        <Link href="/" className="transition-colors hover:text-dark-200">
                            Volver al inicio
                        </Link>
                    </div>
                </div>
            </footer>
        </div>
    )
}
