-- =====================================================================
--  Zona alumnos de bastiantrainer.cl
--  Pegar completo en Supabase > SQL Editor > New query > Run
-- =====================================================================

-- ---------- Tablas ----------
create table if not exists public.perfiles (
  id      uuid primary key references auth.users on delete cascade,
  email   text,
  nombre  text not null default '',
  rol     text not null default 'alumno' check (rol in ('alumno','admin')),
  activo  boolean not null default false,
  vence   date,
  creado  timestamptz not null default now()
);

create table if not exists public.dias (
  id          bigint generated always as identity primary key,
  alumno_id   uuid not null references public.perfiles on delete cascade,
  nombre      text not null,
  dia_semana  smallint check (dia_semana between 1 and 7),   -- 1 = lunes ... 7 = domingo (opcional)
  orden       int not null default 0
);

create table if not exists public.ejercicios (
  id            bigint generated always as identity primary key,
  dia_id        bigint not null references public.dias on delete cascade,
  nombre        text not null,
  series        smallint not null default 3 check (series between 1 and 20),
  reps          text not null default '10',                  -- texto: "10", "10-12", "al fallo"
  descanso_seg  int not null default 60 check (descanso_seg between 0 and 900),
  video         text,                                         -- link de Google Drive o YouTube
  video_formato text not null default 'vertical' check (video_formato in ('vertical','horizontal')),
  notas         text,
  orden         int not null default 0
);

create table if not exists public.registros (
  id            bigint generated always as identity primary key,
  alumno_id     uuid not null references public.perfiles on delete cascade,
  ejercicio_id  bigint not null references public.ejercicios on delete cascade,
  fecha         date not null,
  serie         smallint not null check (serie between 1 and 20),
  kg            numeric(6,2) check (kg >= 0),
  reps          smallint check (reps >= 0),
  unique (alumno_id, ejercicio_id, fecha, serie)
);

create index if not exists dias_alumno_idx       on public.dias (alumno_id);
create index if not exists ejercicios_dia_idx    on public.ejercicios (dia_id);
create index if not exists registros_alumno_idx  on public.registros (alumno_id, fecha);
create index if not exists registros_ejer_idx    on public.registros (ejercicio_id);

-- ---------- Funciones de ayuda ----------
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol = 'admin');
$$;

create or replace function public.plan_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from perfiles
    where id = auth.uid() and activo
      and (vence is null or vence >= (now() at time zone 'America/Santiago')::date)
  );
$$;

-- Cada cuenta nueva queda como alumno PENDIENTE (activo = false)
create or replace function public.nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfiles (id, email, nombre)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data->>'nombre', ''), 80));
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.nuevo_usuario();

-- Las funciones de ayuda no se pueden llamar desde afuera sin sesión
revoke execute on function public.es_admin(), public.plan_activo(), public.nuevo_usuario() from public, anon;
revoke execute on function public.nuevo_usuario() from authenticated;
grant execute on function public.es_admin(), public.plan_activo() to authenticated;

-- ---------- Permisos (RLS) ----------
alter table public.perfiles   enable row level security;
alter table public.dias       enable row level security;
alter table public.ejercicios enable row level security;
alter table public.registros  enable row level security;

revoke all on public.perfiles, public.dias, public.ejercicios, public.registros from anon;
grant select, insert, update, delete on public.perfiles, public.dias, public.ejercicios, public.registros to authenticated;

-- perfiles: cada uno ve el suyo; solo el profe ve todos y los modifica (activar, vencimiento)
drop policy if exists perfiles_ver on public.perfiles;
create policy perfiles_ver on public.perfiles for select to authenticated
  using (id = auth.uid() or public.es_admin());
drop policy if exists perfiles_editar on public.perfiles;
create policy perfiles_editar on public.perfiles for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- dias: el alumno ve los suyos solo con plan activo; el profe hace todo
drop policy if exists dias_ver on public.dias;
create policy dias_ver on public.dias for select to authenticated
  using (public.es_admin() or (alumno_id = auth.uid() and public.plan_activo()));
drop policy if exists dias_admin on public.dias;
create policy dias_admin on public.dias for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- ejercicios: igual que dias
drop policy if exists ejercicios_ver on public.ejercicios;
create policy ejercicios_ver on public.ejercicios for select to authenticated
  using (
    public.es_admin() or (
      public.plan_activo() and exists (
        select 1 from public.dias d where d.id = dia_id and d.alumno_id = auth.uid()
      )
    )
  );
