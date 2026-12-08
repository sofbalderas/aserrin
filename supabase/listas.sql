-- Pégalo completo en Supabase > SQL Editor y dale Run. Solo se corre una vez.
create table if not exists listas (
  token uuid primary key default gen_random_uuid(),
  contacto text unique not null,
  lista jsonb not null default '[]',
  hechos jsonb not null default '[]',
  guardadas jsonb not null default '[]',
  creado timestamptz default now(),
  actualizado timestamptz default now(),
  enviado timestamptz
);

-- Sin políticas: nadie desde el navegador puede leer ni escribir esta tabla.
-- Solo las funciones de Vercel (con la llave secreta) pueden, y cada persona solo abre su lista con su enlace.
alter table listas enable row level security;
