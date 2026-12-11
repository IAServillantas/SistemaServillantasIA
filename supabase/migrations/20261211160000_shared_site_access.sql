-- Permite a los roles juarez y chihuahua consultar ambas sedes (general y chihuahua)
create or replace function public.can_access_site(p_site text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case public.current_role()
    when 'super_admin' then true
    when 'juarez' then p_site in ('general', 'chihuahua')
    when 'chihuahua' then p_site in ('general', 'chihuahua')
    else false
  end;
$$;

comment on table public.profiles is 'Roles: super_admin (todo + admin), juarez y chihuahua (acceso a inventario de ambas sedes)';