drop policy if exists ejercicios_admin on public.ejercicios;
create policy ejercicios_admin on public.ejercicios for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- registros (kg y reps que anota el alumno): el alumno anota los suyos, el profe los ve todos
drop policy if exists registros_ver on public.registros;
create policy registros_ver on public.registros for select to authenticated
  using (alumno_id = auth.uid() or public.es_admin());

drop policy if exists registros_anotar on public.registros;
create policy registros_anotar on public.registros for insert to authenticated
  with check (
    alumno_id = auth.uid() and public.plan_activo() and exists (
      select 1 from public.ejercicios e join public.dias d on d.id = e.dia_id
      where e.id = ejercicio_id and d.alumno_id = auth.uid()
    )
  );
drop policy if exists registros_corregir on public.registros;
create policy registros_corregir on public.registros for update to authenticated
  using (alumno_id = auth.uid() and public.plan_activo())
  with check (alumno_id = auth.uid() and public.plan_activo());
drop policy if exists registros_borrar on public.registros;
create policy registros_borrar on public.registros for delete to authenticated
  using ((alumno_id = auth.uid() and public.plan_activo()) or public.es_admin());

-- Nadie puede quitarse sus propios permisos de coach (para no quedar fuera)
create or replace function public.proteger_rol() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rol is distinct from old.rol and old.id = auth.uid() and new.rol <> 'admin' then
    raise exception 'No puedes quitarte tus propios permisos de coach';
  end if;
  return new;
end $$;
revoke execute on function public.proteger_rol() from public, anon, authenticated;
drop trigger if exists proteger_rol on public.perfiles;
create trigger proteger_rol before update on public.perfiles
  for each row execute function public.proteger_rol();

-- ---------- Teléfono (WhatsApp) de cada persona ----------
create or replace function public.normalizar_telefono(t text) returns text
language plpgsql immutable set search_path = public as $$
declare d text := regexp_replace(coalesce(t, ''), '\D', '', 'g');
begin
  if length(d) = 9 and left(d, 1) = '9' then d := '56' || d; end if;
  if length(d) between 8 and 15 then return d; end if;
  return null;
end $$;
alter table public.perfiles add column if not exists telefono text check (telefono is null or telefono ~ '^[0-9]{8,15}$');
alter table public.perfiles add column if not exists sexo text check (sexo in ('hombre','mujer'));
create or replace function public.nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfiles (id, email, nombre, telefono, sexo)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data->>'nombre', ''), 80),
          public.normalizar_telefono(new.raw_user_meta_data->>'telefono'),
          case when new.raw_user_meta_data->>'sexo' in ('hombre','mujer') then new.raw_user_meta_data->>'sexo' end);
  return new;
end $$;
create or replace function public.actualizar_mi_telefono(tel text) returns text
language plpgsql security definer set search_path = public as $$
declare d text := public.normalizar_telefono(tel);
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  if d is null then raise exception 'Ese número no parece válido'; end if;
  update perfiles set telefono = d where id = auth.uid();
  return d;
end $$;
revoke execute on function public.actualizar_mi_telefono(text) from public, anon;
grant execute on function public.actualizar_mi_telefono(text) to authenticated;

-- ---------- Biblioteca de ejercicios ----------
create table if not exists public.biblioteca (
  id            bigint generated always as identity primary key,
  nombre        text not null,
  nivel         text not null default 'intermedio' check (nivel in ('facil','intermedio','dificil')),
  grupo         text not null default 'Otro',
  series        smallint not null default 3 check (series between 1 and 20),
  reps          text not null default '10',
  descanso_seg  int not null default 60 check (descanso_seg between 0 and 900),
  video         text,
  video_formato text not null default 'vertical' check (video_formato in ('vertical','horizontal')),
  notas         text,
  creado        timestamptz not null default now()
);
alter table public.biblioteca enable row level security;
revoke all on public.biblioteca from anon;
grant select, insert, update, delete on public.biblioteca to authenticated;
drop policy if exists biblioteca_ver on public.biblioteca;
create policy biblioteca_ver on public.biblioteca for select to authenticated
  using (public.es_admin() or public.plan_activo());
drop policy if exists biblioteca_admin on public.biblioteca;
create policy biblioteca_admin on public.biblioteca for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
alter table public.ejercicios add column if not exists biblioteca_id bigint references public.biblioteca(id) on delete set null;
create index if not exists ejercicios_biblioteca_idx on public.ejercicios (biblioteca_id);
-- (la biblioteca se cargó con 65 ejercicios básicos)

