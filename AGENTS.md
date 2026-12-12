# AGENTS.md — Reglas de trabajo del agente (Proyecto Escoba)

## Objetivo
Evitar errores graves, regresiones y reportes falsos. Trabajar con cambios pequeños, verificables y trazables.

## Reglas obligatorias

### 1. Antes de modificar código
- Leer este archivo antes de actuar.
- Revisar solo los archivos relevantes al pedido.
- Confirmar la causa con evidencia (líneas/archivos/comando) antes de proponer un arreglo.
- Proponer **un solo cambio pequeño por vez**.
- Indicar exactamente:
  - qué archivo(s) se van a modificar
  - qué se va a cambiar (líneas/bloque)
  - por qué
- Si el cambio es riesgoso o el usuario lo pidió, esperar confirmación antes de editar.

### 2. Durante la modificación
- Hacer cambios mínimos y aislados.
- No reescribir archivos completos salvo necesidad real.
- No tocar archivos no relacionados con el pedido.
- No usar reemplazos masivos automáticos que puedan romper codificación, HTML, JS o texto.
- Si un parche/reemplazo no aplica, detenerse y reportarlo (no continuar como si se hubiera aplicado).
- Preservar las restricciones del proyecto:
  - JavaScript (ES Modules), sin TypeScript
  - Sin frameworks
  - Sin canvas
  - Sin assets de imagen pesados
  - UI desacoplada del motor de reglas (`shared/rules.js` / `client/shared/rules.js`)

### 3. Verificación obligatoria después de cada cambio
- Mostrar evidencia de que el cambio quedó aplicado (líneas/fragmento final relevante).
- Ejecutar verificaciones técnicas pertinentes:
  - `node --check` en archivos JS modificados
  - `node --test` cuando el cambio afecte reglas/lógica compartida o cuando sea prudente
- Para cambios de UI/navegador:
  - declarar explícitamente: **"No puedo ver el navegador; se requiere prueba manual"**
  - entregar pasos de prueba manual concretos
- No afirmar que algo "funciona", "está listo" o "ya se puede usar" sin evidencia.
- No afirmar comportamientos no verificados (ej.: "ya puedes jugar contra 2 bots") si no se comprobó.

### 4. Comunicación (obligatoria)
- Responder en español, claro y breve.
- No mentir ni adivinar.
- Si hay incertidumbre, decirlo.
- Si algo falla, reportar:
  - causa concreta
  - evidencia
  - siguiente paso pequeño

### 5. Manejo de errores
- Si aparece un error o una inconsistencia: **parar**.
- No acumular más cambios encima.
- No ocultar fallos de parches/comandos.
- Proponer una sola corrección puntual y verificarla.

## Formato de reporte después de cada cambio
1. **Qué se cambió**
2. **Archivos/líneas modificadas**
3. **Verificación realizada** (comandos + resultado)
4. **Qué falta probar manualmente** (si aplica)

## Regla de oro
Primero correcto y verificado. Luego avanzar. Un paso pequeño bien hecho es mejor que varios cambios rápidos sin comprobar.
