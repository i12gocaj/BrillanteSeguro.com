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

The gallery shows the deployed interface. Signed-in screens display fictional examples, including map points, statistics, and enrollment records.

<img src="docs/screenshots/01-dashboard.png" width="920" alt="BrillanteSeguro dashboard with shortcuts to the main neighbourhood tools">

| Community Map | Neighbourhood Statistics |
| --- | --- |
| <img src="docs/screenshots/24-mapa.png" width="450" alt="Community map with colour-coded incident markers"> | <img src="docs/screenshots/07-estadisticas.png" width="450" alt="Neighbourhood statistics with summary cards and charts"> |

| Marketplace | Association Enrollment |
| --- | --- |
| <img src="docs/screenshots/08-mercado.png" width="450" alt="Neighbourhood marketplace with sale and loan listings"> | <img src="docs/screenshots/11-asociacion-alta.png" width="450" alt="Association enrollment form and application steps"> |

[Browse all 25 screenshots](docs/screenshots/README.md), including the mobile dashboard, heatmap, and moderation tools.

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

Use Node.js 22.13 or later.

```bash
git clone https://github.com/i12gocaj/BrillanteSeguro.com.git
cd BrillanteSeguro.com
npm ci
cp .env.example .env.local
npm run dev
```

The app runs at `http://localhost:3000`.

For production:

```bash
npm run build
npm run start
```

## Starting with a Fresh Deployment

- Use `.env.example` as the environment reference. Set your Supabase URL and public key for the browser, and keep service credentials and the association encryption secret on the server.
- Review the database baseline and incremental migrations below before enabling sign-ups. Configure the Supabase Auth site URL, redirect URLs, and email delivery for the new domain.
- For Cloudflare Workers with OpenNext, provision the R2 bucket and KV namespace. Set their bindings and the domain routes in `wrangler.jsonc`, then use `npm run deploy`.
- Configure the association encryption secret, Resend sender and review address to enable document and enrollment workflows. Configure the timestamping service if the intended signing flow requires it.
- Run a smoke test with disposable accounts that covers registration, sign-in, the map, an image upload, and an enrollment through the staff review screen.

The archive contains source and screenshots. A new deployment starts with a new database and empty file storage.

## Database

The SQL in `supabase/schema.sql`, `supabase/rls_policies.sql`, and `supabase/migrations/` records the baseline and subsequent schema changes. The migration directory starts with changes to existing tables. Review the baseline and migration order against a disposable Supabase project before using the schema for a fresh deployment. `supabase/storage_policies.sql` describes the storage access model.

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
