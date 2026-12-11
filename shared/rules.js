// Shim para imports desde la raíz (tests/worker).
// La implementación canónica vive en client/shared/rules.js para que el cliente
// pueda importarla al servir la carpeta /client como sitio estático.
export * from '../client/shared/rules.js';
