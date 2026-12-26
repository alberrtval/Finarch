-- Base de datos de Finarch (Supabase). Se pega una sola vez en el editor SQL del proyecto.
-- Aquí no va ninguna clave. Cada persona solo puede ver y cambiar lo de su espacio (11.13).

create table public.espacios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null default 'Mis finanzas' check (char_length(nombre) between 1 and 60),
  creado timestamptz not null default now()
);
create table public.miembros (
  espacio uuid not null references public.espacios on delete cascade,
  usuario uuid not null references auth.users on delete cascade,
  primary key (espacio, usuario)
);
create index miembros_usuario on public.miembros (usuario);

-- Cada cosa que anotas es una fila, con el código que creó el teléfono: si se envía dos veces, queda una (9.13).
-- "cuando" es el momento en que lo cambiaste; "orden" crece con cada cambio y sirve para pedir solo lo nuevo.
create sequence public.filas_orden;
create table public.filas (
  espacio uuid not null references public.espacios on delete cascade,
  tabla text not null check (tabla in ('perfil', 'cuentas', 'categorias', 'plantillas', 'saltos', 'movimientos', 'amigos', 'deudas')),
  id text not null check (char_length(id) between 1 and 80),
  valor jsonb not null check (jsonb_typeof(valor) = 'object' and (valor->>'id') is not distinct from id and pg_column_size(valor) < 16384),
  op text not null check (char_length(op) between 1 and 40),
  cuando bigint not null check (cuando > 0),
  orden bigint not null default nextval('public.filas_orden'),
  primary key (espacio, tabla, id)
);
create index filas_nuevas on public.filas (espacio, orden);
-- Los envíos que ya llegaron. Si uno se repite por mala señal, no se aplica otra vez, ni aunque la hora del teléfono esté mal
create table public.recibidos (
  espacio uuid not null references public.espacios on delete cascade,
  op text not null check (char_length(op) between 1 and 40),
  primary key (espacio, op)
);

alter table public.espacios enable row level security;
alter table public.miembros enable row level security;
alter table public.filas enable row level security;
alter table public.recibidos enable row level security;
revoke all on public.espacios, public.miembros, public.filas, public.recibidos from anon, authenticated;
revoke all on sequence public.filas_orden from anon, authenticated;
grant select on public.espacios, public.miembros, public.filas to authenticated;

create policy "ver mis membresías" on public.miembros for select to authenticated using (usuario = (select auth.uid()));
create policy "ver mis espacios" on public.espacios for select to authenticated using (id in (select espacio from public.miembros where usuario = (select auth.uid())));
create policy "ver mis filas" on public.filas for select to authenticated using (espacio in (select espacio from public.miembros where usuario = (select auth.uid())));

-- Al crear tu usuario se crea tu espacio, con un solo miembro
create function public.crear_espacio() returns trigger language plpgsql security definer set search_path = '' as $$
declare nuevo uuid;
begin
  insert into public.espacios default values returning id into nuevo;
  insert into public.miembros (espacio, usuario) values (nuevo, new.id);
  return new;
end $$;
revoke all on function public.crear_espacio() from public, anon, authenticated;
create trigger al_crear_usuario after insert on auth.users for each row execute function public.crear_espacio();

-- Al borrar un usuario se borra su espacio con todo, si ya no le queda ningún miembro
create function public.borrar_espacio_vacio() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.espacios where id = old.espacio and not exists (select 1 from public.miembros where espacio = old.espacio);
  return null;
end $$;
revoke all on function public.borrar_espacio_vacio() from public, anon, authenticated;
create trigger al_quitar_miembro after delete on public.miembros for each row execute function public.borrar_espacio_vacio();

-- La única forma de escribir. Gana la última acción (9.12): algo más viejo nunca pisa a algo más nuevo.
-- Una hora adelantada en el teléfono se recorta a la del servidor, para que no gane siempre.
create function public.guardar_filas(p_espacio uuid, p_filas jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare ahora bigint := (extract(epoch from now()) * 1000)::bigint; ultimo bigint;
begin
  if not exists (select 1 from public.miembros where espacio = p_espacio and usuario = (select auth.uid())) then
    raise exception 'sin permiso' using errcode = '42501';
  end if;
  if jsonb_typeof(p_filas) is distinct from 'array' or jsonb_array_length(p_filas) > 500 then
    raise exception 'lote inválido' using errcode = '22023';
  end if;
  -- Un lote a la vez por espacio: así "orden" siempre se ve completo y en orden
  perform 1 from public.espacios where id = p_espacio for update;
  with nuevos as (
    insert into public.recibidos (espacio, op) select distinct p_espacio, x->>'op' from jsonb_array_elements(p_filas) x on conflict do nothing returning op
  )
  insert into public.filas as f (espacio, tabla, id, valor, op, cuando)
  select distinct on (x->>'t', x->>'id') p_espacio, x->>'t', x->>'id', x->'v', x->>'op', least((x->>'cuando')::bigint, ahora)
  from jsonb_array_elements(p_filas) x where x->>'op' in (select op from nuevos) order by x->>'t', x->>'id', (x->>'cuando')::bigint desc
  on conflict (espacio, tabla, id) do update set valor = excluded.valor, op = excluded.op, cuando = excluded.cuando, orden = nextval('public.filas_orden')
  where excluded.op <> f.op and excluded.cuando >= f.cuando;
  select max(orden) into ultimo from public.filas where espacio = p_espacio;
  return coalesce(ultimo, 0);
end $$;
revoke all on function public.guardar_filas(uuid, jsonb) from public, anon;
grant execute on function public.guardar_filas(uuid, jsonb) to authenticated;
