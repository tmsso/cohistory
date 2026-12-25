# Phone pass

What the automated tests cannot see: a real phone, a real network, real fingers.
Use the hosted address, not a local build. Allow about 20 minutes.

Report by case number, e.g. "P4 fails: the keyboard hides Save". Anything not
mentioned counts as passed. Say which phone and browser you used.

**iPhone:** the app on the home screen and the page in Safari keep separate timelines. Install
first and test in the app, or carry a timeline over with *Export* and *Import*. Safari also
deletes a site's data after seven days without a visit; the installed app is exempt.

## A. Installing and offline

| # | Do this | Expect |
|---|---|---|
| P1 | Open the address on the phone | The 1848 demo appears, with tips on the first visit |
| P2 | Android: menu ⋯ → *Install app*. iPhone: Share → *Add to Home Screen* | An icon with coloured bars appears on the home screen |
| P3 | Start it from the icon | Full screen, no address bar; nothing under the notch or the home bar |
| P4 | Turn on flight mode, close the app fully, start it again | It opens with your timeline; *Add a lane from Wikidata* says there is no connection |
| P5 | Send the address to yourself in a chat app | The link shows a title and a picture |

## B. Touch

| # | Do this | Expect |
|---|---|---|
| P6 | Pinch in and out over the lanes | The years under your fingers stay put; the page itself never zooms |
| P7 | Drag sideways quickly, then scroll the lanes up and down | Smooth, no jumps |
| P8 | Double-tap an empty spot | Zooms in once |
| P9 | Hold a lane's name, then drag it | The lane moves; letting go drops it there |
| P10 | *Compare*, then drag the marker | The year and the list follow the finger without lag |

## C. Your own events

| # | Do this | Expect |
|---|---|---|
| P11 | *Add*, type a title, look at the form with the keyboard open | You can scroll to every field and to *Save* |
| P12 | Choose a month and a day, save | The event is on screen, selected, on the right lane |
| P13 | Tap an event → *Edit*, change the title, save, then *Undo* | The old title is back |
| P14 | Zoom far out, then add an event | You can still see it after closing its card |
| P15 | Magnifier → type part of a name → tap a result | The timeline goes there; the card does not cover the event |
| P16 | Menu → *Start an empty timeline*, then *Undo* in the message straight away | Your timeline is back. **The offer lasts 5 seconds and ends with the next edit** |

## D. Keeping data

| # | Do this | Expect |
|---|---|---|
| P17 | Make an edit, switch to another app at once, force-close, reopen | The edit is there |
| P18 | Open the address in a second browser tab, then return to the first | The first says *Open in another tab*; *Continue here* works |
| P19 | *Export timeline* and check that you have the file. Then *Start an empty timeline*, add a first event, and import the file | The file is in Downloads or Files; starting from nothing works; the import restores everything |
| P20 | Firefox only: make a first edit | Firefox may ask to store data permanently; either answer is fine |

## E. Real data and language

| # | Do this | Expect |
|---|---|---|
| P21 | Add a lane from Wikidata, e.g. Japan 1600–1900 | Arrives within about 30 seconds |
| P22 | Delete one of its events and edit another, then import the same lane again as an update | The deleted one stays away; the edit stays |
| P23 | Switch to Hungarian and use everything once | Note any wording that sounds off, with the screen it is on |
