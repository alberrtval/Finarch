-- Invitaciones de Finarch (Supabase). Se pega una sola vez en el editor SQL del proyecto, después de esquema.sql.
-- Aquí no va ninguna clave ni ningún código. Solo crea un usuario quien tenga un código, y cada código sirve una vez (11.13).
-- Para invitar a alguien, en el mismo editor: select public.crear_invitacion();
-- El código se ve esa única vez. Si se pierde, se crea otro.

-- Del código solo se guarda la huella: quien lea esta tabla no puede usarla para entrar.
-- "usada" manda: si se borra el usuario, usada_por queda vacío y el código sigue gastado.
create table public.invitaciones (
  huella bytea primary key check (octet_length(huella) = 32),
  creada timestamptz not null default now(),
  usada timestamptz,
  usada_por uuid references auth.users on delete set null,
  check (usada_por is null or usada is not null)
);
alter table public.invitaciones enable row level security;
revoke all on public.invitaciones from public, anon, authenticated, service_role;

-- Da igual escribirlo en mayúsculas o minúsculas, con o sin guiones y espacios (también los raros que pone el teléfono)
create function public.huella_invitacion(p_codigo text) returns bytea language sql immutable set search_path = '' as $$
  select sha256(convert_to(regexp_replace(upper(p_codigo collate "C"), '[^A-Z0-9]', '', 'g'), 'UTF8'))
$$;
revoke all on function public.huella_invitacion(text) from public, anon, authenticated, service_role;

-- 16 letras de 16 posibles son 64 bits al azar. Sin números (no hay que cambiar de teclado) ni letras que se confunden,
-- y sin vocales, para que no salgan palabras. Del uuid se saltan los bytes 6 y 8, que no son del todo al azar.
create function public.crear_invitacion() returns text language plpgsql set search_path = '' as $$
declare azar bytea := uuid_send(gen_random_uuid()); letras constant text := 'BCDFHJKMNPRTWXYZ'; codigo text := ''; b int;
begin
  foreach b in array array[0, 1, 2, 3, 4, 5, 9, 10] loop
    codigo := codigo || substr(letras, get_byte(azar, b) / 16 + 1, 1) || substr(letras, get_byte(azar, b) % 16 + 1, 1);
  end loop;
  insert into public.invitaciones (huella) values (public.huella_invitacion(codigo));
  return regexp_replace(codigo, '(.{4})(?=.)', '\1-', 'g');
end $$;
revoke all on function public.crear_invitacion() from public, anon, authenticated, service_role;

-- Reemplaza la de esquema.sql: primero gasta la invitación y después crea el espacio, como antes.
-- Todo va en la misma operación que crea el usuario: si algo falla, no queda usuario y el código sigue libre.
-- Dos registros a la vez con el mismo código: el segundo espera al primero y ya lo encuentra gastado.
create or replace function public.crear_espacio() returns trigger language plpgsql security definer set search_path = '' as $$
declare nuevo uuid;
begin
  update public.invitaciones set usada = now(), usada_por = new.id
  where huella = public.huella_invitacion(new.raw_user_meta_data->>'invitacion') and usada is null;
  if not found then
    raise exception 'invitación no válida' using errcode = '22023';
  end if;
  insert into public.espacios default values returning id into nuevo;
  insert into public.miembros (espacio, usuario) values (nuevo, new.id);
  return new;
end $$;
revoke all on function public.crear_espacio() from public, anon, authenticated, service_role;
