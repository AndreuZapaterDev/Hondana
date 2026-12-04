-- Consulta mínima para la tarea que evita la pausa del plan gratuito. No lee ningún dato.
create or replace function public.latido() returns timestamptz
language sql stable security invoker set search_path = ''
as $$ select now() $$;

revoke execute on function public.latido() from public;
grant execute on function public.latido() to anon;
