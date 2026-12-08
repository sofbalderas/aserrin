# Recetario Navideño de Aserrín

Web app (React + Vite) para la Edición Navidad. Las recetas viven en `src/recetas.json`: para una edición nueva, cambia ese archivo, el título en `index.html` y los textos de `App.jsx`.

## 1. Supabase (captura de contactos)

En el SQL Editor de Supabase:

```sql
create table suscriptores (
  id uuid primary key default gen_random_uuid(),
  creado timestamptz default now(),
  contacto text unique not null,
  tipo text, edicion text, origen text,
  utm_source text, utm_medium text, utm_campaign text
);
alter table suscriptores enable row level security;
create policy "insertar anonimo" on suscriptores for insert to anon with check (true);
```

Los visitantes solo pueden insertar, no leer. Tú ves la lista desde el panel de Supabase.

## 2. Variables de entorno

Copia `.env.example` a `.env` y llena: URL y anon key de Supabase, ID de GA4, ID del píxel de Meta y la URL del aviso de privacidad de Aserrín. Si dejas GA o Meta vacíos, simplemente no se cargan.

## 2b. Lista de compras por correo

La gente deja su correo y le llega un enlace a **su** lista, guardada en Supabase (tabla `listas`). Cada cambio que hace en la app se guarda solo, y el enlace siempre abre la versión más reciente, en cualquier celular.

1. En Supabase > SQL Editor corre `supabase/listas.sql` (una sola vez).
2. En Vercel > Settings > Environment Variables agrega:
   - `SUPABASE_SERVICE_ROLE_KEY`: la llave secreta de Supabase (Project Settings > API Keys > `service_role` o *Secret key*). Nunca va en el navegador ni empieza con `VITE_`.
   - `GMAIL_USER`: el Gmail que manda los correos.
   - `GMAIL_APP_PASSWORD`: la contraseña de aplicación de 16 letras de ese Gmail.
   - Opcionales: `APP_URL` (si cambias de dominio), `MAIL_REPLY_TO` (a dónde llegan las respuestas).
3. Vuelve a publicar (Deployments > ⋯ > Redeploy).

Las funciones están en `api/`. Para pasar a un dominio propio (por ejemplo, un subdominio de Aserrín): crea la cuenta en Resend, verifica el dominio y agrega `RESEND_API_KEY` y `MAIL_FROM` en Vercel. Con eso se usa Resend en lugar de Gmail, sin tocar código.

## 3. Correr y publicar

```
npm install
npm run dev        # prueba local
npm run build      # genera dist/
```

En Vercel: sube la carpeta a un repositorio de GitHub, importa el proyecto (preset Vite) y agrega las mismas variables en Settings > Environment Variables. No necesita configuración extra de rutas.

## Eventos que se miden

| Evento GA4 | Evento Meta | Cuándo |
|---|---|---|
| page_view | PageView | cada cambio de pantalla |
| ver_receta | ViewContent | abrir una receta |
| guardar_receta | AddToWishlist | guardar |
| agregar_lista | personalizado | agregar ingredientes a la lista |
| compartir | personalizado | tocar Compartir |
| suscribirse | Lead | pedir su lista por correo |
| abrir_lista_correo | personalizado | abrir la lista desde el enlace del correo |

## Enlaces de campaña

Usa UTM en los anuncios y publicaciones, por ejemplo:
`https://TU-DOMINIO/?utm_source=meta&utm_medium=paid&utm_campaign=navidad2026`
Las UTM se guardan junto con cada contacto.
