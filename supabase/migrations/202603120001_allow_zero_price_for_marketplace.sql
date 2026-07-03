ALTER TABLE public.anuncios_mercado
DROP CONSTRAINT IF EXISTS anuncios_mercado_precio_requerido_chk;

ALTER TABLE public.anuncios_mercado
ADD CONSTRAINT anuncios_mercado_precio_requerido_chk CHECK (
  (tipo_operacion = 'prestamo' AND (precio IS NULL OR precio >= 0))
  OR (tipo_operacion IN ('venta', 'alquiler') AND precio IS NOT NULL AND precio >= 0)
);
