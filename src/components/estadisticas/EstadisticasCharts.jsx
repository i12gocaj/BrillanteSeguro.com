'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, CartesianGrid } from 'recharts'

const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.08 } }
}

const itemVariants = {
    hidden: { opacity: 0, y: 30, scale: 0.95 },
    visible: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 100, damping: 15 } }
}

const counterVariants = {
    hidden: { opacity: 0, scale: 0.5 },
    visible: { opacity: 1, scale: 1, transition: { type: 'spring', stiffness: 200, damping: 20, delay: 0.2 } }
}

function CustomTooltip({ active, payload, label }) {
    if (active && payload && payload.length) {
        return (
            <div className="bg-dark-900 border border-dark-700 p-3 rounded-xl shadow-lg">
                <p className="text-dark-200 font-medium mb-1">{label}</p>
                <p className="text-primary-400 font-bold">
                    Cantidad: {payload[0].value}
                </p>
            </div>
        )
    }

    return null
}

function AnimatedNumber({ value, suffix = '' }) {
    return (
        <motion.span variants={counterVariants} className="tabular-nums">
            {value}{suffix}
        </motion.span>
    )
}

function KpiCard({ label, value, suffix = '', icon, gradient, subtitle }) {
    return (
        <motion.div variants={itemVariants} className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-dark-800 to-dark-900 border border-dark-700/50 p-6 hover:border-dark-600 transition-all duration-300">
            <div className={`absolute -inset-1 bg-gradient-to-r ${gradient} opacity-0 group-hover:opacity-20 blur-xl transition-opacity duration-500`} />

            <div className="relative z-10 flex items-start justify-between">
                <div>
                    <p className="text-dark-400 text-xs font-semibold uppercase tracking-wider mb-2">{label}</p>
                    <div className={`text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r ${gradient}`}>
                        <AnimatedNumber value={value} suffix={suffix} />
                    </div>
                    {subtitle && <p className="text-dark-500 text-xs mt-2">{subtitle}</p>}
                </div>
                <motion.span
                    className="text-3xl opacity-60 group-hover:opacity-100 group-hover:scale-110 transition-all duration-300"
                    whileHover={{ rotate: [0, -10, 10, 0] }}
                >
                    {icon}
                </motion.span>
            </div>

            <div className={`absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r ${gradient} opacity-40 group-hover:opacity-70 transition-opacity`} />
        </motion.div>
    )
}

function compactLabel(value, maxLength = 18) {
    if (!value || value.length <= maxLength) return value
    return `${value.slice(0, maxLength - 1).trimEnd()}…`
}

function formatTimeSlotLabel(value) {
    return value?.split(' (')[0] || value
}

