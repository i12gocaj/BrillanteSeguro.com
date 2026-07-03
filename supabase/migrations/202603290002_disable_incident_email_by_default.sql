update public.notification_preferences
set
    notify_incidentes = false,
    updated_at = now()
where notify_incidentes is distinct from false;

insert into public.notification_preferences (
    user_id,
    notify_incidentes,
    notify_mercado,
    categorias_mercado,
    created_at,
    updated_at
)
select
    perfiles_usuarios.id,
    false,
    false,
    '{}'::text[],
    now(),
    now()
from public.perfiles_usuarios
left join public.notification_preferences
    on notification_preferences.user_id = perfiles_usuarios.id
where notification_preferences.user_id is null;
