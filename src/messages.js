// -----------------------------------------------------------------------------
// User-facing texts produced by the code, in the four languages of the project.
// -----------------------------------------------------------------------------

import { ERROR_CODES, Tami4Error } from './tami4.js';

export const MESSAGES = {
  notConfigured: {
    en: 'Paste your Tami4 refresh token in the configuration first.',
    fr: "Collez d'abord votre jeton Tami4 (refresh token) dans la configuration.",
    de: 'Fügen Sie zuerst Ihr Tami4-Refresh-Token in die Konfiguration ein.',
    es: 'Pegue primero su token de actualización de Tami4 en la configuración.',
  },
  authFailed: {
    en: 'Tami4 refused the refresh token: generate a new one and paste it in the configuration.',
    fr: 'Tami4 a refusé le jeton : générez-en un nouveau et collez-le dans la configuration.',
    de: 'Tami4 hat das Token abgelehnt: Erzeugen Sie ein neues und fügen Sie es in die Konfiguration ein.',
    es: 'Tami4 rechazó el token: genere uno nuevo y péguelo en la configuración.',
  },
  unreachable: {
    en: 'The Tami4 cloud cannot be reached, try again later.',
    fr: 'Le cloud Tami4 est injoignable, réessayez plus tard.',
    de: 'Die Tami4-Cloud ist nicht erreichbar, versuchen Sie es später erneut.',
    es: 'No se puede acceder a la nube de Tami4, inténtelo más tarde.',
  },
  initFailed: {
    en: 'Initialization failed, check the integration logs.',
    fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
    de: 'Die Initialisierung ist fehlgeschlagen, prüfen Sie die Logs der Integration.',
    es: 'La inicialización falló, revise los registros de la integración.',
  },
  boilStarted: {
    en: 'The water is heating.',
    fr: "L'eau chauffe.",
    de: 'Das Wasser wird erhitzt.',
    es: 'El agua se está calentando.',
  },
  alreadyBoiling: {
    en: 'The water is already boiling.',
    fr: "L'eau est déjà en train de chauffer.",
    de: 'Das Wasser kocht bereits.',
    es: 'El agua ya se está calentando.',
  },
};

/** Message of the connection test, with the figures read from the dispenser. */
export function connectionOk(status) {
  const { name, filter, uv } = status;
  return {
    en: `Connected to "${name}". Filter: ${filter.daysLeft} days left, UV lamp: ${uv.daysLeft} days left.`,
    fr: `Connecté à « ${name} ». Filtre : ${filter.daysLeft} jours restants, lampe UV : ${uv.daysLeft} jours restants.`,
    de: `Verbunden mit „${name}“. Filter: noch ${filter.daysLeft} Tage, UV-Lampe: noch ${uv.daysLeft} Tage.`,
    es: `Conectado a «${name}». Filtro: ${filter.daysLeft} días restantes, lámpara UV: ${uv.daysLeft} días restantes.`,
  };
}

export function drinkStarted(name) {
  return {
    en: `Preparing "${name}".`,
    fr: `Préparation de « ${name} ».`,
    de: `„${name}“ wird zubereitet.`,
    es: `Preparando «${name}».`,
  };
}

/**
 * The multi-language message for a failed cloud call: the user can act on a
 * missing or refused token and on an unreachable cloud. Other errors keep
 * their technical message (it never holds a token).
 */
export function describeError(err) {
  if (err instanceof Tami4Error) {
    if (err.code === ERROR_CODES.NOT_CONFIGURED) return MESSAGES.notConfigured;
    if (err.code === ERROR_CODES.AUTH) return MESSAGES.authFailed;
    if (err.code === ERROR_CODES.NETWORK) return MESSAGES.unreachable;
  }
  return { en: `Tami4 error: ${err.message}` };
}
