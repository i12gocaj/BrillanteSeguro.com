# BrillanteSeguro

Neighbourhood platform for organizing alerts, incidents, and association workflows in El Brillante, Córdoba.

It started from a very specific problem: existing WhatsApp groups were useful for quick alerts, but important information about robberies, suspicious activity, scams, public-space issues, or lost pets quickly disappeared between hundreds of daily messages. BrillanteSeguro turns those messages into structured records that can be searched, filtered, mapped, and reviewed over time.

It does not replace emergency services or police reports. Its purpose is to give the neighbourhood a shared, organized memory that can help detect patterns and make better decisions.

More than 400 neighbours registered.

## What It Includes

- Security alerts: burglaries, attempts, suspicious activity, and related reports.
- Public-space incidents: streetlights, pavements, urban furniture, broken glass, and other issues.
- Scam and fraud warnings, especially useful for prevention among neighbours.
- Lost pet alerts.
- Map, heatmap, filters by type, area, and date.
- Statistics for trends, categories, and time slots.
- Home security checklist.
- Full association enrollment workflow: form, documentation, household members, handwritten signature with OTP, and support for AutoFirma (the Spanish government's e-signature app).
- Admin and moderation panels.
- Second-hand neighbourhood marketplace.
- Professional and local services directory recommended by the community.

## Screenshots

Screenshots use test data and sanitized text.

| Dashboard | Security Alerts |
| --- | --- |
| <img src="docs/screenshots/01-dashboard.png" width="420" alt="BrillanteSeguro dashboard"> | <img src="docs/screenshots/02-alertas-seguridad.png" width="420" alt="Security alerts"> |

| Public Space | Scams |
| --- | --- |
| <img src="docs/screenshots/03-via-publica.png" width="420" alt="Public-space incidents"> | <img src="docs/screenshots/04-timos.png" width="420" alt="Scam warnings"> |

| Pets | Map |
| --- | --- |
| <img src="docs/screenshots/05-animales-perdidos.png" width="420" alt="Lost pets"> | <img src="docs/screenshots/06-mapa-calor.png" width="420" alt="Map and heatmap"> |

| Statistics | Marketplace |
| --- | --- |
| <img src="docs/screenshots/07-estadisticas.png" width="420" alt="Statistics"> | <img src="docs/screenshots/08-mercado.png" width="420" alt="Marketplace"> |

| Professionals | New Listing |
| --- | --- |
| <img src="docs/screenshots/09-agenda-profesional.png" width="420" alt="Professional directory"> | <img src="docs/screenshots/10-nuevo-anuncio.png" width="420" alt="New listing"> |

| Association Enrollment | Checklist |
| --- | --- |
| <img src="docs/screenshots/11-asociacion-alta.png" width="420" alt="Association enrollment"> | <img src="docs/screenshots/12-checklist.png" width="420" alt="Security checklist"> |

| Profile | Administration |
| --- | --- |
| <img src="docs/screenshots/13-perfil.png" width="420" alt="User profile"> | <img src="docs/screenshots/14-admin.png" width="420" alt="Administration panel"> |

| Enrollments | Login |
| --- | --- |
| <img src="docs/screenshots/15-admin-inscripciones.png" width="420" alt="Enrollment management"> | <img src="docs/screenshots/16-login.png" width="420" alt="Login"> |

| Sign Up | Password Recovery |
| --- | --- |
| <img src="docs/screenshots/17-registro.png" width="420" alt="Sign up"> | <img src="docs/screenshots/18-recuperar.png" width="420" alt="Password recovery"> |

| Legal Notice | Privacy |
| --- | --- |
| <img src="docs/screenshots/19-aviso-legal.png" width="420" alt="Legal notice"> | <img src="docs/screenshots/20-privacidad.png" width="420" alt="Privacy policy"> |

| Terms | Cookies |
| --- | --- |
| <img src="docs/screenshots/21-terminos.png" width="420" alt="Terms"> | <img src="docs/screenshots/22-cookies.png" width="420" alt="Cookies"> |

## Stack

- Next.js
- React
- Tailwind CSS
- Supabase
- Leaflet / OpenStreetMap
- Recharts
- Cloudflare Workers with OpenNext
- R2 for storage

## Development

Requires Node.js 20.9 or later.

```bash
git clone https://github.com/i12gocaj/BrillanteSeguro.com.git
cd BrillanteSeguro.com
npm install
cp .env.example .env.local
npm run dev
```

The app runs at `http://localhost:3000`.

For production:

```bash
npm run build
npm run start
```

To deploy to Cloudflare Workers with OpenNext, run `npm run deploy`.
Before that, replace the placeholder R2 bucket name in `wrangler.jsonc` with your own.

## Database

Migrations live in `supabase/migrations`. The `schema.sql`, `rls_policies.sql`, and `storage_policies.sql` files are included as supporting references for understanding the structure.

Expected Supabase Storage buckets:

- `seguridad-fotos`
- `via-fotos`
- `timos-fotos`
- `mercado-fotos`
- `mascotas-fotos`
- `profesionales-fotos`

Buckets should be private. The app stores internal object paths and generates signed URLs for authenticated users.

## Privacy

The project handles sensitive information: approximate locations, phone numbers, enrollment documents, and neighbourhood activity. For that reason, the repository does not include `.env` files, secrets, real data, or screenshots with personal information.
