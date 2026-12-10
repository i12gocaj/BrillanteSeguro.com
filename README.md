# BrillanteSeguro

Plataforma vecinal para compartir alertas, comunicar incidencias y tramitar altas en la asociación del barrio de El Brillante, en Córdoba.

El proyecto surgió de los grupos de WhatsApp del barrio. Servían para avisar rápido de robos, timos, averías en la vía pública o mascotas perdidas, pero los avisos se perdían entre los mensajes. BrillanteSeguro los convierte en registros que se pueden buscar, filtrar, consultar en un mapa y revisar con el tiempo.

El portal reunió a más de 400 vecinos registrados. Se diseñó para compartir información vecinal y detectar patrones. Las emergencias y las denuncias se atienden por sus canales oficiales.

## Funcionalidades

- Alertas de seguridad sobre robos, intentos de robo y actividad sospechosa.
- Incidencias en la vía pública, como farolas fundidas, aceras en mal estado y daños en el mobiliario urbano.
- Avisos de timos y fraudes, y alertas de mascotas perdidas.
- Mapa de incidencias y mapa de calor con filtros por tipo, zona y fecha.
- Estadísticas por categoría, franja horaria y periodo.
- Lista de comprobación de seguridad para viviendas.
- Alta en la asociación con formulario, documentación, convivientes, firma manuscrita con código de un solo uso y compatibilidad con AutoFirma.
- Paneles de administración y moderación.
- Mercadillo vecinal y directorio de profesionales y servicios recomendados.

## Capturas

Las 25 capturas se hicieron en la web desplegada. Las pantallas con sesión muestran ejemplos ficticios, incluidos los puntos del mapa, las estadísticas y los expedientes de inscripción.

<img src="docs/screenshots/01-dashboard.png" width="920" alt="Panel principal de BrillanteSeguro con acceso a los servicios vecinales">

| Portada pública | Panel en móvil |
| --- | --- |
| <img src="docs/screenshots/00-inicio.png" width="440" alt="Portada pública de BrillanteSeguro"> | <img src="docs/screenshots/23-movil.png" width="190" alt="Panel principal de BrillanteSeguro en móvil"> |

| Alertas de seguridad | Incidencias en la vía pública |
| --- | --- |
| <img src="docs/screenshots/02-alertas-seguridad.png" width="440" alt="Listado de alertas de seguridad"> | <img src="docs/screenshots/03-via-publica.png" width="440" alt="Listado de incidencias en la vía pública"> |

| Avisos de timos | Mascotas perdidas |
| --- | --- |
| <img src="docs/screenshots/04-timos.png" width="440" alt="Listado de avisos de timos"> | <img src="docs/screenshots/05-animales-perdidos.png" width="440" alt="Listado de alertas de mascotas perdidas"> |

| Mapa vecinal | Mapa de calor |
| --- | --- |
| <img src="docs/screenshots/24-mapa.png" width="440" alt="Mapa vecinal con marcadores por tipo de aviso"> | <img src="docs/screenshots/06-mapa-calor.png" width="440" alt="Mapa de calor de incidencias vecinales"> |

| Estadísticas del barrio | Mercadillo |
| --- | --- |
| <img src="docs/screenshots/07-estadisticas.png" width="440" alt="Estadísticas del barrio con indicadores y gráficos"> | <img src="docs/screenshots/08-mercado.png" width="440" alt="Mercadillo vecinal con anuncios de venta y préstamo"> |

| Directorio de profesionales | Nuevo anuncio |
| --- | --- |
| <img src="docs/screenshots/09-agenda-profesional.png" width="440" alt="Directorio de profesionales y servicios del barrio"> | <img src="docs/screenshots/10-nuevo-anuncio.png" width="440" alt="Formulario de nuevo anuncio del mercadillo"> |

| Alta en la asociación | Seguridad en la vivienda |
| --- | --- |
| <img src="docs/screenshots/11-asociacion-alta.png" width="440" alt="Formulario y pasos de alta en la asociación"> | <img src="docs/screenshots/12-checklist.png" width="440" alt="Lista de comprobación de seguridad para viviendas"> |