export default function EstadisticasCharts({
    metrics,
    statsSeguridad,
    statsPublicas,
    statsTimos,
    statsFranja,
    statsMascotas,
    statsMercadoCategorias,
    statsMercadoOperaciones,
    statsProfesionalesCategorias
}) {
    const [isCompact, setIsCompact] = useState(false)

    useEffect(() => {
        const updateViewport = () => setIsCompact(window.innerWidth < 640)
        updateViewport()
        window.addEventListener('resize', updateViewport)
        return () => window.removeEventListener('resize', updateViewport)
    }, [])

    return (
        <motion.div variants={containerVariants} initial="hidden" animate="visible" className="space-y-8">
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-8 gap-4">
                <KpiCard label="Actividad Total" value={metrics.total} icon="📊" gradient="from-blue-500 to-cyan-400" />
                <KpiCard label="Seguridad" value={metrics.totalSeguridad} icon="🛡️" gradient="from-red-500 to-orange-400" />
                <KpiCard label="Vía Pública" value={metrics.totalPublicas} subtitle={`${metrics.sinResolver} sin resolver`} icon="🚧" gradient="from-yellow-400 to-amber-500" />
                <KpiCard label="Timos" value={metrics.totalTimos} icon="🎭" gradient="from-pink-500 to-rose-400" />
                <KpiCard label="Mascotas" value={metrics.totalMascotas} subtitle="alertas activas" icon="🐾" gradient="from-violet-500 to-fuchsia-400" />
                <KpiCard label="Mercado" value={metrics.totalMercado} subtitle="anuncios activos" icon="🛍️" gradient="from-sky-500 to-indigo-400" />
                <KpiCard label="Profesionales" value={metrics.totalProfesionales} subtitle="fichas visibles" icon="🧰" gradient="from-emerald-500 to-teal-400" />
                <KpiCard label="Resueltas" value={metrics.tasaSolucion} suffix="%" subtitle="vía pública" icon="✅" gradient="from-green-500 to-emerald-400" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <motion.div variants={itemVariants} className="card p-6 bg-dark-900/70 backdrop-blur-sm border-dark-700/50">
                    <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                        🛡️ Incidentes de Seguridad
                    </h3>
                    {statsSeguridad.length > 0 ? (
                        <div className="h-[260px]">
                            <ResponsiveContainer>
                                <BarChart data={statsSeguridad} layout="vertical" margin={{ left: 0, right: 20 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                                    <XAxis type="number" stroke="#475569" fontSize={11} />
                                    <YAxis
                                        dataKey="name"
                                        type="category"
                                        width={isCompact ? 96 : 132}
                                        stroke="#64748b"
                                        fontSize={isCompact ? 9 : 10}
                                        tick={{ fill: '#94a3b8' }}
                                        tickFormatter={(value) => compactLabel(value, isCompact ? 14 : 24)}
                                    />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Bar dataKey="value" radius={[0, 8, 8, 0]} animationDuration={1200}>
                                        {statsSeguridad.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    ) : <p className="text-dark-500 text-center py-16">Sin datos de seguridad</p>}
                </motion.div>

                <motion.div variants={itemVariants} className="card p-6 bg-dark-900/70 backdrop-blur-sm border-dark-700/50">
                    <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                        🚧 Incidencias Vía Pública
                    </h3>
                    {statsPublicas.length > 0 ? (
                        <div className="h-[260px] relative">
                            <ResponsiveContainer>
                                <PieChart>
                                    <Pie
                                        data={statsPublicas}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={isCompact ? 42 : 50}
                                        outerRadius={isCompact ? 70 : 80}
                                        paddingAngle={4}
                                        stroke="none"
                                        animationDuration={1200}
                                    >
                                        {statsPublicas.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                                    </Pie>
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: '#0f172a',
                                            borderRadius: '12px',
                                            border: '1px solid #1e293b',
                                            color: '#e2e8f0'
                                        }}
                                        itemStyle={{ color: '#e2e8f0' }}
                                        labelStyle={{ color: '#94a3b8' }}
                                    />
                                    {!isCompact && <Legend iconType="circle" />}
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none pb-10">
                                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5, type: 'spring' }} className="text-center">
                                    <span className="text-3xl font-black text-white">{metrics.totalPublicas}</span>
                                </motion.div>
                            </div>
                            {isCompact && (
                                <div className="mt-4 grid grid-cols-2 gap-2">
                                    {statsPublicas.map((entry) => (
                                        <div key={entry.name} className="flex items-center gap-2 text-xs text-dark-300">
                                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                                            <span>{entry.name}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : <p className="text-dark-500 text-center py-16">Sin datos</p>}
                </motion.div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <motion.div variants={itemVariants} className="card p-6 bg-dark-900/70 backdrop-blur-sm border-dark-700/50">
                    <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                        🎭 Tipos de Timos <span className="text-dark-500 text-sm font-normal">({metrics.totalTimos})</span>
                    </h3>
                    {statsTimos.length > 0 ? (
                        <div className="grid grid-cols-2 gap-3">
                            {statsTimos.map((item, index) => (
                                <motion.div
                                    key={index}
                                    initial={{ opacity: 0, scale: 0.8 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={{ delay: 0.1 * index }}
                                    whileHover={{ scale: 1.03 }}
                                    className="bg-dark-800/80 p-4 rounded-xl border border-dark-700 hover:border-dark-600 transition-all"
                                >
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="text-dark-300 text-sm font-medium">{item.name}</span>
                                        <span className="text-2xl font-black" style={{ color: item.color }}>{item.value}</span>
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-12 bg-dark-800/30 rounded-xl border border-dashed border-dark-700">
                            <span className="text-4xl">🛡️</span>
                            <p className="text-dark-400 mt-2">Sin timos reportados</p>
                        </div>
                    )}
                </motion.div>

                <motion.div variants={itemVariants} className="card p-6 bg-dark-900/70 backdrop-blur-sm border-dark-700/50">
                    <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                        🕐 Cuándo Ocurren los Incidentes
                    </h3>
                    {statsFranja.length > 0 ? (
                        <div className="h-[200px]">
                            <ResponsiveContainer>
                                <BarChart data={statsFranja} margin={{ left: -15, right: 10, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                    <XAxis
                                        dataKey="name"
                                        stroke="#64748b"
                                        fontSize={isCompact ? 9 : 10}
                                        tickFormatter={formatTimeSlotLabel}
                                        interval={0}
                                    />
                                    <YAxis stroke="#475569" fontSize={11} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Bar dataKey="value" fill="#6366f1" radius={[6, 6, 0, 0]} animationDuration={1200} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div className="text-center py-12 bg-dark-800/30 rounded-xl border border-dashed border-dark-700">
                            <span className="text-4xl">📊</span>
                            <p className="text-dark-400 mt-2">Sin datos de franja horaria</p>
                        </div>
                    )}
                </motion.div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <motion.div variants={itemVariants} className="card p-6 bg-dark-900/70 backdrop-blur-sm border-dark-700/50">
                    <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                        🐾 Mascotas Perdidas Activas <span className="text-dark-500 text-sm font-normal">({metrics.totalMascotas})</span>
                    </h3>
                    {statsMascotas.length > 0 ? (
                        <div className="h-[260px]">
                            <ResponsiveContainer>
                                <BarChart data={statsMascotas} margin={{ left: -15, right: 10, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                    <XAxis dataKey="name" stroke="#64748b" fontSize={11} interval={0} />
                                    <YAxis stroke="#475569" fontSize={11} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Bar dataKey="value" radius={[8, 8, 0, 0]} animationDuration={1200}>
                                        {statsMascotas.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div className="text-center py-12 bg-dark-800/30 rounded-xl border border-dashed border-dark-700">
                            <span className="text-4xl">🐾</span>
                            <p className="text-dark-400 mt-2">Sin alertas activas de mascotas en este periodo</p>
                        </div>
                    )}
                </motion.div>

                <motion.div variants={itemVariants} className="card p-6 bg-dark-900/70 backdrop-blur-sm border-dark-700/50">
                    <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                        🛍️ Mercado Activo por Categoría <span className="text-dark-500 text-sm font-normal">({metrics.totalMercado})</span>
                    </h3>
                    {statsMercadoCategorias.length > 0 ? (
                        <div className="space-y-4">
                            <div className="h-[220px]">
                                <ResponsiveContainer>
                                    <BarChart data={statsMercadoCategorias} layout="vertical" margin={{ left: 0, right: 20 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                                        <XAxis type="number" stroke="#475569" fontSize={11} />
                                        <YAxis
                                            dataKey="name"
                                            type="category"
                                            width={isCompact ? 92 : 118}
                                            stroke="#64748b"
                                            fontSize={isCompact ? 9 : 10}
                                            tick={{ fill: '#94a3b8' }}
                                            tickFormatter={(value) => compactLabel(value, isCompact ? 13 : 18)}
                                        />
                                        <Tooltip content={<CustomTooltip />} />
                                        <Bar dataKey="value" radius={[0, 8, 8, 0]} animationDuration={1200}>
                                            {statsMercadoCategorias.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {statsMercadoOperaciones.map((item, index) => (
                                    <motion.div
                                        key={index}
                                        initial={{ opacity: 0, y: 8 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: 0.08 * index }}
                                        className="rounded-xl border border-dark-700 bg-dark-800/70 px-4 py-3"
                                    >
                                        <p className="text-xs uppercase tracking-wide text-dark-500 mb-1">{item.name}</p>
                                        <p className="text-2xl font-black text-white">{item.value}</p>
                                    </motion.div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-12 bg-dark-800/30 rounded-xl border border-dashed border-dark-700">
                            <span className="text-4xl">🛒</span>
                            <p className="text-dark-400 mt-2">Sin actividad de mercado en este periodo</p>
                        </div>
                    )}
                </motion.div>

                <motion.div variants={itemVariants} className="card p-6 bg-dark-900/70 backdrop-blur-sm border-dark-700/50">
                    <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                        🧰 Agenda Profesional <span className="text-dark-500 text-sm font-normal">({metrics.totalProfesionales})</span>
                    </h3>
                    {statsProfesionalesCategorias.length > 0 ? (
                        <div className="space-y-4">
                            <div className="h-[220px]">
                                <ResponsiveContainer>
                                    <BarChart data={statsProfesionalesCategorias} layout="vertical" margin={{ left: 0, right: 20 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                                        <XAxis type="number" stroke="#475569" fontSize={11} />
                                        <YAxis
                                            dataKey="name"
                                            type="category"
                                            width={isCompact ? 92 : 118}
                                            stroke="#64748b"
                                            fontSize={isCompact ? 9 : 10}
                                            tick={{ fill: '#94a3b8' }}
                                            tickFormatter={(value) => compactLabel(value, isCompact ? 13 : 18)}
                                        />
                                        <Tooltip content={<CustomTooltip />} />
                                        <Bar dataKey="value" radius={[0, 8, 8, 0]} animationDuration={1200}>
                                            {statsProfesionalesCategorias.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-12 bg-dark-800/30 rounded-xl border border-dashed border-dark-700">
                            <span className="text-4xl">🧰</span>
                            <p className="text-dark-400 mt-2">Sin fichas profesionales activas en este periodo</p>
                        </div>
                    )}
                </motion.div>
            </div>
        </motion.div>
    )
}
