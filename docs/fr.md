# Tami4 Edge

Fontaines Tami4 Edge et Edge+ : préparation de boissons, état du filtre et de la lampe UV

L'intégration passe par le **cloud Tami4** (la fontaine n'a pas d'API locale) : il faut une connexion internet et votre compte Tami4.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **Tami4 Edge** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Obtenir votre jeton (refresh token)

Tami4 vous connecte avec un code SMS et un reCAPTCHA de Google, qu'un conteneur ne sait pas résoudre. Vous générez **une fois** un **jeton** sur votre ordinateur et vous le collez dans Gladys :

1. Installez Python 3, puis `pip install Tami4EdgeAPI`.
2. Lancez `python -c "from Tami4EdgeAPI import Tami4EdgeAPI as A; A.request_otp('+972...')"` avec votre numéro au format international, puis saisissez le code reçu par SMS avec `A.submit_otp('+972...', 123456)` : la commande renvoie votre jeton. Détails sur la page [Tami4EdgeAPI](https://github.com/Guy293/Tami4EdgeAPI).
3. Gardez ce jeton secret : il donne accès à votre compte Tami4.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

- **Jeton (refresh token)** : collez le jeton. Un nouveau jeton collé plus tard remplace celui mémorisé.
- **Alerte de remplacement (jours)** : le déclencheur de remplacement part quand le filtre ou la lampe UV a ce nombre de jours restants ou moins (14 par défaut).
- **Intervalle de rafraîchissement (s)** : fréquence de lecture de la fontaine (900 par défaut, une minute minimum).

Cliquez sur **Tester la connexion** pour vérifier le jeton : le message indique le nom de la fontaine et les jours restants avant chaque remplacement. L'intégration renouvelle seule le jeton d'accès et garde le dernier jeton dans son propre stockage.

## Utilisation

Ouvrez l'onglet **Découverte** et ajoutez la fontaine. Elle a quatre fonctions :

- **Boil water** (chauffer l'eau) : un interrupteur. L'allumer lance le chauffage. Le cloud ne dit pas si l'eau chauffe : l'interrupteur n'a pas de retour d'état et l'éteindre ne fait rien.
- **Jours avant le remplacement du filtre** et **de la lampe UV**.
- **Eau filtrée** : litres passés dans le filtre actuel.

Le badge de connexion indique **cloud**, ou **injoignable** quand la fontaine est hors ligne dans le cloud Tami4. Seule la première fontaine du compte est gérée, comme dans l'app Tami4.

## Scènes et tableaux de bord

**Déclencheurs**

- **Remplacement à prévoir** : part une fois quand le filtre ou la lampe UV atteint le seuil d'alerte. Filtrez sur la fontaine et la pièce ; variables `part` (`filter` ou `uv`) et `days_left`. Il ne repart qu'après le remplacement de la pièce.
- **Connexion modifiée** : part quand la fontaine passe en ligne ou hors ligne. Filtrez sur le nouvel état ; variable `state` (`online` ou `offline`).

**Actions**

- **Préparer une boisson** : saisissez le nom d'une boisson enregistrée dans l'app Tami4 (la casse n'importe pas ; l'identifiant Tami4 de la boisson marche aussi). Sorties : `prepared`, `drink`.
- **Chauffer l'eau** : sortie `started` (faux si l'eau chauffe déjà).
- **Rafraîchir l'état** : lit la fontaine tout de suite. Sorties : `connected`, `filter_days_left`, `uv_days_left`.

**Widget** : le widget **Fontaine Tami4** affiche les jours restants du filtre et de la lampe UV, les litres filtrés et la connexion, avec un bouton pour chauffer l'eau et des boutons pour vos trois premières boissons.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez un ticket sur le [dépôt GitHub](https://github.com/gboulvin/gladys-tami4-edge/issues). Ne publiez jamais votre jeton.
