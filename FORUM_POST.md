Title: Split-Flap Board Card – a departure-board style message board for your dashboard

Hi all,

I wanted one of those split-flap message boards without paying thousands, so I built one as a dashboard card. It runs on a wall tablet, and every tile flips through the alphabet to reach its letter, with an optional clack.

![demo](https://raw.githubusercontent.com/simonbanbury-del/split-flap-board-card/main/images/demo.gif)

**What it does**
- Type a message from your phone and the board flips to it. It clears itself after a few hours.
- Automations can push alerts to it, e.g. "FROST TONIGHT" or "ISS OVERHEAD IN 5 MINUTES".
- When nothing else is showing, it rotates through pages: clock and weather, any sensor or attribute you choose (I use train times), the nearest plane overhead via the Flightradar24 integration, and colour-tile pixel art.
- There's an optional puzzle mode, a little code-breaking game for visitors. Good fun over Christmas.

**Privacy:** it makes no external calls and only uses data your Home Assistant already has.

Install through HACS as a custom repository (category: Dashboard). Docs and examples are in the repo:
https://github.com/simonbanbury-del/split-flap-board-card

Feedback and ideas very welcome, especially new pixel-art designs!
