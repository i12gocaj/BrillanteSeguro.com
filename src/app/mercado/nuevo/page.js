import { redirect } from 'next/navigation'

export default function NuevoAnuncioPage() {
    redirect('/mercado?nuevo=1')
}
