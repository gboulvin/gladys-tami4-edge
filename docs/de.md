# Tami4 Edge

Tami4 Edge und Edge+ Wasserspender: Getränke, Filter- und UV-Lampenstatus

Die Integration nutzt die **Tami4-Cloud** (der Spender hat keine lokale API). Sie brauchen also eine Internetverbindung und Ihr Tami4-Konto.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Tami4 Edge** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Refresh-Token besorgen

Tami4 meldet Sie mit einem SMS-Code und einem Google-reCAPTCHA an, was ein Container nicht lösen kann. Sie erzeugen **einmalig** auf Ihrem Computer ein **Refresh-Token** und fügen es in Gladys ein:

1. Installieren Sie Python 3 und dann `pip install Tami4EdgeAPI`.
2. Führen Sie `python -c "from Tami4EdgeAPI import Tami4EdgeAPI as A; A.request_otp('+972...')"` mit Ihrer Telefonnummer im internationalen Format aus und geben Sie den SMS-Code mit `A.submit_otp('+972...', 123456)` ein: Der Aufruf liefert Ihr Refresh-Token. Details auf der Seite [Tami4EdgeAPI](https://github.com/Guy293/Tami4EdgeAPI).
3. Halten Sie das Token geheim: Es gibt Zugriff auf Ihr Tami4-Konto.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** der Integration:

- **Refresh-Token**: Token einfügen. Ein später eingefügtes neues Token ersetzt das gespeicherte.
- **Austauschwarnung (Tage)**: Der Austausch-Auslöser feuert, wenn für Filter oder UV-Lampe höchstens so viele Tage übrig sind (Standard 14).
- **Aktualisierungsintervall (s)**: Wie oft der Spender gelesen wird (Standard 900, mindestens eine Minute).

Mit **Verbindung testen** prüfen Sie das Token: Die Meldung zeigt den Namen des Spenders und die Tage bis zum jeweiligen Austausch. Die Integration erneuert das Zugriffstoken selbst und bewahrt das neueste Refresh-Token in ihrem eigenen Speicher auf.

## Nutzung

Öffnen Sie den Tab **Erkennung** und fügen Sie den Spender hinzu. Er hat vier Funktionen:

- **Boil water** (Wasser erhitzen): ein Schalter. Einschalten startet das Erhitzen. Die Cloud meldet den Heizzustand nicht, der Schalter hat daher keine Rückmeldung und Ausschalten bewirkt nichts.
- **Tage bis zum Filterwechsel** und **bis zum Wechsel der UV-Lampe**.
- **Gefiltertes Wasser**: Liter, die durch den aktuellen Filter gelaufen sind.

Das Verbindungs-Badge zeigt **cloud** oder **unreachable**, wenn der Spender in der Tami4-Cloud offline ist. Wie die Tami4-App verwaltet die Integration nur den ersten Spender des Kontos.

## Szenen und Dashboards

**Auslöser**

- **Austausch fällig**: feuert einmal, wenn Filter oder UV-Lampe die Warnschwelle erreichen. Filtern Sie nach Spender und Teil; Variablen `part` (`filter` oder `uv`) und `days_left`. Erneut feuert er erst nach dem Austausch des Teils.
- **Verbindung geändert**: feuert, wenn der Spender online oder offline geht. Filtern Sie nach dem neuen Zustand; Variable `state` (`online` oder `offline`).

**Aktionen**

- **Getränk zubereiten**: Name eines in der Tami4-App gespeicherten Getränks eingeben (Groß- und Kleinschreibung egal; die Tami4-ID des Getränks funktioniert auch). Ausgaben: `prepared`, `drink`.
- **Wasser erhitzen**: Ausgabe `started` (falsch, wenn das Wasser schon erhitzt wird).
- **Status aktualisieren**: liest den Spender sofort. Ausgaben: `connected`, `filter_days_left`, `uv_days_left`.

**Widget**: Das Widget **Tami4-Spender** zeigt die verbleibenden Tage für Filter und UV-Lampe, die gefilterten Liter und die Verbindung, mit einer Taste zum Erhitzen und Tasten für Ihre ersten drei Getränke.

## Hilfe

Fragen oder Probleme? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-tami4-edge/issues). Posten Sie niemals Ihr Refresh-Token.
