// O mesmo app roda no Mac e no site. Aqui se sabe em qual deles; a montagem do site troca __WEB__ por true.
/* global __WEB__ */
export const WEB = typeof __WEB__ !== 'undefined' && __WEB__
