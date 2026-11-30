# Requirements: Storefront, Diner & World Interactions

## 1. Rich World Interactivity (`[E]`)
- **R1.1**: All 10 store, diner, exterior, and factory NPCs (`maya`, `foreman`, `oldman`, `stranger`, `trucker`, `booth_guest`, `patron`, `cook`, `shopper`, `pump_attendant`) SHALL support `[E]` proximity dialogue without dead links in `DIALOGUE_TREE`.
- **R1.2**: Environmental props across all zones SHALL provide tactile `[E]` feedback: `cctv`, `radio`, `coffee`, `mirror`, `snack_aisle`, `fuel_pump`, `sedan`, `clipboard`, `jammed_crate`, and `motor_housing`.
- **R1.3**: Standing near Ray's Foreman Clipboard (`clipboard`) or speaking with Ray/Arthur SHALL reveal the `4703` Rear Loading Gate padlock code.

## 2. Storefront Entrance, Diner Booths & 3D Rigged POV Hands
- **R2.1**: Front store entrance SHALL feature aluminum jambs, center mullion, kickplates, chrome push-bars, deadbolt LED, and `OPEN 24H` neon signage.
- **R2.2**: Seated diner patrons SHALL be pelvis-anchored (`hipsBone`) cleanly onto `y = 0.42` cushions without backrest clipping.
- **R2.3**: First-person hands SHALL render bone-rigged `readyplayer.glb` arms/sleeves/fingers with flashlight attachment on `RightHand`.
