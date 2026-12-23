# Pościg na autostradzie

Gra 3D w przeglądarce: radiowozem gonisz uciekiniera przez zatłoczoną autostradę i taranujesz go, aż się zatrzyma. Uciekinier krzyczy przez okno i wyrzuca śmieci, opony i bańki z olejem.

**Punkty:** +0,5 za metr trasy, +500 za uderzenie uciekiniera (+1000 za mocne), +1500 i więcej za zatrzymanie, +1000 za pościg bez trafionych cywili. Trafiony cywil: −150 otarcie, −400 zderzenie, −600 tir lub autobus. Wartości są w `PTS` w `game.js`.

**Podtlenek:** przytrzymanie NOS rozpędza do ok. 295 km/h. Pełna butla starcza na ok. 3 s, napełnia się w ok. 24 s i szybciej za przejazdy o włos. Ustawienia są w `NOS`.

**Broń:** skrzynki (3 naboje) stoją czasem na pasie awaryjnym, a po 75 s jednego pościgu dostajesz 2 naboje. Celny strzał przebija jedno koło (+250) i spowalnia uciekiniera. Cywil na linii strzału to −400. Ustawienia są w `GUN`.

- **Lewy kciuk:** gaz (góra) i hamulec (dół)
- **Prawy kciuk:** przesuwanie palcem skręca
- **Klawiatura:** strzałki / WASD, Shift podtlenek, F strzał, P pauza

Bez budowania: otwórz `index.html`. Kod gry jest w `game.js`, a `three.min.js` to Three.js 0.160.0 (MIT). W `voice.js` jest głos uciekiniera (ElevenLabs), a teksty i czasy kwestii są w `SAY` w `game.js`.
