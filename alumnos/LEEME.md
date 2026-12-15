# Zona alumnos: cómo dejarla funcionando

> **Estado:** la base de datos ya está creada (proyecto Supabase "bastiantrainer", São Paulo) y `config.js` ya tiene sus claves. De la parte 1 solo falta el paso 3 (apagar "Confirm email") y el paso 4 (Site URL).

La página queda en **bastiantrainer.cl/alumnos**. Sigue en GitHub Pages; los usuarios y las rutinas se guardan en **Supabase** (gratis). Los videos van en el **Google Drive** del profe.

Mientras `config.js` esté vacío, la página funciona en **modo demo**, con datos de prueba.

---

## 1. Crear la base de datos (una sola vez, unos 15 min)

1. Entra a [supabase.com](https://supabase.com) con la cuenta de GitHub y crea un proyecto nuevo (*New project*).
   - Nombre: `bastiantrainer` · Región: **South America (São Paulo)** · Guarda la clave de la base de datos.
2. Ve a **SQL Editor → New query**, pega todo el archivo `supabase/esquema.sql` y presiona **Run**.
3. Ve a **Authentication → Sign In / Providers → Email** y **desactiva "Confirm email"**.
   (El correo gratis de Supabase solo llega a los miembros del proyecto, así que los alumnos no recibirían la confirmación.)
4. Ve a **Authentication → URL Configuration** y pon como *Site URL*: `https://bastiantrainer.cl/alumnos/`
5. Ve a **Project Settings → API** (o el botón **Connect**) y copia:
   - *Project URL* → en `alumnos/config.js`, en `supabaseUrl`
   - *anon public* o *publishable key* → en `supabaseKey`
   - ⚠️ Nunca copies la *service_role / secret key*.
6. Sube los cambios al repo (commit + push). GitHub Pages lo publica en 1 o 2 minutos.

## 2. Dejar al profe como administrador (solo la primera vez)

> Desde ahora, cualquier coach puede dar o quitar permisos de coach desde el panel: ficha de la persona → **Permisos de coach**. El SQL de abajo solo hace falta si no queda ningún coach.

1. El profe entra a `bastiantrainer.cl/alumnos` → **Crear cuenta**.
2. En Supabase → **SQL Editor**, corre esto con su correo:

```sql
update public.perfiles set rol = 'admin', activo = true
where email = 'correo-del-profe@gmail.com';
```

3. El profe cierra sesión y vuelve a entrar: ahora ve el **Panel del profe**.

## 3. Cómo se usa

**Alumno nuevo:** crea su cuenta → queda *Pendiente* → transfiere → el profe marca *Cuenta activa*, pone la fecha de vencimiento (o toca **+1 mes**) y le arma la rutina.

**Rutina:** el profe agrega días (Pierna, Torso…) y, si quiere, el día de la semana. A cada día le agrega ejercicios con series, reps, descanso, video e indicaciones. Con **Copiar la rutina de otro alumno** no tiene que armarla desde cero.

**Alumno entrenando:** abre el día, toca el ejercicio, ve el video, anota kg y reps y marca ✓. Al marcar parte el contador de descanso que puso el profe. La próxima vez ve en gris lo que levantó la vez anterior.

**Vencimiento:** cuando pasa la fecha, el alumno deja de ver la rutina y le aparece un botón para escribirle al profe.

## 4. Biblioteca de ejercicios

Pestaña **Biblioteca** del panel: cada ejercicio se guarda una vez con nivel (fácil, intermedio, difícil), músculo, video, indicaciones y series/reps/descanso sugeridos. Viene precargada con 65 ejercicios básicos (sin video).

Al armar una rutina, en cada día: **+ Desde la biblioteca** → buscar o filtrar → tocar el ejercicio (se pueden agregar varios seguidos). En cada rutina solo se ajustan series, reps, descanso y una nota extra para ese alumno; el nombre, video e indicaciones vienen de la biblioteca y se actualizan solos.

## 4b. Editar la página de inicio

En el panel del profe, la pestaña **Mi página** permite cambiar textos, precios, planes, pasos, contacto y fotos (se suben desde el teléfono). Los cambios se publican al tocar **Guardar cambios**.

- El contenido se guarda en Supabase (tabla `pagina`) y las fotos nuevas en el bucket `fotos`.
- `contenido.json` queda solo como **respaldo**: la página lo usa si Supabase no responde. Ya no se edita con Pages CMS (lo que se cambie ahí no se verá).

## 5. Videos en Google Drive

1. En el Drive del profe, crea una carpeta **Videos rutinas**.
2. Compártela: **Compartir → Acceso general → "Cualquier persona con el enlace" (Lector)**. Así todos los videos de adentro quedan visibles.
3. Para cada video: clic derecho → **Compartir → Copiar enlace** → pégalo en el ejercicio → **Probar video**.

Consejos:
- Graba en **vertical**, de 20 a 40 segundos, un video por ejercicio. Se reutiliza en todas las rutinas.
- Un video recién subido puede tardar unos minutos en verse (Drive lo está procesando).
- Cualquiera que tenga el link puede ver el video. Para videos de técnica no es grave.
- El Drive gratis trae 15 GB, compartidos con Gmail. Alcanza para cientos de clips cortos.
- También funcionan links de YouTube (subidos como "No listado").

## 6. Mantenimiento

- **Si nadie entra en 7 días** (por ejemplo, en vacaciones), Supabase pausa el proyecto gratis. Los datos no se pierden: entra a supabase.com y presiona **Restore project**.
- **Alumno que olvidó su clave:** en Supabase → SQL Editor:

```sql
update auth.users
set encrypted_password = extensions.crypt('nuevaclave123', extensions.gen_salt('bf'))
where email = 'correo-del-alumno@gmail.com';
```

  Dale esa clave por WhatsApp.
  Más adelante se puede conectar un correo gratis (Brevo o Resend) para agregar el botón "Olvidé mi clave".
- **Respaldo:** en Supabase → Table Editor puedes exportar cada tabla a CSV.

## Archivos

| Archivo | Qué es |
|---|---|
| `alumnos/index.html` | La página (diseño y colores) |
| `alumnos/app.js` | Toda la lógica |
| `alumnos/config.js` | Los datos de Supabase y el WhatsApp del profe |
| `supabase/esquema.sql` | Tablas y permisos (se corre una vez) |