-- Grupos musculares editables por los coaches
create table if not exists public.grupos (
  id     bigint generated always as identity primary key,
  nombre text not null unique check (btrim(nombre) <> ''),
  orden  int not null default 0
);
alter table public.grupos enable row level security;
revoke all on public.grupos from anon;
grant select, insert, update, delete on public.grupos to authenticated;
drop policy if exists grupos_ver on public.grupos;
create policy grupos_ver on public.grupos for select to authenticated using (public.es_admin() or public.plan_activo());
drop policy if exists grupos_admin on public.grupos;
create policy grupos_admin on public.grupos for all to authenticated using (public.es_admin()) with check (public.es_admin());
-- renombrar_grupo(viejo, nuevo): renombra, o une con otro grupo si el nombre ya existe
create or replace function public.renombrar_grupo(viejo text, nuevo text) returns void
language plpgsql security invoker set search_path = public as $$
declare existente text;
begin
  if not public.es_admin() then raise exception 'Solo los coaches pueden editar grupos'; end if;
  nuevo := btrim(coalesce(nuevo, ''));
  if nuevo = '' then raise exception 'El nombre no puede quedar vacío'; end if;
  select nombre into existente from grupos where lower(nombre) = lower(nuevo) and nombre <> viejo limit 1;
  if existente is not null then
    update biblioteca set grupo = existente where grupo = viejo;
    delete from grupos where nombre = viejo;
  else
    update biblioteca set grupo = nuevo where grupo = viejo;
    update grupos set nombre = nuevo where nombre = viejo;
  end if;
end $$;
revoke execute on function public.renombrar_grupo(text, text) from public, anon;
grant execute on function public.renombrar_grupo(text, text) to authenticated;

-- ---------- Página de inicio editable desde el panel ----------
create table if not exists public.pagina (
  id          int primary key default 1 check (id = 1),
  contenido   jsonb not null,
  actualizado timestamptz not null default now()
);
alter table public.pagina enable row level security;
revoke all on public.pagina from anon, authenticated;
grant select on public.pagina to anon, authenticated;
grant update on public.pagina to authenticated;
drop policy if exists pagina_ver on public.pagina;
create policy pagina_ver on public.pagina for select to anon, authenticated using (true);
drop policy if exists pagina_editar on public.pagina;
create policy pagina_editar on public.pagina for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
-- (la primera fila se carga con el contenido de contenido.json)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists fotos_subir on storage.objects;
create policy fotos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.es_admin());
drop policy if exists fotos_borrar on storage.objects;
create policy fotos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.es_admin());

-- =====================================================================
--  DESPUÉS de que el profe cree su cuenta en bastiantrainer.cl/alumnos,
--  corre esto UNA vez (cambia el correo) para dejarlo como administrador:
--
--  update public.perfiles set rol = 'admin', activo = true
--  where email = 'correo-del-profe@gmail.com';
-- =====================================================================

-- Foto o GIF por ejercicio de la biblioteca (ilustraciones en /ejercicios, o subidas al bucket fotos)
alter table public.biblioteca add column if not exists imagen text check (imagen is null or length(imagen) <= 500);
update storage.buckets set allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'] where id = 'fotos';

-- ===== Fotos del día del alumno (historial) y mosaico del inicio =====
create table if not exists public.fotos_dia (
  id bigint generated always as identity primary key,
  alumno_id uuid not null references public.perfiles(id) on delete cascade,
  fecha date not null,
  ruta text not null check (length(ruta) <= 300),
  url text not null check (length(url) <= 500),
  estado text not null default 'pendiente' check (estado in ('pendiente','aprobada','privada')),
  creado timestamptz not null default now(),
  unique (alumno_id, fecha)
);
create index if not exists fotos_dia_estado on public.fotos_dia (estado, fecha desc);
alter table public.fotos_dia enable row level security;
create policy "fotos_dia ver propias o admin" on public.fotos_dia for select to authenticated
  using (alumno_id = (select auth.uid()) or public.es_admin());
create policy "fotos_dia subir propias" on public.fotos_dia for insert to authenticated
  with check (alumno_id = (select auth.uid()) and estado in ('pendiente','privada'));
create policy "fotos_dia borrar propias o admin" on public.fotos_dia for delete to authenticated
  using (alumno_id = (select auth.uid()) or public.es_admin());
create policy "fotos_dia revisar admin" on public.fotos_dia for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
create or replace function public.fotos_publicas(cuantas int default 48)
returns table (url text) language sql stable security definer set search_path = public as $$
  select url from fotos_dia where estado = 'aprobada' order by fecha desc, id desc limit least(greatest(cuantas, 1), 120);
$$;
revoke all on function public.fotos_publicas(int) from public;
grant execute on function public.fotos_publicas(int) to anon, authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-dia', 'fotos-dia', true, 2097152, array['image/jpeg']) on conflict (id) do nothing;
create policy "fotos-dia subir en carpeta propia" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos-dia' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos-dia ver propias o admin" on storage.objects for select to authenticated
  using (bucket_id = 'fotos-dia' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.es_admin()));
