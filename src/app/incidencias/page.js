import { redirect } from 'next/navigation'

export default function IncidenciasPage() {
    redirect('/incidentes?seccion=publica')
}
