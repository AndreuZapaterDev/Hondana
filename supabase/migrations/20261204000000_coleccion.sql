-- Colección. Cada fila pertenece a un usuario y RLS impide verla a cualquier otro.

create table public.series (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  original_title text,
  author text,
  jp_total int,
  publication text not null check (publication in ('ongoing', 'finished')),
  anilist_id int,
  cover_url text,
  notes text,
  color text not null,
  created_at timestamptz not null default now()
);

create table public.editions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  series_id uuid not null references public.series on delete cascade,
  publisher text,
  format text,
  es_total int check (es_total >= 0),
  following boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.shelves (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  kind text not null check (kind in ('shelf', 'box')),
  created_at timestamptz not null default now()
);

create table public.boards (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  shelf_id uuid not null references public.shelves on delete cascade,
  number int not null,
  double_row boolean not null default false,
  capacity int check (capacity > 0),
  created_at timestamptz not null default now()
);

create table public.volumes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  edition_id uuid not null references public.editions on delete cascade,
  number int check (number >= 0),
  special_label text,
  isbn text,
  cover_url text,
  status text not null check (status in ('owned', 'wanted', 'ordered', 'lent')),
  read boolean not null default false,
  purchased_on date,
  price numeric,
  board_id uuid references public.boards on delete set null,
  shelf_row text not null default 'front' check (shelf_row in ('front', 'back')),
  position int,
  lent_to text,
  lent_on date,
  notes text,
  created_at timestamptz not null default now()
);

create unique index volumes_sin_repetidos on public.volumes (edition_id, number) where number is not null;

do $$
declare t text;
begin
  foreach t in array array['series', 'editions', 'shelves', 'boards', 'volumes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy solo_el_propietario on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Importar una copia sustituye todo en una única transacción.
create function public.import_collection(payload jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  t text;
begin
  delete from public.series where user_id = auth.uid();
  delete from public.shelves where user_id = auth.uid();
  foreach t in array array['series', 'editions', 'shelves', 'boards', 'volumes'] loop
    execute format(
      'insert into public.%1$I
         select * from jsonb_populate_recordset(null::public.%1$I,
           (select coalesce(jsonb_agg(item || jsonb_build_object(''user_id'', auth.uid())), ''[]''::jsonb)
              from jsonb_array_elements($1 -> %1$L) as item))', t)
    using payload;
  end loop;
end $$;

revoke execute on function public.import_collection(jsonb) from public, anon;
grant execute on function public.import_collection(jsonb) to authenticated;