create policy "fotos-dia borrar propias o admin" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos-dia' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.es_admin()));
-- el alumno puede mandar su foto a revisión o sacarla de la página (nunca aprobarla); solo la columna estado es editable
create policy "fotos_dia alumno cambia visibilidad" on public.fotos_dia for update to authenticated
  using (alumno_id = (select auth.uid()))
  with check (alumno_id = (select auth.uid()) and estado in ('pendiente','privada'));
revoke update on public.fotos_dia from anon, authenticated;
grant update (estado) on public.fotos_dia to authenticated;

-- ===== Sugerencias de alumnos para la página =====
create table if not exists public.sugerencias (
  id bigint generated always as identity primary key,
  alumno_id uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  texto text not null check (length(btrim(texto)) between 3 and 600),
  leida boolean not null default false,
  creado timestamptz not null default now()
);
create index if not exists sugerencias_creado on public.sugerencias (creado desc);
alter table public.sugerencias enable row level security;
create policy "sugerencias enviar" on public.sugerencias for insert to authenticated
  with check (alumno_id = (select auth.uid()) and leida = false);
create policy "sugerencias leer admin" on public.sugerencias for select to authenticated using (public.es_admin());
create policy "sugerencias marcar admin" on public.sugerencias for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "sugerencias borrar admin" on public.sugerencias for delete to authenticated using (public.es_admin());
revoke update on public.sugerencias from anon, authenticated;
grant update (leida) on public.sugerencias to authenticated;

-- dibujo o foto propia de un ejercicio escrito a mano en una rutina
alter table public.ejercicios add column if not exists imagen text check (imagen is null or length(imagen) <= 500);

-- ===== Mi perfil: foto, color del panel, nacimiento y objetivo; correo y clave =====
alter table public.perfiles
  add column if not exists foto text check (foto is null or length(foto) <= 500),
  add column if not exists color text check (color is null or color in ('azul','rosado','morado','naranjo','amarillo','turquesa')),
  add column if not exists nacimiento date check (nacimiento is null or nacimiento between date '1900-01-01' and current_date),
  add column if not exists objetivo text check (objetivo is null or objetivo in ('bajar','musculo','rendimiento','salud'));
-- funciones (ver la migración "mi_perfil" en Supabase para el cuerpo completo):
--   actualizar_mi_perfil(datos jsonb)  -> el alumno cambia solo nombre, sexo, teléfono, nacimiento, objetivo, color y foto propia
--   cambiar_mi_correo(nuevo text)      -> cambia el correo de ingreso (auth.users, identities y perfiles), sin confirmación por correo
--   admin_cambiar_clave(alumno, clave) -> solo coaches; no sirve para cambiar la clave de otro coach

-- ===== Salud: estatura (la anota el profe) y mediciones mensuales =====
alter table public.perfiles add column if not exists estatura smallint check (estatura is null or estatura between 100 and 230);
create table if not exists public.mediciones (
  id bigint generated always as identity primary key,
  alumno_id uuid not null references public.perfiles(id) on delete cascade,
  fecha date not null default current_date,
  peso numeric(5,1) check (peso is null or peso between 20 and 300),
  grasa numeric(4,1) check (grasa is null or grasa between 3 and 70),
  cintura numeric(5,1) check (cintura is null or cintura between 40 and 200),
  brazo numeric(4,1) check (brazo is null or brazo between 15 and 70),
  creado timestamptz not null default now(),
  check (peso is not null or grasa is not null or cintura is not null or brazo is not null)
);
create index if not exists mediciones_alumno_fecha on public.mediciones (alumno_id, fecha);
alter table public.mediciones enable row level security;
create policy "mediciones ver propias o admin" on public.mediciones for select to authenticated
  using (alumno_id = (select auth.uid()) or public.es_admin());
create policy "mediciones anotar admin" on public.mediciones for insert to authenticated with check (public.es_admin());
create policy "mediciones corregir admin" on public.mediciones for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "mediciones borrar admin" on public.mediciones for delete to authenticated using (public.es_admin());

-- ---------- Estado del alumno según la fecha de la mensualidad (dic 2026) ----------
-- Sin fecha = "Sin mensualidad", fecha pasada = "Vencido", si no = "Activo".
create or replace function public.plan_activo() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from perfiles
    where id = auth.uid()
      and vence is not null
      and vence >= (now() at time zone 'America/Santiago')::date
  );
$$;
update public.perfiles set activo = (vence is not null) where rol <> 'admin';
