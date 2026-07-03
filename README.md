# BrillanteSeguro

Plataforma vecinal para organizar alertas, incidencias y trámites de la asociación del barrio de El Brillante, en Córdoba.

Nace de un problema muy concreto: en los grupos de WhatsApp se avisaba de robos, coches sospechosos, timos o incidencias en la vía pública, pero la información se perdía entre cientos de mensajes. BrillanteSeguro convierte esos avisos en registros consultables, filtrables y útiles para detectar patrones con el tiempo.

No sustituye a emergencias ni a una denuncia. Sirve para que el vecindario tenga una memoria común, ordenada y fácil de revisar.

Como caso de uso real, la plataforma llegó a reunir más de 300 usuarios registrados en el vecindario.

## Qué incluye

- Alertas de seguridad: robos, intentos, presencia sospechosa y avisos relacionados.
- Incidencias de vía pública: farolas, aceras, mobiliario urbano, cristales y otros avisos.
- Avisos de timos y fraudes, pensados especialmente para prevención entre vecinos.
- Mascotas perdidas.
- Mapa, mapa de calor, filtros por tipo, zona y fechas.
- Estadísticas para ver evolución, categorías y franjas horarias.
- Checklist de seguridad para viviendas.
- Gestión completa de altas en la asociación: formulario, documentación, convivientes, firma manuscrita con OTP y soporte de AutoFirma.
- Panel de administración y moderación.
- Mercadillo de segunda mano.
- Agenda de profesionales y servicios recomendados por la comunidad.

## Capturas

Las capturas están hechas con datos de prueba y textos sanitizados.

| Dashboard | Alertas de seguridad |
| --- | --- |
| <img src="docs/screenshots/01-dashboard.png" width="420" alt="Dashboard de BrillanteSeguro"> | <img src="docs/screenshots/02-alertas-seguridad.png" width="420" alt="Alertas de seguridad"> |

| Vía pública | Timos |
| --- | --- |
| <img src="docs/screenshots/03-via-publica.png" width="420" alt="Incidencias de vía pública"> | <img src="docs/screenshots/04-timos.png" width="420" alt="Avisos de timos"> |

| Mascotas | Mapa |
| --- | --- |
| <img src="docs/screenshots/05-animales-perdidos.png" width="420" alt="Animales perdidos"> | <img src="docs/screenshots/06-mapa-calor.png" width="420" alt="Mapa y mapa de calor"> |

| Estadísticas | Mercadillo |
| --- | --- |
| <img src="docs/screenshots/07-estadisticas.png" width="420" alt="Estadísticas"> | <img src="docs/screenshots/08-mercado.png" width="420" alt="Mercadillo"> |

| Profesionales | Nuevo anuncio |
| --- | --- |
| <img src="docs/screenshots/09-agenda-profesional.png" width="420" alt="Agenda profesional"> | <img src="docs/screenshots/10-nuevo-anuncio.png" width="420" alt="Nuevo anuncio"> |

| Alta asociación | Checklist |
| --- | --- |
| <img src="docs/screenshots/11-asociacion-alta.png" width="420" alt="Alta en la asociación"> | <img src="docs/screenshots/12-checklist.png" width="420" alt="Checklist de seguridad"> |

| Perfil | Administración |
| --- | --- |
| <img src="docs/screenshots/13-perfil.png" width="420" alt="Perfil de usuario"> | <img src="docs/screenshots/14-admin.png" width="420" alt="Panel de administración"> |

| Inscripciones | Acceso |
| --- | --- |
| <img src="docs/screenshots/15-admin-inscripciones.png" width="420" alt="Gestión de inscripciones"> | <img src="docs/screenshots/16-login.png" width="420" alt="Login"> |

| Registro | Recuperar contraseña |
| --- | --- |
| <img src="docs/screenshots/17-registro.png" width="420" alt="Registro"> | <img src="docs/screenshots/18-recuperar.png" width="420" alt="Recuperar contraseña"> |

| Legal | Privacidad |
| --- | --- |
| <img src="docs/screenshots/19-aviso-legal.png" width="420" alt="Aviso legal"> | <img src="docs/screenshots/20-privacidad.png" width="420" alt="Privacidad"> |

| Términos | Cookies |
| --- | --- |
| <img src="docs/screenshots/21-terminos.png" width="420" alt="Términos"> | <img src="docs/screenshots/22-cookies.png" width="420" alt="Cookies"> |

## Stack

- Next.js
- React
- Tailwind CSS
- Supabase
- Leaflet / OpenStreetMap
- Recharts
- Cloudflare Workers con OpenNext
- R2 para almacenamiento

## Desarrollo

```bash
npm install
cp .env.example .env.local
npm run dev
```

La app queda disponible en `http://localhost:3000`.

Para producción:

```bash
npm run build
npm run start
```

## Base de datos

Las migraciones están en `supabase/migrations`. Los archivos `schema.sql`, `rls_policies.sql` y `storage_policies.sql` quedan como apoyo para entender la estructura.

Buckets esperados en Supabase Storage:

- `seguridad-fotos`
- `via-fotos`
- `timos-fotos`
- `mercado-fotos`
- `mascotas-fotos`
- `profesionales-fotos`

Los buckets deben ser privados. La aplicación guarda rutas internas y genera URLs firmadas para usuarios autenticados.

## Privacidad

El proyecto trabaja con información sensible: ubicación aproximada, teléfonos, documentos de inscripción y actividad vecinal. Por eso el repo no incluye `.env`, secretos, datos reales ni capturas con información personal.
