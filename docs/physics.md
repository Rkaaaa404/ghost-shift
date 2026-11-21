# Why the Case 1 numbers are plausible

**This is a simulated incident.** Nothing here was recorded from a real plant. The values are chosen to be physically plausible for a small conveyor drive, so the story can be read by an engineering student without anything looking wrong. This is a training tool, not a model of any real machine and not a safety or diagnostic product.

All values come from `src/data/cases/case-1/scenario.ts`. The simulation is deterministic from a seed, and the numbers below are the noise-free values; the registers add a small seeded noise on top.

## The machine

A belt is driven by a motor running at a nominal **1200 rpm**, drawing **12.0 A**, with a winding temperature of **65 °C** and a bearing vibration of **2.1 mm/s RMS**. The drive limits its output to **39 A**. Register scaling is in `register-map.md`.

## 1. The jam (t = 370.0 s)

At 01:56:10 the belt jams. Speed falls from 1200 rpm at 370.0 s to 420 rpm at 378.0 s. The speed encoder is on the belt, so it sees the jam first: the first sample below the 1150 rpm band is 1103 rpm at t = 371.

**Vibration** jumps to **18.00 mm/s at 370.5 s**, because a jam is an impact. It decays to **6.50 mm/s by 372.0 s** and stays elevated while the belt is dragging. After the motor stops it reads **0.30 mm/s**, the sensor's stopped floor. The long trend before the window stays near 2.1 mm/s, so the bearing was healthy.

## 2. Load drag (370.0 to 380.0 s)

While the belt slows, the drive pulley slips and load torque builds. The motor current therefore does not stay flat. It climbs from **12.0 A to 13.6 A** over ten seconds, one deci-ampere at a time (no step above 0.1 A per 100 ms scan). That is still inside the 10.0 to 14.0 A band, so the current looks normal while the belt is already in trouble.

## 3. Stall and current limit (380.0 s)

The drive does not call it a stall at once. It confirms a stall only when speed stays below **600 rpm for 3.8 s**. Speed first falls below 600 rpm at 376.2 s, so the stall is confirmed at **380.0 s**. The drive then goes into current limit and the current slews at **6 A per scan** up to **39 A**. The first current sample above the band is 39.0 A at t = 381. The torque-warning bit (threshold 28 A, 0.5 s debounce, latched, never acknowledged) sets at 380.8 s.

## 4. Winding temperature

The winding follows a first-order model. The steady-state temperature is

`T_ss = 65 °C + 0.0395 K/A² × (I² − 12²)` when running, and the ambient **30 °C** when stopped.

This gives 65 °C at 12.0 A, about 66.6 °C at 13.6 A, and about 119 °C at 39 A. The time constant is **60 s** while running and **300 s** once stopped, because a stopped motor has no cooling airflow and sheds heat slowly.

The RTD sits in a slot, not in the copper, so heat reaches it late. The model adds a **20 s dead time** (200 scans). Without it the temperature would cross 670 raw (67.0 °C) at about 383 s, right after the current. With it, temperature crosses the band at **t = 403**, and the winding peaks near 118 °C around 625 s. That is why the hot, loud thermal trip comes last and looks guilty, while the jam came first.

## 5. I²t thermal trip

The PLC integrates `I² − 20²` every scan. The **20 A** pickup is the motor's rated current, and the trip limit is **2 524 700 A²·scan** (252 470 A²·s). At six times rated current (120 A) the trip takes about 18 s, between a class 10 and a class 20 overload relay. At the 39 A limit the margin per scan is 39² − 20² = 1121 A², so the limit is reached after about 225 s of stall. The trip lands at **605.5 s** (02:00:05), setting thermal trip and E-stop and clearing the run bit in the same scan.
