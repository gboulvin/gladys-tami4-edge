# Tami4 Edge

Tami4 Edge and Edge+ water dispensers: drink preparation, filter, water quality

The integration talks to the **Tami4 cloud** (the dispenser has no local API), so it needs an internet connection and your Tami4 account.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Tami4 Edge** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Get your refresh token

Tami4 signs you in with an SMS code and a Google reCAPTCHA, which a container cannot solve. You generate a **refresh token** once, on your computer, and paste it in Gladys:

1. Install Python 3, then `pip install Tami4EdgeAPI`.
2. Run `python -c "from Tami4EdgeAPI import Tami4EdgeAPI as A; A.request_otp('+972...')"` with your phone number in international format, then enter the SMS code with `A.submit_otp('+972...', 123456)`: it returns your refresh token. See the [Tami4EdgeAPI](https://github.com/Guy293/Tami4EdgeAPI) page for details.
3. Keep this token private: it gives access to your Tami4 account.

## Configuration

Open the **Configuration** tab of the integration:

- **Refresh token**: paste the token. A new token pasted later replaces the stored one.
- **Replacement alert (days)**: the replacement trigger fires when the filter or the UV lamp has this many days left or fewer (14 by default).
- **Refresh interval (s)**: how often the dispenser is read (900 by default, one minute minimum).

Click **Test the connection** to check the token: the message shows the dispenser name and the days left before each replacement. The integration renews the access token by itself and keeps the latest refresh token in its own storage.

## Usage

Open the **Discovery** tab and add the dispenser. It has four features:

- **Boil water**: a switch. Turning it on starts heating the water. The cloud does not report the heating state, so the switch gives no feedback and turning it off does nothing.
- **Days before filter replacement** and **Days before UV lamp replacement**.
- **Filtered water**: liters that went through the current filter.

The connection badge shows **cloud**, or **unreachable** when the dispenser is offline in the Tami4 cloud. Only the first dispenser of the account is handled, like the Tami4 app.

## Scenes and dashboards

**Triggers**

- **Replacement due**: fires once when the filter or the UV lamp reaches the alert threshold. Filter on the dispenser and the part; the variables are `part` (`filter` or `uv`) and `days_left`. It fires again only after the part has been replaced.
- **Connection changed**: fires when the dispenser goes online or offline. Filter on the new state; the variable is `state` (`online` or `offline`).

**Actions**

- **Prepare a drink**: type the name of a drink saved in the Tami4 app (case does not matter; the Tami4 drink id works too). Outputs: `prepared`, `drink`.
- **Boil water**: outputs `started` (false when the water is already heating).
- **Refresh the status**: reads the dispenser now. Outputs: `connected`, `filter_days_left`, `uv_days_left`.

**Widget**: the **Tami4 dispenser** widget shows the days left for the filter and the UV lamp, the filtered liters and the connection, with a button to boil water and buttons for your first three drinks.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-tami4-edge/issues). Never post your refresh token.
