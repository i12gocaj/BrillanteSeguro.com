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
    true,
    false,
    '{}'::text[],
    now(),
    now()
from public.perfiles_usuarios
left join public.notification_preferences
    on notification_preferences.user_id = perfiles_usuarios.id
where notification_preferences.user_id is null;