| Panel de administración | Gestión de inscripciones |
| --- | --- |
| <img src="docs/screenshots/14-admin.png" width="440" alt="Panel de administración y moderación"> | <img src="docs/screenshots/15-admin-inscripciones.png" width="440" alt="Pantalla de administración de expedientes de inscripción"> |

| Perfil | Inicio de sesión |
| --- | --- |
| <img src="docs/screenshots/13-perfil.png" width="440" alt="Perfil y ajustes de cuenta"> | <img src="docs/screenshots/16-login.png" width="440" alt="Formulario de inicio de sesión"> |

| Registro | Recuperación de contraseña |
| --- | --- |
| <img src="docs/screenshots/17-registro.png" width="440" alt="Formulario de registro de una cuenta"> | <img src="docs/screenshots/18-recuperar.png" width="440" alt="Formulario de recuperación de contraseña"> |

| Aviso legal | Política de privacidad |
| --- | --- |
| <img src="docs/screenshots/19-aviso-legal.png" width="440" alt="Página de aviso legal"> | <img src="docs/screenshots/20-privacidad.png" width="440" alt="Página de política de privacidad"> |

| Términos de uso | Política de cookies |
| --- | --- |
| <img src="docs/screenshots/21-terminos.png" width="440" alt="Página de términos de uso"> | <img src="docs/screenshots/22-cookies.png" width="440" alt="Página de política de cookies"> |

Datos cartográficos © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright).

## Tecnologías

- Next.js, React y Tailwind CSS para la aplicación web.
- Supabase para la base de datos, la autenticación y el almacenamiento.
- Leaflet y OpenStreetMap para el mapa y Recharts para los gráficos.
- Cloudflare Workers con OpenNext y R2 para el despliegue y el almacenamiento de archivos.

## Desarrollo

Usa Node.js 22.13 o posterior.

```bash
git clone https://github.com/i12gocaj/BrillanteSeguro.com.git
cd BrillanteSeguro.com
npm ci
cp .env.example .env.local
npm run dev
```

La aplicación se abre en `http://localhost:3000`. Para compilarla y ejecutarla en modo de producción, usa estos comandos.

```bash
npm run build
npm run start
```

## Nuevo despliegue

- Usa `.env.example` como referencia. Configura la URL y la clave pública de Supabase para el navegador. Guarda las credenciales de servicio y la clave de cifrado de la asociación en el servidor.
- Revisa el esquema inicial y las migraciones antes de abrir el registro. Configura en Supabase Auth la URL del sitio, las URL de redirección y el envío de correo para el nuevo dominio.
- Para desplegar en Cloudflare Workers con OpenNext, crea un bucket R2 y un espacio de nombres KV. Configura sus vinculaciones y las rutas del dominio en `wrangler.jsonc`. Ejecuta `npm run deploy`.
- Para habilitar la documentación y las altas en la asociación, configura la clave de cifrado, el remitente de Resend y la dirección que recibe las solicitudes. Si el flujo de firma requiere sellado de tiempo, configura el servicio correspondiente.
- Verifica con cuentas de prueba el registro, el inicio de sesión, el mapa, la subida de imágenes y la revisión de una inscripción desde el panel de administración.

El repositorio conserva el código y las capturas. Un nuevo despliegue parte de una base de datos y un almacenamiento vacíos.

## Base de datos

`supabase/schema.sql`, `supabase/rls_policies.sql` y `supabase/migrations/` recogen el esquema inicial y los cambios posteriores. Las primeras migraciones parten de tablas existentes. Revisa el esquema y el orden de las migraciones en un proyecto de prueba antes de configurar la base de datos del nuevo despliegue. El archivo `supabase/storage_policies.sql` describe el modelo de acceso a los archivos.

La aplicación espera estos depósitos en Supabase Storage.

- `seguridad-fotos`
- `via-fotos`
- `timos-fotos`
- `mercado-fotos`
- `mascotas-fotos`
- `profesionales-fotos`

Configura los depósitos como privados. La aplicación guarda rutas internas y genera URL firmadas para las cuentas autenticadas.

## Privacidad

La plataforma trata datos sensibles, entre ellos ubicaciones aproximadas, teléfonos, documentos de inscripción y actividad vecinal. El repositorio incluye datos ficticios en las capturas y una plantilla de configuración con valores de ejemplo.
